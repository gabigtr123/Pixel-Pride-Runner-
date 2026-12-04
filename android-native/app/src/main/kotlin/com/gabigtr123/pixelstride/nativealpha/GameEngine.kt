package com.gabigtr123.pixelstride.nativealpha

import java.time.LocalDate
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

interface EngineFeedback {
    fun onJump(isDouble: Boolean)
    fun onCoin(combo: Int = 1)
    fun onStomp()
    fun onPowerUp()
    fun onZap()
    fun onHit()
    fun onBossKo()
    fun onBiomeChanged(zoneIndex: Int)
    fun onBossActiveChanged(active: Boolean)
    fun onGameOver(snapshot: RunSnapshot)
}

class GameEngine(private val feedback: EngineFeedback) {
    // Virtual pixel viewport (dynamically switches between Portrait 300x520 and Landscape 480x270)
    var worldWidth: Float = 300f
        private set
    var worldHeight: Float = 520f
        private set
    var groundY: Float = 340f
        private set

    var phase: GamePhase = GamePhase.TITLE
    var hero: HeroId = HeroId.STRIDE
    var pet: PetId = PetId.NONE
    var hat: HatId = HatId.NONE
    var cape: CapeId = CapeId.NONE
    var trailId: TrailId = TrailId.CLASSIC
    var customHero: CustomHeroConfig = CustomHeroConfig()
    var mode: GameMode = GameMode.ENDLESS

    // Active run perk flags (populated from Gadgets, Boosters, Upgrades & Streak on startNewRun)
    var maxJumps: Int = 2
    var secondWindReady: Boolean = false
    var gadgetMagnetActive: Boolean = false
    var gadgetScoreBoostActive: Boolean = false
    var doubleCoinsRunActive: Boolean = false
    var magnetBonusSec: Float = 0f
    var coinValueMult: Float = 1f
    var invulnBonusSec: Float = 0f
    private var trailTimer: Float = 0f

    // Weather & Time-of-Day state
    var weatherSource: WeatherSource = WeatherSource.AUTO
    var manualWeather: WeatherCondition = WeatherCondition.RAIN
    var liveWeather: WeatherCondition? = null
    var liveIsDay: Boolean? = null
    var liveLocationName: String = ""
    var liveTemperatureC: Int? = null
    var timeOfDayMode: TimeOfDayMode = TimeOfDayMode.AUTO
    var weatherStatusMsg: String? = null

    // Mini Dragon zap beam state
    var dragonZapTimer: Float = 20f
    var dragonBeamTimer: Float = 0f
    var dragonBeamTargetX: Float = 0f
    var dragonBeamTargetY: Float = 0f

    // Player state
    var playerX: Float = 48f
    var playerY: Float = 0f
    var playerVy: Float = 0f
    val playerWidth: Float = 22f
    val playerStandHeight: Float = 24f
    val playerDuckHeight: Float = 15f
    var ducking: Boolean = false
    var onGround: Boolean = true
    var jumpsRemaining: Int = 2
    var coyoteTimer: Float = 0f
    var jumpBufferTimer: Float = 0f
    var jumpCutActive: Boolean = false
    var airStompChain: Int = 0
    var invulnTimer: Float = 0f
    var hurtBlinkTimer: Float = 0f
    var smokeDashTimer: Float = 0f
    var hp: Int = 3
    var maxHp: Int = 3
    var hasShield: Boolean = false

    // Power-up timers
    var magnetTimer: Float = 0f
    var doubleScoreTimer: Float = 0f
    var slowMoTimer: Float = 0f
    var turboTimer: Float = 0f

    // Run metrics
    var score: Float = 0f
    var bestScore: Int = 0
    val modeBestScores: MutableMap<GameMode, Int> = GameMode.entries.associateWith { 0 }.toMutableMap()
    var bestDistance: Int = 0
    var runStartBestDistance: Int = 0
    var bestDistanceFlagPassed: Boolean = false
    var totalCoins: Int = 0
    var runCoins: Int = 0
    var distance: Float = 0f
    var stomps: Int = 0
    var closeCalls: Int = 0

    fun bestScoreForMode(m: GameMode = mode): Int = modeBestScores[m] ?: 0

    fun recordModeBestScore(m: GameMode, value: Int) {
        val safe = value.coerceAtLeast(0)
        if (safe > (modeBestScores[m] ?: 0)) {
            modeBestScores[m] = safe
        }
        if (safe > bestScore) {
            bestScore = safe
        }
    }
    var bossesDefeated: Int = 0
    var elapsed: Float = 0f
    var scrollX: Float = 0f
    var currentSpeed: Float = 165f
    var level: Int = 1
    var zoneIndex: Int = 0
    var screenShake: Float = 0f
    var shakePhase: Float = 0f
    var hitstopTimer: Float = 0f
    var playerScaleX: Float = 1f
    var playerScaleY: Float = 1f
    var holdingJump: Boolean = false
    var themeMode: ThemeMode = ThemeMode.CLASSIC
    var winterTheme: Boolean
        get() = themeMode == ThemeMode.WINTER
        set(value) {
            themeMode = when {
                value -> ThemeMode.WINTER
                themeMode == ThemeMode.WINTER -> ThemeMode.CLASSIC
                else -> themeMode
            }
        }
    val christmasTheme: Boolean
        get() = themeMode == ThemeMode.CHRISTMAS
    var krampusDefeatedThisRun: Boolean = false
    var reindeerGiftTimer: Float = 10f
    var onPlatform: Boolean = false
    var combo: Int = 1
    var comboTimer: Float = 0f
    var bannerText: String? = null
    var bannerTimer: Float = 0f
    var bannerColor: Int = 0xFFFFE05C.toInt()
    var lastRun: RunSnapshot? = null
    private var previousBestBeforeRun: Int = 0
    private var runRng: Random = Random.Default

    // World entities
    val platforms = mutableListOf<PlatformEntity>()
    val hazards = mutableListOf<HazardEntity>()
    val collectibles = mutableListOf<CollectibleEntity>()
    val bossProjectiles = mutableListOf<BossProjectile>()
    val particles = mutableListOf<Particle>()
    val floatingTexts = mutableListOf<FloatingText>()
    var activeBoss: BossEntity? = null

    private var hazardSpawnTimer: Float = 1.6f
    private var collectibleSpawnTimer: Float = 0.8f
    private var platformSpawnTimer: Float = 3.6f
    private var nextPlatformId: Int = 1
    private var nextBossTime: Float = 90f

    init {
        configureViewport(isPortrait = true)
        playerY = groundY - playerStandHeight
    }

    fun configureViewport(isPortrait: Boolean) {
        val oldGround = groundY
        if (isPortrait) {
            worldWidth = 300f
            worldHeight = 520f
            groundY = 340f
            playerX = 48f
        } else {
            worldWidth = 480f
            worldHeight = 270f
            groundY = 220f
            playerX = 76f
        }
        val delta = groundY - oldGround
        if (delta != 0f) {
            playerY += delta
            if (playerY > groundY - currentPlayerHeight()) {
                playerY = groundY - currentPlayerHeight()
            }
            for (plat in platforms) {
                plat.y += delta
            }
            for (hz in hazards) {
                hz.y += delta
                hz.baseY += delta
            }
            for (col in collectibles) {
                col.y += delta
            }
            for (proj in bossProjectiles) {
                proj.y += delta
            }
            for (p in particles) {
                p.y += delta
            }
            for (ft in floatingTexts) {
                ft.y += delta
            }
        }
        activeBoss?.let {
            it.y = groundY - it.height
            it.anchorX = if (isPortrait) worldWidth - 78f else worldWidth - 110f
        }
    }

    fun currentPlayerHeight(): Float = if (ducking && onGround) playerDuckHeight else playerStandHeight

    fun currentBiome(): BiomePalette = when (themeMode) {
        ThemeMode.CHRISTMAS -> CHRISTMAS_BIOME_PALETTE
        ThemeMode.WINTER -> WINTER_BIOME_PALETTE
        ThemeMode.CLASSIC -> BIOMES[zoneIndex % BIOMES.size]
    }

    fun effectiveWeather(): WeatherCondition {
        return when (weatherSource) {
            WeatherSource.MANUAL -> manualWeather
            WeatherSource.LIVE -> liveWeather ?: WeatherCondition.CLEAR
            WeatherSource.AUTO -> if (winterTheme || christmasTheme || zoneIndex % BIOMES.size == 4) WeatherCondition.SNOW else WeatherCondition.CLEAR
        }
    }

    fun weatherBadgeLabel(): String {
        val cond = effectiveWeather()
        val badge = if (cond == WeatherCondition.CLEAR && nightFactor() >= 0.62f) "MOON" else cond.badge
        return if (weatherSource == WeatherSource.LIVE && liveTemperatureC != null) {
            "$badge ${liveTemperatureC}C"
        } else {
            badge
        }
    }

    fun nightFactor(): Float {
        return when (timeOfDayMode) {
            TimeOfDayMode.DAY -> 0f
            TimeOfDayMode.NIGHT -> 1f
            TimeOfDayMode.AUTO -> {
                if (weatherSource == WeatherSource.LIVE && liveIsDay != null) {
                    if (liveIsDay == true) 0f else 1f
                } else {
                    0.5f - 0.5f * cos((elapsed / 30f) * Math.PI.toFloat() * 2f)
                }
            }
        }
    }

    fun startNewRun(meta: MetaProgressionManager? = null) {
        phase = GamePhase.PLAYING
        val isHardcore = mode == GameMode.HARDCORE
        val (headStart, extraHeart, doubleCoins) = meta?.consumeRunBoosters(isHardcore = isHardcore) ?: Triple(false, false, false)
        val streak = meta?.streakDays ?: 1
        maxJumps = if (meta?.hasGadget(GadgetId.TRIPLE_JUMP) == true) 3 else 2
        secondWindReady = meta?.hasGadget(GadgetId.SECOND_WIND) == true
        gadgetMagnetActive = meta?.hasGadget(GadgetId.COIN_MAGNET) == true
        gadgetScoreBoostActive = meta?.hasGadget(GadgetId.SCORE_BOOST) == true
        doubleCoinsRunActive = doubleCoins
        if (meta != null) {
            hat = meta.equippedHat
            cape = meta.equippedCape
            trailId = meta.equippedTrail
            customHero = meta.customHero
            magnetBonusSec = meta.upgradeLevel(UpgradeId.MAGNET_DURATION) * 3f
            coinValueMult = 1f + meta.upgradeLevel(UpgradeId.COIN_VALUE) * 0.20f
            invulnBonusSec = meta.upgradeLevel(UpgradeId.SHIELD_INVULN) * 0.4f
        } else {
            magnetBonusSec = 0f
            coinValueMult = 1f
            invulnBonusSec = 0f
        }
        trailTimer = 0f

        val baseHp = if (isHardcore) 1 else hero.maxHp
        maxHp = if (extraHeart && !isHardcore) baseHp + 1 else baseHp
        hp = maxHp
        hasShield = (meta?.hasGadget(GadgetId.SHIELD_START) == true) || streak >= 3
        magnetTimer = if (streak >= 5) 8f + magnetBonusSec else 0f
        doubleScoreTimer = 0f
        slowMoTimer = 0f
        turboTimer = if (headStart) 4.5f else 0f
        score = if (streak >= 2) 150f else 0f
        runCoins = 0
        distance = 0f
        stomps = 0
        closeCalls = 0
        bossesDefeated = 0
        krampusDefeatedThisRun = false
        reindeerGiftTimer = 10f
        elapsed = 0f
        level = 1
        zoneIndex = if (themeMode != ThemeMode.CLASSIC) 4 else 0
        currentSpeed = if (isHardcore) 205f else 165f
        previousBestBeforeRun = bestScore
        runStartBestDistance = bestDistance
        bestDistanceFlagPassed = false
        runRng = if (mode == GameMode.DAILY) {
            val dateStr = LocalDate.now().toString()
            var hash = 2166136261L
            for (ch in dateStr) {
                hash = (hash xor ch.code.toLong()) * 16777619L
            }
            Random(hash)
        } else {
            Random.Default
        }

        playerVy = 0f
        ducking = false
        onGround = true
        onPlatform = false
        jumpsRemaining = maxJumps
        coyoteTimer = 0f
        jumpBufferTimer = 0f
        jumpCutActive = false
        airStompChain = 0
        invulnTimer = 0f
        hurtBlinkTimer = 0f
        smokeDashTimer = 0f
        screenShake = 0f
        hitstopTimer = 0f
        playerScaleX = 1f
        playerScaleY = 1f
        holdingJump = false
        combo = 1
        comboTimer = 0f
        bannerText = if (mode == GameMode.DAILY) "DAILY SEED · ${LocalDate.now()}" else null
        bannerTimer = if (mode == GameMode.DAILY) 2.2f else 0f
        bannerColor = 0xFF78E8FF.toInt()
        playerY = groundY - playerStandHeight

        platforms.clear()
        hazards.clear()
        collectibles.clear()
        bossProjectiles.clear()
        particles.clear()
        floatingTexts.clear()
        activeBoss = null

        hazardSpawnTimer = 1.8f
        collectibleSpawnTimer = 0.7f
        platformSpawnTimer = 3.4f
        nextBossTime = if (mode == GameMode.BOSS_RUSH) 5f else 90f
        dragonZapTimer = 12f
        dragonBeamTimer = 0f
        feedback.onBiomeChanged(zoneIndex)
        feedback.onBossActiveChanged(false)
    }

    fun pressJump() {
        if (phase == GamePhase.PLAYING) {
            holdingJump = true
            jumpBufferTimer = 0.12f
            tryConsumeJump()
        }
    }

    fun releaseJump() {
        holdingJump = false
        if (phase == GamePhase.PLAYING && playerVy < JUMP_CUT_MIN_VY) {
            playerVy *= JUMP_CUT_MULTIPLIER
            jumpCutActive = true
        }
    }

    private var preJumpY: Float = 0f
    private var preJumpOnGround: Boolean = true
    private var preJumpOnPlatform: Boolean = false
    private var preJumpJumps: Int = 2
    private var lastGroundJumpElapsed: Float = -10f

    fun setDuck(active: Boolean) {
        if (!active) {
            val wasDuck = ducking
            ducking = false
            if (phase == GamePhase.PLAYING && onGround && !onPlatform && wasDuck) {
                playerY = groundY - currentPlayerHeight()
            }
            return
        }
        if (phase != GamePhase.PLAYING) return
        val wasDuck = ducking
        ducking = true
        if (onPlatform) {
            onPlatform = false
            onGround = false
            jumpCutActive = false
            playerY += 4f
            playerVy = FAST_FALL_MIN_VY
        } else if (!onGround && playerVy < FAST_FALL_MIN_VY) {
            playerVy = FAST_FALL_MIN_VY
        } else if (onGround && !onPlatform && !wasDuck) {
            playerY = groundY - currentPlayerHeight()
        }
    }

    /**
     * Cancels a jump that fired within the last 95ms (e.g. when the user starts a Swipe-Down gesture)
     * and transitions directly into Duck / platform drop-through without an accidental hop.
     */
    fun cancelRecentJumpAndDuck() {
        if (phase != GamePhase.PLAYING) return
        holdingJump = false
        jumpBufferTimer = 0f
        jumpCutActive = false
        if (elapsed - lastGroundJumpElapsed <= 0.10f && playerVy < 0f) {
            onGround = preJumpOnGround
            onPlatform = preJumpOnPlatform
            jumpsRemaining = preJumpJumps
            playerY = preJumpY
            playerVy = 0f
            playerScaleX = 1f
            playerScaleY = 1f
        }
        setDuck(true)
    }

    fun togglePause() {
        phase = when (phase) {
            GamePhase.PLAYING -> GamePhase.PAUSED
            GamePhase.PAUSED -> GamePhase.PLAYING
            else -> phase
        }
    }

    fun returnToTitle() {
        phase = GamePhase.TITLE
        platforms.clear()
        hazards.clear()
        collectibles.clear()
        bossProjectiles.clear()
        particles.clear()
        floatingTexts.clear()
        activeBoss = null
        feedback.onBossActiveChanged(false)
        screenShake = 0f
        shakePhase = 0f
        hitstopTimer = 0f
        playerScaleX = 1f
        playerScaleY = 1f
        holdingJump = false
        jumpCutActive = false
        airStompChain = 0
        invulnTimer = 0f
        hurtBlinkTimer = 0f
        smokeDashTimer = 0f
        magnetTimer = 0f
        doubleScoreTimer = 0f
        slowMoTimer = 0f
        turboTimer = 0f
        dragonBeamTimer = 0f
        hasShield = false
        ducking = false
        onGround = true
        onPlatform = false
        combo = 1
        comboTimer = 0f
        bannerText = null
        bannerTimer = 0f
        playerVy = 0f
        level = 1
        distance = 0f
        zoneIndex = if (themeMode != ThemeMode.CLASSIC) 4 else 0
        playerY = groundY - playerStandHeight
    }

    private fun tryConsumeJump() {
        if (jumpBufferTimer <= 0f) return
        if (onGround || coyoteTimer > 0f) {
            val feetY = playerY + currentPlayerHeight()
            preJumpY = playerY
            preJumpOnGround = onGround
            preJumpOnPlatform = onPlatform
            preJumpJumps = jumpsRemaining
            lastGroundJumpElapsed = elapsed
            playerVy = JUMP_VELOCITY
            onGround = false
            onPlatform = false
            coyoteTimer = 0f
            jumpsRemaining = maxJumps - 1
            jumpBufferTimer = 0f
            jumpCutActive = false
            ducking = false
            playerScaleX = 0.82f
            playerScaleY = 1.22f
            spawnDust(playerX + 10f, feetY, 6, 0xFFE8EEF8.toInt())
            feedback.onJump(false)
        } else if (jumpsRemaining > 0) {
            preJumpY = playerY
            preJumpOnGround = false
            preJumpOnPlatform = false
            preJumpJumps = jumpsRemaining
            lastGroundJumpElapsed = elapsed
            playerVy = DOUBLE_JUMP_VELOCITY
            jumpsRemaining--
            jumpBufferTimer = 0f
            jumpCutActive = false
            ducking = false
            playerScaleX = 0.84f
            playerScaleY = 1.18f
            if (hero == HeroId.NINJA) {
                // Shadow Ninja perk: Smoke Dash grants brief invulnerability + smooth purple shadow aura (no hurt-blink vanish!)
                invulnTimer = max(invulnTimer, 0.45f)
                smokeDashTimer = max(smokeDashTimer, 0.45f)
                spawnDust(playerX + 10f, playerY + playerStandHeight * 0.5f, 12, 0xFFC878FF.toInt())
            } else {
                spawnDust(playerX + 10f, playerY + playerStandHeight, 8, hero.accentColor)
            }
            feedback.onJump(true)
        }
    }

    fun update(rawDt: Float) {
        val dt = rawDt.coerceIn(0f, 0.05f)
        if (phase == GamePhase.TITLE || phase == GamePhase.WEATHER || phase == GamePhase.SHOP || phase == GamePhase.CREATOR || phase == GamePhase.DAILY || phase == GamePhase.TROPHY) {
            screenShake = 0f
            elapsed += dt
            scrollX += 65f * dt
            return
        }
        if (phase == GamePhase.GAME_OVER || phase == GamePhase.RUN_CARD) {
            if (screenShake > 0f) {
                shakePhase += dt
                screenShake = max(0f, screenShake - dt * 18f)
            }
            return
        }
        if (phase != GamePhase.PLAYING) return

        // Arcade Hitstop freeze-frame (decays before physics)
        if (hitstopTimer > 0f) {
            hitstopTimer = max(0f, hitstopTimer - dt)
            if (screenShake > 0f) {
                shakePhase += dt
                screenShake = max(0f, screenShake - dt * 18f)
            }
            return
        }
        if (screenShake > 0f) shakePhase += dt

        // Smooth elastic spring back for Squash & Stretch
        val springRate = (dt * 14f).coerceAtMost(1f)
        playerScaleX += (1f - playerScaleX) * springRate
        playerScaleY += (1f - playerScaleY) * springRate

        elapsed += dt
        if (screenShake > 0f) screenShake = max(0f, screenShake - dt * 18f)
        if (invulnTimer > 0f) invulnTimer = max(0f, invulnTimer - dt)
        if (hurtBlinkTimer > 0f) hurtBlinkTimer = max(0f, hurtBlinkTimer - dt)
        if (smokeDashTimer > 0f) smokeDashTimer = max(0f, smokeDashTimer - dt)
        if (magnetTimer > 0f) magnetTimer = max(0f, magnetTimer - dt)
        if (doubleScoreTimer > 0f) doubleScoreTimer = max(0f, doubleScoreTimer - dt)
        if (slowMoTimer > 0f) slowMoTimer = max(0f, slowMoTimer - dt)
        if (turboTimer > 0f) turboTimer = max(0f, turboTimer - dt)
        if (dragonBeamTimer > 0f) dragonBeamTimer = max(0f, dragonBeamTimer - dt)
        if (bannerTimer > 0f) {
            bannerTimer = max(0f, bannerTimer - dt)
            if (bannerTimer <= 0f) bannerText = null
        }
        if (comboTimer > 0f) {
            comboTimer = max(0f, comboTimer - dt)
            if (comboTimer <= 0f) combo = 1
        }

        // Speed ramp & smooth easing for Turbo Dash / Slow-Mo transitions
        val baseSpeed = (165f + elapsed * 2.2f).coerceAtMost(310f) *
            (if (mode == GameMode.HARDCORE) 1.25f else 1f)
        val targetSpeed = when {
            turboTimer > 0f -> baseSpeed * 1.45f
            slowMoTimer > 0f -> baseSpeed * 0.62f
            else -> baseSpeed
        }
        val speedBlend = 1f - exp(-SPEED_EASING_RATE * dt)
        currentSpeed += (targetSpeed - currentSpeed) * speedBlend

        scrollX += currentSpeed * dt
        distance += (currentSpeed * dt) / 14f
        val distInt = distance.toInt()
        if (distInt > bestDistance) {
            bestDistance = distInt
        }
        if (runStartBestDistance >= BEST_FLAG_MIN_DISTANCE && !bestDistanceFlagPassed && distance >= runStartBestDistance) {
            bestDistanceFlagPassed = true
            spawnDust(playerX + playerWidth * 0.5f, groundY - 28f, 10, 0xFFFFE05C.toInt())
            spawnDust(playerX + playerWidth * 0.5f, groundY - 24f, 8, 0xFF78F0A8.toInt())
            floatingTexts.add(FloatingText(playerX + 6f, playerY - 16f, "NEW BEST DIST!", 0xFF78F0A8.toInt(), 1.3f))
            if (bannerTimer <= 0f) {
                bannerText = "NEW RECORD · ${runStartBestDistance}m+"
                bannerTimer = 2.2f
                bannerColor = 0xFF78F0A8.toInt()
            }
            feedback.onPowerUp()
        }

        val owlMult = if (pet == PetId.OWL) 1.10f else 1f
        val gadgetScoreMult = if (gadgetScoreBoostActive) 1.15f else 1f
        val comboMult = 1f + (combo - 1) * 0.15f
        val scoreMult = (if (doubleScoreTimer > 0f) 2f else 1f) *
            (if (mode == GameMode.HARDCORE) 2f else 1f) * owlMult * gadgetScoreMult * comboMult
        score += (currentSpeed * dt * 0.14f) * scoreMult

        // Level & biome progression + retro banners
        val newLevel = (elapsed / 90f).toInt() + 1
        if (newLevel > level) {
            level = newLevel
            score += 250f * owlMult
            val lvlName = LEVEL_NAMES[(level - 1) % LEVEL_NAMES.size]
            bannerText = "LEVEL $level · $lvlName"
            bannerTimer = 2.6f
            bannerColor = 0xFF78F0A8.toInt()
            floatingTexts.add(FloatingText(playerX + 20f, playerY - 18f, "LEVEL $level! +250", 0xFF78F0A8.toInt()))
        }
        if (themeMode == ThemeMode.CLASSIC) {
            val nextZone = (distance / 400f).toInt() % BIOMES.size
            if (nextZone != zoneIndex) {
                zoneIndex = nextZone
                feedback.onBiomeChanged(zoneIndex)
                if (bannerTimer <= 0f) {
                    bannerText = BIOMES[zoneIndex].name
                    bannerTimer = 2.2f
                    bannerColor = 0xFFFFE05C.toInt()
                }
            }
        }

        // Mini Dragon Pet: zaps 1 visible hazard ahead every 20s for +75 ZAP!
        if (pet == PetId.DRAGON) {
            dragonZapTimer -= dt
            if (dragonZapTimer <= 0f) {
                var target: HazardEntity? = null
                for (i in 0 until hazards.size) {
                    val h = hazards[i]
                    if (!h.defeated && h.x > playerX + 24f && h.x < worldWidth - 10f) {
                        target = h
                        break
                    }
                }
                if (target != null) {
                    target.defeated = true
                    target.stomped = true
                    target.vy = -190f
                    dragonZapTimer = 20f
                    dragonBeamTimer = 0.28f
                    dragonBeamTargetX = target.x + target.width / 2f
                    dragonBeamTargetY = target.y + target.height / 2f
                    bumpCombo()
                    val zapPts = (75f * scoreMult).toInt()
                    score += zapPts
                    spawnDust(dragonBeamTargetX, dragonBeamTargetY, 12, 0xFFFF9828.toInt())
                    floatingTexts.add(FloatingText(dragonBeamTargetX, target.y - 10f, "+$zapPts ZAP!", 0xFFFF9828.toInt()))
                    feedback.onZap()
                }
            }
        }

        // Rudolph (Reindeer) Pet: drops a sparkling Holiday Gift Box (+3 coins) ahead every 15s!
        if (pet == PetId.REINDEER) {
            reindeerGiftTimer -= dt
            if (reindeerGiftTimer <= 0f) {
                reindeerGiftTimer = 15f
                val dropX = min(worldWidth - 22f, playerX + 115f)
                collectibles.add(
                    CollectibleEntity(
                        x = dropX,
                        y = groundY - 26f,
                        type = CollectibleType.GIFT,
                        bobPhase = 0f,
                    ),
                )
                spawnDust(playerX - 10f, playerY - 4f, 10, 0xFFFF4858.toInt())
                floatingTexts.add(FloatingText(playerX + 10f, playerY - 18f, "RUDOLPH GIFT!", 0xFFFFE05C.toInt()))
                feedback.onCoin(2)
            }
        }

        // Floating platforms scroll, tick spring/crumble states & spawn
        platformSpawnTimer -= dt
        if (platformSpawnTimer <= 0f) {
            spawnPlatform()
            platformSpawnTimer = 4.2f + runRng.nextFloat() * 2.8f
        }
        for (i in platforms.lastIndex downTo 0) {
            val plat = platforms[i]
            plat.x -= currentSpeed * dt
            if (plat.springAnimTimer > 0f) {
                plat.springAnimTimer = max(0f, plat.springAnimTimer - dt)
            }
            if (plat.crumbling && !plat.collapsed) {
                plat.crumbleTimer -= dt
                if (plat.crumbleTimer <= 0f) {
                    plat.collapsed = true
                    plat.fallVy = 40f
                    spawnDust(plat.x + plat.width * 0.5f, plat.y + 4f, 10, 0xFFC8A068.toInt())
                }
            } else if (plat.collapsed) {
                plat.fallVy += CRUMBLE_FALL_GRAVITY * dt
                plat.y += plat.fallVy * dt
            }
            if (plat.x + plat.width < -24f || plat.y > worldHeight + 40f) {
                platforms.removeAt(i)
            }
        }

        // Player vertical physics + Astro Bot Low-G Glide + one-way floating platform landing
        if (coyoteTimer > 0f) coyoteTimer = max(0f, coyoteTimer - dt)
        if (jumpBufferTimer > 0f) {
            jumpBufferTimer = max(0f, jumpBufferTimer - dt)
            tryConsumeJump()
        }

        val prevBottom = playerY + currentPlayerHeight()
        val isFastFalling = ducking && !onGround
        val astroGliding = hero == HeroId.ASTRO && holdingJump && !onGround && !ducking && playerVy > 0f
        val isApex = !onGround && !isFastFalling && !astroGliding && !jumpCutActive && abs(playerVy) < APEX_VELOCITY_THRESHOLD
        val gravity = when {
            isFastFalling -> FAST_FALL_GRAVITY
            astroGliding -> ASTRO_GLIDE_GRAVITY
            isApex -> APEX_GRAVITY
            playerVy < 0f -> RISE_GRAVITY
            else -> FALL_GRAVITY
        }
        val maxFall = when {
            isFastFalling -> MAX_FAST_FALL_SPEED
            astroGliding -> ASTRO_GLIDE_MAX_FALL
            else -> MAX_FALL_SPEED
        }
        playerY += playerVy * dt + 0.5f * gravity * dt * dt
        playerVy = min(maxFall, playerVy + gravity * dt)
        val minPlayerY = if (worldHeight > 360f) 40f else 10f
        if (playerY < minPlayerY) {
            playerY = minPlayerY
            if (playerVy < 0f) playerVy = 0f
        }
        val pH = currentPlayerHeight()
        val newBottom = playerY + pH

        var landedOnPlat = false
        if (playerVy >= 0f && !ducking) {
            val pLeft = playerX + 4f
            val pRight = playerX + playerWidth - 4f
            for (i in 0 until platforms.size) {
                val plat = platforms[i]
                if (plat.collapsed) continue
                val horizOverlap = pRight > plat.x + 2f && pLeft < plat.x + plat.width - 2f
                if (horizOverlap && prevBottom <= plat.y + 6f && newBottom >= plat.y) {
                    if (plat.kind == PlatformKind.SPRING) {
                        // Spring Pad launches player sky-high!
                        playerY = plat.y - currentPlayerHeight()
                        playerVy = SPRING_LAUNCH_VELOCITY
                        onGround = false
                        onPlatform = false
                        jumpCutActive = false
                        airStompChain = 0
                        jumpsRemaining = maxJumps - 1
                        coyoteTimer = 0f
                        playerScaleX = 0.74f
                        playerScaleY = 1.32f
                        plat.springAnimTimer = 0.35f
                        spawnDust(playerX + playerWidth * 0.5f, plat.y, 12, 0xFFFFE05C.toInt())
                        floatingTexts.add(FloatingText(playerX + 4f, plat.y - 16f, "BOING!", 0xFFFFE05C.toInt()))
                        feedback.onJump(true)
                        break
                    }
                    if (!onGround) {
                        val impact = ((playerVy - 140f) / 480f).coerceIn(0f, 1f)
                        playerScaleX = 1.12f + impact * 0.24f
                        playerScaleY = 0.88f - impact * 0.21f
                        spawnDust(playerX + 10f, plat.y, 3 + (impact * 6f).toInt(), 0xFFD8E4F8.toInt())
                        if (impact >= 0.72f) screenShake = max(screenShake, 2.4f)
                    }
                    if (plat.kind == PlatformKind.CRUMBLING && !plat.crumbling) {
                        plat.crumbling = true
                        plat.crumbleTimer = CRUMBLE_DELAY
                    }
                    onGround = true
                    onPlatform = true
                    jumpCutActive = false
                    airStompChain = 0
                    playerY = plat.y - currentPlayerHeight()
                    playerVy = 0f
                    landedOnPlat = true
                    jumpsRemaining = maxJumps
                    coyoteTimer = 0.11f
                    tryConsumeJump()
                    break
                }
            }
        }

        if (!landedOnPlat) {
            onPlatform = false
            val targetGroundTop = groundY - pH
            if (playerY >= targetGroundTop) {
                if (!onGround) {
                    val impact = ((playerVy - 140f) / 480f).coerceIn(0f, 1f)
                    playerScaleX = 1.12f + impact * 0.24f
                    playerScaleY = 0.88f - impact * 0.21f
                    spawnDust(playerX + 10f, groundY, 3 + (impact * 7f).toInt(), 0xFFD8E4F8.toInt())
                    if (impact >= 0.72f) screenShake = max(screenShake, 2.4f)
                }
                // Set onGround BEFORE snapping playerY so landing while holding Duck snaps cleanly to duck height!
                onGround = true
                jumpCutActive = false
                airStompChain = 0
                playerY = groundY - currentPlayerHeight()
                playerVy = 0f
                jumpsRemaining = maxJumps
                coyoteTimer = 0.11f
                tryConsumeJump()
            } else if (onGround) {
                onGround = false
            }
        }

        // Boss spawning & update
        if (activeBoss == null && elapsed >= nextBossTime) {
            val classicBosses = listOf(BossKind.IRON_BEETLE, BossKind.SAND_GOLEM, BossKind.NEON_DRONE, BossKind.CRYSTAL_WYRM)
            val kind = if (christmasTheme && (bossesDefeated == 0 || bossesDefeated % 2 == 0)) {
                BossKind.FROST_KRAMPUS
            } else {
                classicBosses[bossesDefeated % classicBosses.size]
            }
            val anchor = if (worldWidth < 360f) worldWidth - 78f else worldWidth - 110f
            activeBoss = BossEntity(
                kind = kind,
                x = worldWidth + 40f,
                y = groundY - 32f,
                anchorX = anchor,
            )
            feedback.onBossActiveChanged(true)
            bannerText = "BOSS · ${kind.displayName}"
            bannerTimer = 2.0f
            bannerColor = if (kind == BossKind.FROST_KRAMPUS) 0xFF78E8FF.toInt() else 0xFFFF6880.toInt()
            floatingTexts.add(FloatingText(worldWidth * 0.35f, 110f, "BOSS: ${kind.displayName}!", bannerColor, 1.5f))
        }
        updateBoss(dt, scoreMult)
        if (phase != GamePhase.PLAYING) return

        // Spawning hazards (paused while boss is active except gentle cadence)
        hazardSpawnTimer -= dt
        if (hazardSpawnTimer <= 0f) {
            if (activeBoss == null) {
                spawnHazard()
                val minGap = (1.15f - elapsed * 0.004f).coerceAtLeast(0.62f)
                hazardSpawnTimer = minGap + runRng.nextFloat() * 0.65f
            } else {
                hazardSpawnTimer = 1.6f
            }
        }

        // Spawning collectibles
        collectibleSpawnTimer -= dt
        if (collectibleSpawnTimer <= 0f) {
            spawnCollectible()
            collectibleSpawnTimer = 0.75f + runRng.nextFloat() * 0.7f
        }

        updateHazards(dt, scoreMult)
        if (phase != GamePhase.PLAYING) return
        updateCollectibles(dt, scoreMult)

        // Runner Trail particles (exact v3.0.3 cadence & Turbo Dash sparks)
        if (trailId != TrailId.CLASSIC || turboTimer > 0f) {
            trailTimer -= dt
            if (trailTimer <= 0f) {
                trailTimer = if (turboTimer > 0f) 0.03f else 0.065f
                val palette = if (turboTimer > 0f) TURBO_TRAIL_COLORS else trailId.colors
                val color = palette[Random.nextInt(palette.size)]
                val py = playerY + currentPlayerHeight() * (0.35f + Random.nextFloat() * 0.55f)
                addParticle(
                    Particle(
                        x = playerX - 2f,
                        y = py,
                        vx = -currentSpeed * 0.45f - Random.nextFloat() * 25f,
                        vy = -12f + Random.nextFloat() * 24f,
                        life = 0.28f + Random.nextFloat() * 0.14f,
                        maxLife = 0.42f,
                        size = if (turboTimer > 0f) 3f else 2.5f,
                        color = color,
                    ),
                )
            }
        }

        updateParticles(dt)
    }

    private fun bumpCombo() {
        combo = (combo + 1).coerceAtMost(8)
        comboTimer = 3.2f
    }

    private fun spawnPlatform() {
        val kind = if (elapsed >= 10f) {
            val roll = runRng.nextFloat()
            when {
                roll < 0.25f -> PlatformKind.SPRING
                roll < 0.50f -> PlatformKind.CRUMBLING
                else -> PlatformKind.SOLID
            }
        } else {
            PlatformKind.SOLID
        }
        val platW = if (kind == PlatformKind.SPRING) 52f else (48 + runRng.nextInt(3) * 12).toFloat()
        val platY = if (kind == PlatformKind.SPRING) groundY - 44f else groundY - (48f + runRng.nextFloat() * 24f)
        val spawnX = worldWidth + 24f
        platforms.add(PlatformEntity(nextPlatformId++, spawnX, platY, platW, 10f, kind = kind))

        if (kind == PlatformKind.SPRING) {
            // High-altitude bonus coin arc rewarding a Spring Pad launch (apex becomes Gift Box in Christmas!)
            val arcCount = 5
            val minCoinY = if (worldHeight > 360f) 56f else 24f
            for (i in 0 until arcCount) {
                val t = i.toFloat() / (arcCount - 1)
                val cx = spawnX + platW * 0.5f + 18f + i * 18f
                val cy = (platY - 62f - sin(t * Math.PI.toFloat()) * 34f).coerceAtLeast(minCoinY)
                collectibles.add(
                    CollectibleEntity(
                        x = cx,
                        y = cy,
                        type = if (christmasTheme && i == 2) CollectibleType.GIFT else CollectibleType.COIN,
                        bobPhase = i * 0.5f,
                    ),
                )
            }
        } else {
            // Place a neat row of 3-4 coins atop the platform (with a Holiday Gift Box in the center during Christmas!)
            val coinCount = if (platW >= 68f) 4 else 3
            val spacing = (platW - 16f) / (coinCount - 1).coerceAtLeast(1)
            val giftSlot = if (christmasTheme) coinCount / 2 else -1
            for (i in 0 until coinCount) {
                collectibles.add(
                    CollectibleEntity(
                        x = spawnX + 8f + i * spacing,
                        y = platY - 12f,
                        type = if (i == giftSlot) CollectibleType.GIFT else CollectibleType.COIN,
                        bobPhase = i * 0.55f,
                    ),
                )
            }
        }
    }

    private fun spawnHazard() {
        val roll = runRng.nextFloat()
        val type = when {
            elapsed < 8f -> if (roll < 0.55f) HazardType.HOPPER else HazardType.SPIKE
            roll < 0.30f -> HazardType.SPIKE
            roll < 0.60f -> HazardType.HOPPER
            roll < 0.82f -> HazardType.SWOOPER
            else -> HazardType.FLAME
        }
        val spawnX = worldWidth + 24f
        val entity = when (type) {
            HazardType.SPIKE -> HazardEntity(spawnX, groundY - 16f, 18f, 16f, HazardType.SPIKE)
            HazardType.HOPPER -> HazardEntity(spawnX, groundY - 18f, 20f, 18f, HazardType.HOPPER)
            HazardType.SWOOPER -> {
                val flyY = groundY - 30f - runRng.nextFloat() * 26f
                HazardEntity(
                    x = worldWidth + 46f,
                    y = flyY,
                    width = 20f,
                    height = 14f,
                    type = HazardType.SWOOPER,
                    baseY = flyY,
                    telegraphTimer = 0.48f,
                )
            }
            HazardType.FLAME -> HazardEntity(
                x = spawnX,
                y = groundY - 36f,
                width = 16f,
                height = 36f,
                type = HazardType.FLAME,
                isActive = false,
                telegraphTimer = 0.55f,
                cycleTimer = 0f,
            )
        }
        hazards.add(entity)
    }

    private fun spawnCollectible() {
        val spawnX = worldWidth + 20f
        val roll = runRng.nextFloat()
        if (roll < 0.82f) {
            // Line or arc of 3 coins (45% chance of a Holiday Gift Box at center in Christmas theme)
            val baseY = groundY - (if (runRng.nextBoolean()) 22f else 54f)
            val centerGift = christmasTheme && runRng.nextFloat() < 0.45f
            for (i in 0 until 3) {
                val arc = if (i == 1) -8f else 0f
                collectibles.add(
                    CollectibleEntity(
                        x = spawnX + i * 18f,
                        y = baseY + arc,
                        type = if (centerGift && i == 1) CollectibleType.GIFT else CollectibleType.COIN,
                        bobPhase = i * 0.7f,
                    ),
                )
            }
        } else {
            val type = when (runRng.nextInt(6)) {
                0 -> CollectibleType.SHIELD
                1 -> if (hp < maxHp) CollectibleType.HEART else CollectibleType.SHIELD
                2 -> CollectibleType.MAGNET
                3 -> CollectibleType.DOUBLE_SCORE
                4 -> CollectibleType.SLOW_MO
                else -> CollectibleType.TURBO_DASH
            }
            collectibles.add(
                CollectibleEntity(
                    x = spawnX,
                    y = groundY - 46f,
                    type = type,
                    bobPhase = runRng.nextFloat() * 3f,
                ),
            )
        }
    }

    private fun updateHazards(dt: Float, scoreMult: Float) {
        val pH = currentPlayerHeight()
        val pLeft = playerX + 3f
        val pRight = playerX + playerWidth - 3f
        val pTop = playerY + 2f
        val pBottom = playerY + pH
        val initialVy = playerVy
        val wasFalling = initialVy > 0f

        for (i in hazards.lastIndex downTo 0) {
            val h = hazards[i]
            h.animPhase += dt * 6f
            if (h.defeated) {
                h.vy += 800f * dt
                h.y += h.vy * dt
                h.x += 55f * dt
                if (h.y > worldHeight + 40f) hazards.removeAt(i)
                continue
            }

            if (h.type == HazardType.SWOOPER && h.telegraphTimer > 0f) {
                h.telegraphTimer = max(0f, h.telegraphTimer - dt)
                continue
            }

            h.x -= currentSpeed * dt
            when (h.type) {
                HazardType.SWOOPER -> {
                    h.y = h.baseY + sin(h.animPhase) * 10f
                }
                HazardType.HOPPER -> {
                    // Periodic crouch telegraph before each jump cycle
                    val phaseMod = (h.animPhase * 0.8f) % Math.PI.toFloat()
                    h.telegraphTimer = if (phaseMod < 0.45f) 0.2f else 0f
                    val hop = if (phaseMod < 0.45f) 0f else sin((phaseMod - 0.45f) / (Math.PI.toFloat() - 0.45f) * Math.PI.toFloat())
                    h.y = groundY - h.height - hop * 20f
                }
                HazardType.FLAME -> {
                    // Cycle: 0..0.9s idle -> 0.9..1.45s telegraph embers -> 1.45..2.5s active flare
                    h.cycleTimer = (h.cycleTimer + dt) % 2.5f
                    when {
                        h.cycleTimer < 0.9f -> {
                            h.telegraphTimer = 0f
                            h.isActive = false
                        }
                        h.cycleTimer < 1.45f -> {
                            h.telegraphTimer = 1.45f - h.cycleTimer
                            h.isActive = false
                        }
                        else -> {
                            h.telegraphTimer = 0f
                            h.isActive = true
                        }
                    }
                }
                HazardType.SPIKE -> Unit
            }

            if (h.x + h.width < -30f) {
                hazards.removeAt(i)
                continue
            }

            // Flame only hurts when flaring (or player hits the brazier base)
            val hzTop = if (h.type == HazardType.FLAME && !h.isActive) groundY - 12f else h.y + 2f
            val overlap = pRight > h.x + 2f && pLeft < h.x + h.width - 2f &&
                pBottom > hzTop && pTop < h.y + h.height - 2f
            if (overlap) {
                if (turboTimer > 0f) {
                    h.defeated = true
                    h.stomped = true
                    h.vy = -180f
                    bumpCombo()
                    score += 60f * scoreMult
                    screenShake = 4f
                    spawnDust(h.x + h.width / 2f, h.y + h.height / 2f, 10, 0xFFFFE05C.toInt())
                    floatingTexts.add(FloatingText(h.x, h.y - 8f, "SMASH!", 0xFFFFE05C.toInt()))
                    feedback.onStomp()
                } else if ((h.type == HazardType.HOPPER || h.type == HazardType.SWOOPER) && wasFalling && pBottom - initialVy * dt <= h.y + h.height * 0.65f) {
                    // Stomp KO with upside-down topple! Hold Jump for Mario-style High-Bounce + Air-Stomp Chains!
                    h.defeated = true
                    h.stomped = true
                    h.vy = -140f
                    playerVy = if (holdingJump) STOMP_HIGH_BOUNCE_VELOCITY else STOMP_BOUNCE_VELOCITY
                    jumpCutActive = false
                    airStompChain++
                    jumpsRemaining = maxJumps - 1
                    stomps++
                    bumpCombo()
                    val chainMult = 1f + min(4, airStompChain - 1) * 0.25f
                    val stompPts = (if (hero == HeroId.STRIDE) 62.5f else 50f) * scoreMult * chainMult
                    score += stompPts
                    screenShake = 3.5f
                    hitstopTimer = 0.042f
                    playerScaleX = 0.84f
                    playerScaleY = 1.20f
                    val isChain = airStompChain >= 2
                    val stompColor = if (isChain) 0xFF78F0FF.toInt() else 0xFF78F0A8.toInt()
                    val stompLabel = if (isChain) "CHAIN x$airStompChain! +${stompPts.toInt()}" else "+${stompPts.toInt()} STOMP!"
                    spawnDust(h.x + h.width / 2f, h.y, if (isChain) 14 else 10, stompColor)
                    floatingTexts.add(FloatingText(h.x, h.y - 10f, stompLabel, stompColor))
                    feedback.onStomp()
                } else {
                    damagePlayer()
                    if (phase != GamePhase.PLAYING) return
                }
            } else if (
                !h.nearMissAwarded &&
                invulnTimer <= 0f &&
                turboTimer <= 0f &&
                (h.type != HazardType.FLAME || h.isActive)
            ) {
                val horizOverlap = pRight > h.x + 2f && pLeft < h.x + h.width - 2f
                if (horizOverlap) {
                    val hzBottom = h.y + h.height - 2f
                    val jumpGap = hzTop - pBottom
                    val duckGap = pTop - hzBottom
                    val closeJump = !onGround && jumpGap in 0f..CLOSE_CALL_JUMP_MARGIN
                    val closeDuck = ducking && h.type == HazardType.SWOOPER && duckGap in 0f..CLOSE_CALL_DUCK_MARGIN
                    if (closeJump || closeDuck) {
                        h.nearMissAwarded = true
                        closeCalls++
                        bumpCombo()
                        val pts = (CLOSE_CALL_BONUS_POINTS * scoreMult).toInt()
                        score += pts
                        spawnDust(playerX + playerWidth * 0.5f, if (closeDuck) pTop else pBottom, 8, 0xFF58F0FF.toInt())
                        floatingTexts.add(FloatingText(playerX + 4f, playerY - 12f, "CLOSE CALL! +$pts", 0xFF58F0FF.toInt()))
                        feedback.onCoin(combo)
                    }
                }
            }
        }
    }

    private fun updateBoss(dt: Float, scoreMult: Float) {
        // Always update active boss projectiles even if boss just got KO'd
        val pH = currentPlayerHeight()
        val pLeft = playerX + 3f
        val pRight = playerX + playerWidth - 3f
        val pTop = playerY + 2f
        val pBottom = playerY + pH

        for (i in bossProjectiles.lastIndex downTo 0) {
            val pr = bossProjectiles[i]
            pr.x += pr.vx * dt
            val half = pr.size * 0.5f
            if (pr.x + half < -20f) {
                bossProjectiles.removeAt(i)
                continue
            }
            // Exact center-anchored AABB matching GameRenderer's (px - half .. px + half) visual orb!
            val hitProj = pRight > pr.x - half && pLeft < pr.x + half && pBottom > pr.y - half && pTop < pr.y + half
            if (hitProj) {
                bossProjectiles.removeAt(i)
                if (turboTimer > 0f) {
                    spawnDust(pr.x, pr.y, 6, 0xFFFFE05C.toInt())
                } else {
                    damagePlayer()
                    if (phase != GamePhase.PLAYING) return
                }
            }
        }

        val boss = activeBoss ?: return
        if (boss.hurtFlash > 0f) boss.hurtFlash = max(0f, boss.hurtFlash - dt)

        // Boss Phase 2 (Enraged at <= 50% HP): faster charge + fires telegraphed pixel energy orbs!
        if (!boss.enraged && boss.hp <= boss.maxHp / 2) {
            boss.enraged = true
            floatingTexts.add(FloatingText(boss.x, boss.y - 16f, "ENRAGED!", 0xFFFF48D8.toInt(), 1.2f))
        }

        val chargeSpeed = if (boss.enraged) 315f else 265f
        val idleCooldown = if (boss.enraged) 1.45f else 2.0f

        // Move into arena
        if (!boss.charging && boss.x > boss.anchorX) {
            boss.x = max(boss.anchorX, boss.x - 110f * dt)
        } else if (boss.charging) {
            boss.x -= chargeSpeed * dt
            if (boss.x < -boss.width) {
                boss.charging = false
                boss.x = worldWidth + 24f
                boss.stateTimer = idleCooldown
            }
        } else {
            boss.stateTimer -= dt
            boss.telegraphing = boss.stateTimer in 0f..0.7f
            if (boss.stateTimer <= 0f) {
                boss.telegraphing = false
                boss.charging = true
            }
            if (boss.enraged) {
                boss.projTimer -= dt
                if (boss.projTimer <= 0f) {
                    boss.projTimer = 1.65f
                    val lowShot = runRng.nextBoolean()
                    val py = if (lowShot) groundY - 14f else groundY - 29f
                    bossProjectiles.add(BossProjectile(boss.x - 6f, py, -(currentSpeed + 95f)))
                }
            }
        }

        val overlap = pRight > boss.x + 2f && pLeft < boss.x + boss.width - 2f &&
            pBottom > boss.y + 2f && pTop < boss.y + boss.height - 2f
        if (overlap) {
            val isStomp = playerVy > 0f && pBottom - playerVy * dt <= boss.y + boss.height * 0.55f
            if (isStomp || turboTimer > 0f) {
                boss.hp--
                boss.hurtFlash = 0.25f
                boss.charging = false
                boss.telegraphing = false
                boss.stateTimer = idleCooldown
                boss.x = max(boss.x + 45f, boss.anchorX)
                val bossBounceVy = if (holdingJump) STOMP_HIGH_BOUNCE_VELOCITY else STOMP_BOUNCE_VELOCITY
                playerVy = bossBounceVy * 1.05f
                onGround = false
                onPlatform = false
                jumpCutActive = false
                airStompChain++
                jumpsRemaining = maxJumps - 1
                invulnTimer = max(invulnTimer, 0.35f) // Grace invuln prevents phantom contact damage on bounce-up!
                screenShake = 6f
                hitstopTimer = 0.05f
                bumpCombo()
                spawnDust(boss.x + boss.width / 2f, boss.y, 12, 0xFFFFE05C.toInt())
                if (boss.hp <= 0) {
                    bossesDefeated++
                    if (boss.kind == BossKind.FROST_KRAMPUS) {
                        krampusDefeatedThisRun = true
                        for (g in 0 until 2) {
                            collectibles.add(
                                CollectibleEntity(
                                    x = min(worldWidth - 20f, boss.x + 28f + g * 24f),
                                    y = groundY - 26f - g * 10f,
                                    type = CollectibleType.GIFT,
                                    bobPhase = g * 0.7f,
                                ),
                            )
                        }
                    }
                    score += 500f * scoreMult
                    runCoins += 25
                    totalCoins += 25
                    if (hp < maxHp) hp++ else hasShield = true
                    floatingTexts.add(FloatingText(boss.x - 10f, boss.y - 16f, "+500 BOSS KO! +25C", 0xFFFFE05C.toInt(), 1.4f))
                    spawnDust(boss.x + boss.width / 2f, boss.y + boss.height / 2f, 22, boss.kind.accentColor)
                    activeBoss = null
                    bossProjectiles.clear()
                    feedback.onBossActiveChanged(false)
                    nextBossTime = elapsed + (if (mode == GameMode.BOSS_RUSH) 4.5f else 90f)
                    feedback.onBossKo()
                } else {
                    floatingTexts.add(FloatingText(boss.x, boss.y - 12f, "BOSS HIT!", 0xFF78E8FF.toInt()))
                    feedback.onStomp()
                }
            } else {
                damagePlayer()
            }
        }
    }

    private fun updateCollectibles(dt: Float, scoreMult: Float) {
        val pCx = playerX + playerWidth / 2f
        val pCy = playerY + currentPlayerHeight() / 2f

        for (i in collectibles.lastIndex downTo 0) {
            val c = collectibles[i]
            c.bobPhase += dt * 5f
            c.x -= currentSpeed * dt

            if (c.type == CollectibleType.COIN || c.type == CollectibleType.GIFT) {
                val pullRadius = when {
                    magnetTimer > 0f -> 125f
                    pet == PetId.FOX -> 95f
                    gadgetMagnetActive -> 80f
                    hero == HeroId.LILY -> 58f
                    else -> 0f
                }
                if (pullRadius > 0f) {
                    val dx = pCx - c.x
                    val dy = pCy - c.y
                    val distSq = dx * dx + dy * dy
                    if (distSq < pullRadius * pullRadius) {
                        c.x += dx * 6f * dt
                        c.y += dy * 6f * dt
                    }
                }
            }

            if (c.x < -24f) {
                collectibles.removeAt(i)
                continue
            }

            val hit = abs(pCx - c.x) < 18f && abs(pCy - (c.y + sin(c.bobPhase) * 3f)) < 18f
            if (hit) {
                when (c.type) {
                    CollectibleType.COIN -> {
                        val gain = (if (mode == GameMode.HARDCORE) 2 else 1) * (if (doubleCoinsRunActive) 2 else 1)
                        runCoins += gain
                        totalCoins += gain
                        bumpCombo()
                        score += 15f * scoreMult * coinValueMult
                        spawnDust(c.x, c.y, 5, 0xFFFFD838.toInt())
                        feedback.onCoin(combo)
                    }
                    CollectibleType.GIFT -> {
                        val gain = 3 * (if (mode == GameMode.HARDCORE) 2 else 1) * (if (doubleCoinsRunActive) 2 else 1)
                        runCoins += gain
                        totalCoins += gain
                        bumpCombo()
                        val pts = (75f * scoreMult * coinValueMult).toInt()
                        score += pts
                        spawnDust(c.x, c.y, 10, 0xFFFF4858.toInt())
                        spawnDust(c.x, c.y, 6, 0xFF48E088.toInt())
                        floatingTexts.add(FloatingText(c.x, c.y - 10f, "+${gain}C GIFT! +$pts", 0xFFFFE05C.toInt()))
                        feedback.onPowerUp()
                    }
                    CollectibleType.SHIELD -> {
                        hasShield = true
                        floatingTexts.add(FloatingText(c.x, c.y - 8f, "SHIELD!", 0xFF58E8FF.toInt()))
                        feedback.onPowerUp()
                    }
                    CollectibleType.HEART -> {
                        hp = min(maxHp, hp + 1)
                        floatingTexts.add(FloatingText(c.x, c.y - 8f, "+1 HEART!", 0xFFFF5878.toInt()))
                        feedback.onPowerUp()
                    }
                    CollectibleType.MAGNET -> {
                        magnetTimer = 9f + magnetBonusSec
                        floatingTexts.add(FloatingText(c.x, c.y - 8f, "MAGNET!", 0xFFC878FF.toInt()))
                        feedback.onPowerUp()
                    }
                    CollectibleType.DOUBLE_SCORE -> {
                        doubleScoreTimer = 10f
                        floatingTexts.add(FloatingText(c.x, c.y - 8f, "2X SCORE!", 0xFFFFE05C.toInt()))
                        feedback.onPowerUp()
                    }
                    CollectibleType.SLOW_MO -> {
                        slowMoTimer = 6f
                        floatingTexts.add(FloatingText(c.x, c.y - 8f, "SLOW-MO!", 0xFF78E8FF.toInt()))
                        feedback.onPowerUp()
                    }
                    CollectibleType.TURBO_DASH -> {
                        turboTimer = 4.5f
                        floatingTexts.add(FloatingText(c.x, c.y - 8f, "TURBO DASH!", 0xFFFF9828.toInt()))
                        feedback.onPowerUp()
                    }
                }
                collectibles.removeAt(i)
            }
        }
    }

    private fun damagePlayer() {
        if (invulnTimer > 0f || turboTimer > 0f) return
        combo = 1
        comboTimer = 0f
        airStompChain = 0
        if (hasShield) {
            hasShield = false
            invulnTimer = 1.2f + invulnBonusSec
            hurtBlinkTimer = invulnTimer
            screenShake = 5f
            spawnDust(playerX + 10f, playerY + 10f, 12, 0xFF58E8FF.toInt())
            floatingTexts.add(FloatingText(playerX, playerY - 12f, "SHIELD SAVED!", 0xFF58E8FF.toInt()))
            feedback.onHit()
            return
        }
        hp--
        if (hp <= 0 && secondWindReady) {
            secondWindReady = false
            hp = 1
            invulnTimer = 1.8f + invulnBonusSec
            hurtBlinkTimer = invulnTimer
            screenShake = 6f
            spawnDust(playerX + 10f, playerY + 10f, 18, 0xFFFFE05C.toInt())
            floatingTexts.add(FloatingText(playerX + 10f, playerY - 16f, "SECOND WIND!", 0xFFFFE05C.toInt(), 1.2f))
            feedback.onPowerUp()
            return
        }
        invulnTimer = 1.35f + invulnBonusSec
        hurtBlinkTimer = invulnTimer
        screenShake = 7f
        spawnDust(playerX + 10f, playerY + 10f, 14, 0xFFFF4868.toInt())
        feedback.onHit()
        if (hp <= 0) {
            val finalScore = score.toInt()
            val isNewBest = finalScore > previousBestBeforeRun
            recordModeBestScore(mode, finalScore)
            val snap = RunSnapshot(
                score = finalScore,
                bestScore = bestScore,
                distance = distance.toInt(),
                coins = runCoins,
                stomps = stomps,
                bossesDefeated = bossesDefeated,
                level = level,
                zoneIndex = zoneIndex,
                zoneName = currentBiome().name,
                hero = hero,
                pet = pet,
                hat = hat,
                cape = cape,
                customHero = customHero,
                mode = mode,
                isNewBest = isNewBest,
                winterTheme = winterTheme,
                themeMode = themeMode,
                krampusDefeated = krampusDefeatedThisRun,
            )
            lastRun = snap
            phase = GamePhase.GAME_OVER
            feedback.onBossActiveChanged(false)
            feedback.onGameOver(snap)
        }
    }

    private fun addParticle(p: Particle) {
        if (particles.size >= MAX_PARTICLES) {
            particles.removeAt(0)
        }
        particles.add(p)
    }

    private fun spawnDust(x: Float, y: Float, count: Int, color: Int) {
        for (i in 0 until count) {
            val vx = Random.nextFloat() * 110f - 55f
            val vy = -Random.nextFloat() * 120f - 20f
            val life = 0.25f + Random.nextFloat() * 0.25f
            addParticle(Particle(x, y, vx, vy, life, life, 2f + Random.nextFloat() * 2f, color))
        }
    }

    private fun updateParticles(dt: Float) {
        for (i in particles.lastIndex downTo 0) {
            val p = particles[i]
            p.life -= dt
            if (p.life <= 0f) {
                particles.removeAt(i)
                continue
            }
            p.vy += 320f * dt
            p.x += p.vx * dt
            p.y += p.vy * dt
        }
        while (floatingTexts.size > MAX_FLOATING_TEXTS) {
            floatingTexts.removeAt(0)
        }
        for (i in floatingTexts.lastIndex downTo 0) {
            val ft = floatingTexts[i]
            ft.life -= dt
            ft.y -= 26f * dt
            if (ft.life <= 0f) floatingTexts.removeAt(i)
        }
    }

    companion object {
        // Unified Celeste/Mario 3-phase jump arc constants — synced with Web src/game/constants.ts
        const val RISE_GRAVITY = 1180f
        const val APEX_GRAVITY = 660f
        const val FALL_GRAVITY = 1660f
        const val FAST_FALL_GRAVITY = 2600f
        const val APEX_VELOCITY_THRESHOLD = 56f
        const val MAX_FALL_SPEED = 520f
        const val MAX_FAST_FALL_SPEED = 680f
        const val FAST_FALL_MIN_VY = 240f
        const val JUMP_VELOCITY = -356f
        const val DOUBLE_JUMP_VELOCITY = -324f
        const val STOMP_BOUNCE_VELOCITY = -305f
        const val STOMP_HIGH_BOUNCE_VELOCITY = -362f
        const val SPRING_LAUNCH_VELOCITY = -455f
        const val CRUMBLE_DELAY = 0.42f
        const val CRUMBLE_FALL_GRAVITY = 900f
        const val JUMP_CUT_MULTIPLIER = 0.50f
        const val JUMP_CUT_MIN_VY = -90f
        const val SPEED_EASING_RATE = 12f
        const val ASTRO_GLIDE_GRAVITY = 340f
        const val ASTRO_GLIDE_MAX_FALL = 72f
        const val CLOSE_CALL_JUMP_MARGIN = 16f
        const val CLOSE_CALL_DUCK_MARGIN = 14f
        const val CLOSE_CALL_BONUS_POINTS = 50f
        const val BEST_FLAG_MIN_DISTANCE = 25

        const val MAX_PARTICLES = 96
        const val MAX_FLOATING_TEXTS = 24
        private val TURBO_TRAIL_COLORS = intArrayOf(0xFFFFFFFF.toInt(), 0xFFFFE848.toInt(), 0xFFFF9820.toInt())
    }
}
