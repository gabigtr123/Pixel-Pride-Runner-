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
    private val residualStepArray = FloatArray(1)
    private val oscScratch = ScientificPhysics.OscillatorState()
    val telemetry = ScientificPhysics.PhysicsTelemetry()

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
        if (!rawDt.isFinite() || rawDt <= 0f) return FIXED_STEP_ARRAYS[0]
        val clamped = min(rawDt, 0.05f)
        accumulator += clamped
        var count = 0
        while (accumulator >= FIXED_PHYSICS_DT && count < MAX_PHYSICS_SUBSTEPS) {
            count++
            accumulator -= FIXED_PHYSICS_DT
        }
        // Prevent 2x fast-forward spiral after transient lag spikes
        if (count >= MAX_PHYSICS_SUBSTEPS && accumulator > FIXED_PHYSICS_DT) {
            accumulator = FIXED_PHYSICS_DT
        }
        if (count == 0 && accumulator > 0f) {
            residualStepArray[0] = accumulator
            accumulator = 0f
            return residualStepArray
        }
        return FIXED_STEP_ARRAYS[count]
    }

    fun applySpringImpulse(sx: Float, sy: Float, tilt: Float = 0f) {
        scaleVx += sx
        scaleVy += sy
        tiltVelocity += tilt
    }

    var integratedSpeedOut: Float = 0f
        private set
    var effectiveSpeedOut: Float = 0f
        private set

    fun integrateHorizontalMomentumInto(
        currentSpeed: Float,
        baseTargetSpeed: Float,
        isDucking: Boolean,
        onGround: Boolean,
        dt: Float,
    ) {
        val slideMult = if (isDucking && onGround) surface.slideSpeedMult else 1f
        val desired = baseTargetSpeed * slideMult
        val blend = 1f - exp((-surface.accelRate * dt).toDouble()).toFloat()
        val nextSpeed = currentSpeed + (desired - currentSpeed) * blend

        if (abs(vxImpulse) > 0.25f) {
            val mu = ScientificPhysics.surfaceCoulombMu(surface)
            val decayRate = if (onGround) 1.9f + mu * 3.9f else 2.8f
            val decay = exp((-decayRate * dt).toDouble()).toFloat()
            vxImpulse *= decay
        } else {
            vxImpulse = 0f
        }
        integratedSpeedOut = nextSpeed
        effectiveSpeedOut = max(60f, nextSpeed + vxImpulse)
    }

    fun integrateHorizontalMomentum(
        currentSpeed: Float,
        baseTargetSpeed: Float,
        isDucking: Boolean,
        onGround: Boolean,
        dt: Float,
    ): Pair<Float, Float> {
        integrateHorizontalMomentumInto(currentSpeed, baseTargetSpeed, isDucking, onGround, dt)
        return integratedSpeedOut to effectiveSpeedOut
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
        zoneIndex: Int = 0,
        plasticTheme: Boolean = false,
        winterTheme: Boolean = false,
        christmasTheme: Boolean = false,
        neonTheme: Boolean = false,
    ) {
        if (!dt.isFinite() || dt <= 0f) return

        // 1. Exact closed-form analytical damped harmonic oscillators for squash & stretch
        ScientificPhysics.stepAnalyticalOscillator(oscScratch, scaleX, scaleVx, 1f, SPRING_STIFFNESS, SPRING_DAMPING, dt)
        scaleX = oscScratch.x.coerceIn(0.62f, 1.45f)
        scaleVx = oscScratch.v

        ScientificPhysics.stepAnalyticalOscillator(oscScratch, scaleY, scaleVy, 1f, SPRING_STIFFNESS, SPRING_DAMPING, dt)
        scaleY = oscScratch.x.coerceIn(0.58f, 1.48f)
        scaleVy = oscScratch.v

        // 2. Exact analytical oscillator for forward lean / air pitch tilt
        val targetTilt = when {
            isDucking -> -0.18f
            isDashing -> 0.34f
            !onGround -> (playerVy * 0.00065f).coerceIn(-0.24f, 0.28f)
            else -> 0.08f + min(0.14f, (speed - 140f) * 0.00075f)
        }
        ScientificPhysics.stepAnalyticalOscillator(oscScratch, tiltAngle, tiltVelocity, targetTilt, TILT_STIFFNESS, TILT_DAMPING, dt)
        tiltAngle = oscScratch.x.coerceIn(-0.45f, 0.55f)
        tiltVelocity = oscScratch.v

        // 3. 5-node frame-rate-independent aerodynamic Verlet cloth with Von Karman Strouhal flutter
        val atmo = ScientificPhysics.getBiomeAtmosphere(zoneIndex, plasticTheme, winterTheme, christmasTheme, neonTheme)
        val anchorX = playerX + if (isDucking) 3f else 5f
        val anchorY = playerY - playerHeight + if (isDucking) 5f else 8f
        val relAirVx = -speed + windVx
        val airSpeed = abs(relAirVx)
        val aeroAccelX = (if (relAirVx >= 0f) 1f else -1f) * 0.0068f * atmo.dragScale * airSpeed * airSpeed
        val netGravityY = 240f * (1f - atmo.buoyancyRatio)
        val strouhalOmega = ScientificPhysics.computeStrouhalAngularFreq(airSpeed, CLOTH_SEGMENT_LEN * (CLOTH_NODES - 1))
        val flutterPhase = elapsed * strouhalOmega
        val verletDamping = exp((-18.1f * dt).toDouble()).toFloat()

        cloth[0].x = anchorX
        cloth[0].y = anchorY
        cloth[0].prevX = anchorX
        cloth[0].prevY = anchorY

        val flutterAmp = (14f + airSpeed * 0.08f + abs(windVx) * 0.25f) * atmo.dragScale
        for (i in 1 until CLOTH_NODES) {
            val n = cloth[i]
            val vx = (n.x - n.prevX) * verletDamping
            val vy = (n.y - n.prevY) * verletDamping
            n.prevX = n.x
            n.prevY = n.y
            val flutter = sin((flutterPhase - i * 1.15f).toDouble()).toFloat() * flutterAmp
            n.x += vx + aeroAccelX * dt * dt
            n.y += vy + (netGravityY + flutter) * dt * dt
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

    fun stepDebris(
        windVx: Float,
        groundY: Float,
        dt: Float,
        zoneIndex: Int = 0,
        plasticTheme: Boolean = false,
        winterTheme: Boolean = false,
        christmasTheme: Boolean = false,
        neonTheme: Boolean = false,
    ) {
        if (!dt.isFinite() || dt <= 0f) return
        val atmo = ScientificPhysics.getBiomeAtmosphere(zoneIndex, plasticTheme, winterTheme, christmasTheme, neonTheme)
        val muSurface = ScientificPhysics.surfaceCoulombMu(surface)
        val dragCoeffPerPx = 0.0032f * atmo.dragScale
        val spinDecay = exp((-0.85f * atmo.dragScale * dt).toDouble()).toFloat()
        val netGrav = 540f * (1f - atmo.buoyancyRatio)

        for (d in debris) {
            if (!d.active) continue
            d.life -= dt
            if (d.life <= 0f) {
                d.active = false
                continue
            }
            ScientificPhysics.stepDebrisVerletFluid(
                d = d,
                gravityPx = 540f,
                buoyancyRatio = atmo.buoyancyRatio,
                windVx = windVx,
                airDensity = atmo.airDensityKgM3,
                dragCoeffPerPx = dragCoeffPerPx,
                magnusScale = 0.014f,
                dt = dt,
            )
            d.rotation += d.vRot * dt
            d.vRot *= spinDecay

            val floorY = groundY - d.size * 0.5f
            if (d.y >= floorY) {
                d.y = floorY
                ScientificPhysics.resolveDebrisGroundImpact(d, muSurface, netGrav, dt)
            }
        }
    }
}
