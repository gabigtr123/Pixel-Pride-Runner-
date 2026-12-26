package com.gabigtr123.pixelstride.nativealpha

import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow

/**
 * Pooled expanding radial impact shockwave ring (zero per-frame GC allocation).
 */
class ImpactRing {
    var active: Boolean = false
    var x: Float = 0f
    var y: Float = 0f
    var radius: Float = 2f
    var maxRadius: Float = 28f
    var color: Int = 0xFFFFE05C.toInt()
    var lineWidth: Float = 2f
    var life: Float = 0f
    var maxLife: Float = 0.35f
}

/**
 * Pixel Stride v8.0 "Apex Overdrive" — Dynamic Camera & Impact Ring Controller (Android Parity).
 * Mirrors `src/game/camera.ts`:
 * - Seamless Title -> Playing launch sweep
 * - Speed & boost horizontal look-ahead for extra reaction visibility
 * - Gentle vertical altitude deadzone tracking on high leaps
 * - Spring-damper micro-zoom punch settling smoothly to 1.0
 * - Pooled expanding impact shockwave rings & brief impact edge-flash decay
 */
class CameraController {
    companion object {
        const val MAX_IMPACT_RINGS = 16
        const val MAX_LOOKAHEAD_X = 24f
        const val ZOOM_STIFFNESS = 160f
        const val ZOOM_DAMPING = 18f
    }

    var lookAheadX: Float = 0f
    var offsetY: Float = 0f
    var zoom: Float = 1f
    var zoomVelocity: Float = 0f
    var launchProgress: Float = 0f
    var chromaticFlash: Float = 0f

    val impactRings: Array<ImpactRing> = Array(MAX_IMPACT_RINGS) { ImpactRing() }
    private var ringCursor: Int = 0
    private val zoomOsc = ScientificPhysics.OscillatorState()

    fun reset(isTitle: Boolean = false, preserveLaunchFromTitle: Boolean = false) {
        lookAheadX = 0f
        offsetY = 0f
        zoom = 1f
        zoomVelocity = if (preserveLaunchFromTitle) -0.04f else 0f
        if (!preserveLaunchFromTitle) {
            launchProgress = if (isTitle) 0f else 1f
        }
        chromaticFlash = 0f
        for (r in impactRings) r.active = false
        ringCursor = 0
    }

    fun triggerPunch(zoomImpulse: Float, chromaticAdd: Float = 0f) {
        zoomVelocity += zoomImpulse
        if (chromaticAdd > 0f) {
            chromaticFlash = min(1f, chromaticFlash + chromaticAdd)
        }
    }

    fun spawnImpactRing(
        x: Float,
        y: Float,
        maxRadius: Float,
        color: Int,
        lineWidth: Float = 2f,
        duration: Float = 0.32f,
    ) {
        val ring = impactRings[ringCursor]
        ringCursor = (ringCursor + 1) % impactRings.size
        ring.active = true
        ring.x = x
        ring.y = y
        ring.radius = max(2f, maxRadius * 0.14f)
        ring.maxRadius = maxRadius
        ring.color = color
        ring.lineWidth = lineWidth
        ring.life = duration
        ring.maxLife = duration
    }

    fun step(
        dt: Float,
        isPlaying: Boolean,
        speed: Float,
        baseSpeed: Float,
        maxSpeed: Float,
        altitude: Float,
        isDashing: Boolean,
        isTurbo: Boolean,
        isHydroplane: Boolean,
        isFlowOverdrive: Boolean,
    ) {
        if (!dt.isFinite() || dt <= 0f) return
        val targetLaunch = if (isPlaying) 1f else 0f
        launchProgress = ScientificPhysics.expSmooth(launchProgress, targetLaunch, 4.5f, dt)

        val targetLookAhead = if (isPlaying) {
            val denom = max(1f, maxSpeed - baseSpeed)
            val speedRatio = ((speed - baseSpeed) / denom).coerceIn(0f, 1.4f)
            val boostExtra =
                (if (isDashing) 8f else 0f) +
                    (if (isTurbo) 7f else 0f) +
                    (if (isHydroplane) 5f else 0f) +
                    (if (isFlowOverdrive) 4f else 0f)
            min(MAX_LOOKAHEAD_X, speedRatio * 14f + boostExtra)
        } else {
            0f
        }
        lookAheadX = ScientificPhysics.expSmooth(lookAheadX, targetLookAhead, 4.2f, dt)

        val targetOffsetY = if (isPlaying && altitude > 54f) {
            min(14f, (altitude - 54f) * 0.22f)
        } else {
            0f
        }
        offsetY = ScientificPhysics.expSmooth(offsetY, targetOffsetY, 5.0f, dt)

        val targetZoom = when {
            isPlaying && isFlowOverdrive -> 1.015f
            isPlaying && isDashing -> 0.985f
            else -> 1.0f
        }
        ScientificPhysics.stepAnalyticalOscillator(zoomOsc, zoom, zoomVelocity, targetZoom, ZOOM_STIFFNESS, ZOOM_DAMPING, dt)
        zoom = zoomOsc.x.coerceIn(0.94f, 1.07f)
        zoomVelocity = zoomOsc.v

        chromaticFlash = max(0f, chromaticFlash - dt * 6.5f)

        for (r in impactRings) {
            if (!r.active) continue
            r.life -= dt
            if (r.life <= 0f) {
                r.active = false
                continue
            }
            val progress = 1f - (r.life / r.maxLife).coerceIn(0f, 1f)
            val eased = 1f - (1f - progress).toDouble().pow(3.0).toFloat()
            r.radius = r.maxRadius * (0.14f + 0.86f * eased)
        }
    }
}
