package com.gabigtr123.pixelstride.nativealpha

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ChallengeCodecTest {

    private class NoOpFeedback : EngineFeedback {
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
    fun goldenVectorMatchesCrossPlatformWireFormat() {
        val spec = ChallengeSpec(
            seed = 20261205,
            mode = GameMode.ENDLESS,
            startLevel = 1,
            hero = HeroId.VOLT,
            targetScore = 12500,
        )
        val encoded = ChallengeCodec.encode(spec)
        assertEquals("PS5C- + 19 Base64URL chars = 24 chars", 24, encoded.length)
        assertTrue(encoded.startsWith("PS5C-"))
        assertFalse("Base64URL output must have no '=' padding", encoded.contains('='))
        assertEquals("PS5C-AQE1KVUAAQUAADDUUCY", encoded)

        val decoded = ChallengeCodec.decode(encoded)
        assertEquals(spec, decoded)
    }

    @Test
    fun roundTripsAllModesLevelsHeroesAndBoundarySeeds() {
        val seeds = listOf(0, 1, 20261205, Int.MAX_VALUE, -1, 0x7FABCDEF)
        for (mode in GameMode.entries) {
            for (hero in HeroId.entries) {
                val level = ((mode.ordinal + hero.ordinal) % 5) + 1
                val seed = seeds[(mode.ordinal + hero.ordinal) % seeds.size]
                val target = (mode.ordinal + 1) * 2500 + hero.ordinal * 333
                val spec = ChallengeSpec(seed = seed, mode = mode, startLevel = level, hero = hero, targetScore = target)
                val code = ChallengeCodec.encode(spec)
                assertEquals(24, code.length)
                assertEquals(spec, ChallengeCodec.decode(code))
            }
        }
    }

    @Test
    fun rejectsMalformedOrCorruptedCodesCleanly() {
        val valid = ChallengeCodec.encode(
            ChallengeSpec(seed = 123456, mode = GameMode.HARDCORE, startLevel = 3, hero = HeroId.GOLEM, targetScore = 9999),
        )
        assertNotNull(ChallengeCodec.decode(valid))

        // Flip last character -> checksum mismatch
        val flippedLast = valid.dropLast(1) + (if (valid.last() == 'A') 'B' else 'A')
        assertNull("Checksum mismatch must be rejected", ChallengeCodec.decode(flippedLast))

        // Wrong prefix, wrong length, invalid chars, padding
        assertNull(ChallengeCodec.decode("PS4C-" + valid.substring(5)))
        assertNull(ChallengeCodec.decode(valid + "A"))
        assertNull(ChallengeCodec.decode(valid.dropLast(1)))
        assertNull(ChallengeCodec.decode("PS5C-@@@@@@@@@@@@@@@@@@@"))
        assertNull(ChallengeCodec.decode(""))
        assertNull(ChallengeCodec.decode("   "))
    }

    @Test
    fun startChallengeRunIsDeterministicAndTracksTargetCompletion() {
        val spec = ChallengeSpec(
            seed = 20261205,
            mode = GameMode.ENDLESS,
            startLevel = 3,
            hero = HeroId.VOLT,
            targetScore = 250,
        )
        val e1 = GameEngine(NoOpFeedback())
        val e2 = GameEngine(NoOpFeedback())
        e1.startChallengeRun(spec)
        e2.startChallengeRun(spec)

        assertEquals(HeroId.VOLT, e1.hero)
        assertEquals(GameMode.ENDLESS, e1.mode)
        assertEquals(3, e1.level)
        assertEquals(spec, e1.activeChallenge)
        assertFalse(e1.challengeBeaten)

        repeat(240) {
            e1.invulnTimer = 1f
            e2.invulnTimer = 1f
            e1.update(1f / 60f)
            e2.update(1f / 60f)
        }
        assertEquals("Same challenge seed must spawn identical hazards", e1.hazards.map { it.type }, e2.hazards.map { it.type })
        assertEquals("Same challenge seed must spawn identical collectibles", e1.collectibles.map { it.type }, e2.collectibles.map { it.type })

        // Crossing targetScore marks challengeBeaten
        e1.score = 260f
        e1.update(0.016f)
        assertTrue("Crossing targetScore must mark challengeBeaten=true", e1.challengeBeaten)
    }
}
