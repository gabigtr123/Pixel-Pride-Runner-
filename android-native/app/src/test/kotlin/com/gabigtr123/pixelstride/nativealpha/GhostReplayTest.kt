package com.gabigtr123.pixelstride.nativealpha

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class GhostReplayTest {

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
    fun goldenVectorMatchesCrossPlatformWireFormatByteForByte() {
        val ghost = GhostData(
            seed = 60101,
            mode = GameMode.ODYSSEY,
            stageOrLevel = 1,
            hero = HeroId.STRIDE,
            finalDistance = 42,
            frames = listOf(
                GhostKeyframe(deltaDistStep = 20, heightStep = 0, ducking = false, special = false),
                GhostKeyframe(deltaDistStep = 22, heightStep = 12, ducking = false, special = true),
                GhostKeyframe(deltaDistStep = 18, heightStep = 0, ducking = true, special = false),
            ),
        )
        val encoded = GhostReplayCodec.encode(ghost)
        assertEquals("PS6G-AQAA6sUEAQAAAwAqFAAWjBJAIRE", encoded)
        assertFalse("Base64URL output must have no '=' padding", encoded.contains('='))

        val decoded = GhostReplayCodec.decode(encoded)
        assertEquals(ghost, decoded)
    }

    @Test
    fun roundTripsAllModesHeroesStagesEmptyAndMaxFrames() {
        // Empty frame ghost
        val empty = GhostData(12345, GameMode.DAILY, 1, HeroId.LILY, 0, emptyList())
        assertEquals(empty, GhostReplayCodec.decode(GhostReplayCodec.encode(empty)))

        // All modes & heroes & stages 1..8
        for (mode in GameMode.entries) {
            for (hero in HeroId.entries) {
                val stage = ((mode.ordinal + hero.ordinal) % 8) + 1
                val frames = listOf(
                    GhostKeyframe(deltaDistStep = 0, heightStep = 0, ducking = false, special = false),
                    GhostKeyframe(deltaDistStep = 255, heightStep = 63, ducking = true, special = true),
                    GhostKeyframe(deltaDistStep = 15, heightStep = 31, ducking = false, special = true),
                )
                val data = GhostData(
                    seed = 0x12345678 xor (mode.ordinal shl 8) xor hero.ordinal,
                    mode = mode,
                    stageOrLevel = stage,
                    hero = hero,
                    finalDistance = 1234 + stage * 10,
                    frames = frames,
                )
                val code = GhostReplayCodec.encode(data)
                assertTrue(code.startsWith(GhostReplayCodec.PREFIX))
                assertEquals(data, GhostReplayCodec.decode(code))
            }
        }

        // Max 600 frames (and clamping > 600)
        val maxFrames = List(605) { i ->
            GhostKeyframe(deltaDistStep = i % 50, heightStep = i % 64, ducking = i % 3 == 0, special = i % 5 == 0)
        }
        val oversized = GhostData(999, GameMode.ODYSSEY, 8, HeroId.ASTRO, 9999, maxFrames)
        val decodedMax = GhostReplayCodec.decode(GhostReplayCodec.encode(oversized))
        assertNotNull(decodedMax)
        assertEquals(GhostReplayCodec.MAX_FRAMES, decodedMax!!.frames.size)
        assertEquals(maxFrames.take(GhostReplayCodec.MAX_FRAMES), decodedMax.frames)
    }

    @Test
    fun rejectsMalformedOrCorruptedGhostCodes() {
        val valid = "PS6G-AQAA6sUEAQAAAwAqFAAWjBJAIRE"
        assertNotNull(GhostReplayCodec.decode(valid))

        // Corrupted checksum
        val flipped = valid.dropLast(1) + (if (valid.last() == 'A') 'B' else 'A')
        assertNull(GhostReplayCodec.decode(flipped))

        // Bad prefix, empty, truncated, invalid base64
        assertNull(GhostReplayCodec.decode("PS5G-" + valid.substring(5)))
        assertNull(GhostReplayCodec.decode(""))
        assertNull(GhostReplayCodec.decode("PS6G-"))
        assertNull(GhostReplayCodec.decode(valid.dropLast(3)))
        assertNull(GhostReplayCodec.decode("PS6G-@@@@"))
    }

    @Test
    fun ghostPlaybackInterpolatesDistanceHeightAndFlagsSmoothly() {
        val ghost = GhostData(
            seed = 60101,
            mode = GameMode.ODYSSEY,
            stageOrLevel = 1,
            hero = HeroId.STRIDE,
            finalDistance = 42,
            frames = listOf(
                GhostKeyframe(deltaDistStep = 20, heightStep = 0, ducking = false, special = false),
                GhostKeyframe(deltaDistStep = 22, heightStep = 12, ducking = false, special = true),
                GhostKeyframe(deltaDistStep = 18, heightStep = 0, ducking = true, special = false),
            ),
        )
        val pb = GhostPlaybackState(ghost)

        // t = 0.0 -> frame 0 start
        val s0 = pb.sampleAt(0f)
        assertEquals(0f, s0.distanceMeters, 0.001f)
        assertEquals(0f, s0.heightAboveGroundPx, 0.001f)
        assertFalse(s0.ducking)
        assertFalse(s0.special)
        assertFalse(s0.finished)

        // t = 0.1 -> halfway through frame 0 (delta=20*0.2=4m -> 2m; height 0 -> 48px -> 24px)
        val sMid = pb.sampleAt(0.10f)
        assertEquals(2.0f, sMid.distanceMeters, 0.01f)
        assertEquals(24.0f, sMid.heightAboveGroundPx, 0.01f)
        assertFalse(sMid.finished)

        // t = 0.2 -> frame 1 start (dist=4.0m, height=48px, special=true)
        val s1 = pb.advanceTo(0.20f)
        assertEquals(4.0f, s1.distanceMeters, 0.01f)
        assertEquals(48.0f, s1.heightAboveGroundPx, 0.01f)
        assertTrue(s1.special)
        assertEquals(4.0f, pb.distanceMeters, 0.01f)

        // t = 1.0 -> past all 3 frames (finished, distance >= finalDistance)
        val sEnd = pb.advanceTo(1.0f)
        assertTrue(sEnd.finished)
        assertEquals(42f, sEnd.distanceMeters, 0.01f)
        assertTrue(sEnd.ducking)
    }

    @Test
    fun engineRecords5HzGhostAndRacesLiveGhostWithSplitMetersAndVictory() {
        val recorder = GameEngine(NoOpFeedback())
        recorder.startOdysseyStage(1)
        // Run for 1.05s -> should record 5 keyframes at 5Hz (0.20s interval)
        repeat(63) {
            recorder.invulnTimer = 1f
            recorder.update(1f / 60f)
        }
        val recorded = recorder.buildRecordedGhost()
        assertEquals(GameMode.ODYSSEY, recorded.mode)
        assertEquals(1, recorded.stageOrLevel)
        assertEquals(60101, recorded.seed)
        assertEquals(5, recorded.frames.size)
        assertTrue(recorded.finalDistance > 0)

        // Encode & decode round-trip from recorded ghost
        val code = GhostReplayCodec.encode(recorded)
        val decoded = GhostReplayCodec.decode(code)
        assertEquals(recorded, decoded)

        // Race against the recorded ghost in a faster Odyssey+ remix run
        val racer = GameEngine(NoOpFeedback())
        racer.startOdysseyStage(1, loadout = RunLoadout(ghost = decoded), remix = true)
        racer.invulnTimer = 2f
        repeat(20) {
            racer.update(1f / 60f)
        }
        assertTrue("Ghost should be visible near player during early race", racer.ghostVisible)
        assertTrue("Faster remix racer should open a positive split over normal ghost", racer.ghostSplitMeters > 0f)

        // Continue past ghost's duration (1.0s) so ghost finishes behind racer
        repeat(60) {
            racer.invulnTimer = 1f
            racer.update(1f / 60f)
        }
        assertTrue("Finishing ahead of ghost must set ghostBeaten=true", racer.ghostBeaten)
    }
}
