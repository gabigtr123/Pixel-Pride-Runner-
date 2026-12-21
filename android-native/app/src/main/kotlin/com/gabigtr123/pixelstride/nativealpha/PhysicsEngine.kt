package com.gabigtr123.pixelstride.nativealpha

import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Pixel Stride v7.0 "Horizons Overhaul" — Fixed-Timestep Tactile Physics Engine (Android Parity).
 * Mirrors `src/game/physics.ts`:
 * - 120 Hz fixed-timestep substep accumulator
 * - Surface traction & momentum impulse integration (Normal / Wet / Ice / Snow / Rail)
 * - Spring-damper squash/stretch & dynamic forward tilt
 * - 5-node Verlet cloth simulation for flowing hero scarves & capes
 * - Rigid-body rotating debris pool with ground bounce restitution & wind advection
 */
class PhysicsEngine {
    companion object {
        const val FIXED_PHYSICS_DT = 1f / 120f
        const val MAX_PHYSICS_SUBSTEPS = 4
        const val SPRING_STIFFNESS = 280f
        const val SPRING_DAMPING = 18f
        const val TILT_STIFFNESS = 140f
        const val TILT_DAMPING = 14f
        const val CLOTH_NODES = 5
        const val CLOTH_SEGMENT_LEN = 3.8f
        const val MAX_DEBRIS = 48

        private val FIXED_STEP_ARRAYS = Array(MAX_PHYSICS_SUBSTEPS + 1) { count ->
            FloatArray(count) { FIXED_PHYSICS_DT }
        }
    }

    var accumulator: Float = 0f
    var surface: SurfaceType = SurfaceType.NORMAL
    var vxImpulse: Float = 0f
    var scaleX: Float = 1f
    var scaleY: Float = 1f
    var scaleVx: Float = 0f
    var scaleVy: Float = 0f
    var tiltAngle: Float = 0f
    var tiltVelocity: Float = 0f

    val cloth: Array<ClothNode> = Array(CLOTH_NODES) { i ->
        ClothNode(72f - i * CLOTH_SEGMENT_LEN, 200f + i * 0.4f, 72f - i * CLOTH_SEGMENT_LEN, 200f + i * 0.4f)
    }

    val debris: Array<DebrisParticle> = Array(MAX_DEBRIS) { DebrisParticle() }
    private var debrisCursor: Int = 0

    fun reset(anchorX: Float = 76f, anchorY: Float = 200f) {
        accumulator = 0f
        surface = SurfaceType.NORMAL
        vxImpulse = 0f
        scaleX = 1f
        scaleY = 1f
        scaleVx = 0f
        scaleVy = 0f
        tiltAngle = 0f
        tiltVelocity = 0f
        for (i in 0 until CLOTH_NODES) {
            val nx = anchorX - i * CLOTH_SEGMENT_LEN
            val ny = anchorY + i * 0.4f
            cloth[i].x = nx
            cloth[i].y = ny
            cloth[i].prevX = nx
            cloth[i].prevY = ny
        }
        for (d in debris) d.active = false
        debrisCursor = 0
    }

    fun consumeSubsteps(rawDt: Float): FloatArray {
        val clamped = rawDt.coerceIn(0f, 0.05f)
        accumulator += clamped
        var count = 0
        while (accumulator >= FIXED_PHYSICS_DT && count < MAX_PHYSICS_SUBSTEPS) {
            count++
            accumulator -= FIXED_PHYSICS_DT
        }
        if (count == 0 && clamped > 0f) {
            accumulator = 0f
            return floatArrayOf(clamped)
        }
        return FIXED_STEP_ARRAYS[count]
    }

    fun applySpringImpulse(sx: Float, sy: Float, tilt: Float = 0f) {
        scaleVx += sx
        scaleVy += sy
        tiltVelocity += tilt
    }

    fun integrateHorizontalMomentum(
        currentSpeed: Float,
        baseTargetSpeed: Float,
        isDucking: Boolean,
        onGround: Boolean,
        dt: Float,
    ): Pair<Float, Float> {
        val slideMult = if (isDucking && onGround) surface.slideSpeedMult else 1f
        val desired = baseTargetSpeed * slideMult
        val blend = 1f - exp(-surface.accelRate * dt)
        val nextSpeed = currentSpeed + (desired - currentSpeed) * blend

        if (abs(vxImpulse) > 0.25f) {
            val decay = exp(-(if (surface == SurfaceType.ICE) 2.4f else 5.2f) * dt)
            vxImpulse *= decay
        } else {
            vxImpulse = 0f
        }
        return nextSpeed to max(60f, nextSpeed + vxImpulse)
    }

    fun stepBodyDynamics(
        playerX: Float,
        playerY: Float,
        playerHeight: Float,
        playerVy: Float,
        speed: Float,
        windVx: Float,
        elapsed: Float,
        onGround: Boolean,
        isDucking: Boolean,
        isDashing: Boolean,
        groundY: Float,
        dt: Float,
    ) {
        val fx = (1f - scaleX) * SPRING_STIFFNESS - scaleVx * SPRING_DAMPING
        val fy = (1f - scaleY) * SPRING_STIFFNESS - scaleVy * SPRING_DAMPING
        scaleVx += fx * dt
        scaleVy += fy * dt
        scaleX = (scaleX + scaleVx * dt).coerceIn(0.62f, 1.45f)
        scaleY = (scaleY + scaleVy * dt).coerceIn(0.58f, 1.48f)

        val targetTilt = when {
            isDucking -> -0.18f
            isDashing -> 0.34f
            !onGround -> (playerVy * 0.00065f).coerceIn(-0.24f, 0.28f)
            else -> 0.08f + min(0.14f, (speed - 140f) * 0.00075f)
        }
        val fTilt = (targetTilt - tiltAngle) * TILT_STIFFNESS - tiltVelocity * TILT_DAMPING
        tiltVelocity += fTilt * dt
        tiltAngle = (tiltAngle + tiltVelocity * dt).coerceIn(-0.45f, 0.55f)

        // 5-node Verlet cloth chain
        val anchorX = playerX + if (isDucking) 3f else 5f
        val anchorY = playerY - playerHeight + if (isDucking) 5f else 8f
        val windPush = -speed * 0.52f + windVx * 0.65f
        val flutterPhase = elapsed * 14f

        cloth[0].x = anchorX
        cloth[0].y = anchorY
        cloth[0].prevX = anchorX
        cloth[0].prevY = anchorY

        for (i in 1 until CLOTH_NODES) {
            val n = cloth[i]
            val vx = (n.x - n.prevX) * 0.86f
            val vy = (n.y - n.prevY) * 0.86f
            n.prevX = n.x
            n.prevY = n.y
            val flutter = sin((flutterPhase - i * 1.1f).toDouble()).toFloat() * (16f + abs(windVx) * 0.25f)
            n.x += vx + windPush * dt * dt * 16f
            n.y += vy + (240f + flutter) * dt * dt
        }

        repeat(3) {
            cloth[0].x = anchorX
            cloth[0].y = anchorY
            for (i in 1 until CLOTH_NODES) {
                val a = cloth[i - 1]
                val b = cloth[i]
                val dx = b.x - a.x
                val dy = b.y - a.y
                val dist = hypot(dx.toDouble(), dy.toDouble()).toFloat().coerceAtLeast(0.001f)
                val diff = (dist - CLOTH_SEGMENT_LEN) / dist
                if (i == 1) {
                    b.x -= dx * diff
                    b.y -= dy * diff
                } else {
                    a.x += dx * diff * 0.35f
                    a.y += dy * diff * 0.35f
                    b.x -= dx * diff * 0.65f
                    b.y -= dy * diff * 0.65f
                }
                if (b.y > groundY - 1f) b.y = groundY - 1f
            }
        }
    }

    fun spawnDebris(
        x: Float,
        y: Float,
        count: Int,
        color: Int,
        worldSpeed: Float,
        restitution: Float = 0.48f,
        rng: () -> Float = { Math.random().toFloat() },
    ) {
        repeat(count) {
            val d = debris[debrisCursor]
            debrisCursor = (debrisCursor + 1) % MAX_DEBRIS
            val angle = (-Math.PI * 0.15 - rng() * Math.PI * 0.7).toFloat()
            val spd = 55f + rng() * 110f
            d.active = true
            d.x = x + (rng() - 0.5f) * 8f
            d.y = y + (rng() - 0.5f) * 6f
            d.vx = cos(angle.toDouble()).toFloat() * spd - worldSpeed * 0.18f
            d.vy = sin(angle.toDouble()).toFloat() * spd - 35f
            d.size = 2.4f + rng() * 3f
            d.rotation = rng() * 6.283f
            d.vRot = (rng() - 0.5f) * 18f
            d.restitution = restitution
            d.color = color
            d.maxLife = 0.55f + rng() * 0.5f
            d.life = d.maxLife
        }
    }

    fun stepDebris(windVx: Float, groundY: Float, dt: Float) {
        val windForce = windVx * 1.4f
        for (d in debris) {
            if (!d.active) continue
            d.life -= dt
            if (d.life <= 0f) {
                d.active = false
                continue
            }
            d.vx += windForce * dt
            d.vy += 540f * dt
            d.x += d.vx * dt
            d.y += d.vy * dt
            d.rotation += d.vRot * dt

            if (d.y >= groundY - d.size * 0.5f) {
                d.y = groundY - d.size * 0.5f
                if (abs(d.vy) > 32f && d.restitution > 0.05f) {
                    d.vy = -d.vy * d.restitution
                    d.vx *= 0.72f
                    d.vRot *= 0.65f
                } else {
                    d.vy = 0f
                    d.vx *= 0.84f
                    d.vRot *= 0.6f
                }
            }
        }
    }
}
