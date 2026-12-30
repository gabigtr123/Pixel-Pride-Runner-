package com.gabigtr123.pixelstride.nativealpha

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * Pixel Stride v7.0 "Horizons Overhaul" — Gameplay-Interactive Weather Engine (Android Parity).
 * Mirrors `src/game/weatherEngine.ts`:
 * - Smooth intensity cross-fades across 6 regimes (Clear, Rain, Storm, Snow, Fog, Heat)
 * - Rain puddles with Hydroplane slide boost
 * - Storm dynamic wind gusts & telegraphed lightning strikes
 * - Snow low-friction ice patches & cushioned drifts
 * - Fog density for glowing beacons/lantern
 * - Heat thermal updraft columns
 */
class WeatherEngine {
    companion object {
        const val TRANSITION_RATE = 0.32f
        const val LIGHTNING_TELEGRAPH = 1.15f
        const val LIGHTNING_STRIKE_DURATION = 0.28f
        const val LIGHTNING_RADIUS = 26f
        const val HYDROPLANE_BOOST = 48f
        const val THERMAL_LIFT = 1180f
        const val THERMAL_MAX_UP_VY = -195f
    }

    var current: WeatherCondition = WeatherCondition.CLEAR
    var target: WeatherCondition = WeatherCondition.CLEAR
    var intensity: Float = 0f
    var physicsEnabled: Boolean = true
    var windVx: Float = 0f
    var targetWindVx: Float = 0f
    var gustTimer: Float = 0f
    var wetness: Float = 0f
    var snowAccumulation: Float = 0f
    var fogDensity: Float = 0f
    var heatShimmer: Float = 0f
    var lightningFlash: Float = 0f
    var lightningCooldown: Float = 4.5f
    var patchCooldown: Float = 2.2f
    var thermalCooldown: Float = 3.0f
    var hydroplaneTimer: Float = 0f
    var liveWindKmh: Float? = null
    var livePrecipMm: Float? = null

    val patches: MutableList<SurfacePatch> = mutableListOf()
    val lightningStrikes: MutableList<LightningStrike> = mutableListOf()
    val thermals: MutableList<ThermalUpdraft> = mutableListOf()
    private var nextId: Int = 1

    fun reset(initial: WeatherCondition = WeatherCondition.CLEAR, enablePhysics: Boolean = true) {
        current = initial
        target = initial
        intensity = if (initial == WeatherCondition.CLEAR) 0f else 0.75f
        physicsEnabled = enablePhysics
        windVx = 0f
        targetWindVx = 0f
        gustTimer = 0f
        wetness = if (initial == WeatherCondition.RAIN || initial == WeatherCondition.STORM) 0.65f else 0f
        snowAccumulation = if (initial == WeatherCondition.SNOW) 0.7f else 0f
        fogDensity = if (initial == WeatherCondition.FOG) 0.7f else 0f
        heatShimmer = if (initial == WeatherCondition.HEAT) 0.7f else 0f
        lightningFlash = 0f
        lightningCooldown = 4.5f
        patchCooldown = 2.2f
        thermalCooldown = 3.0f
        hydroplaneTimer = 0f
        patches.clear()
        lightningStrikes.clear()
        thermals.clear()
    }

    fun resolveSurface(
        playerCenterX: Float,
        onGround: Boolean,
        grinding: Boolean,
        onPlatform: Boolean = false,
    ): SurfaceType {
        if (grinding) return SurfaceType.RAIL
        if (!onGround) return SurfaceType.NORMAL
        if (!physicsEnabled) return SurfaceType.NORMAL
        if (!onPlatform) {
            for (i in 0 until patches.size) {
                val p = patches[i]
                if (playerCenterX >= p.x && playerCenterX <= p.x + p.width) {
                    return when (p.kind) {
                        "ice" -> SurfaceType.ICE
                        "puddle" -> SurfaceType.WET
                        "snowdrift" -> SurfaceType.SNOW
                        else -> SurfaceType.NORMAL
                    }
                }
            }
        }
        if (wetness > 0.35f) return SurfaceType.WET
        if (snowAccumulation > 0.45f) return SurfaceType.SNOW
        return SurfaceType.NORMAL
    }

    fun getWindSpeedMult(worldWindActive: Boolean = false): Float {
        return if (physicsEnabled && !worldWindActive && abs(windVx) > 22f) {
            (1f + windVx * 0.0011f).coerceIn(0.91f, 1.09f)
        } else 1f
    }

    data class StepResult(
        var windSpeedMult: Float = 1f,
        var inThermalUpdraft: Boolean = false,
        var triggeredHydroplane: Boolean = false,
        var lightningHitPlayer: Boolean = false,
        var lightningStrikeX: Float? = null,
    )

    private val stepResultScratch = StepResult()

    fun step(
        dt: Float,
        scrollDx: Float,
        targetRegime: WeatherCondition,
        isPlaying: Boolean,
        runTime: Float,
        worldWidth: Float,
        groundY: Float,
        playerX: Float,
        playerY: Float,
        playerWidth: Float,
        onGround: Boolean,
        onPlatform: Boolean,
        isDucking: Boolean,
        physics: PhysicsEngine,
        rng: () -> Float = { Math.random().toFloat() },
        worldWindActive: Boolean = false,
        worldWindDirection: Int = 0,
    ): StepResult {
        if (targetRegime != target) target = targetRegime
        if (current != target) {
            intensity = max(0f, intensity - TRANSITION_RATE * 1.4f * dt)
            if (intensity <= 0.02f) {
                current = target
                intensity = if (target == WeatherCondition.CLEAR) 0f else 0.04f
            }
        } else {
            val desired = when {
                current == WeatherCondition.CLEAR -> 0f
                livePrecipMm != null && (current == WeatherCondition.RAIN || current == WeatherCondition.STORM || current == WeatherCondition.SNOW) ->
                    (0.55f + (livePrecipMm ?: 0f) * 0.12f).coerceIn(0.45f, 1f)
                else -> 0.9f
            }
            val delta = TRANSITION_RATE * dt
            intensity = when {
                intensity < desired -> min(desired, intensity + delta)
                intensity > desired -> max(desired, intensity - delta)
                else -> intensity
            }
        }

        val targetWet = if (current == WeatherCondition.RAIN || current == WeatherCondition.STORM) intensity else 0f
        val targetSnow = if (current == WeatherCondition.SNOW) intensity else 0f
        val targetFog = if (current == WeatherCondition.FOG) intensity else 0f
        val targetHeat = if (current == WeatherCondition.HEAT) intensity else 0f
        wetness = ScientificPhysics.expSmooth(wetness, targetWet, 0.625f, dt)
        snowAccumulation = ScientificPhysics.expSmooth(snowAccumulation, targetSnow, 0.625f, dt)
        fogDensity = ScientificPhysics.expSmooth(fogDensity, targetFog, 0.625f, dt)
        heatShimmer = ScientificPhysics.expSmooth(heatShimmer, targetHeat, 0.625f, dt)
        lightningFlash = max(0f, lightningFlash - dt * 3.4f)
        hydroplaneTimer = max(0f, hydroplaneTimer - dt)

        val baseWind = when {
            worldWindActive && worldWindDirection != 0 -> worldWindDirection * 78f
            current == WeatherCondition.STORM -> {
                gustTimer -= dt
                if (gustTimer <= 0f) {
                    gustTimer = 3.2f + rng() * 2.6f
                    val dir = if (rng() < 0.55f) -1f else 1f
                    val liveScale = liveWindKmh?.let { (it / 28f).coerceIn(0.6f, 1.6f) } ?: 1f
                    targetWindVx = dir * (48f + rng() * 34f) * liveScale
                }
                targetWindVx * intensity
            }
            current == WeatherCondition.RAIN || current == WeatherCondition.SNOW -> {
                val liveScale = liveWindKmh?.let { (it / 25f).coerceAtMost(1.5f) } ?: 0.6f
                -26f * liveScale * intensity
            }
            else -> 0f
        }
        windVx = ScientificPhysics.expSmooth(windVx, baseWind, 3.2f, dt)

        val windSpeedMult = getWindSpeedMult(worldWindActive)

        if (!isPlaying) {
            stepResultScratch.windSpeedMult = 1f
            stepResultScratch.inThermalUpdraft = false
            stepResultScratch.triggeredHydroplane = false
            stepResultScratch.lightningHitPlayer = false
            stepResultScratch.lightningStrikeX = null
            return stepResultScratch
        }

        // Surface patches (Puddles / Ice / Snowdrifts)
        if (physicsEnabled && (wetness > 0.35f || snowAccumulation > 0.35f)) {
            patchCooldown -= dt
            if (patchCooldown <= 0f) {
                patchCooldown = 2.6f + rng() * 2.4f
                val kind = if (snowAccumulation > wetness) {
                    if (rng() < 0.58f) "ice" else "snowdrift"
                } else "puddle"
                patches.add(SurfacePatch(nextId++, kind, worldWidth + 24f, 44f + rng() * 36f))
            }
        }

        val pxCenter = playerX + playerWidth * 0.5f
        var triggeredHydroplane = false
        for (i in patches.size - 1 downTo 0) {
            val patch = patches[i]
            patch.x -= scrollDx
            patch.splashTimer = max(0f, patch.splashTimer - dt)
            if (patch.x + patch.width < -24f) {
                patches.removeAt(i)
                continue
            }
            if (physicsEnabled && patch.kind == "puddle" && onGround && !onPlatform &&
                pxCenter >= patch.x && pxCenter <= patch.x + patch.width
            ) {
                if (isDucking && patch.splashTimer <= 0f) {
                    patch.splashTimer = 0.55f
                    hydroplaneTimer = 0.65f
                    physics.vxImpulse = max(physics.vxImpulse, HYDROPLANE_BOOST)
                    physics.applySpringImpulse(1.8f, -1.6f, -0.6f)
                    physics.spawnDebris(playerX + 8f, groundY - 2f, 6, 0xFF88E8FF.toInt(), 160f, 0.25f, rng)
                    triggeredHydroplane = true
                }
            }
        }

        // Storm telegraphed lightning
        if (physicsEnabled && current == WeatherCondition.STORM && intensity > 0.45f && runTime > 4f) {
            lightningCooldown -= dt
            if (lightningCooldown <= 0f) {
                lightningCooldown = 5.4f + rng() * 3.8f
                val strikeX = min(worldWidth - 40f, playerX + 150f + rng() * 115f)
                lightningStrikes.add(
                    LightningStrike(nextId++, strikeX, LIGHTNING_TELEGRAPH, LIGHTNING_STRIKE_DURATION, seed = (rng() * 9999f).toInt())
                )
            }
        }

        var lightningHitPlayer = false
        var struckX: Float? = null
        for (i in lightningStrikes.size - 1 downTo 0) {
            val bolt = lightningStrikes[i]
            bolt.x -= scrollDx * 0.42f
            if (!bolt.active) {
                bolt.telegraphTimer -= dt
                if (bolt.telegraphTimer <= 0f) {
                    bolt.active = true
                    lightningFlash = 0.92f
                    if (physicsEnabled && !bolt.resolved) {
                        bolt.resolved = true
                        struckX = bolt.x
                        physics.spawnDebris(bolt.x, groundY - 4f, 8, 0xFFFFF8A8.toInt(), 120f, 0.5f, rng)
                        if (abs(pxCenter - bolt.x) <= LIGHTNING_RADIUS && playerY > groundY - 95f) {
                            lightningHitPlayer = true
                        }
                    }
                }
            } else {
                bolt.strikeTimer -= dt
                if (bolt.strikeTimer <= 0f) lightningStrikes.removeAt(i)
            }
        }

        // Heat thermal updrafts
        if (physicsEnabled && current == WeatherCondition.HEAT && intensity > 0.35f) {
            thermalCooldown -= dt
            if (thermalCooldown <= 0f) {
                thermalCooldown = 3.8f + rng() * 2.8f
                thermals.add(ThermalUpdraft(nextId++, worldWidth + 24f, 34f, 124f, rng() * 6.28f))
            }
        }

        var inThermal = false
        for (i in thermals.size - 1 downTo 0) {
            val t = thermals[i]
            t.x -= scrollDx
            t.phase += dt * 5.2f
            if (t.x + t.width < -24f) {
                thermals.removeAt(i)
                continue
            }
            if (physicsEnabled && !onGround && pxCenter >= t.x && pxCenter <= t.x + t.width &&
                playerY >= groundY - t.height && playerY <= groundY
            ) {
                inThermal = true
            }
        }

        stepResultScratch.windSpeedMult = windSpeedMult
        stepResultScratch.inThermalUpdraft = inThermal
        stepResultScratch.triggeredHydroplane = triggeredHydroplane
        stepResultScratch.lightningHitPlayer = lightningHitPlayer
        stepResultScratch.lightningStrikeX = struckX
        return stepResultScratch
    }
}
