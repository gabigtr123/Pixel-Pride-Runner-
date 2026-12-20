package com.gabigtr123.pixelstride.nativealpha

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class PhysicsAndWeatherV7Test {

    @Test
    fun physicsEngineSpringClothAndDebrisBehaveDeterministically() {
        val physics = PhysicsEngine()
        physics.reset(76f, 200f)
        physics.applySpringImpulse(2.4f, -2.4f, 0.5f)
        repeat(60) {
            physics.stepBodyDynamics(
                playerX = 76f,
                playerY = 224f,
                playerHeight = 24f,
                playerVy = 0f,
                speed = 180f,
                windVx = -24f,
                elapsed = it / 60f,
                onGround = true,
                isDucking = false,
                isDashing = false,
                groundY = 224f,
                dt = 1f / 60f,
            )
        }
        assertTrue("scaleX should settle near 1.0", abs(physics.scaleX - 1f) < 0.08f)
        assertTrue("scaleY should settle near 1.0", abs(physics.scaleY - 1f) < 0.08f)
        assertTrue("Verlet cloth tail should trail behind hero", physics.cloth[4].x < physics.cloth[0].x)

        physics.spawnDebris(100f, 212f, 4, 0xFFFFE05C.toInt(), 160f, 0.5f) { 0.5f }
        assertEquals(4, physics.debris.count { it.active })
        repeat(30) {
            physics.stepDebris(windVx = -10f, groundY = 224f, dt = 1f / 60f)
        }
        assertFalse("Debris must never clip below ground", physics.debris.any { it.active && it.y > 224f })
    }

    @Test
    fun weatherEngineHydroplaneLightningAndHeatUpdraftWork() {
        val physics = PhysicsEngine()
        val weather = WeatherEngine()
        weather.reset(WeatherCondition.RAIN, enablePhysics = true)
        weather.patches.add(SurfacePatch(1, "puddle", 66f, 60f))

        val rainRes = weather.step(
            dt = 1f / 60f,
            scrollDx = 2f,
            targetRegime = WeatherCondition.RAIN,
            isPlaying = true,
            runTime = 5f,
            worldWidth = 480f,
            groundY = 224f,
            playerX = 76f,
            playerY = 224f,
            playerWidth = 16f,
            onGround = true,
            onPlatform = false,
            isDucking = true,
            physics = physics,
            rng = { 0.5f },
        )
        assertTrue("Sliding in puddle should trigger Hydroplane", rainRes.triggeredHydroplane)
        assertTrue("Hydroplane should grant horizontal impulse", physics.vxImpulse > 0f)

        weather.current = WeatherCondition.STORM
        weather.target = WeatherCondition.STORM
        weather.lightningStrikes.add(LightningStrike(2, 84f, 0.01f, 0.25f))
        val stormRes = weather.step(
            dt = 0.02f,
            scrollDx = 0f,
            targetRegime = WeatherCondition.STORM,
            isPlaying = true,
            runTime = 6f,
            worldWidth = 480f,
            groundY = 224f,
            playerX = 76f,
            playerY = 224f,
            playerWidth = 16f,
            onGround = true,
            onPlatform = false,
            isDucking = false,
            physics = physics,
            rng = { 0.5f },
        )
        assertTrue("Lightning strike column should hit player", stormRes.lightningHitPlayer)
        assertTrue("Lightning should flash screen illumination", weather.lightningFlash > 0.5f)

        assertEquals(WeatherCondition.HEAT, WeatherService.mapWmoCode(0, 36))
        assertEquals(WeatherCondition.CLEAR, WeatherService.mapWmoCode(0, 22))
    }
}
