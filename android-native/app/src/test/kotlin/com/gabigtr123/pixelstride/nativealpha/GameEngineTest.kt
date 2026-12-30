package com.gabigtr123.pixelstride.nativealpha

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GameEngineTest {

    private class RecordingFeedback : EngineFeedback {
        var jumps = 0
        var doubleJumps = 0
        var coins = 0
        var stomps = 0
        var hits = 0
        var gameOvers = 0
        var lastSnapshot: RunSnapshot? = null

        override fun onJump(isDouble: Boolean) {
            jumps++
            if (isDouble) doubleJumps++
        }

        override fun onCoin(combo: Int) {
            coins++
        }

        override fun onStomp() {
            stomps++
        }

        override fun onPowerUp() = Unit
        override fun onZap() = Unit
        override fun onHit() {
            hits++
        }

        var railGrinds = 0
        var starCoins = 0
        var boostRings = 0
        var grazes = 0
        var windGusts = 0
        var odysseyVictories = 0
        val omegaPhases = mutableListOf<Int>()

        override fun onBossKo() = Unit
        override fun onBiomeChanged(zoneIndex: Int) = Unit
        override fun onBossActiveChanged(active: Boolean) = Unit
        override fun onGameOver(snapshot: RunSnapshot) {
            gameOvers++
            lastSnapshot = snapshot
        }

        override fun onRailGrind() {
            railGrinds++
        }

        override fun onStarCoin() {
            starCoins++
        }

        override fun onBoostRing() {
            boostRings++
        }

        override fun onGraze() {
            grazes++
        }

        override fun onWindGust() {
            windGusts++
        }

        override fun onOdysseyVictory() {
            odysseyVictories++
        }

        override fun onOmegaPhaseChange(phase: Int) {
            omegaPhases.add(phase)
        }
    }

    @Test
    fun jumpDoubleJumpAndVariableCutWorkCleanly() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.startNewRun()

        assertTrue(engine.onGround)
        engine.pressJump()
        assertFalse(engine.onGround)
        assertTrue(engine.playerVy < -300f)
        assertEquals(1, fb.jumps)
        assertEquals(0, fb.doubleJumps)

        // Variable jump cut softens upward velocity
        val vyBeforeCut = engine.playerVy
        engine.releaseJump()
        assertTrue(engine.playerVy > vyBeforeCut)

        // Mid-air double jump
        engine.update(0.05f)
        engine.pressJump()
        assertEquals(2, fb.jumps)
        assertEquals(1, fb.doubleJumps)
    }

    @Test
    fun floatingPlatformOneWayLandingAndDropThroughWork() {
        val engine = GameEngine(RecordingFeedback())
        engine.startNewRun()

        val platY = engine.groundY - 56f
        engine.platforms.add(PlatformEntity(id = 1, x = engine.playerX - 10f, y = platY, width = 70f, height = 10f))

        // Place player just above platform falling downward
        engine.playerY = platY - engine.playerStandHeight - 2f
        engine.playerVy = 120f
        engine.onGround = false
        engine.update(0.03f)

        assertTrue("Player should land on floating platform", engine.onPlatform)
        assertTrue(engine.onGround)
        assertEquals(platY - engine.playerStandHeight, engine.playerY, 0.5f)

        // Pressing Duck drops cleanly through the platform
        engine.setDuck(true)
        assertFalse(engine.onPlatform)
        assertFalse(engine.onGround)
        assertTrue(engine.playerVy > 0f)
    }

    @Test
    fun stompHopperGrantsBounceToppleAndCombo() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.hero = HeroId.STRIDE
        engine.startNewRun()

        val hopper = HazardEntity(
            x = engine.playerX + 2f,
            y = engine.groundY - 18f,
            width = 20f,
            height = 18f,
            type = HazardType.HOPPER,
        )
        engine.hazards.add(hopper)

        // Position player falling onto top of hopper
        engine.playerY = hopper.y - engine.playerStandHeight + 2f
        engine.playerVy = 180f
        engine.onGround = false
        engine.update(0.016f)

        assertTrue("Hopper should be stomped", hopper.stomped)
        assertTrue("Hopper should be defeated", hopper.defeated)
        assertEquals(1, fb.stomps)
        assertEquals(1, engine.stomps)
        assertTrue("Player should bounce upward", engine.playerVy < -200f)
        assertTrue("Combo should increment on stomp", engine.combo >= 2)
    }

    @Test
    fun returnToTitleResetsScreenShakeAndRunState() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.mode = GameMode.HARDCORE
        engine.startNewRun()
        assertEquals(1, engine.hp)

        // Fatal spike hit triggers Game Over with screenShake = 7f
        engine.hazards.add(
            HazardEntity(
                x = engine.playerX + 4f,
                y = engine.groundY - 16f,
                width = 18f,
                height = 16f,
                type = HazardType.SPIKE,
            ),
        )
        engine.update(0.016f)
        assertEquals(GamePhase.GAME_OVER, engine.phase)
        assertEquals(1, fb.gameOvers)
        assertTrue(engine.screenShake > 0f)

        // Screen shake decays during GAME_OVER
        val shakeAfterHit = engine.screenShake
        engine.update(0.05f)
        assertTrue(engine.screenShake < shakeAfterHit)

        // Returning to Title zeroes screenShake & clears all transient entities/timers
        engine.returnToTitle()
        assertEquals(GamePhase.TITLE, engine.phase)
        assertEquals(0f, engine.screenShake, 0.001f)
        assertTrue(engine.hazards.isEmpty())
        assertTrue(engine.platforms.isEmpty())
        assertTrue(engine.particles.isEmpty())
        assertEquals(1, engine.combo)
    }

    @Test
    fun dailySeedModeIsDeterministicForSameDay() {
        val e1 = GameEngine(RecordingFeedback()).apply {
            mode = GameMode.DAILY
            startNewRun()
        }
        val e2 = GameEngine(RecordingFeedback()).apply {
            mode = GameMode.DAILY
            startNewRun()
        }

        // Simulate 6 seconds of deterministic spawning
        repeat(360) {
            e1.update(1f / 60f)
            e2.update(1f / 60f)
        }

        assertEquals(e1.hazards.map { it.type }, e2.hazards.map { it.type })
        assertEquals(e1.platforms.size, e2.platforms.size)
        assertEquals(e1.collectibles.map { it.type }, e2.collectibles.map { it.type })
    }

    @Test
    fun winterThemeOverridesBiomeIndependentlyOfMode() {
        val engine = GameEngine(RecordingFeedback())
        engine.mode = GameMode.ENDLESS
        engine.winterTheme = true
        assertEquals("WINTER WONDERLAND", engine.currentBiome().name)
        assertEquals(WeatherCondition.SNOW, engine.effectiveWeather())

        engine.winterTheme = false
        assertEquals("SUNLIT HIGHLANDS", engine.currentBiome().name)
    }

    @Test
    fun squashAndStretchAndHitstopActivateOnJumpAndStomp() {
        val engine = GameEngine(RecordingFeedback())
        engine.startNewRun()

        // Jump stretches vertically
        engine.pressJump()
        assertTrue(engine.playerScaleY > 1.05f)
        assertTrue(engine.playerScaleX < 0.95f)

        // Stomping a hopper triggers brief hitstop freeze
        val hopper = HazardEntity(
            x = engine.playerX + 2f,
            y = engine.groundY - 18f,
            width = 20f,
            height = 18f,
            type = HazardType.HOPPER,
        )
        engine.hazards.add(hopper)
        engine.playerY = hopper.y - engine.playerStandHeight + 2f
        engine.playerVy = 180f
        engine.onGround = false
        engine.update(0.016f)

        assertTrue("Stomp should trigger hitstop", engine.hitstopTimer > 0f)
    }

    @Test
    fun ninjaDoubleJumpTriggersSmokeDashInvulnerability() {
        val engine = GameEngine(RecordingFeedback())
        engine.hero = HeroId.NINJA
        engine.startNewRun()
        assertEquals(0f, engine.invulnTimer, 0.001f)

        engine.pressJump()
        engine.update(0.05f)
        engine.pressJump() // double jump -> Smoke Dash!

        assertTrue("Ninja double jump should grant Smoke Dash invulnerability", engine.invulnTimer >= 0.4f)
    }

    @Test
    fun astroHoldJumpTriggersLowGravityGlide() {
        val astro = GameEngine(RecordingFeedback()).apply {
            hero = HeroId.ASTRO
            startNewRun()
            playerY = groundY - 90f
            playerVy = 100f
            onGround = false
            holdingJump = true
        }
        val stride = GameEngine(RecordingFeedback()).apply {
            hero = HeroId.STRIDE
            startNewRun()
            playerY = groundY - 90f
            playerVy = 100f
            onGround = false
            holdingJump = true
        }

        repeat(10) {
            astro.update(0.016f)
            stride.update(0.016f)
        }

        assertTrue("Astro Bot holding Jump should fall slower than Stride", astro.playerVy < stride.playerVy)
    }

    @Test
    fun bossPhase2EnragesAndFiresProjectilesAndSeventhBiomeExists() {
        assertEquals(10, BIOMES.size)
        assertEquals("CYBER NEON SKYWAY", BIOMES[6].name)
        assertEquals("SUNKEN ATLANTIS", BIOMES[7].name)
        assertEquals("CLOCKWORK SKYSHIP", BIOMES[8].name)
        assertEquals("ASTRAL CITADEL", BIOMES[9].name)
        assertEquals(8, LEVEL_NAMES.size)

        val engine = GameEngine(RecordingFeedback())
        engine.mode = GameMode.BOSS_RUSH
        engine.startNewRun()

        // Spawn boss at arena anchor and drop HP to <= 50% to trigger Phase 2 Enraged
        val bossX = engine.worldWidth - 80f
        engine.activeBoss = BossEntity(
            kind = BossKind.NEON_DRONE,
            x = bossX,
            y = engine.groundY - 40f,
            anchorX = bossX,
            hp = 2,
            maxHp = 4,
            projTimer = 0.04f,
        )
        repeat(3) { engine.update(0.03f) }

        val boss = engine.activeBoss!!
        assertTrue("Boss at <=50% HP should enter Phase 2 Enraged", boss.enraged)
        assertTrue("Enraged boss should fire energy orb projectiles", engine.bossProjectiles.isNotEmpty())
    }

    @Test
    fun configureViewportShiftsAllActiveEntitiesOnOrientationChange() {
        val engine = GameEngine(RecordingFeedback())
        engine.configureViewport(isPortrait = true)
        engine.startNewRun()
        val oldGround = engine.groundY

        val hz = HazardEntity(x = 180f, y = oldGround - 16f, width = 18f, height = 16f, type = HazardType.SPIKE, baseY = oldGround - 16f)
        val col = CollectibleEntity(x = 200f, y = oldGround - 24f, type = CollectibleType.COIN)
        val proj = BossProjectile(x = 220f, y = oldGround - 14f, vx = -200f)
        engine.hazards.add(hz)
        engine.collectibles.add(col)
        engine.bossProjectiles.add(proj)

        engine.configureViewport(isPortrait = false)
        val newGround = engine.groundY
        assertEquals(newGround - 16f, hz.y, 0.1f)
        assertEquals(newGround - 16f, hz.baseY, 0.1f)
        assertEquals(newGround - 24f, col.y, 0.1f)
        assertEquals(newGround - 14f, proj.y, 0.1f)
    }

    @Test
    fun cancelRecentJumpAndDuckPreventsAccidentalSwipeHop() {
        val engine = GameEngine(RecordingFeedback())
        engine.startNewRun()
        val groundPlayerY = engine.playerY

        // Simulate tap-down triggering jump, then quick Swipe Down within 32ms
        engine.pressJump()
        engine.update(0.016f)
        assertFalse(engine.onGround)

        engine.cancelRecentJumpAndDuck()
        assertTrue("Player should remain grounded in Duck after quick Swipe Down", engine.onGround)
        assertTrue("Player should be ducking", engine.ducking)
        assertEquals(engine.groundY - engine.playerDuckHeight, engine.playerY, 0.5f)
        assertTrue(engine.playerY > groundPlayerY)
    }

    @Test
    fun setDuckFalseAlwaysClearsDuckingOutsidePlayingPhase() {
        val engine = GameEngine(RecordingFeedback())
        engine.startNewRun()
        engine.setDuck(true)
        assertTrue(engine.ducking)

        engine.togglePause()
        assertEquals(GamePhase.PAUSED, engine.phase)
        engine.setDuck(false)
        assertFalse("Releasing duck while paused should still clear ducking state", engine.ducking)
    }

    @Test
    fun particleAndFloatingTextCapsEnforced() {
        val engine = GameEngine(RecordingFeedback())
        engine.startNewRun()
        repeat(200) {
            engine.floatingTexts.add(FloatingText(50f, 100f, "+15", 0xFFFFFFFF.toInt(), 1.0f))
        }
        repeat(40) {
            engine.pressJump()
            engine.playerY = engine.groundY - engine.playerStandHeight
            engine.onGround = true
            engine.jumpsRemaining = engine.maxJumps
        }
        engine.update(0.016f)

        assertTrue("Particles should stay within MAX_PARTICLES cap", engine.particles.size <= GameEngine.MAX_PARTICLES)
        assertTrue("Floating texts should stay within MAX_FLOATING_TEXTS cap", engine.floatingTexts.size <= GameEngine.MAX_FLOATING_TEXTS)
    }

    @Test
    fun bossStompGrantsGraceInvulnerabilityAgainstPhantomContactDamage() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.hero = HeroId.STRIDE
        engine.startNewRun()
        val startHp = engine.hp

        // Position charging boss (width=38) so Frame 1 stomps its back edge and +45px knockback still overlaps player on bounce
        val boss = BossEntity(
            kind = BossKind.IRON_BEETLE,
            x = engine.playerX - 26f,
            y = engine.groundY - 32f,
            anchorX = engine.playerX,
            hp = 3,
            maxHp = 3,
            charging = true,
        )
        engine.activeBoss = boss
        engine.playerY = boss.y - engine.playerStandHeight + 4f
        engine.playerVy = 210f
        engine.onGround = false

        // Frame 1: Stomp lands
        engine.update(0.016f)
        assertEquals(2, boss.hp)
        assertTrue("Boss stomp should grant grace invulnerability", engine.invulnTimer >= 0.30f)

        // Subsequent frames (past hitstop) while bouncing upward through boss AABB must NOT deal contact damage
        repeat(8) { engine.update(0.01f) }
        assertEquals("Player must not take phantom contact damage after stomping boss", startHp, engine.hp)
        assertEquals(0, fb.hits)

        // Verify ground boss visual Y sits flush on groundY (11 rows * scale)
        val scale = 2.0f
        val drawY = PixelSprites.bossSpriteY(BossKind.IRON_BEETLE, boss.y, engine.groundY, scale)
        assertEquals(engine.groundY, drawY + 11f * scale, 0.01f)
    }

    @Test
    fun bossProjectileCollisionMatchesCenteredVisualHitbox() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.startNewRun()
        val pLeft = engine.playerX + 3f
        val pRight = engine.playerX + engine.playerWidth - 3f

        // 1) Orb centered at (pLeft - 5f) with size 9f has right edge at (pLeft - 0.5f) -> must NOT hit!
        engine.bossProjectiles.add(BossProjectile(x = pLeft - 5f, y = engine.playerY + 10f, vx = 0f, size = 9f))
        engine.update(0.016f)
        assertEquals("Orb visually to the left of player must not trigger false hit", 0, fb.hits)
        engine.bossProjectiles.clear()

        // 2) Orb centered at (pRight + 2f) with size 9f has left edge at (pRight - 2.5f) -> overlaps player right edge -> MUST hit!
        engine.bossProjectiles.add(BossProjectile(x = pRight + 2f, y = engine.playerY + 10f, vx = 0f, size = 9f))
        engine.update(0.016f)
        assertEquals("Orb visually overlapping player's right edge must register hit", 1, fb.hits)
    }

    @Test
    fun runnerTrailParticlesRespectMaxParticlesCap() {
        val engine = GameEngine(RecordingFeedback())
        engine.trailId = TrailId.RAINBOW
        engine.startNewRun()
        engine.turboTimer = 4.0f

        repeat(GameEngine.MAX_PARTICLES) {
            engine.particles.add(
                Particle(x = 50f, y = 100f, vx = 0f, vy = 0f, life = 5f, maxLife = 5f, size = 2f, color = 0xFFFFFFFF.toInt()),
            )
        }
        repeat(10) { engine.update(0.035f) }

        assertTrue("Trail emission must never exceed MAX_PARTICLES", engine.particles.size <= GameEngine.MAX_PARTICLES)
    }

    @Test
    fun setDuckFalseOnPlatformNeverTeleportsToGround() {
        val engine = GameEngine(RecordingFeedback())
        engine.startNewRun()
        val platY = engine.groundY - 60f
        engine.platforms.add(PlatformEntity(id = 1, x = engine.playerX - 8f, y = platY, width = 72f, height = 10f))
        engine.playerY = platY - engine.playerStandHeight - 2f
        engine.playerVy = 120f
        engine.onGround = false
        engine.update(0.03f)

        assertTrue(engine.onPlatform)
        val expectedY = platY - engine.playerStandHeight
        assertEquals(expectedY, engine.playerY, 0.5f)

        engine.setDuck(false)
        assertEquals("Releasing duck on a floating platform must keep player on platform", expectedY, engine.playerY, 0.5f)
    }

    @Test
    fun runSnapshotCapturesWinterThemeFlag() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.mode = GameMode.HARDCORE
        engine.winterTheme = true
        engine.startNewRun()

        engine.hazards.add(
            HazardEntity(x = engine.playerX + 4f, y = engine.groundY - 16f, width = 18f, height = 16f, type = HazardType.SPIKE),
        )
        engine.update(0.016f)

        assertEquals(GamePhase.GAME_OVER, engine.phase)
        assertTrue("RunSnapshot must preserve winterTheme for Run Card rendering", fb.lastSnapshot?.winterTheme == true)
    }

    @Test
    fun nightModeAndWeatherIconsUpdateOnTitleScreen() {
        val engine = GameEngine(RecordingFeedback())
        assertEquals(GamePhase.TITLE, engine.phase)

        engine.timeOfDayMode = TimeOfDayMode.DAY
        assertEquals(0f, engine.nightFactor(), 0.001f)
        assertEquals("SUN", engine.weatherBadgeLabel())
        assertEquals(
            PixelSprites.UiIcon.SUN,
            PixelSprites.weatherUiIcon(engine.effectiveWeather(), engine.nightFactor() >= 0.62f),
        )

        engine.timeOfDayMode = TimeOfDayMode.NIGHT
        assertEquals("Night mode must return nightFactor=1f on Title Screen", 1f, engine.nightFactor(), 0.001f)
        assertEquals("MOON", engine.weatherBadgeLabel())
        assertEquals(
            PixelSprites.UiIcon.MOON,
            PixelSprites.weatherUiIcon(engine.effectiveWeather(), engine.nightFactor() >= 0.62f),
        )
    }

    @Test
    fun holdingDuckWhileLandingSnapsCleanlyWithoutInfiniteBounce() {
        val engine = GameEngine(RecordingFeedback())
        engine.startNewRun()
        engine.pressJump()
        engine.update(0.016f)
        assertTrue(!engine.onGround)

        // Hold duck while falling back onto the ground
        engine.setDuck(true)
        engine.playerY = engine.groundY - engine.playerDuckHeight - 2f
        engine.playerVy = 220f
        engine.update(0.02f)

        assertTrue("Landing while holding duck must settle on ground", engine.onGround)
        assertEquals(engine.groundY - engine.playerDuckHeight, engine.playerY, 0.01f)

        // Next frame must remain grounded (no hover-jitter loop)
        engine.update(0.016f)
        assertTrue("Player must stay grounded on subsequent frames while ducking", engine.onGround)
        assertEquals(engine.groundY - engine.playerDuckHeight, engine.playerY, 0.01f)
    }

    @Test
    fun fatalDamageStopsSameFrameCollectiblePickup() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.mode = GameMode.HARDCORE
        engine.startNewRun()
        val startCoins = engine.runCoins

        engine.hazards.add(
            HazardEntity(x = engine.playerX + 4f, y = engine.groundY - 16f, width = 18f, height = 16f, type = HazardType.SPIKE),
        )
        engine.collectibles.add(
            CollectibleEntity(x = engine.playerX + 6f, y = engine.playerY + 6f, type = CollectibleType.COIN),
        )
        engine.update(0.016f)

        assertEquals(GamePhase.GAME_OVER, engine.phase)
        assertEquals("Fatal hit must abort frame before collecting coins", startCoins, engine.runCoins)
    }

    @Test
    fun stompingEnemyAndBossPreservesTripleJumpGadget() {
        val engine = GameEngine(RecordingFeedback())
        engine.startNewRun()
        engine.maxJumps = 3
        engine.jumpsRemaining = 1

        // Enemy stomp restores maxJumps - 1 (= 2) instead of hardcoding 1
        val enemy = HazardEntity(
            x = engine.playerX + 2f,
            y = engine.groundY - 18f,
            width = 18f,
            height = 18f,
            type = HazardType.HOPPER,
        )
        engine.hazards.add(enemy)
        engine.playerY = enemy.y - engine.playerStandHeight + 3f
        engine.playerVy = 180f
        engine.onGround = false
        engine.update(0.016f)

        assertTrue(enemy.defeated)
        assertEquals("Enemy stomp must restore maxJumps - 1 jumps", 2, engine.jumpsRemaining)

        // Boss stomp also restores maxJumps - 1 (= 2)
        engine.hitstopTimer = 0f
        engine.invulnTimer = 0f
        engine.jumpsRemaining = 0
        val boss = BossEntity(
            kind = BossKind.IRON_BEETLE,
            x = engine.playerX - 4f,
            y = engine.groundY - 32f,
            anchorX = engine.playerX,
            hp = 3,
            maxHp = 3,
        )
        engine.activeBoss = boss
        engine.playerY = boss.y - engine.playerStandHeight + 4f
        engine.playerVy = 200f
        engine.onGround = false
        engine.update(0.016f)

        assertEquals(2, boss.hp)
        assertEquals("Boss stomp must restore maxJumps - 1 jumps", 2, engine.jumpsRemaining)
    }

    @Test
    fun midAirSwipeDownCancelsAccidentalDoubleJump() {
        val engine = GameEngine(RecordingFeedback())
        engine.startNewRun()
        engine.pressJump()
        engine.update(0.05f)
        val yBeforeDouble = engine.playerY
        val jumpsBeforeDouble = engine.jumpsRemaining

        // Accidental double-jump from tap before swipe-down
        engine.pressJump()
        assertEquals(jumpsBeforeDouble - 1, engine.jumpsRemaining)

        // Quick swipe-down (<95ms) cancels the accidental double-jump and enters fast-fall duck
        engine.cancelRecentJumpAndDuck()
        assertTrue(engine.ducking)
        assertEquals("Mid-air swipe-down must refund the accidental double-jump", jumpsBeforeDouble, engine.jumpsRemaining)
        assertEquals(yBeforeDouble, engine.playerY, 0.5f)
    }

    @Test
    fun screenShakePhaseAdvancesDuringHitstopAndGameOver() {
        val engine = GameEngine(RecordingFeedback())
        engine.mode = GameMode.HARDCORE
        engine.startNewRun()

        engine.hitstopTimer = 0.08f
        engine.screenShake = 0.25f
        val p0 = engine.shakePhase
        engine.update(0.016f)
        assertTrue("shakePhase must advance during hitstop", engine.shakePhase > p0)

        // Fatal hit -> GAME_OVER with active screenShake
        engine.hitstopTimer = 0f
        engine.hazards.add(
            HazardEntity(x = engine.playerX + 4f, y = engine.groundY - 16f, width = 18f, height = 16f, type = HazardType.SPIKE),
        )
        engine.update(0.016f)
        assertEquals(GamePhase.GAME_OVER, engine.phase)
        val p1 = engine.shakePhase
        engine.update(0.02f)
        assertTrue("shakePhase must continue oscillating during GAME_OVER shake", engine.shakePhase > p1)
    }

    @Test
    fun weatherPresetCitiesFillFull3x2GridAndHeartEmptyIconIsSymmetric10x8() {
        assertEquals("Weather preset cities should form a full 3x2 grid with no orphan slot", 6, WeatherService.PRESET_CITIES.size)
        assertEquals("Empty heart icon must match filled 10x8 heart sprite width", 10, PixelSprites.UiIcon.HEART_EMPTY.cols)
        assertEquals("Empty heart icon must match filled 10x8 heart sprite height", 8, PixelSprites.UiIcon.HEART_EMPTY.rows)
    }

    @Test
    fun ninjaDoubleJumpTriggersSmokeDashWithoutHurtBlinkAndRespectsCeiling() {
        val engine = GameEngine(RecordingFeedback())
        engine.configureViewport(isPortrait = false)
        engine.hero = HeroId.NINJA
        engine.startNewRun()

        // First jump -> in air
        engine.pressJump()
        engine.update(0.05f)
        assertEquals(0f, engine.hurtBlinkTimer, 0.001f)

        // Second jump -> Smoke Dash activates invuln + smokeDashTimer, NEVER hurtBlinkTimer!
        engine.pressJump()
        assertTrue("Ninja double jump should grant Smoke Dash invulnerability", engine.invulnTimer >= 0.44f)
        assertTrue("Ninja double jump should activate visual smokeDashTimer", engine.smokeDashTimer >= 0.44f)
        assertEquals("Ninja double jump must NOT trigger hurtBlinkTimer flicker", 0f, engine.hurtBlinkTimer, 0.001f)

        // Even jumping upward from near the top in Landscape must stay clamped inside visible ceiling (>= 10f)
        engine.playerY = 18f
        engine.playerVy = -350f
        repeat(6) { engine.update(0.02f) }
        assertTrue("Player must never disappear above visible ceiling on double/triple jump", engine.playerY >= 10f)
    }

    @Test
    fun threePhaseJumpArcHasApexHangSnappyFallTerminalVelocityAndFpsParity() {
        fun measureDeltaVy(startVy: Float, cutActive: Boolean): Float {
            val e = GameEngine(RecordingFeedback()).apply {
                startNewRun()
                playerY = groundY - 90f
                onGround = false
                playerVy = startVy
                jumpCutActive = cutActive
            }
            e.update(1f / 60f)
            return e.playerVy - startVy
        }

        val riseAccel = measureDeltaVy(-200f, false)
        val apexAccel = measureDeltaVy(0f, false)
        val fallAccel = measureDeltaVy(140f, false)
        val cutApexAccel = measureDeltaVy(0f, true)

        assertTrue("Apex gravity ($apexAccel) must be gentler than rise ($riseAccel)", apexAccel < riseAccel * 0.7f)
        assertTrue("Fall gravity ($fallAccel) must be snappier than rise ($riseAccel)", fallAccel > riseAccel * 1.25f)
        assertTrue("Early jump-cut must skip apex hang-time", cutApexAccel > apexAccel * 1.5f)

        // Terminal velocity caps
        val fallEngine = GameEngine(RecordingFeedback()).apply {
            startNewRun()
            playerY = 60f
            onGround = false
            playerVy = 480f
        }
        fallEngine.update(0.05f)
        assertTrue(
            "Normal fall must cap at MAX_FALL_SPEED, got ${fallEngine.playerVy}",
            fallEngine.playerVy <= GameEngine.MAX_FALL_SPEED + 0.01f,
        )

        val fastFallEngine = GameEngine(RecordingFeedback()).apply {
            startNewRun()
            playerY = 60f
            onGround = false
            ducking = true
            playerVy = 620f
        }
        fastFallEngine.update(0.05f)
        assertTrue(
            "Fast-fall must cap at MAX_FAST_FALL_SPEED, got ${fastFallEngine.playerVy}",
            fastFallEngine.playerVy <= GameEngine.MAX_FAST_FALL_SPEED + 0.01f,
        )

        // 60Hz vs 120Hz peak jump height consistency (within 1px)
        fun measurePeak(hz: Int): Float {
            val dt = 1f / hz
            val e = GameEngine(RecordingFeedback()).apply { startNewRun() }
            val groundTop = e.groundY - e.playerStandHeight
            var minTop = groundTop
            e.pressJump()
            repeat(hz) {
                e.update(dt)
                if (e.playerY < minTop) minTop = e.playerY
                if (e.onGround) return groundTop - minTop
            }
            return groundTop - minTop
        }

        val peak60 = measurePeak(60)
        val peak120 = measurePeak(120)
        assertTrue("Expected ~54px jump peak, got $peak60", peak60 in 52f..58f)
        assertTrue("60Hz ($peak60) and 120Hz ($peak120) jump peaks must match within 1px", kotlin.math.abs(peak60 - peak120) <= 1.0f)
    }

    @Test
    fun stompHighBounceAirChainDynamicLandingAndSpeedEasingWorkCleanly() {
        // 1. Holding Jump on stomp bounces higher than neutral stomp
        fun stompWithHold(hold: Boolean): GameEngine {
            val e = GameEngine(RecordingFeedback()).apply {
                startNewRun()
                holdingJump = hold
                hazards.add(HazardEntity(playerX + 2f, groundY - 18f, 20f, 18f, HazardType.HOPPER))
                playerY = groundY - 18f - playerStandHeight + 2f
                playerVy = 180f
                onGround = false
            }
            e.update(0.016f)
            return e
        }

        val neutralStomp = stompWithHold(false)
        val highStomp = stompWithHold(true)
        assertTrue(
            "Hold-jump stomp (${highStomp.playerVy}) must bounce higher than neutral (${neutralStomp.playerVy})",
            highStomp.playerVy < neutralStomp.playerVy - 40f,
        )
        assertEquals(1, highStomp.airStompChain)

        // 2. Second mid-air stomp increments airStompChain and landing resets it
        highStomp.hitstopTimer = 0f
        highStomp.hazards.clear()
        highStomp.hazards.add(HazardEntity(highStomp.playerX + 2f, highStomp.groundY - 56f, 20f, 14f, HazardType.SWOOPER))
        highStomp.playerY = highStomp.groundY - 56f - highStomp.playerStandHeight + 2f
        highStomp.playerVy = 180f
        highStomp.onGround = false
        highStomp.update(0.016f)
        assertEquals(2, highStomp.airStompChain)

        // Land back on ground -> airStompChain resets to 0
        highStomp.hitstopTimer = 0f
        highStomp.hazards.clear()
        highStomp.playerY = highStomp.groundY - highStomp.playerStandHeight - 2f
        highStomp.playerVy = 260f
        highStomp.onGround = false
        highStomp.update(0.03f)
        assertTrue(highStomp.onGround)
        assertEquals(0, highStomp.airStompChain)

        // 3. Dynamic landing impact: fast-fall slam squashes harder & triggers micro-shake compared to soft hop
        val softLand = GameEngine(RecordingFeedback()).apply {
            startNewRun()
            playerY = groundY - playerStandHeight - 1f
            playerVy = 150f
            onGround = false
        }
        softLand.update(0.02f)

        val hardLand = GameEngine(RecordingFeedback()).apply {
            startNewRun()
            playerY = groundY - playerStandHeight - 2f
            playerVy = 620f
            onGround = false
        }
        hardLand.update(0.02f)

        assertTrue("Hard slam scaleX (${hardLand.playerScaleX}) must exceed soft hop (${softLand.playerScaleX})", hardLand.playerScaleX > softLand.playerScaleX + 0.1f)
        assertTrue("Hard slam should add micro-shake", hardLand.screenShake > softLand.screenShake)

        // 4. Smooth speed easing on Turbo Dash
        val speedEngine = GameEngine(RecordingFeedback()).apply { startNewRun() }
        val baseSpd = speedEngine.currentSpeed
        speedEngine.turboTimer = 4.0f
        speedEngine.update(1f / 60f)
        val afterOneFrame = speedEngine.currentSpeed
        assertTrue("Turbo should ease smoothly on frame 1", afterOneFrame > baseSpd && afterOneFrame < baseSpd * 1.35f)
        repeat(20) { speedEngine.update(1f / 60f) }
        assertTrue("Turbo should converge near 1.45x within ~0.35s", speedEngine.currentSpeed > baseSpd * 1.38f)
    }

    @Test
    fun closeCallNearMissAndBestDistanceFlagWorkCleanly() {
        // 1. Close Jump Over a spike triggers Close Call ONCE, bumps combo, and awards bonus
        val fb = RecordingFeedback()
        val e = GameEngine(fb).apply {
            bestDistance = 50
            startNewRun()
            val spikeTop = groundY - 16f
            hazards.add(HazardEntity(playerX + 4f, spikeTop, 18f, 16f, HazardType.SPIKE))
            // Feet 6px above spike top (inside 16px jump margin, no collision)
            playerY = spikeTop - playerStandHeight - 6f
            playerVy = 0f
            onGround = false
        }
        val scoreBefore = e.score
        e.update(0.016f)
        assertEquals("Close jump over spike should award 1 close call", 1, e.closeCalls)
        assertTrue("Close call should award bonus score", e.score > scoreBefore + 40f)
        assertTrue("Close call should bump combo", e.combo >= 2)
        assertTrue("Hazard should be marked nearMissAwarded", e.hazards.first().nearMissAwarded)

        // Second frame above same spike must NOT double-award
        e.update(0.016f)
        assertEquals("Same hazard must never award Close Call twice", 1, e.closeCalls)

        // 2. Close Duck Under a Swooper triggers Close Call
        val duckE = GameEngine(RecordingFeedback()).apply {
            startNewRun()
            ducking = true
            onGround = true
            playerY = groundY - playerDuckHeight
            // Swooper bottom sits 6px above ducking player's head
            val swoopY = playerY - 14f - 6f
            hazards.add(HazardEntity(playerX + 2f, swoopY, 20f, 14f, HazardType.SWOOPER, baseY = swoopY, telegraphTimer = 0f))
        }
        duckE.update(0.016f)
        assertEquals("Close duck under swooper should award Close Call", 1, duckE.closeCalls)

        // 3. Inactive Flame pillar must NOT false-trigger Close Call
        val flameE = GameEngine(RecordingFeedback()).apply {
            startNewRun()
            hazards.add(HazardEntity(playerX + 4f, groundY - 36f, 16f, 36f, HazardType.FLAME, isActive = false, cycleTimer = 0.2f))
            playerY = groundY - 12f - playerStandHeight - 6f
            playerVy = 0f
            onGround = false
        }
        flameE.update(0.016f)
        assertEquals("Inactive flame pillar must not trigger Close Call", 0, flameE.closeCalls)

        // 4. Best Distance Flag celebrates exactly once when passing runStartBestDistance
        val flagE = GameEngine(RecordingFeedback()).apply {
            bestDistance = 50
            startNewRun()
            distance = 49.9f
        }
        assertEquals(50, flagE.runStartBestDistance)
        assertFalse(flagE.bestDistanceFlagPassed)
        flagE.update(0.05f)
        assertTrue("Passing runStartBestDistance must trigger Best Distance Flag celebration", flagE.bestDistanceFlagPassed)
        assertTrue("bestDistance should update live", flagE.bestDistance >= 50)
    }

    @Test
    fun springPadLaunchAndCrumblingPlatformCollapseWorkCleanly() {
        // 1. Spring Pad launches player strongly upward and activates spring animation
        val spFb = RecordingFeedback()
        val spE = GameEngine(spFb).apply {
            startNewRun()
            val platY = groundY - 44f
            platforms.add(PlatformEntity(id = 70, x = playerX - 10f, y = platY, width = 56f, kind = PlatformKind.SPRING))
            playerY = platY - playerStandHeight - 2f
            playerVy = 160f
            onGround = false
            jumpsRemaining = 0
        }
        spE.update(0.02f)
        assertFalse("Spring Pad must launch player airborne", spE.onGround)
        assertTrue("Spring Pad must launch strongly upward, got ${spE.playerVy}", spE.playerVy < -400f)
        assertEquals(spE.maxJumps - 1, spE.jumpsRemaining)
        assertTrue("Spring Pad animation timer should activate", spE.platforms.first().springAnimTimer > 0f)
        assertEquals(1, spFb.doubleJumps)

        // 2. Crumbling Platform supports landing, starts countdown, then collapses and drops away
        val crE = GameEngine(RecordingFeedback()).apply {
            startNewRun()
            val platY = groundY - 52f
            platforms.add(PlatformEntity(id = 71, x = playerX - 10f, y = platY, width = 260f, kind = PlatformKind.CRUMBLING))
            playerY = platY - playerStandHeight - 2f
            playerVy = 140f
            onGround = false
        }
        val initialPlatY = crE.platforms.first().y
        crE.update(0.02f)
        assertTrue("Player initially lands on crumbling platform", crE.onPlatform)
        assertTrue("Landing starts crumble countdown", crE.platforms.first().crumbling)
        assertFalse("Platform should not collapse immediately", crE.platforms.first().collapsed)

        // Step past CRUMBLE_DELAY (0.42s) -> platform collapses and drops downward
        repeat(30) { crE.update(1f / 60f) }
        assertTrue("Crumbling platform must collapse after delay", crE.platforms.first().collapsed)
        assertTrue("Collapsed platform must fall downward", crE.platforms.first().y > initialPlatY)
        assertFalse("Collapsed platform no longer supports player", crE.onPlatform)
    }

    @Test
    fun perModeBestScoresTrackIndependentlyAcrossModes() {
        val engine = GameEngine(RecordingFeedback())
        engine.recordModeBestScore(GameMode.ENDLESS, 600)
        assertEquals(600, engine.bestScoreForMode(GameMode.ENDLESS))
        assertEquals(0, engine.bestScoreForMode(GameMode.HARDCORE))
        assertEquals(600, engine.bestScore)

        // Hardcore fatal run with higher score updates HARDCORE and global bestScore without touching ENDLESS
        engine.mode = GameMode.HARDCORE
        engine.startNewRun()
        engine.score = 1250f
        engine.hazards.add(HazardEntity(engine.playerX + 4f, engine.groundY - 16f, 18f, 16f, HazardType.SPIKE))
        engine.update(0.016f)

        assertEquals(GamePhase.GAME_OVER, engine.phase)
        assertTrue("Hardcore mode best should be >= 1250", engine.bestScoreForMode(GameMode.HARDCORE) >= 1250)
        assertEquals("Endless mode best must remain intact", 600, engine.bestScoreForMode(GameMode.ENDLESS))
        assertEquals(0, engine.bestScoreForMode(GameMode.BOSS_RUSH))
        assertTrue("Global bestScore should reflect max across modes", engine.bestScore >= 1250)
    }

    @Test
    fun christmasThemeOverridesBiomeAndWeather() {
        val engine = GameEngine(RecordingFeedback())
        engine.themeMode = ThemeMode.CHRISTMAS
        assertTrue(engine.christmasTheme)
        assertFalse(engine.winterTheme)
        assertEquals("SANTA'S VILLAGE", engine.currentBiome().name)
        assertEquals(WeatherCondition.SNOW, engine.effectiveWeather())

        engine.themeMode = ThemeMode.CLASSIC
        assertFalse(engine.christmasTheme)
        assertEquals("SUNLIT HIGHLANDS", engine.currentBiome().name)
    }

    @Test
    fun holidayGiftBoxAndRudolphPetDropWork() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.themeMode = ThemeMode.CHRISTMAS
        engine.pet = PetId.REINDEER
        engine.startNewRun()

        // Rudolph drops a Holiday Gift Box ahead when its timer expires
        engine.reindeerGiftTimer = 0.01f
        engine.update(0.02f)
        val spawnedGift = engine.collectibles.firstOrNull { it.type == CollectibleType.GIFT }
        assertTrue("Rudolph should drop a Holiday Gift Box", spawnedGift != null)
        assertTrue("Rudolph timer should reset to 15s", engine.reindeerGiftTimer >= 14.5f)

        // Move Gift Box onto player and verify +3 coins & +75 base score
        val coinsBefore = engine.runCoins
        val scoreBefore = engine.score
        spawnedGift!!.x = engine.playerX + 8f
        spawnedGift.y = engine.playerY + 10f
        engine.update(0.016f)

        assertTrue("Gift Box should award at least +3 coins", engine.runCoins >= coinsBefore + 3)
        assertTrue("Gift Box should award +75 base score", engine.score >= scoreBefore + 75f)
    }

    @Test
    fun frostKrampusSpawnsFirstInChristmasAndDropsTwoGiftsOnKo() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.themeMode = ThemeMode.CHRISTMAS
        engine.mode = GameMode.BOSS_RUSH
        engine.startNewRun()

        // Advance until first boss spawns in Boss Rush
        engine.invulnTimer = 10f
        var steps = 0
        while (engine.activeBoss == null && steps < 400) {
            engine.hazards.clear()
            engine.update(0.02f)
            steps++
        }
        val boss = engine.activeBoss
        assertTrue("Frost Krampus should spawn first in Christmas Theme", boss?.kind == BossKind.FROST_KRAMPUS)
        assertEquals(5, boss!!.maxHp)

        // Drop Krampus to 1 HP and stomp to KO -> verify krampusDefeatedThisRun + 2 celebratory Gift Boxes
        engine.collectibles.clear()
        boss.hp = 1
        boss.x = engine.playerX + 4f
        boss.y = engine.groundY - 32f
        engine.playerY = boss.y - engine.playerStandHeight + 3f
        engine.playerVy = 200f
        engine.onGround = false
        engine.update(0.016f)

        assertTrue("Boss should be defeated", engine.activeBoss == null)
        assertTrue("krampusDefeatedThisRun should be marked true", engine.krampusDefeatedThisRun)
        assertEquals(1, engine.bossesDefeated)
        val giftDrops = engine.collectibles.count { it.type == CollectibleType.GIFT }
        assertTrue("Frost Krampus KO should drop at least 2 celebratory Holiday Gift Boxes, got $giftDrops", giftDrops >= 2)
    }

    @Test
    fun jumpFromDuckWorksAt60HzAnd120HzAndWithBufferedLanding() {
        for (hz in listOf(60, 120)) {
            val dt = 1f / hz
            val engine = GameEngine(RecordingFeedback())
            engine.startNewRun()
            engine.setDuck(true)
            assertTrue(engine.ducking)
            assertEquals(engine.groundY - engine.playerDuckHeight, engine.playerY, 0.01f)

            engine.pressJump()
            assertFalse("Jump from duck must clear ducking", engine.ducking)
            assertFalse("Jump from duck must become airborne", engine.onGround)
            assertEquals("Jump from duck must shift playerY to standing height", engine.groundY - engine.playerStandHeight, engine.playerY, 0.01f)

            val groundTop = engine.groundY - engine.playerStandHeight
            var minTop = groundTop
            engine.update(dt)
            assertFalse("Jump must not be eaten on first frame at ${hz}Hz", engine.onGround)
            assertTrue("Player must rise above groundTop on first frame at ${hz}Hz", engine.playerY < groundTop)

            repeat(hz) {
                engine.update(dt)
                if (engine.playerY < minTop) minTop = engine.playerY
                if (engine.onGround) return@repeat
            }
            val peak = groundTop - minTop
            assertTrue("Jump from duck at ${hz}Hz must reach full peak (~54px), got $peak", peak in 50f..60f)
        }

        // Buffered jump on landing while ducking
        val bufEngine = GameEngine(RecordingFeedback())
        bufEngine.startNewRun()
        bufEngine.onGround = false
        bufEngine.ducking = true
        bufEngine.jumpsRemaining = 0
        bufEngine.playerY = bufEngine.groundY - bufEngine.playerStandHeight - 1f
        bufEngine.playerVy = 260f
        bufEngine.pressJump() // buffers jump (0 air jumps remaining)
        assertTrue(bufEngine.jumpBufferTimer > 0f)

        bufEngine.update(1f / 60f) // lands and immediately consumes buffered jump
        assertFalse("Buffered jump on duck landing must launch player airborne", bufEngine.onGround)
        assertFalse("Buffered jump on duck landing must clear ducking", bufEngine.ducking)
        assertTrue("Buffered jump must set upward velocity", bufEngine.playerVy < -300f)

        bufEngine.update(1f / 120f) // next frame at 120Hz must NOT snap back to ground
        assertFalse("Buffered jump from duck must stay airborne at 120Hz", bufEngine.onGround)
        assertTrue(bufEngine.playerY < bufEngine.groundY - bufEngine.playerStandHeight)
    }

    @Test
    fun sameFrameGroundSnapStillRegistersHopperAndBossStomp() {
        // 1. Hopper stomp on exact frame player velocity would snap to ground
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.startNewRun()
        val hopper = HazardEntity(
            x = engine.playerX + 4f,
            y = engine.groundY - 18f,
            width = 20f,
            height = 18f,
            type = HazardType.HOPPER,
        )
        engine.hazards.add(hopper)
        // prevBottom = groundY - 8f (above hopper midpoint groundY - 6.3f), fast fall snaps to ground in 0.03s
        engine.playerY = engine.groundY - 8f - engine.playerStandHeight
        engine.playerVy = 480f
        engine.onGround = false
        engine.update(0.03f)

        assertTrue("Hopper must be stomped even when ground snap triggers same frame", hopper.stomped)
        assertTrue(hopper.defeated)
        assertEquals("Player must not take damage on same-frame ground-snap stomp", 0, fb.hits)
        assertEquals(1, fb.stomps)
        assertFalse("Player must bounce airborne off stomped hopper", engine.onGround)
        assertTrue(engine.playerVy < -200f)

        // 2. Boss stomp on exact frame player velocity snaps to ground
        val bFb = RecordingFeedback()
        val bEngine = GameEngine(bFb)
        bEngine.startNewRun()
        val boss = BossEntity(
            kind = BossKind.IRON_BEETLE,
            x = bEngine.playerX - 4f,
            y = bEngine.groundY - 32f,
            anchorX = bEngine.playerX,
            hp = 3,
            maxHp = 3,
        )
        bEngine.activeBoss = boss
        // prevBottom = groundY - 16f (above boss.y + 32*0.55 = groundY - 14.4f); fast fall snaps to ground in 0.04s
        bEngine.playerY = bEngine.groundY - 16f - bEngine.playerStandHeight
        bEngine.playerVy = 500f
        bEngine.onGround = false
        bEngine.update(0.04f)

        assertEquals("Boss must take stomp damage even on ground-snap frame", 2, boss.hp)
        assertEquals(0, bFb.hits)
        assertFalse(bEngine.onGround)
        assertTrue(bEngine.playerVy < -200f)

        // 3. Standing still on a platform while Swooper hits shins must NOT false-stomp
        val pFb = RecordingFeedback()
        val pEngine = GameEngine(pFb)
        pEngine.startNewRun()
        val platY = pEngine.groundY - 56f
        pEngine.platforms.add(PlatformEntity(id = 1, x = pEngine.playerX - 10f, y = platY, width = 120f))
        pEngine.playerY = platY - pEngine.playerStandHeight
        pEngine.playerVy = 0f
        pEngine.onGround = true
        pEngine.onPlatform = true
        pEngine.hazards.add(
            HazardEntity(
                x = pEngine.playerX + 4f,
                y = platY - 6f,
                width = 20f,
                height = 14f,
                type = HazardType.SWOOPER,
                baseY = platY - 6f,
                telegraphTimer = 0f,
            ),
        )
        pEngine.update(0.016f)
        assertEquals("Grounded player on platform must take damage, not false-stomp", 1, pFb.hits)
        assertEquals(0, pFb.stomps)
    }

    @Test
    fun staleJumpCancelResetAcrossRunsAndNinjaSmokeDashCannotBeFarmed() {
        val engine = GameEngine(RecordingFeedback())
        engine.hero = HeroId.NINJA
        engine.startNewRun()

        // 1. Ninja double jump grants Smoke Dash, but cancelling the jump must revoke the granted invuln/smokeDash
        engine.pressJump()
        engine.update(0.05f)
        assertEquals(0f, engine.invulnTimer, 0.001f)
        assertEquals(0f, engine.smokeDashTimer, 0.001f)

        engine.pressJump() // double jump -> Smoke Dash
        assertTrue(engine.invulnTimer >= 0.44f)
        assertTrue(engine.smokeDashTimer >= 0.44f)

        engine.update(0.016f)
        engine.cancelRecentJumpAndDuck()
        assertEquals("Cancelling Ninja double jump must revoke Smoke Dash invuln", 0f, engine.invulnTimer, 0.001f)
        assertEquals("Cancelling Ninja double jump must revoke smokeDashTimer", 0f, engine.smokeDashTimer, 0.001f)

        // 2. Prior invuln timer cannot be extended/frozen by jump-cancel
        engine.startNewRun()
        engine.pressJump()
        engine.update(0.05f)
        engine.invulnTimer = 0.20f
        engine.pressJump()
        engine.update(0.03f)
        engine.cancelRecentJumpAndDuck()
        assertTrue("Restored invuln must account for elapsed time (<= 0.17f)", engine.invulnTimer <= 0.171f)

        // 3. Stale jump timestamp from a prior run must not fire in a new run
        engine.startNewRun()
        engine.pressJump()
        engine.update(0.016f)
        // Start a brand-new run; elapsed resets to 0 while player is airborne from a manually set state
        engine.startNewRun()
        engine.onGround = false
        engine.playerY = engine.groundY - 90f
        engine.playerVy = -180f
        val yBefore = engine.playerY
        engine.cancelRecentJumpAndDuck()
        assertEquals("Stale jump-cancel from previous run must not teleport playerY", yBefore, engine.playerY, 0.01f)
        assertFalse(engine.onGround)
    }

    @Test
    fun enragedBossHighShotHitsStandingAndClearsDuckingPlayer() {
        // Standing player: pTop = groundY - 22f -> orb at groundY - 21f (span [groundY-25.5, groundY-16.5]) hits!
        val standFb = RecordingFeedback()
        val standEngine = GameEngine(standFb)
        standEngine.startNewRun()
        standEngine.bossProjectiles.add(
            BossProjectile(x = standEngine.playerX + 10f, y = standEngine.groundY - 21f, vx = 0f, size = 9f),
        )
        standEngine.update(0.016f)
        assertEquals("Enraged high shot at groundY-21f must hit standing player", 1, standFb.hits)

        // Ducking player: pTop = groundY - 13f -> orb at groundY - 21f clears cleanly!
        val duckFb = RecordingFeedback()
        val duckEngine = GameEngine(duckFb)
        duckEngine.startNewRun()
        duckEngine.setDuck(true)
        duckEngine.bossProjectiles.add(
            BossProjectile(x = duckEngine.playerX + 10f, y = duckEngine.groundY - 21f, vx = 0f, size = 9f),
        )
        duckEngine.update(0.016f)
        assertEquals("Enraged high shot at groundY-21f must clear ducking player", 0, duckFb.hits)

        // Verify enraged boss spawns projectiles exclusively at groundY-14f (low) or groundY-21f (high)
        val spawnEngine = GameEngine(RecordingFeedback())
        spawnEngine.startNewRun()
        val bossX = spawnEngine.worldWidth - 78f
        val boss = BossEntity(
            kind = BossKind.NEON_DRONE,
            x = bossX,
            y = spawnEngine.groundY - 32f,
            anchorX = bossX,
            hp = 2,
            maxHp = 4,
            stateTimer = 50f,
            enraged = true,
            projTimer = 0.01f,
        )
        spawnEngine.activeBoss = boss
        val observedHeights = mutableSetOf<Float>()
        repeat(30) {
            boss.projTimer = 0.005f
            boss.stateTimer = 50f
            spawnEngine.bossProjectiles.clear()
            spawnEngine.update(0.016f)
            spawnEngine.bossProjectiles.forEach { observedHeights.add(spawnEngine.groundY - it.y) }
        }
        assertTrue("Observed boss shot heights must include high shot at 21f: $observedHeights", observedHeights.contains(21f))
        assertTrue("Observed boss shot heights must include low shot at 14f: $observedHeights", observedHeights.contains(14f))
        assertTrue("All boss shots must be 14f or 21f above ground: $observedHeights", observedHeights.all { it == 14f || it == 21f })
    }

    @Test
    fun configureViewportShiftsXClampsCeilingAndUpdatesBeamAndPreJumpY() {
        val engine = GameEngine(RecordingFeedback())
        engine.configureViewport(isPortrait = true)
        engine.startNewRun()

        val oldPlayerX = engine.playerX
        val oldGround = engine.groundY
        val hazardOffset = 30f
        val hz = HazardEntity(x = oldPlayerX + hazardOffset, y = oldGround - 16f, width = 18f, height = 16f, type = HazardType.SPIKE)
        val col = CollectibleEntity(x = oldPlayerX + 50f, y = oldGround - 24f, type = CollectibleType.COIN)
        val plat = PlatformEntity(id = 1, x = oldPlayerX + 60f, y = oldGround - 50f, width = 60f)
        engine.hazards.add(hz)
        engine.collectibles.add(col)
        engine.platforms.add(plat)
        engine.dragonBeamTargetX = oldPlayerX + 40f
        engine.dragonBeamTargetY = oldGround - 20f

        // Place player very high in portrait so delta (-120) would go negative without ceiling clamp
        engine.playerY = 60f
        engine.onGround = false

        engine.configureViewport(isPortrait = false)
        val deltaX = engine.playerX - oldPlayerX
        assertTrue("Landscape playerX should differ from portrait", deltaX > 0f)
        assertEquals("Hazard relative X to player must stay constant on rotation", engine.playerX + hazardOffset, hz.x, 0.01f)
        assertEquals("Collectible relative X to player must stay constant on rotation", engine.playerX + 50f, col.x, 0.01f)
        assertEquals("Platform relative X to player must stay constant on rotation", engine.playerX + 60f, plat.x, 0.01f)
        assertEquals("Dragon beam target X must shift by deltaX", engine.playerX + 40f, engine.dragonBeamTargetX, 0.01f)
        assertEquals("Dragon beam target Y must shift by deltaY", engine.groundY - 20f, engine.dragonBeamTargetY, 0.01f)
        assertEquals("High airborne playerY must clamp to landscape ceiling (10f)", 10f, engine.playerY, 0.01f)

        // Jump in portrait, rotate to landscape, then cancel jump -> preJumpY must match landscape ground
        engine.configureViewport(isPortrait = true)
        engine.startNewRun()
        engine.pressJump()
        engine.update(0.016f)
        engine.configureViewport(isPortrait = false)
        engine.cancelRecentJumpAndDuck()
        assertTrue(engine.onGround)
        assertTrue(engine.ducking)
        assertEquals(engine.groundY - engine.playerDuckHeight, engine.playerY, 0.5f)
    }

    @Test
    fun themeModeToggleBackToClassicResetsZoneIndexOutsidePlaying() {
        val engine = GameEngine(RecordingFeedback())
        engine.themeMode = ThemeMode.WINTER
        assertEquals(4, engine.zoneIndex)
        engine.startNewRun()
        assertEquals(4, engine.zoneIndex)

        // Toggling themeMode during PLAYING preserves current zoneIndex
        engine.zoneIndex = 2
        engine.themeMode = ThemeMode.CLASSIC
        assertEquals(2, engine.zoneIndex)

        // Toggling outside PLAYING resets zoneIndex back to 0 for CLASSIC and 4 for WINTER/CHRISTMAS
        engine.returnToTitle()
        engine.themeMode = ThemeMode.CHRISTMAS
        assertEquals(4, engine.zoneIndex)
        engine.themeMode = ThemeMode.CLASSIC
        assertEquals(0, engine.zoneIndex)
        assertEquals("SUNLIT HIGHLANDS", engine.currentBiome().name)
        assertEquals(WeatherCondition.CLEAR, engine.effectiveWeather())
    }

    @Test
    fun nonFiniteDtIsIgnoredAndScrollXResetsAndWeatherBadgeCachesCleanly() {
        val engine = GameEngine(RecordingFeedback())
        engine.startNewRun()
        engine.update(0.016f)
        val elapsedBefore = engine.elapsed
        val scrollBefore = engine.scrollX
        val yBefore = engine.playerY
        val scoreBefore = engine.score

        engine.update(Float.NaN)
        engine.update(Float.POSITIVE_INFINITY)
        engine.update(Float.NEGATIVE_INFINITY)

        assertEquals(elapsedBefore, engine.elapsed, 0f)
        assertEquals(scrollBefore, engine.scrollX, 0f)
        assertEquals(yBefore, engine.playerY, 0f)
        assertEquals(scoreBefore, engine.score, 0f)
        assertTrue(engine.scrollX > 0f)

        engine.returnToTitle()
        assertEquals(0f, engine.scrollX, 0.001f)
        engine.update(0.05f)
        assertTrue(engine.scrollX > 0f)
        engine.startNewRun()
        assertEquals(0f, engine.scrollX, 0.001f)

        // Weather badge label caching across transitions
        engine.weatherSource = WeatherSource.AUTO
        engine.timeOfDayMode = TimeOfDayMode.DAY
        assertEquals("SUN", engine.weatherBadgeLabel())
        engine.timeOfDayMode = TimeOfDayMode.NIGHT
        assertEquals("MOON", engine.weatherBadgeLabel())
        engine.weatherSource = WeatherSource.LIVE
        engine.liveWeather = WeatherCondition.RAIN
        engine.liveTemperatureC = 14
        assertEquals("RAIN 14C", engine.weatherBadgeLabel())
        engine.liveTemperatureC = 19
        assertEquals("RAIN 19C", engine.weatherBadgeLabel())
    }

    @Test
    fun knightFourHpShieldAndSecondWindDamageChainWorks() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.hero = HeroId.KNIGHT
        engine.startNewRun()
        assertEquals(4, engine.maxHp)
        assertEquals(4, engine.hp)
        engine.hasShield = true
        engine.secondWindReady = true

        fun hitWithSpike() {
            engine.invulnTimer = 0f
            engine.hazards.clear()
            engine.hazards.add(HazardEntity(engine.playerX + 4f, engine.groundY - 16f, 18f, 16f, HazardType.SPIKE))
            engine.update(0.016f)
        }

        // Hit 1: Shield absorbs hit, HP stays 4
        hitWithSpike()
        assertFalse(engine.hasShield)
        assertEquals(4, engine.hp)
        assertEquals(GamePhase.PLAYING, engine.phase)
        assertTrue(engine.invulnTimer > 1.0f)

        // Hits 2, 3, 4: HP drops 4 -> 3 -> 2 -> 1
        hitWithSpike()
        assertEquals(3, engine.hp)
        hitWithSpike()
        assertEquals(2, engine.hp)
        hitWithSpike()
        assertEquals(1, engine.hp)
        assertEquals(GamePhase.PLAYING, engine.phase)

        // Hit 5: Second Wind saves from lethal hit and restores HP to 1
        hitWithSpike()
        assertFalse(engine.secondWindReady)
        assertEquals(1, engine.hp)
        assertEquals(GamePhase.PLAYING, engine.phase)
        assertTrue(engine.invulnTimer >= 1.7f)

        // Hit 6: Fatal Game Over
        hitWithSpike()
        assertEquals(0, engine.hp)
        assertEquals(GamePhase.GAME_OVER, engine.phase)
        assertEquals(1, fb.gameOvers)
    }

    @Test
    fun powerUpsAndMagnetRadiusPriorityWorkCleanly() {
        val engine = GameEngine(RecordingFeedback())
        engine.startNewRun()
        engine.hp = 1
        engine.magnetBonusSec = 6f

        fun collect(type: CollectibleType) {
            engine.collectibles.clear()
            engine.collectibles.add(CollectibleEntity(engine.playerX + 10f, engine.playerY + 10f, type))
            engine.update(0.016f)
        }

        collect(CollectibleType.SHIELD)
        assertTrue(engine.hasShield)
        collect(CollectibleType.HEART)
        assertEquals(2, engine.hp)
        collect(CollectibleType.HEART)
        assertEquals(3, engine.hp)
        collect(CollectibleType.HEART) // capped at maxHp
        assertEquals(engine.maxHp, engine.hp)
        collect(CollectibleType.MAGNET)
        assertTrue("Magnet duration must include upgrade bonus (9 + 6 = 15s)", engine.magnetTimer > 14.5f)
        collect(CollectibleType.DOUBLE_SCORE)
        assertTrue(engine.doubleScoreTimer > 9.5f)
        collect(CollectibleType.SLOW_MO)
        assertTrue(engine.slowMoTimer > 5.5f)
        collect(CollectibleType.TURBO_DASH)
        assertTrue(engine.turboTimer > 4.0f)

        // Magnet radius priority: magnetTimer (125) > FOX (95) > gadget (80) > LILY (58) > none (0)
        fun coinPulledAtDistance(distX: Float, setup: GameEngine.() -> Unit): Boolean {
            val e = GameEngine(RecordingFeedback())
            e.startNewRun()
            e.setup()
            e.collectibles.clear()
            val pCx = e.playerX + e.playerWidth / 2f
            val pCy = e.playerY + e.currentPlayerHeight() / 2f
            val coin = CollectibleEntity(pCx + distX, pCy, CollectibleType.COIN)
            e.collectibles.add(coin)
            val expectedUnpulledX = coin.x - e.currentSpeed * 0.016f
            e.update(0.016f)
            // If pulled toward player, coin.x moves further left than pure scroll
            return coin.x < expectedUnpulledX - 1.5f
        }

        assertFalse("No magnet source should not pull coin at 50px", coinPulledAtDistance(50f) {})
        assertTrue("Lily should pull coin at 50px (<58)", coinPulledAtDistance(50f) { hero = HeroId.LILY })
        assertFalse("Lily should not pull coin at 70px (>58)", coinPulledAtDistance(70f) { hero = HeroId.LILY })
        assertTrue("Magnet gadget should pull coin at 70px (<80)", coinPulledAtDistance(70f) { gadgetMagnetActive = true })
        assertFalse("Magnet gadget should not pull coin at 88px (>80)", coinPulledAtDistance(88f) { gadgetMagnetActive = true })
        assertTrue("Fox pet should pull coin at 88px (<95)", coinPulledAtDistance(88f) { pet = PetId.FOX })
        assertFalse("Fox pet should not pull coin at 110px (>95)", coinPulledAtDistance(110f) { pet = PetId.FOX })
        assertTrue("Active Magnet power-up should pull coin at 110px (<125)", coinPulledAtDistance(110f) { magnetTimer = 5f })
    }

    @Test
    fun runLoadoutAppliesAllPerksCosmeticsAndHardcoreHpClampCleanly() {
        val engine = GameEngine(RecordingFeedback())
        val customCfg = CustomHeroConfig(hairIndex = 2, tunicIndex = 3, scarfIndex = 1, bootsIndex = 4, isFemale = true, skinIndex = 2)

        // 1. Default loadout preserves cosmetics already configured on the engine
        engine.hat = HatId.SANTA
        engine.cape = CapeId.HERO
        engine.trailId = TrailId.EMBER
        engine.customHero = customCfg
        engine.startNewRun(RunLoadout.DEFAULT)

        assertEquals(HatId.SANTA, engine.hat)
        assertEquals(CapeId.HERO, engine.cape)
        assertEquals(TrailId.EMBER, engine.trailId)
        assertEquals(customCfg, engine.customHero)
        assertEquals(2, engine.maxJumps)
        assertEquals(3, engine.maxHp)
        assertFalse(engine.hasShield)
        assertFalse(engine.secondWindReady)
        assertEquals(0f, engine.score, 0.001f)

        // 2. Full RunLoadout propagates every perk, upgrade, timer, and cosmetic override
        val customCfg2 = CustomHeroConfig(hairIndex = 4, tunicIndex = 5, scarfIndex = 2, bootsIndex = 1, isFemale = false, skinIndex = 3)
        val loadout = RunLoadout(
            maxJumps = 3,
            extraHearts = 1,
            startShield = true,
            secondWindReady = true,
            gadgetMagnetActive = true,
            gadgetScoreBoostActive = true,
            doubleCoins = true,
            startTurboSec = GameEngine.TURBO_DASH_DURATION,
            startMagnetSec = 14f,
            startingScore = 150f,
            magnetBonusSec = 6f,
            coinValueMult = 1.4f,
            invulnBonusSec = 0.8f,
            hat = HatId.CROWN,
            cape = CapeId.WINGS,
            trailId = TrailId.RAINBOW,
            customHero = customCfg2,
        )
        engine.hero = HeroId.KNIGHT
        engine.mode = GameMode.ENDLESS
        engine.startNewRun(loadout)

        assertEquals(3, engine.maxJumps)
        assertEquals(3, engine.jumpsRemaining)
        assertEquals(5, engine.maxHp)
        assertEquals(5, engine.hp)
        assertTrue(engine.hasShield)
        assertTrue(engine.secondWindReady)
        assertTrue(engine.gadgetMagnetActive)
        assertTrue(engine.gadgetScoreBoostActive)
        assertTrue(engine.doubleCoinsRunActive)
        assertEquals(GameEngine.TURBO_DASH_DURATION, engine.turboTimer, 0.001f)
        assertEquals(14f, engine.magnetTimer, 0.001f)
        assertEquals(150f, engine.score, 0.001f)
        assertEquals(6f, engine.magnetBonusSec, 0.001f)
        assertEquals(1.4f, engine.coinValueMult, 0.001f)
        assertEquals(0.8f, engine.invulnBonusSec, 0.001f)
        assertEquals(HatId.CROWN, engine.hat)
        assertEquals(CapeId.WINGS, engine.cape)
        assertEquals(TrailId.RAINBOW, engine.trailId)
        assertEquals(customCfg2, engine.customHero)

        // 3. Hardcore mode clamps maxHp/hp to 1 even when extraHearts > 0
        engine.mode = GameMode.HARDCORE
        engine.startNewRun(loadout)
        assertEquals(1, engine.maxHp)
        assertEquals(1, engine.hp)
        assertTrue(engine.hasShield)
        assertTrue(engine.doubleCoinsRunActive)
        assertEquals(GameEngine.TURBO_DASH_DURATION, engine.turboTimer, 0.001f)
    }

    @Test
    fun runSnapshotCapturesActiveRelicsDashesAndChallengeMetadata() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        val spec = ChallengeSpec(
            seed = 20261205,
            mode = GameMode.HARDCORE,
            startLevel = 2,
            hero = HeroId.VOLT,
            targetScore = 100,
        )
        engine.startChallengeRun(spec, RunLoadout(startingRelics = listOf(RelicId.BOUNCY_SOLE, RelicId.MIDAS_MAGNET)))
        assertTrue(engine.tryAirDash())
        engine.invulnTimer = 0f
        engine.dashTimer = 0f
        engine.score = 150f
        engine.update(0.016f)
        assertTrue(engine.challengeBeaten)

        engine.hazards.add(HazardEntity(engine.playerX + 4f, engine.groundY - 16f, 18f, 16f, HazardType.SPIKE))
        engine.update(0.016f)

        assertEquals(GamePhase.GAME_OVER, engine.phase)
        val snap = fb.lastSnapshot!!
        assertEquals(listOf(RelicId.BOUNCY_SOLE, RelicId.MIDAS_MAGNET), snap.activeRelics)
        assertEquals(1, snap.dashes)
        assertEquals(ChallengeCodec.encode(spec), snap.challengeCode)
        assertTrue(snap.challengeBeaten)
    }

    @Test
    fun movingPlatformsOscillateAndCarryStandingPlayerVerticallyAndHorizontally() {
        // 1. Vertical moving platform carries standing player up & down
        val eVert = GameEngine(RecordingFeedback())
        eVert.startNewRun()
        val vPlat = PlatformEntity(
            id = 101,
            x = eVert.playerX - 10f,
            y = eVert.groundY - 56f,
            width = 160f,
            kind = PlatformKind.MOVING,
            originX = eVert.playerX - 10f,
            originY = eVert.groundY - 56f,
            patrolAxis = 1,
            patrolAmp = 18f,
            patrolSpeed = 4.0f,
            patrolPhase = 0f,
        )
        eVert.platforms.add(vPlat)
        // Drop onto platform
        eVert.playerY = vPlat.y - eVert.playerStandHeight - 2f
        eVert.playerVy = 220f
        eVert.onGround = false
        eVert.update(0.016f)
        assertTrue("Player must land on moving platform", eVert.onPlatform)
        val yAfterLand = eVert.playerY

        // Advance several frames as sin(phase) rises -> platform & player move together
        repeat(10) { eVert.update(0.016f) }
        assertTrue("Player should stay on vertical moving platform", eVert.onPlatform)
        assertEquals(vPlat.y - eVert.playerStandHeight, eVert.playerY, 0.5f)
        assertTrue("Vertical moving platform must move playerY", kotlin.math.abs(eVert.playerY - yAfterLand) > 4f)

        // 2. Horizontal moving platform carries standing player horizontally
        val eHoriz = GameEngine(RecordingFeedback())
        eHoriz.startNewRun()
        val hPlat = PlatformEntity(
            id = 102,
            x = eHoriz.playerX - 10f,
            y = eHoriz.groundY - 50f,
            width = 180f,
            kind = PlatformKind.MOVING,
            originX = eHoriz.playerX - 10f,
            originY = eHoriz.groundY - 50f,
            patrolAxis = 0,
            patrolAmp = 24f,
            patrolSpeed = 4.0f,
            patrolPhase = 0f,
        )
        eHoriz.platforms.add(hPlat)
        eHoriz.playerY = hPlat.y - eHoriz.playerStandHeight - 2f
        eHoriz.playerVy = 220f
        eHoriz.onGround = false
        eHoriz.update(0.016f)
        assertTrue(eHoriz.onPlatform)
        val xAfterLand = eHoriz.playerX
        repeat(8) { eHoriz.update(0.016f) }
        assertTrue("Horizontal moving platform must carry playerX", eHoriz.playerX > xAfterLand + 4f)
    }

    @Test
    fun zipRailLatchGrindSpeedBoostJumpExitAndDuckDropWorkCleanly() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.startNewRun()
        val normalSpeed = engine.currentSpeed

        val railY = engine.groundY - 78f
        val rail = PlatformEntity(
            id = 201,
            x = engine.playerX - 10f,
            y = railY,
            width = 240f,
            height = 6f,
            kind = PlatformKind.ZIP_RAIL,
        )
        engine.platforms.add(rail)

        // Jump upward into the overhead Zip-Rail
        engine.playerY = railY + 4f
        engine.playerVy = -260f
        engine.onGround = false
        engine.update(0.016f)

        assertTrue("Jumping into Zip-Rail must latch and set grinding=true", engine.grinding)
        assertEquals(1, fb.railGrinds)
        assertEquals(railY - engine.playerStandHeight, engine.playerY, 0.5f)

        // Grinding builds runGrindMeters and increases speed by +15%
        repeat(15) { engine.update(0.016f) }
        assertTrue("Grinding must accumulate runGrindMeters", engine.runGrindMeters > 1.5f)
        assertTrue("Grinding must boost speed above normal run speed", engine.currentSpeed > normalSpeed * 1.08f)

        // Jumping exits Zip-Rail with crisp upward impulse
        engine.pressJump()
        assertFalse("Jumping must exit Zip-Rail", engine.grinding)
        assertTrue("Zip-Rail jump must impart strong upward velocity", engine.playerVy <= GameEngine.ZIP_RAIL_JUMP_VELOCITY + 5f)

        // Re-latch onto a fresh rail and duck to drop cleanly
        val rail2 = PlatformEntity(
            id = 202,
            x = engine.playerX - 10f,
            y = railY,
            width = 240f,
            height = 6f,
            kind = PlatformKind.ZIP_RAIL,
        )
        engine.platforms.clear()
        engine.platforms.add(rail2)
        // Wait out brief detach cooldown
        repeat(15) { engine.update(0.016f) }
        rail2.x = engine.playerX - 10f
        engine.playerY = railY + 2f
        engine.playerVy = -200f
        engine.onGround = false
        engine.update(0.016f)
        assertTrue("Player must re-latch onto second Zip-Rail", engine.grinding)

        engine.setDuck(true)
        assertFalse("Ducking must drop off Zip-Rail cleanly", engine.grinding)
        assertTrue("Duck drop must give downward velocity", engine.playerVy > 0f)
    }

    @Test
    fun bubbleGeyserLiftsPlayerUpwardWhileActiveAndCyclesCleanly() {
        val engine = GameEngine(RecordingFeedback())
        engine.startOdysseyStage(6)
        val startY = engine.playerY
        val geyser = GeyserEntity(x = engine.playerX - 2f, width = 48f, cycleTimer = 0f, active = true)
        engine.geysers.add(geyser)

        repeat(10) {
            geyser.x = engine.playerX - 2f // keep centered under player
            engine.update(0.016f)
        }
        assertFalse("Active bubble geyser must lift player off ground", engine.onGround)
        assertTrue("Active bubble geyser must bias playerVy upward", engine.playerVy < 0f)
        assertTrue("Active bubble geyser must lift playerY upward", engine.playerY < startY - 6f)

        // Advancing past GEYSER_ACTIVE_DURATION toggles geyser inactive
        repeat(110) {
            geyser.x = engine.worldWidth * 0.5f
            engine.update(0.016f)
        }
        assertFalse("Geyser must cycle inactive after active duration", geyser.active)
    }

    @Test
    fun windGustsAffectSpeedAndJumpMomentumWhileTerraGolemIsHeadwindImmune() {
        // Tailwind boosts speed
        val tailEngine = GameEngine(RecordingFeedback())
        tailEngine.startNewRun()
        val calmSpeed = tailEngine.currentSpeed
        tailEngine.windDirection = 1
        tailEngine.windActiveTimer = 2.0f
        repeat(20) { tailEngine.update(0.016f) }
        assertTrue("Tailwind must boost run speed", tailEngine.currentSpeed > calmSpeed * 1.06f)

        // Headwind slows Stride & resists jump impulse, while Terra Golem is 100% immune
        val stride = GameEngine(RecordingFeedback())
        stride.hero = HeroId.STRIDE
        stride.startNewRun()
        stride.windDirection = -1
        stride.windActiveTimer = 2.0f

        val golem = GameEngine(RecordingFeedback())
        golem.hero = HeroId.GOLEM
        golem.startNewRun()
        golem.windDirection = -1
        golem.windActiveTimer = 2.0f

        repeat(20) {
            stride.update(0.016f)
            golem.update(0.016f)
        }
        assertTrue("Terra Golem must be immune to headwind slowdown compared to Stride", golem.currentSpeed > stride.currentSpeed + 10f)

        stride.pressJump()
        golem.pressJump()
        assertTrue("Headwind must resist Stride jump velocity while Golem keeps full jump", golem.playerVy < stride.playerVy - 15f)

        // Completing a wind gust increments runWindGustsSurvived
        golem.windActiveTimer = 0.01f
        golem.update(0.016f)
        assertEquals(1, golem.runWindGustsSurvived)
        assertEquals(0, golem.windDirection)
    }

    @Test
    fun abyssKrakenAndChronoAutomatonBoomerangProjectilesWorkCleanly() {
        // 1. Abyss Kraken fires twin ink orbs
        val kEngine = GameEngine(RecordingFeedback())
        kEngine.startNewRun()
        val kraken = BossEntity(
            kind = BossKind.ABYSS_KRAKEN,
            x = kEngine.worldWidth - 78f,
            y = kEngine.groundY - 32f,
            anchorX = kEngine.worldWidth - 78f,
            stateTimer = 20f,
            projTimer = 0.01f,
        )
        kEngine.activeBoss = kraken
        kEngine.update(0.016f)
        assertEquals("Abyss Kraken must fire twin ink orbs", 2, kEngine.bossProjectiles.size)

        // 2. Chrono Automaton fires returning boomerang gear-saws that reverse vx after 0.65s
        val cEngine = GameEngine(RecordingFeedback())
        cEngine.startNewRun()
        val auto = BossEntity(
            kind = BossKind.CHRONO_AUTOMATON,
            x = cEngine.worldWidth - 78f,
            y = cEngine.groundY - 32f,
            anchorX = cEngine.worldWidth - 78f,
            stateTimer = 20f,
            projTimer = 0.01f,
        )
        cEngine.activeBoss = auto
        cEngine.update(0.016f)
        assertEquals(1, cEngine.bossProjectiles.size)
        val gear = cEngine.bossProjectiles.first()
        assertTrue("Chrono Automaton projectile must be returning=true", gear.returning)
        assertTrue("Initial gear velocity must travel left", gear.vx < 0f)
        assertFalse(gear.reversed)

        // Keep gear safely inside viewport and tick past 0.65s
        gear.x = cEngine.worldWidth * 0.7f
        gear.y = cEngine.groundY - 120f
        repeat(45) {
            auto.projTimer = 5f
            auto.stateTimer = 20f
            cEngine.update(0.016f)
        }
        assertTrue("Boomerang gear-saw must reverse after 0.65s", gear.reversed)
        assertTrue("Reversed boomerang gear-saw must travel right (vx > 0)", gear.vx > 0f)
    }

    @Test
    fun omegaEclipseTransitionsAcrossThreePhasesAndIncrementsEndlessLoopOnKo() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.mode = GameMode.ENDLESS
        engine.startNewRun()
        assertEquals(1, engine.odysseyLoop)

        val omega = BossEntity(
            kind = BossKind.OMEGA_ECLIPSE,
            x = engine.worldWidth - 78f,
            y = engine.groundY - 32f,
            anchorX = engine.worldWidth - 78f,
            hp = 8,
            maxHp = 8,
            stateTimer = 30f,
            projTimer = 30f,
        )
        engine.activeBoss = omega
        assertEquals(1, engine.omegaPhase)

        // Drop HP to 5 -> Phase 2 + spawns crumbling platform arena + callback
        omega.hp = 5
        engine.update(0.016f)
        assertEquals(2, engine.omegaPhase)
        assertTrue("Phase 2 must spawn crumbling arena platforms", engine.platforms.any { it.kind == PlatformKind.CRUMBLING })
        assertEquals(listOf(2), fb.omegaPhases)

        // Drop HP to 2 -> Phase 3 + enraged + callback
        omega.hp = 2
        engine.update(0.016f)
        assertEquals(3, engine.omegaPhase)
        assertTrue("Phase 3 must enrage Omega Eclipse", omega.enraged)
        assertEquals(listOf(2, 3), fb.omegaPhases)

        // Phase 3 fires 3-orb barrage
        omega.projTimer = 0.005f
        engine.bossProjectiles.clear()
        engine.update(0.016f)
        assertEquals("Omega Phase 3 must fire 3-orb barrage", 3, engine.bossProjectiles.size)

        // KO Omega Eclipse -> +1500 score, +50C, omegaDefeated, onOdysseyVictory, odysseyLoop++
        val coinsBefore = engine.runCoins
        val scoreBefore = engine.score
        omega.hp = 1
        omega.x = engine.playerX
        omega.y = engine.groundY - omega.height
        engine.playerY = omega.y - engine.playerStandHeight + 3f
        engine.playerVy = 220f
        engine.onGround = false
        engine.bossProjectiles.clear()
        engine.update(0.016f)

        assertTrue(engine.omegaDefeatedThisRun)
        assertEquals(1, engine.runOmegasDefeated)
        assertEquals(2, engine.odysseyLoop)
        assertEquals(1, fb.odysseyVictories)
        assertEquals(coinsBefore + GameEngine.OMEGA_BOSS_BONUS_COINS, engine.runCoins)
        assertTrue("Omega KO must award at least +1500 score", engine.score >= scoreBefore + 1500f)
    }

    @Test
    fun boostRingRefreshesDashBuildsTrickChainAndEmitsAfterimages() {
        val fb = RecordingFeedback()
        val engine = GameEngine(fb)
        engine.startNewRun()
        engine.dashCooldown = 1.6f
        engine.onGround = false
        engine.playerY = engine.groundY - 68f
        engine.playerVy = 15f
        val pCx = engine.playerX + engine.playerWidth * 0.5f
        val pCy = engine.playerY + engine.currentPlayerHeight() * 0.5f
        engine.collectibles.add(
            CollectibleEntity(
                x = pCx + 4f,
                y = pCy,
                type = CollectibleType.BOOST_RING,
                bobPhase = 0f,
            ),
        )

        engine.update(0.016f)

        assertEquals(1, engine.boostRingsPassed)
        assertEquals(1, fb.boostRings)
        assertEquals(0f, engine.dashCooldown, 0.001f)
        assertTrue("Boost Ring must surge vxImpulse", engine.physicsEngine.vxImpulse >= 60f)
        assertTrue("Boost Ring must activate boostRingTimer", engine.boostRingTimer > 0.4f)
        assertEquals(1, engine.trickChain)
        assertEquals("BOOST RING!", engine.lastTrickLabel)
        assertTrue("Boost Ring must emit a pooled Afterimage", engine.afterimages.any { it.active })
    }
}
