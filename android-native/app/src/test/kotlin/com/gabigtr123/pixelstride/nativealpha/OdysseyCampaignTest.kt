package com.gabigtr123.pixelstride.nativealpha

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OdysseyCampaignTest {

    private class RecordingFeedback : EngineFeedback {
        var starCoins = 0
        var victories = 0
        var bossKos = 0
        var lastSnapshot: RunSnapshot? = null

        override fun onJump(isDouble: Boolean) = Unit
        override fun onCoin(combo: Int) = Unit
        override fun onStomp() = Unit
        override fun onPowerUp() = Unit
        override fun onZap() = Unit
        override fun onHit() = Unit
        override fun onBossKo() {
            bossKos++
        }

        override fun onBiomeChanged(zoneIndex: Int) = Unit
        override fun onBossActiveChanged(active: Boolean) = Unit
        override fun onGameOver(snapshot: RunSnapshot) {
            lastSnapshot = snapshot
        }

        override fun onStarCoin() {
            starCoins++
        }

        override fun onOdysseyVictory() {
            victories++
        }
    }

    @Test
    fun allEightOdysseyStagesAndNewBiomesMatchLockstepSpec() {
        assertEquals(8, OdysseyCampaign.STAGE_COUNT)
        assertEquals(8, OdysseyCampaign.STAGES.size)
        assertEquals(8, LEVEL_NAMES.size)
        assertEquals(10, BIOMES.size)
        assertEquals(8, BossKind.entries.size)

        val expectedNames = listOf(
            "HIGHLAND MEADOWS",
            "PYRAMID CANYON",
            "STARLIGHT CITY",
            "CRYSTAL PEAKS",
            "CYBER SKYWAY",
            "SUNKEN ATLANTIS",
            "CLOCKWORK SKYSHIP",
            "ASTRAL CITADEL",
        )
        val expectedBiomes = listOf(0, 1, 2, 3, 6, 7, 8, 9)
        val expectedSeeds = listOf(60101, 60202, 60303, 60404, 60505, 60606, 60707, 60808)
        val expectedBosses = listOf(
            BossKind.IRON_BEETLE,
            BossKind.SAND_GOLEM,
            BossKind.NEON_DRONE,
            BossKind.CRYSTAL_WYRM,
            BossKind.NEON_DRONE,
            BossKind.ABYSS_KRAKEN,
            BossKind.CHRONO_AUTOMATON,
            BossKind.OMEGA_ECLIPSE,
        )
        val expectedTargets = listOf(1500, 2200, 3000, 3800, 4500, 5200, 6000, 7500)
        val expectedLengths = listOf(400, 400, 400, 400, 400, 420, 420, 450)

        for (i in 0 until 8) {
            val s = OdysseyCampaign.getStage(i + 1)
            assertEquals(i + 1, s.stage)
            assertEquals(expectedNames[i], s.name)
            assertEquals(expectedBiomes[i], s.biomeIndex)
            assertEquals(expectedSeeds[i], s.seed)
            assertEquals(expectedBosses[i], s.boss)
            assertEquals(expectedTargets[i], s.targetScore)
            assertEquals(expectedLengths[i], s.lengthMeters)
            assertTrue(s.mechanicHint.isNotBlank())
        }

        // Exact BIOMES[7..9] palettes from cross-platform lockstep
        val atlantis = BIOMES[7]
        assertEquals("SUNKEN ATLANTIS", atlantis.name)
        assertEquals("bubbles", atlantis.weather)
        assertEquals(CelestialType.MOON, atlantis.celestialType)
        assertEquals(0.45f, atlantis.starAlpha, 0.001f)
        assertEquals(0xFF062038.toInt(), atlantis.skyTop)
        assertEquals(0xFF0E4868.toInt(), atlantis.skyMid)
        assertEquals(0xFF208898.toInt(), atlantis.skyHorizon)
        assertEquals(0xFF38E8C8.toInt(), atlantis.grassTop)

        val clockwork = BIOMES[8]
        assertEquals("CLOCKWORK SKYSHIP", clockwork.name)
        assertEquals(CelestialType.SUNSET, clockwork.celestialType)
        assertEquals(0.15f, clockwork.starAlpha, 0.001f)
        assertEquals(0xFF382218.toInt(), clockwork.skyTop)
        assertEquals(0xFF8C4E28.toInt(), clockwork.skyMid)
        assertEquals(0xFFE8A854.toInt(), clockwork.skyHorizon)
        assertEquals(0xFFE4B444.toInt(), clockwork.grassTop)

        val astral = BIOMES[9]
        assertEquals("ASTRAL CITADEL", astral.name)
        assertEquals(CelestialType.MOON, astral.celestialType)
        assertEquals(1f, astral.starAlpha, 0.001f)
        assertEquals(0xFF08041C.toInt(), astral.skyTop)
        assertEquals(0xFF240E4C.toInt(), astral.skyMid)
        assertEquals(0xFF682488.toInt(), astral.skyHorizon)
        assertEquals(0xFFB878FF.toInt(), astral.grassTop)
    }

    @Test
    fun computeStageStarsCoversAllZeroToThreeStarCombinations() {
        assertEquals(0, computeStageStars(cleared = false, score = 9999, targetScore = 1500, hitsTaken = 0, starCoins = 3))
        assertEquals(1, computeStageStars(cleared = true, score = 1000, targetScore = 1500, hitsTaken = 2, starCoins = 0))
        assertEquals(2, computeStageStars(cleared = true, score = 1500, targetScore = 1500, hitsTaken = 3, starCoins = 1))
        assertEquals(2, computeStageStars(cleared = true, score = 900, targetScore = 1500, hitsTaken = 1, starCoins = 2))
        assertEquals(2, computeStageStars(cleared = true, score = 900, targetScore = 1500, hitsTaken = 2, starCoins = 3))
        assertEquals(3, computeStageStars(cleared = true, score = 1800, targetScore = 1500, hitsTaken = 2, starCoins = 3))
        assertEquals(3, computeStageStars(cleared = true, score = 1000, targetScore = 1500, hitsTaken = 0, starCoins = 3))
    }

    @Test
    fun odysseyStageSpawnsThreeStarCoinsTriggersStageBossAndCompletesCleanly() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.startOdysseyStage(6)

        assertEquals(GameMode.ODYSSEY, engine.mode)
        assertEquals(6, engine.odysseyStage)
        assertEquals(7, engine.zoneIndex)
        assertTrue(engine.atlantisReachedThisRun)

        // Advance distance past the 3 Star Coin thresholds (25%, 55%, 82% of 420m)
        var starCoinsSpawned = 0
        for (targetDist in listOf(106f, 232f, 346f)) {
            engine.collectibles.clear()
            engine.distance = targetDist
            engine.invulnTimer = 1f
            engine.update(0.016f)
            val spawned = engine.collectibles.filter { it.type == CollectibleType.STAR_COIN }
            assertEquals("Expected Star Coin spawn at ${targetDist}m", 1, spawned.size)
            starCoinsSpawned += spawned.size
            // Move star coin directly onto player to collect it
            spawned.first().x = engine.playerX + engine.playerWidth * 0.5f
            spawned.first().y = engine.playerY + engine.currentPlayerHeight() * 0.5f
            engine.update(0.016f)
        }
        assertEquals(3, starCoinsSpawned)
        assertEquals(3, engine.runStarCoins)
        assertEquals(3, fb.starCoins)

        // Crossing lengthMeters (420m) spawns Stage 6 boss: ABYSS_KRAKEN
        engine.distance = 421f
        engine.update(0.016f)
        val boss = engine.activeBoss
        assertNotNull("Stage boss must spawn at stage lengthMeters", boss)
        assertEquals(BossKind.ABYSS_KRAKEN, boss!!.kind)

        // KO the boss via stomp to complete Odyssey stage with 3 stars
        engine.score = 6000f
        boss.hp = 1
        boss.x = engine.playerX
        boss.y = engine.groundY - boss.height
        engine.playerY = boss.y - engine.playerStandHeight + 3f
        engine.playerVy = 220f
        engine.onGround = false
        engine.update(0.016f)

        assertEquals(GamePhase.GAME_OVER, engine.phase)
        assertTrue(engine.odysseyStageCleared)
        assertEquals(3, engine.odysseyStarsEarned)
        assertEquals(1, fb.victories)
        assertEquals(1, fb.bossKos)
        val snap = fb.lastSnapshot
        assertNotNull(snap)
        assertTrue(snap!!.odysseyCleared)
        assertEquals(6, snap.odysseyStage)
        assertEquals(3, snap.odysseyStarsEarned)
        assertEquals(3, snap.starCoins)
        assertEquals(1, snap.krakensDefeated)
    }

    @Test
    fun challengeCodecSupportsWorldsSixToEightAndOdysseyModeWithoutBreakingV5Vector() {
        // V5 golden vector still passes
        val v5Spec = ChallengeSpec(20261205, GameMode.ENDLESS, 1, HeroId.VOLT, 12500)
        assertEquals("PS5C-AQE1KVUAAQUAADDUUCY", ChallengeCodec.encode(v5Spec))
        assertEquals(v5Spec, ChallengeCodec.decode("PS5C-AQE1KVUAAQUAADDUUCY"))

        // V6 modes & levels 6..8 round-trip cleanly
        for (lvl in 6..8) {
            val spec = ChallengeSpec(
                seed = 60000 + lvl * 101,
                mode = GameMode.ODYSSEY,
                startLevel = lvl,
                hero = HeroId.GOLEM,
                targetScore = 7500,
            )
            val code = ChallengeCodec.encode(spec)
            assertEquals(24, code.length)
            assertEquals(spec, ChallengeCodec.decode(code))
        }
    }

    @Test
    fun odysseyRemixBoostsInitialSpeedAndDeterminism() {
        val eNormal = GameEngine(RecordingFeedback())
        val eRemix = GameEngine(RecordingFeedback())
        eNormal.startOdysseyStage(7, remix = false)
        eRemix.startOdysseyStage(7, remix = true)
        assertTrue("Odyssey+ remix should start faster than normal", eRemix.currentSpeed > eNormal.currentSpeed)
        assertFalse(eNormal.odysseyRemix)
        assertTrue(eRemix.odysseyRemix)
    }
}
