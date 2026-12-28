package com.gabigtr123.pixelstride.nativealpha

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class PhysicsAndBossParityTest {

    private class NoopFeedback : EngineFeedback {
        override fun onJump(isDouble: Boolean) = Unit
        override fun onCoin(combo: Int) = Unit
        override fun onStomp() = Unit
        override fun onPowerUp() = Unit
        override fun onZap() = Unit
        override fun onHit() = Unit
        override fun onBossKo() = Unit
        override fun onBiomeChanged(zoneIndex: Int) = Unit
        override fun onBossActiveChanged(active: Boolean) = Unit
        override fun onGameOver(snapshot: RunSnapshot) = Unit
    }

    @Test
    fun oneWayPlatformDropThroughIsGentleDoesNotArmSlamAndPreventsImmediateRecatch() {
        val engine = GameEngine(NoopFeedback())
        engine.startNewRun()
        val platY = engine.groundY - 64f
        val plat = PlatformEntity(
            id = 42,
            x = engine.playerX - 16f,
            y = platY,
            width = 96f,
            kind = PlatformKind.SOLID,
        )
        engine.platforms.clear()
        engine.platforms.add(plat)
        engine.playerY = platY - engine.playerStandHeight
        engine.playerVy = 0f
        engine.onGround = true
        engine.onPlatform = true

        engine.setDuck(true)
        assertFalse("Drop-through must leave platform", engine.onPlatform)
        assertFalse("Drop-through must NOT arm Ground Slam", engine.slamArmed)
        assertTrue("Drop-through must start dropThroughTimer", engine.dropThroughTimer >= GameEngine.DROP_THROUGH_DURATION - 0.001f)
        assertTrue("Drop-through velocity must stay gentle (< 120 px/s), got ${engine.playerVy}", engine.playerVy < 120f)

        // Immediately release Duck: dropThroughTimer must prevent re-catching the same platform
        engine.setDuck(false)
        engine.update(0.016f)
        assertFalse("Releasing Duck right after drop-through must not re-catch platform", engine.onPlatform)
    }

    @Test
    fun airDashIsInstantAdditiveBurstWithoutIceSpeedLingering() {
        val engine = GameEngine(NoopFeedback())
        engine.startNewRun()
        engine.weatherEngine.reset(WeatherCondition.SNOW, enablePhysics = true)
        engine.weatherEngine.patches.add(SurfacePatch(1, "ice", engine.playerX - 20f, 300f))
        engine.update(0.016f)
        val speedBeforeDash = engine.currentSpeed

        assertTrue(engine.tryAirDash())
        engine.update(0.016f)
        assertTrue(
            "Air Dash must deliver immediate additive burst (>= +180 px/s), before=$speedBeforeDash now=${engine.currentSpeed}",
            engine.currentSpeed >= speedBeforeDash + 180f,
        )

        // Advance past 0.16s dash duration while on ICE
        repeat(12) { engine.update(0.016f) }
        assertEquals(0f, engine.dashTimer, 0.001f)
        assertTrue(
            "Speed must return cleanly near base speed after Air Dash ends on ice (got ${engine.currentSpeed}, base ~$speedBeforeDash)",
            engine.currentSpeed < speedBeforeDash + 45f,
        )
    }

    @Test
    fun aerialBossHoversOscillatesGetsRemixBonusHpAndOmegaPhaseThreeTriggersHeadwind() {
        val engine = GameEngine(NoopFeedback())
        engine.startOdysseyStage(3, remix = true) // Stage 3 boss: NEON_DRONE
        engine.distance = OdysseyCampaign.getStage(3).lengthMeters + 2f
        engine.invulnTimer = 10f
        engine.update(0.016f)

        val drone = engine.activeBoss
        assertNotNull("Stage 3 boss must spawn at lengthMeters", drone)
        assertEquals(BossKind.NEON_DRONE, drone!!.kind)
        assertEquals(
            "Odyssey+ Remix boss must receive +1 bonus HP",
            BossKind.NEON_DRONE.maxHp + 1,
            drone.maxHp,
        )
        assertEquals(drone.maxHp, drone.hp)
        assertTrue("NEON_DRONE must hover well above ground", drone.y < engine.groundY - 40f)

        var minY = drone.y
        var maxY = drone.y
        repeat(60) {
            drone.stateTimer = 10f
            drone.projTimer = 10f
            engine.invulnTimer = 5f
            engine.update(0.016f)
            if (drone.y < minY) minY = drone.y
            if (drone.y > maxY) maxY = drone.y
        }
        assertTrue("Aerial boss must oscillate vertically (span=${maxY - minY})", maxY - minY > 8f)

        // Omega Eclipse Phase 3 transition triggers headwind telegraph
        val omegaEngine = GameEngine(NoopFeedback())
        omegaEngine.startOdysseyStage(8, remix = false)
        omegaEngine.distance = OdysseyCampaign.getStage(8).lengthMeters + 2f
        omegaEngine.invulnTimer = 10f
        omegaEngine.update(0.016f)
        val omega = omegaEngine.activeBoss!!
        assertEquals(BossKind.OMEGA_ECLIPSE, omega.kind)
        omega.hp = 2
        omegaEngine.update(0.016f)
        assertEquals(3, omegaEngine.omegaPhase)
        assertEquals("Omega Phase 3 must set headwind direction (-1)", -1, omegaEngine.windDirection)
        assertTrue("Omega Phase 3 must start wind telegraph", omegaEngine.windTelegraphTimer > 0f)
    }

    @Test
    fun secondWindClearsNearbyHazardsAndProjectilesAndTurboEndGrantsGraceInvuln() {
        val engine = GameEngine(NoopFeedback())
        engine.startNewRun(RunLoadout(secondWindReady = true))
        engine.hp = 1
        engine.invulnTimer = 0f
        engine.hazards.clear()
        engine.hazards.add(HazardEntity(engine.playerX + 4f, engine.groundY - 16f, 18f, 16f, HazardType.SPIKE))
        engine.hazards.add(HazardEntity(engine.playerX + 80f, engine.groundY - 16f, 18f, 16f, HazardType.SPIKE))
        engine.bossProjectiles.add(BossProjectile(engine.playerX + 60f, engine.groundY - 18f, -90f))

        engine.update(0.016f)
        assertFalse("Second Wind must be consumed", engine.secondWindReady)
        assertEquals(1, engine.hp)
        assertTrue("Second Wind must grant >= 2.1s invulnerability", engine.invulnTimer >= 2.1f)
        assertTrue("Second Wind must clear nearby hazards", engine.hazards.none { it.x in (engine.playerX - 20f)..(engine.playerX + 150f) })
        assertTrue("Second Wind must clear boss projectiles", engine.bossProjectiles.isEmpty())

        // Turbo Dash expiry grants 0.75s grace invulnerability
        val turboEngine = GameEngine(NoopFeedback())
        turboEngine.startNewRun()
        turboEngine.invulnTimer = 0f
        turboEngine.turboTimer = 0.01f
        turboEngine.update(0.016f)
        assertEquals(0f, turboEngine.turboTimer, 0.001f)
        assertTrue("Turbo Dash expiry must grant grace invulnerability (>= 0.70s)", turboEngine.invulnTimer >= 0.70f)
    }

    @Test
    fun physicsSubstepsPreserveSub120HzRemainderAndSeededWeatherIsDeterministic() {
        val phys = PhysicsEngine()
        phys.accumulator = 0.002f
        val frameDt = 1f / 240f
        val steps = phys.consumeSubsteps(frameDt)
        assertEquals(1, steps.size)
        assertEquals(0.002f + frameDt, steps[0], 1e-6f)
        assertEquals(0f, phys.accumulator, 1e-6f)

        val e1 = GameEngine(NoopFeedback())
        val e2 = GameEngine(NoopFeedback())
        e1.weatherSource = WeatherSource.MANUAL
        e1.manualWeather = WeatherCondition.STORM
        e2.weatherSource = WeatherSource.MANUAL
        e2.manualWeather = WeatherCondition.STORM
        e1.startOdysseyStage(4, remix = false)
        e2.startOdysseyStage(4, remix = false)
        repeat(120) {
            e1.invulnTimer = 5f
            e2.invulnTimer = 5f
            e1.update(0.05f)
            e2.update(0.05f)
        }
        assertEquals("Seeded STORM windVx must be deterministic", e1.weatherEngine.windVx, e2.weatherEngine.windVx, 1e-4f)
        assertEquals("Seeded STORM patch count must match", e1.weatherEngine.patches.size, e2.weatherEngine.patches.size)
        assertTrue(
            "Seeded STORM lightning timing must stay synchronized",
            abs(e1.weatherEngine.lightningFlash - e2.weatherEngine.lightningFlash) < 1e-4f,
        )
    }
}
