package com.gabigtr123.pixelstride.nativealpha

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sign
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Pixel Stride — Scientific Mathematical Physics Engine (Native Android Kotlin Parity).
 * Mirrors `src/game/scientificPhysics.ts` with zero per-frame heap allocations at 120Hz:
 * - Closed-form analytical damped harmonic oscillator (underdamped / critical / overdamped)
 * - Exact exponential relaxation (expSmooth)
 * - Symplectic Velocity-Verlet 2D fluid integrator (gravity + Archimedes buoyancy + quadratic drag + Magnus lift)
 * - 2D rigid-body oblique ground collision impulse with Coulomb friction cone & spin coupling
 * - Continuous swept vertical landing TOI & live SI telemetry
 */
object ScientificPhysics {
    const val METERS_PER_PIXEL = 0.085f
    const val PIXELS_PER_METER = 1f / METERS_PER_PIXEL
    const val STANDARD_GRAVITY_MS2 = 9.80665f
    const val HERO_MASS_KG = 62.0f
    const val HERO_CD_AREA_M2 = 0.42f
    const val HERO_CHAR_LENGTH_M = 1.72f
    const val STROUHAL_NUMBER = 0.2f

    data class AtmosphereProfile(
        val label: String,
        val airDensityKgM3: Float,
        val dynamicViscosityPaS: Float,
        val temperatureK: Float,
        val buoyancyRatio: Float,
        val dragScale: Float,
    )

    val BIOME_ATMOSPHERES: Array<AtmosphereProfile> = arrayOf(
        AtmosphereProfile("ISA Sea Level", 1.225f, 1.81e-5f, 288.15f, 0.001f, 1.0f),
        AtmosphereProfile("Arid Canyon", 1.135f, 1.91e-5f, 312.0f, 0.001f, 0.93f),
        AtmosphereProfile("Nocturnal Air", 1.265f, 1.76e-5f, 279.0f, 0.001f, 1.03f),
        AtmosphereProfile("3.2km Alpine", 0.89f, 1.69e-5f, 266.0f, 0.001f, 0.73f),
        AtmosphereProfile("Polar Arctic", 1.385f, 1.62e-5f, 253.0f, 0.001f, 1.13f),
        AtmosphereProfile("Volcanic Thermal", 0.915f, 2.24e-5f, 385.0f, 0.12f, 0.75f),
        AtmosphereProfile("Humid Metro", 1.238f, 1.84e-5f, 295.0f, 0.001f, 1.01f),
        AtmosphereProfile("Abyssal Hydro", 2.45f, 1.0e-3f, 281.0f, 0.42f, 2.0f),
        AtmosphereProfile("Skyship Altitude", 0.96f, 1.71e-5f, 270.0f, 0.001f, 0.78f),
        AtmosphereProfile("Thin Exosphere", 0.44f, 1.45e-5f, 220.0f, 0.0f, 0.36f),
    )

    val PLASTIC_ATMOSPHERE = AtmosphereProfile("ABS Playroom", 1.204f, 1.82e-5f, 293.15f, 0.001f, 0.98f)

    fun surfaceCoulombMu(surface: SurfaceType): Float = when (surface) {
        SurfaceType.NORMAL -> 0.85f
        SurfaceType.WET -> 0.38f
        SurfaceType.ICE -> 0.08f
        SurfaceType.SNOW -> 0.46f
        SurfaceType.RAIL -> 0.05f
    }

    fun getBiomeAtmosphere(
        zoneIndex: Int,
        plasticTheme: Boolean = false,
        winterTheme: Boolean = false,
        christmasTheme: Boolean = false,
        neonTheme: Boolean = false,
    ): AtmosphereProfile {
        if (plasticTheme) return PLASTIC_ATMOSPHERE
        if (winterTheme || christmasTheme) return BIOME_ATMOSPHERES[4]
        if (neonTheme) return BIOME_ATMOSPHERES[6]
        val len = BIOME_ATMOSPHERES.size
        val idx = ((zoneIndex % len) + len) % len
        return BIOME_ATMOSPHERES[idx]
    }

    /** Mutable scratch holder to keep oscillator integration 100% zero-allocation at 120Hz. */
    class OscillatorState(var x: Float = 0f, var v: Float = 0f)

    /**
     * Exact closed-form analytical solution of:
     *   x'' + c * x' + k * (x - target) = 0
     * Unconditionally stable for any dt >= 0 across underdamped, critically damped, and overdamped regimes.
     */
    fun stepAnalyticalOscillator(
        out: OscillatorState,
        x: Float,
        v: Float,
        target: Float,
        stiffness: Float,
        damping: Float,
        dt: Float,
    ) {
        if (!dt.isFinite() || dt <= 0f) {
            out.x = x
            out.v = v
            return
        }
        val dtd = dt.toDouble()
        if (stiffness <= 0f) {
            if (damping <= 0f) {
                out.x = x + v * dt
                out.v = v
            } else {
                val e = exp(-damping.toDouble() * dtd)
                out.x = (x + (v / damping.toDouble()) * (1.0 - e)).toFloat()
                out.v = (v * e).toFloat()
            }
            return
        }

        val u0 = (x - target).toDouble()
        val v0 = v.toDouble()
        val omegaN = sqrt(stiffness.toDouble())
        val zeta = max(0.0, damping.toDouble()) / (2.0 * omegaN)

        if (zeta < 1.0 - 1e-5) {
            val omegaD = omegaN * sqrt(1.0 - zeta * zeta)
            val decay = exp(-zeta * omegaN * dtd)
            val cosT = cos(omegaD * dtd)
            val sinT = sin(omegaD * dtd)
            val a = u0
            val b = (v0 + zeta * omegaN * u0) / omegaD
            val u = decay * (a * cosT + b * sinT)
            val du = decay * ((-zeta * omegaN * a + omegaD * b) * cosT + (-zeta * omegaN * b - omegaD * a) * sinT)
            out.x = (target + u).toFloat()
            out.v = du.toFloat()
        } else if (zeta <= 1.0 + 1e-5) {
            val decay = exp(-omegaN * dtd)
            val c2 = v0 + omegaN * u0
            val u = decay * (u0 + c2 * dtd)
            val du = decay * (v0 - omegaN * c2 * dtd)
            out.x = (target + u).toFloat()
            out.v = du.toFloat()
        } else {
            val rootDisc = sqrt(zeta * zeta - 1.0)
            val r1 = -omegaN * (zeta - rootDisc)
            val r2 = -omegaN * (zeta + rootDisc)
            val c1 = (v0 - r2 * u0) / (r1 - r2)
            val c2 = u0 - c1
            val e1 = exp(r1 * dtd)
            val e2 = exp(r2 * dtd)
            out.x = (target + c1 * e1 + c2 * e2).toFloat()
            out.v = (c1 * r1 * e1 + c2 * r2 * e2).toFloat()
        }
    }

    /** Exact analytical frame-rate-independent exponential smoothing. */
    fun expSmooth(current: Float, target: Float, rate: Float, dt: Float): Float {
        if (!dt.isFinite() || dt <= 0f || rate <= 0f) return current
        return target + (current - target) * exp((-rate * dt).toDouble()).toFloat()
    }

    /** Von Karman vortex-shedding Strouhal angular frequency: omega_s = 2*pi * St * |U| / L */
    fun computeStrouhalAngularFreq(relAirSpeedPx: Float, characteristicLenPx: Float): Float {
        val safeLen = max(4f, characteristicLenPx)
        val freqHz = (STROUHAL_NUMBER * abs(relAirSpeedPx)) / safeLen
        return (2.0 * PI * freqHz.coerceIn(1.2f, 9.5f)).toFloat()
    }

    /** Exact terminal-velocity-aware vertical kinematic step (no spurious +0.5*g*dt^2 at terminal vy). */
    class VerticalKinematicsState(var y: Float = 0f, var vy: Float = 0f, var effectiveAccel: Float = 0f)

    fun stepVerticalKinematics(
        out: VerticalKinematicsState,
        y: Float,
        vy: Float,
        gravity: Float,
        maxFallSpeed: Float,
        dt: Float,
    ) {
        if (dt <= 0f) {
            out.y = y
            out.vy = vy
            out.effectiveAccel = 0f
            return
        }
        if (gravity > 0f && vy >= maxFallSpeed) {
            out.y = y + maxFallSpeed * dt
            out.vy = maxFallSpeed
            out.effectiveAccel = 0f
            return
        }
        val nextVyUncapped = vy + gravity * dt
        if (gravity > 0f && nextVyUncapped > maxFallSpeed) {
            val tCap = max(0f, (maxFallSpeed - vy) / gravity)
            val tRem = max(0f, dt - tCap)
            out.y = y + vy * tCap + 0.5f * gravity * tCap * tCap + maxFallSpeed * tRem
            out.vy = maxFallSpeed
            out.effectiveAccel = (maxFallSpeed - vy) / dt
            return
        }
        out.y = y + vy * dt + 0.5f * gravity * dt * dt
        out.vy = nextVyUncapped
        out.effectiveAccel = gravity
    }

    /**
     * 2nd-order Symplectic Velocity-Verlet fluid step in-place on a DebrisParticle:
     * gravity + Archimedes buoyancy + quadratic aerodynamic drag + Magnus spin lift.
     */
    fun stepDebrisVerletFluid(
        d: DebrisParticle,
        gravityPx: Float,
        buoyancyRatio: Float,
        windVx: Float,
        airDensity: Float,
        dragCoeffPerPx: Float,
        magnusScale: Float,
        dt: Float,
    ) {
        if (dt <= 0f) return
        val netGravity = gravityPx * (1f - buoyancyRatio.coerceIn(0f, 0.85f))
        val omega = d.vRot

        val relVx0 = d.vx - windVx
        val relVy0 = d.vy
        val relSpd0 = hypot(relVx0.toDouble(), relVy0.toDouble()).toFloat()
        val dragFactor0 = if (relSpd0 > 1e-5f) -dragCoeffPerPx * relSpd0 else 0f
        val magK = magnusScale * airDensity * omega
        val ax0 = dragFactor0 * relVx0 - magK * relVy0
        val ay0 = netGravity + dragFactor0 * relVy0 + magK * relVx0

        d.x += d.vx * dt + 0.5f * ax0 * dt * dt
        d.y += d.vy * dt + 0.5f * ay0 * dt * dt

        val vxPred = d.vx + ax0 * dt
        val vyPred = d.vy + ay0 * dt
        val relVx1 = vxPred - windVx
        val relVy1 = vyPred
        val relSpd1 = hypot(relVx1.toDouble(), relVy1.toDouble()).toFloat()
        val dragFactor1 = if (relSpd1 > 1e-5f) -dragCoeffPerPx * relSpd1 else 0f
        val ax1 = dragFactor1 * relVx1 - magK * relVy1
        val ay1 = netGravity + dragFactor1 * relVy1 + magK * relVx1

        d.vx += 0.5f * (ax0 + ax1) * dt
        d.vy += 0.5f * (ay0 + ay1) * dt
    }

    /**
     * 2D Rigid-Body Oblique Ground Collision Impulse with Coulomb friction cone & angular momentum coupling.
     * Mutates DebrisParticle in-place (zero allocations).
     */
    fun resolveDebrisGroundImpact(
        d: DebrisParticle,
        muKinetic: Float,
        netGravityPx: Float,
        dt: Float,
    ) {
        val r = max(1f, d.size * 0.5f)
        val invInertiaOverR2 = 1.5f
        val kTangential = 2.5f

        if (d.vy > 30f && d.restitution > 0.05f) {
            val jn = -(1f + d.restitution) * d.vy
            val maxJt = muKinetic * abs(jn)
            val vSlip = d.vx - d.vRot * r
            val jt = (-vSlip / kTangential).coerceIn(-maxJt, maxJt)
            d.vx += jt
            d.vy = -d.vy * d.restitution
            d.vRot -= (invInertiaOverR2 * jt) / r
            return
        }

        val decel = muKinetic * netGravityPx * dt
        d.vx = if (abs(d.vx) <= decel) 0f else d.vx - sign(d.vx) * decel
        d.vy = 0f
        val targetOmega = d.vx / r
        val nextOmega = expSmooth(d.vRot, targetOmega, 8.5f + muKinetic * 6f, dt)
        d.vRot = if (abs(nextOmega) < 0.05f) 0f else nextOmega
    }

    /** Continuous swept vertical Time-of-Impact in [0, 1], or -1f if no crossing. */
    fun sweptVerticalLandingTOI(prevY: Float, nextY: Float, surfaceY: Float, snapMargin: Float = 4f): Float {
        if (nextY < surfaceY) return -1f
        if (prevY > surfaceY + snapMargin) return -1f
        val dy = nextY - prevY
        if (dy <= 1e-5f) return 0f
        return ((surfaceY - prevY) / dy).coerceIn(0f, 1f)
    }

    class PhysicsTelemetry {
        var speedMs: Float = 0f
        var vxMs: Float = 0f
        var vyMs: Float = 0f
        var altitudeM: Float = 0f
        var kineticEnergyJ: Float = 0f
        var potentialEnergyJ: Float = 0f
        var mechanicalEnergyJ: Float = 0f
        var dragForceN: Float = 0f
        var frictionCoeff: Float = 0.85f
        var airDensityKgM3: Float = 1.225f
        var reynoldsNumber: Float = 0f
        var gForce: Float = 1.0f
        var atmosphereLabel: String = "ISA Sea Level"
    }

    fun updateTelemetry(
        out: PhysicsTelemetry,
        vxPx: Float,
        vyPx: Float,
        axPx: Float,
        ayPx: Float,
        windVxPx: Float,
        altitudePx: Float,
        onGround: Boolean,
        surface: SurfaceType,
        zoneIndex: Int,
        plasticTheme: Boolean,
        winterTheme: Boolean,
        christmasTheme: Boolean,
        neonTheme: Boolean,
        gravityPx: Float,
    ) {
        val atmo = getBiomeAtmosphere(zoneIndex, plasticTheme, winterTheme, christmasTheme, neonTheme)
        val vxMs = vxPx * METERS_PER_PIXEL
        val vyMs = vyPx * METERS_PER_PIXEL
        val speedMs = hypot(vxMs.toDouble(), vyMs.toDouble()).toFloat()
        val altitudeM = max(0f, altitudePx * METERS_PER_PIXEL)
        val relAirMs = hypot(((vxPx - windVxPx) * METERS_PER_PIXEL).toDouble(), vyMs.toDouble()).toFloat()
        val dragForceN = 0.5f * atmo.airDensityKgM3 * HERO_CD_AREA_M2 * relAirMs * relAirMs
        val gameGravMs2 = max(1f, gravityPx * METERS_PER_PIXEL)
        val ek = 0.5f * HERO_MASS_KG * speedMs * speedMs
        val ep = HERO_MASS_KG * gameGravMs2 * altitudeM
        val axMs2 = axPx * METERS_PER_PIXEL
        val ayMs2 = ayPx * METERS_PER_PIXEL
        val properAy = max(0f, gameGravMs2 - ayMs2)
        val gForce = hypot(axMs2.toDouble(), properAy.toDouble()).toFloat() / gameGravMs2
        val re = (atmo.airDensityKgM3 * relAirMs * HERO_CHAR_LENGTH_M) / max(1e-7f, atmo.dynamicViscosityPaS)

        out.speedMs = speedMs
        out.vxMs = vxMs
        out.vyMs = vyMs
        out.altitudeM = altitudeM
        out.kineticEnergyJ = ek
        out.potentialEnergyJ = ep
        out.mechanicalEnergyJ = ek + ep
        out.dragForceN = dragForceN
        out.frictionCoeff = surfaceCoulombMu(surface)
        out.airDensityKgM3 = atmo.airDensityKgM3
        out.reynoldsNumber = re
        out.gForce = gForce.coerceIn(0f, 12f)
        out.atmosphereLabel = atmo.label
    }
}
