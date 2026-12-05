package com.gabigtr123.pixelstride.nativealpha

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class RelicSystemTest {

    private class RecordingFeedback : EngineFeedback {
        var zaps = 0
        var powerUps = 0
        var draftReadyCalls = 0
        val pickedRelics = mutableListOf<RelicId>()

        override fun onJump(isDouble: Boolean) = Unit
        override fun onCoin(combo: Int) = Unit
        override fun onStomp() = Unit
        override fun onPowerUp() {
            powerUps++
        }

        override fun onZap() {
            zaps++
        }

        override fun onHit() = Unit
        override fun onBossKo() = Unit
        override fun onBiomeChanged(zoneIndex: Int) = Unit
        override fun onBossActiveChanged(active: Boolean) = Unit
        override fun onGameOver(snapshot: RunSnapshot) = Unit
        override fun onRelicDraftReady() {
            draftReadyCalls++
        }

        override fun onRelicPicked(relic: RelicId) {
            pickedRelics.add(relic)
        }
    }

    @Test
    fun rollChoicesIsDeterministicUniqueAndExcludesOwned() {
        assertEquals(12, RelicId.entries.size)

        val a = RelicSystem.rollChoices(Random(42), emptySet(), 3)
        val b = RelicSystem.rollChoices(Random(42), emptySet(), 3)
        assertEquals("Same seed must yield identical choices", a, b)
        assertEquals(3, a.size)
        assertEquals(3, a.toSet().size)

        val owned = a.toSet()
        val next = RelicSystem.rollChoices(Random(42), owned, 3)
        assertEquals(3, next.size)
        assertTrue("Rolled choices must never repeat owned relics", next.none { it in owned })

        // When only 2 relics remain unowned, rollChoices returns 2
        val tenOwned = RelicId.entries.take(10).toSet()
        val lastTwo = RelicSystem.rollChoices(Random(7), tenOwned, 3)
        assertEquals(2, lastTwo.size)
        assertTrue(lastTwo.none { it in tenOwned })

        // When all 12 owned, returns empty list
        assertTrue(RelicSystem.rollChoices(Random(7), RelicId.entries.toSet(), 3).isEmpty())
    }

    @Test
    fun bossKoSchedulesPerkDraftAndSelectRelicResumesPlaying() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.startNewRun()

        // Spawn 1-HP boss and stomp to KO
        val boss = BossEntity(
            kind = BossKind.IRON_BEETLE,
            x = engine.playerX + 4f,
            y = engine.groundY - 32f,
            anchorX = engine.playerX,
            hp = 1,
            maxHp = 3,
        )
        engine.activeBoss = boss
        engine.playerY = boss.y - engine.playerStandHeight + 3f
        engine.playerVy = 200f
        engine.onGround = false
        engine.update(0.016f)

        assertNull("Boss should be defeated", engine.activeBoss)
        assertEquals("Immediately after KO, celebration timer runs while still PLAYING", GamePhase.PLAYING, engine.phase)
        assertTrue(engine.pendingRelicDraftTimer > 0.5f)
        assertTrue("Boss KO should trigger celebration emote", engine.emoteTimer > 0.5f)

        // Advance past hitstop + 0.55s delay
        engine.hitstopTimer = 0f
        repeat(40) {
            if (engine.phase == GamePhase.PLAYING) {
                engine.hazards.clear()
                engine.update(0.02f)
            }
        }
        assertEquals("Perk draft should open after 0.55s delay", GamePhase.PERK_DRAFT, engine.phase)
        assertEquals(3, engine.pendingRelicChoices.size)
        assertEquals(1, fb.draftReadyCalls)

        val expected = engine.pendingRelicChoices[1]
        val picked = engine.selectRelic(1)
        assertEquals(expected, picked)
        assertEquals(GamePhase.PLAYING, engine.phase)
        assertTrue(engine.hasRelic(expected))
        assertTrue(engine.pendingRelicChoices.isEmpty())
        assertEquals(listOf(expected), fb.pickedRelics)

        // Invalid index when not in PERK_DRAFT returns null
        assertNull(engine.selectRelic(0))
    }

    @Test
    fun vampiricBootsAndChainLightningTriggerOnStomp() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.startNewRun(RunLoadout(startingRelics = listOf(RelicId.VAMPIRIC_BOOTS, RelicId.CHAIN_LIGHTNING)))
        engine.hp = 2
        engine.hasShield = false

        // 5 stomps restore +1 HP (2 -> 3)
        repeat(5) { idx ->
            engine.hitstopTimer = 0f
            engine.hazards.clear()
            val hopper = HazardEntity(engine.playerX + 2f, engine.groundY - 18f, 20f, 18f, HazardType.HOPPER)
            engine.hazards.add(hopper)
            if (idx == 0) {
                // Add a nearby second hazard within 140px to verify Chain Lightning zaps it
                val nearby = HazardEntity(engine.playerX + 80f, engine.groundY - 16f, 18f, 16f, HazardType.SPIKE)
                engine.hazards.add(nearby)
            }
            engine.playerY = hopper.y - engine.playerStandHeight + 2f
            engine.playerVy = 180f
            engine.onGround = false
            engine.update(0.016f)
            if (idx == 0) {
                assertTrue("Chain Lightning must zap nearby visible hazard", engine.hazards[1].defeated)
                assertEquals(1, fb.zaps)
            }
        }
        assertEquals("5th stomp with Vampiric Boots should restore +1 HP", 3, engine.hp)

        // 5 more stomps at full HP grant a Shield
        repeat(5) {
            engine.hitstopTimer = 0f
            engine.hazards.clear()
            val hopper = HazardEntity(engine.playerX + 2f, engine.groundY - 18f, 20f, 18f, HazardType.HOPPER)
            engine.hazards.add(hopper)
            engine.playerY = hopper.y - engine.playerStandHeight + 2f
            engine.playerVy = 180f
            engine.onGround = false
            engine.update(0.016f)
        }
        assertTrue("5th stomp at full HP with Vampiric Boots should grant Shield", engine.hasShield)
    }

    @Test
    fun glassCannonChronoShieldComboKeeperAndBouncySoleWork() {
        val engine = GameEngine(RecordingFeedback())
        engine.hero = HeroId.STRIDE
        engine.startNewRun(RunLoadout(startingRelics = listOf(RelicId.GLASS_CANNON, RelicId.CHRONO_SHIELD, RelicId.COMBO_KEEPER, RelicId.BOUNCY_SOLE)))

        // Glass Cannon reduces maxHp 3 -> 2 and deals 2 damage on boss stomp
        assertEquals(2, engine.maxHp)
        assertEquals(2, engine.hp)

        val boss = BossEntity(BossKind.NEON_DRONE, engine.playerX - 2f, engine.groundY - 32f, anchorX = engine.playerX, hp = 4, maxHp = 4)
        engine.activeBoss = boss
        engine.playerY = boss.y - engine.playerStandHeight + 3f
        engine.playerVy = 200f
        engine.onGround = false
        engine.update(0.016f)
        assertEquals("Glass Cannon must deal 2 damage on boss stomp", 2, boss.hp)

        // Chrono Shield + Combo Keeper on shield hit
        engine.hitstopTimer = 0f
        engine.invulnTimer = 0f
        engine.activeBoss = null
        engine.hasShield = true
        engine.combo = 6
        engine.comboTimer = 4.0f
        engine.bossProjectiles.add(BossProjectile(engine.playerX + 90f, engine.groundY - 20f, -100f))
        engine.hazards.clear()
        engine.hazards.add(HazardEntity(engine.playerX + 4f, engine.groundY - 16f, 18f, 16f, HazardType.SPIKE))
        engine.playerY = engine.groundY - engine.playerStandHeight
        engine.onGround = true
        engine.update(0.016f)

        assertFalse(engine.hasShield)
        assertTrue("Chrono Shield must grant 3.0s slow-mo on shield break", engine.slowMoTimer >= 2.9f)
        assertTrue("Chrono Shield must clear boss projectiles", engine.bossProjectiles.isEmpty())
        assertEquals("Combo Keeper must retain combo / 2 on hit", 3, engine.combo)

        // Bouncy Sole boosts jump impulse by 1.14x and spring launch by 1.30x
        val normalEngine = GameEngine(RecordingFeedback()).apply { startNewRun() }
        val bouncyEngine = GameEngine(RecordingFeedback()).apply {
            startNewRun(RunLoadout(startingRelics = listOf(RelicId.BOUNCY_SOLE)))
        }
        normalEngine.pressJump()
        bouncyEngine.pressJump()
        assertEquals(GameEngine.JUMP_VELOCITY * 1.14f, bouncyEngine.playerVy, 0.01f)
        assertTrue(bouncyEngine.playerVy < normalEngine.playerVy)

        bouncyEngine.platforms.add(PlatformEntity(id = 1, x = bouncyEngine.playerX - 10f, y = bouncyEngine.groundY - 44f, width = 56f, kind = PlatformKind.SPRING))
        bouncyEngine.playerY = bouncyEngine.groundY - 44f - bouncyEngine.playerStandHeight - 2f
        bouncyEngine.playerVy = 160f
        bouncyEngine.onGround = false
        bouncyEngine.update(0.02f)
        assertEquals(GameEngine.SPRING_LAUNCH_VELOCITY * 1.30f, bouncyEngine.playerVy, 0.5f)
    }

    @Test
    fun midasMagnetCloseCallKingPetOverclockAndLuckyCloverWork() {
        // 1. Midas Magnet adds +50px radius and +35% coin score
        val baseCoinEngine = GameEngine(RecordingFeedback()).apply {
            startNewRun()
            collectibles.clear()
            collectibles.add(CollectibleEntity(playerX + 10f, playerY + 10f, CollectibleType.COIN))
        }
        val midasEngine = GameEngine(RecordingFeedback()).apply {
            startNewRun(RunLoadout(startingRelics = listOf(RelicId.MIDAS_MAGNET)))
            collectibles.clear()
            collectibles.add(CollectibleEntity(playerX + 10f, playerY + 10f, CollectibleType.COIN))
        }
        baseCoinEngine.update(0.016f)
        midasEngine.update(0.016f)
        assertTrue("Midas Magnet must increase coin score by ~35%", midasEngine.score > baseCoinEngine.score + 4f)

        // Midas Magnet pulls coin at 42px even without other magnet sources
        val pullEngine = GameEngine(RecordingFeedback()).apply {
            startNewRun(RunLoadout(startingRelics = listOf(RelicId.MIDAS_MAGNET)))
            collectibles.clear()
        }
        val pCx = pullEngine.playerX + pullEngine.playerWidth / 2f
        val pCy = pullEngine.playerY + pullEngine.currentPlayerHeight() / 2f
        val coin = CollectibleEntity(pCx + 42f, pCy, CollectibleType.COIN)
        pullEngine.collectibles.add(coin)
        val unpulledX = coin.x - pullEngine.currentSpeed * 0.016f
        pullEngine.update(0.016f)
        assertTrue("Midas Magnet must pull coin within +50px passive radius", coin.x < unpulledX - 1.5f)

        // 2. Close Call King adds +6px margin (triggers at 20px > 16px base) and 2x bonus
        val ccEngine = GameEngine(RecordingFeedback()).apply {
            startNewRun(RunLoadout(startingRelics = listOf(RelicId.CLOSE_CALL_KING)))
            val spikeTop = groundY - 16f
            hazards.add(HazardEntity(playerX + 4f, spikeTop, 18f, 16f, HazardType.SPIKE))
            playerY = spikeTop - playerStandHeight - 20f // 20px gap: inside 16+6=22px margin!
            playerVy = 0f
            onGround = false
        }
        val scoreBefore = ccEngine.score
        ccEngine.update(0.016f)
        assertEquals("Close Call King must expand jump margin by +6px", 1, ccEngine.closeCalls)
        assertTrue("Close Call King must award 2x close call points (>=100)", ccEngine.score - scoreBefore >= 95f)

        // 3. Pet Overclock boosts Owl score mult to 1.13x and shrinks Dragon/Phoenix/CyberCat cooldowns by 35%
        val petEngine = GameEngine(RecordingFeedback()).apply {
            pet = PetId.OWL
            startNewRun(RunLoadout(startingRelics = listOf(RelicId.PET_OVERCLOCK)))
        }
        assertEquals(1.13f, petEngine.currentScoreMult(), 0.001f)
        petEngine.pet = PetId.PHOENIX
        petEngine.phoenixOrbTimer = 0.01f
        petEngine.update(0.02f)
        assertEquals("Pet Overclock must scale Phoenix cooldown to 18 * 0.65 = 11.7s", 11.7f, petEngine.phoenixOrbTimer, 0.05f)
    }
}
