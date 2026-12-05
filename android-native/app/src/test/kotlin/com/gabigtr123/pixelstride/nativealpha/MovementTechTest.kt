package com.gabigtr123.pixelstride.nativealpha

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MovementTechTest {

    private class RecordingFeedback : EngineFeedback {
        var dashes = 0
        var slams = 0
        var zaps = 0
        var hits = 0

        override fun onJump(isDouble: Boolean) = Unit
        override fun onCoin(combo: Int) = Unit
        override fun onStomp() = Unit
        override fun onPowerUp() = Unit
        override fun onZap() {
            zaps++
        }

        override fun onHit() {
            hits++
        }

        override fun onBossKo() = Unit
        override fun onBiomeChanged(zoneIndex: Int) = Unit
        override fun onBossActiveChanged(active: Boolean) = Unit
        override fun onGameOver(snapshot: RunSnapshot) = Unit
        override fun onAirDash() {
            dashes++
        }

        override fun onGroundSlam() {
            slams++
        }
    }

    @Test
    fun airDashGrantsZeroGravityBurstInvulnAndCooldown() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.startNewRun()
        engine.pressJump()
        repeat(6) { engine.update(0.016f) }
        val yAtDash = engine.playerY
        val speedBefore = engine.currentSpeed

        assertTrue(engine.tryAirDash())
        assertEquals(1, fb.dashes)
        assertEquals(1, engine.runDashes)
        assertEquals(GameEngine.AIR_DASH_DURATION, engine.dashTimer, 0.001f)
        assertEquals(GameEngine.AIR_DASH_COOLDOWN, engine.dashCooldown, 0.001f)
        assertTrue(engine.invulnTimer >= GameEngine.AIR_DASH_DURATION + 0.05f)

        // Cannot double-dash while on cooldown
        assertFalse(engine.tryAirDash())

        // During dash: zero gravity holds altitude and boosts speed
        engine.update(0.04f)
        assertEquals("Air Dash must hold altitude with zero gravity", yAtDash, engine.playerY, 0.01f)
        assertEquals(0f, engine.playerVy, 0.01f)
        assertTrue("Air Dash must boost currentSpeed", engine.currentSpeed > speedBefore + 80f)
    }

    @Test
    fun voltShockDashZapsHazardAheadAndZeroGThrustersBlastAtDashEnd() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.hero = HeroId.VOLT
        engine.startNewRun(RunLoadout(startingRelics = listOf(RelicId.ZERO_G_THRUSTERS)))

        val ahead = HazardEntity(engine.playerX + 120f, engine.groundY - 16f, 18f, 16f, HazardType.SPIKE)
        engine.hazards.add(ahead)

        assertTrue(engine.tryAirDash())
        assertTrue("Volt Spark Air Dash must zap nearest visible hazard ahead", ahead.defeated)
        assertTrue("Volt Arc visual timer should activate", engine.voltArcTimer > 0f)
        assertEquals(1, fb.zaps)
        assertEquals(
            "Zero-G Thrusters must cut Air Dash cooldown by 40%",
            GameEngine.AIR_DASH_COOLDOWN * 0.60f,
            engine.dashMaxCooldown,
            0.01f,
        )

        // Add nearby hazard & boss projectile for end-of-dash Zero-G blast
        val nearby = HazardEntity(engine.playerX + 20f, engine.playerY, 18f, 16f, HazardType.SPIKE)
        engine.hazards.add(nearby)
        engine.bossProjectiles.add(BossProjectile(engine.playerX + 24f, engine.playerY + 10f, -120f))

        // Tick past 0.16s dash duration
        repeat(5) { engine.update(0.04f) }
        assertEquals(0f, engine.dashTimer, 0.001f)
        assertTrue("Zero-G Thrusters end-of-dash blast must clear nearby hazard", nearby.defeated)
        assertTrue("Zero-G Thrusters end-of-dash blast must clear nearby boss projectile", engine.bossProjectiles.isEmpty())
    }

    @Test
    fun groundSlamAutoStompsHoppersShattersCrumbleAndDealsDoubleBossDamage() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.startNewRun()

        // 1. Short hop (< 42px drop) does NOT arm Ground Slam for Stride
        engine.playerY = engine.groundY - engine.playerStandHeight - 20f
        engine.onGround = false
        engine.setDuck(true)
        assertFalse("Short hop (<42px) must not arm Ground Slam for non-Golem", engine.slamArmed)
        engine.setDuck(false)

        // 2. High jump (>= 42px drop) arms Ground Slam, auto-stomps Hoppers in radius, and shatters crumbling platform
        // Start hopper at +54px so after ~0.14s fall (~23px scroll) it sits ~31px ahead (outside direct hitbox, inside 46px slam radius)
        val hopper = HazardEntity(engine.playerX + 54f, engine.groundY - 18f, 20f, 18f, HazardType.HOPPER)
        val crumble = PlatformEntity(id = 1, x = engine.playerX - 10f, y = engine.groundY - 36f, width = 95f, kind = PlatformKind.CRUMBLING)
        engine.hazards.add(hopper)
        engine.platforms.add(crumble)

        engine.playerY = engine.groundY - engine.playerStandHeight - 60f
        engine.playerVy = 0f
        engine.onGround = false
        engine.setDuck(true)
        assertTrue("Drop >= 42px must arm Ground Slam", engine.slamArmed)

        repeat(15) {
            if (!engine.onGround) engine.update(0.02f)
        }
        assertTrue(engine.onGround)
        assertTrue("Ground Slam must shatter crumbling platform immediately", crumble.collapsed)
        assertTrue("Ground Slam shockwave must auto-stomp nearby Hopper", hopper.defeated && hopper.stomped)
        assertEquals(1, engine.runSlamKos)
        assertTrue("Ground Slam shockwave timer must activate", engine.slamShockwaveTimer > 0f)
        assertEquals(1, fb.slams)

        // 3. Ground Slam stomp on grounded boss (IRON_BEETLE) deals 2 damage instead of 1
        engine.hitstopTimer = 0f
        engine.hazards.clear()
        val boss = BossEntity(
            kind = BossKind.IRON_BEETLE,
            x = engine.playerX - 2f,
            y = engine.groundY - 32f,
            anchorX = engine.playerX,
            hp = 3,
            maxHp = 3,
        )
        engine.activeBoss = boss
        engine.playerY = engine.groundY - engine.playerStandHeight - 60f
        engine.onGround = false
        engine.setDuck(true)
        assertTrue(engine.slamArmed)
        engine.playerY = boss.y - engine.playerStandHeight + 3f
        engine.playerVy = 320f
        engine.update(0.016f)
        assertEquals("Ground Slam stomp on grounded boss must deal 2 damage", 1, boss.hp)
    }

    @Test
    fun terraGolemHeavySlamArmsAtAnyHeightHasLargerRadiusAndFourHp() {
        val engine = GameEngine(RecordingFeedback())
        engine.hero = HeroId.GOLEM
        engine.startNewRun(RunLoadout(startingRelics = listOf(RelicId.SHOCKWAVE_SLAM)))
        assertEquals("Terra Golem must have 4 Max HP", 4, engine.maxHp)

        // Arms from a tiny 12px airborne height!
        engine.playerY = engine.groundY - engine.playerStandHeight - 12f
        engine.onGround = false
        engine.setDuck(true)
        assertTrue("Terra Golem Heavy Slam must arm from ANY airborne height", engine.slamArmed)

        // Hopper at 110px away is inside Golem(68) * ShockwaveSlam(2) = 136px radius!
        val farHopper = HazardEntity(engine.playerX + 100f, engine.groundY - 18f, 20f, 18f, HazardType.HOPPER)
        engine.hazards.add(farHopper)
        engine.bossProjectiles.add(BossProjectile(engine.playerX + 95f, engine.groundY - 16f, -60f))

        repeat(10) {
            if (!engine.onGround) engine.update(0.02f)
        }
        assertEquals(GameEngine.GOLEM_SLAM_RADIUS * 2f, engine.slamShockwaveRadius, 0.01f)
        assertTrue("Golem + Shockwave Slam (136px) must stomp far Hopper", farHopper.defeated)
        assertTrue("Shockwave Slam must clear nearby boss projectiles", engine.bossProjectiles.isEmpty())
    }

    @Test
    fun customHeroInheritsSelectedPerkAndNewPetsTriggerCorrectly() {
        // 1. Custom Hero inherits Knight 4 HP & Volt Shock Dash
        val customKnight = GameEngine(RecordingFeedback()).apply {
            hero = HeroId.CUSTOM
            customHero = CustomHeroConfig(perkHeroId = HeroId.KNIGHT, emote = EmoteId.CROWN_FLASH)
            startNewRun()
        }
        assertEquals(HeroId.KNIGHT, customKnight.effectiveHeroPerk())
        assertEquals("Custom Hero inheriting Knight perk must start with 4 HP", 4, customKnight.maxHp)

        val customVolt = GameEngine(RecordingFeedback()).apply {
            hero = HeroId.CUSTOM
            customHero = CustomHeroConfig(perkHeroId = HeroId.VOLT, emote = EmoteId.BACKFLIP)
            startNewRun()
        }
        val spike = HazardEntity(customVolt.playerX + 90f, customVolt.groundY - 16f, 18f, 16f, HazardType.SPIKE)
        customVolt.hazards.add(spike)
        customVolt.tryAirDash()
        assertTrue("Custom Hero inheriting Volt perk must zap hazard on Air Dash", spike.defeated)

        // 2. Cyber Cat parries incoming boss projectile
        val catEngine = GameEngine(RecordingFeedback()).apply {
            pet = PetId.CYBER_CAT
            startNewRun()
            cyberCatParryTimer = 0.01f
            bossProjectiles.add(BossProjectile(playerX + 80f, groundY - 20f, -120f))
        }
        val scoreBeforeParry = catEngine.score
        catEngine.update(0.02f)
        assertTrue("Cyber Cat must parry incoming boss projectile", catEngine.bossProjectiles.isEmpty())
        assertTrue("Cyber Cat parry must award +60 base score", catEngine.score - scoreBeforeParry >= 55f)
        assertTrue("Cyber Cat cooldown resets to 14s", catEngine.cyberCatParryTimer >= 13.5f)

        // 3. Phoenix triggers Solar Flame Orb (+2s combo extension + 4s magnet surge + 50 score)
        val phxEngine = GameEngine(RecordingFeedback()).apply {
            pet = PetId.PHOENIX
            startNewRun()
            combo = 3
            comboTimer = 1.5f
            phoenixOrbTimer = 0.01f
        }
        val scoreBeforeSolar = phxEngine.score
        phxEngine.update(0.02f)
        assertTrue("Phoenix must extend comboTimer by +2.0s", phxEngine.comboTimer >= 3.3f)
        assertTrue("Phoenix must grant 4.0s magnet surge", phxEngine.magnetTimer >= 3.9f)
        assertTrue("Phoenix must award +50 base score", phxEngine.score - scoreBeforeSolar >= 45f)
        assertTrue("Phoenix cooldown resets to 18s", phxEngine.phoenixOrbTimer >= 17.5f)
    }
}
