package com.gabigtr123.pixelstride.nativealpha

import java.time.LocalDate
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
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
    fun onAirDash() {}
    fun onGroundSlam() {}
    fun onRelicPicked(relic: RelicId) {}
    fun onRelicDraftReady() {}
    fun onRailGrind() {}
    fun onStarCoin() {}
    fun onBoostRing() {}
    fun onGraze() {}
    fun onWindGust() {}
    fun onOdysseyVictory() {}
    fun onOmegaPhaseChange(phase: Int) {}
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

    // v5.0 Pet companion timers & FX state (Cyber Cat & Phoenix)
    var cyberCatParryTimer: Float = CYBER_CAT_INITIAL_PARRY_DELAY
    var cyberCatParryFxTimer: Float = 0f
    var cyberCatParryTargetX: Float = 0f
    var cyberCatParryTargetY: Float = 0f
    var phoenixOrbTimer: Float = PHOENIX_INITIAL_ORB_DELAY
    var phoenixOrbFxTimer: Float = 0f

    // v5.0 Movement Tech (Air Dash & Ground Slam) + Volt Arc + Hero Emote state
    var dashTimer: Float = 0f
    var dashCooldown: Float = 0f
    var dashMaxCooldown: Float = AIR_DASH_COOLDOWN
    var slamArmed: Boolean = false
    var slamFallStartY: Float = 0f
    var slamShockwaveTimer: Float = 0f
    var slamShockwaveRadius: Float = GROUND_SLAM_RADIUS
    var slamShockwaveX: Float = 0f
    var slamShockwaveY: Float = 0f
    var voltArcTimer: Float = 0f
    var voltArcTargetX: Float = 0f
    var voltArcTargetY: Float = 0f
    var emoteTimer: Float = 0f
    var activeEmote: EmoteId? = null
    var runDashes: Int = 0
    var runSlamKos: Int = 0
    private var wasFastFalling: Boolean = false

    // v5.0 Roguelike Relics & Perk Draft state
    val activeRelics = mutableListOf<RelicId>()
    val pendingRelicChoices = mutableListOf<RelicId>()
    var pendingRelicDraftTimer: Float = 0f
    var vampiricStompCounter: Int = 0

    // v5.0 Offline Challenge Run state
    var activeChallenge: ChallengeSpec? = null
    var challengeBeaten: Boolean = false
    private var startLevelOffset: Int = 0

    // v6.0 World Odyssey, Environmental Mechanics & Ghost Replay state
    var odysseyStage: Int = 0
    var odysseyRemix: Boolean = false
    var odysseyStageCleared: Boolean = false
    var odysseyStarsEarned: Int = 0
    var runStarCoins: Int = 0
    var runHitsTaken: Int = 0
    var odysseyLoop: Int = 1
    var omegaDefeatedThisRun: Boolean = false
    var runKrakensDefeated: Int = 0
    var runAutomatonsDefeated: Int = 0
    var runOmegasDefeated: Int = 0
    var atlantisReachedThisRun: Boolean = false
    private var nextStarCoinIdx: Int = 0
    private var odysseyBossSpawned: Boolean = false

    val omegaPhase: Int
        get() = activeBoss?.takeIf { it.kind == BossKind.OMEGA_ECLIPSE }?.omegaPhase ?: 0

    // Moving Platforms & Zip-Rails
    private var basePlayerX: Float = PORTRAIT_PLAYER_X
    private var standingPlatformId: Int = -1
    var grinding: Boolean = false
    var activeRailId: Int = -1
    var runGrindMeters: Float = 0f
    private var railSparkTimer: Float = 0f
    private var railDetachCooldown: Float = 0f

    // Bubble Geysers (World 6) & Wind Gusts (World 8)
    val geysers = mutableListOf<GeyserEntity>()
    private var geyserSpawnTimer: Float = 3.2f
    var windDirection: Int = 0 // -1 = headwind, 0 = calm, +1 = tailwind
    var windTelegraphTimer: Float = 0f
    var windActiveTimer: Float = 0f
    var runWindGustsSurvived: Int = 0
    private var windNextCooldown: Float = 5.5f

    // Offline Ghost Replay recording & live playback
    var activeGhost: GhostData? = null
    var ghostPlayback: GhostPlaybackState? = null
    var ghostVisible: Boolean = false
    var ghostScreenX: Float = 0f
    var ghostFeetY: Float = 0f
    var ghostDucking: Boolean = false
    var ghostSpecial: Boolean = false
    var ghostSplitMeters: Float = 0f
    var ghostBeaten: Boolean = false
    private var runSeed: Int = 0
    private val recordedGhostFrames = mutableListOf<GhostKeyframe>()
    private var ghostSampleTimer: Float = 0f
    private var ghostLastSampleDist: Float = 0f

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
    private var baseRunSpeed: Float = 165f
    var effectiveScrollSpeed: Float = 165f
    var dropThroughTimer: Float = 0f
    var level: Int = 1
    var zoneIndex: Int = 0
    var screenShake: Float = 0f
    var shakePhase: Float = 0f
    var hitstopTimer: Float = 0f
    var playerScaleX: Float = 1f
    var playerScaleY: Float = 1f
    val physicsEngine: PhysicsEngine = PhysicsEngine()
    val weatherEngine: WeatherEngine = WeatherEngine()
    val cameraController: CameraController = CameraController()
    private val vertKinematicsOut = ScientificPhysics.VerticalKinematicsState()
    var flowMeter: Float = 0f
    var flowOverdriveTimer: Float = 0f
    var vaultBoostTimer: Float = 0f
    var boostRingTimer: Float = 0f
    var trickChain: Int = 0
    var trickTimer: Float = 0f
    var lastTrickLabel: String = ""
    var coinStreak: Int = 0
    var coinStreakTimer: Float = 0f
    var boostRingsPassed: Int = 0
    val afterimages: Array<AfterimageGhost> = Array(8) { AfterimageGhost() }
    private var afterimageCursor: Int = 0
    private var afterimageEmitTimer: Float = 0f
    var holdingJump: Boolean = false
    var themeMode: ThemeMode = ThemeMode.CLASSIC
        set(value) {
            field = value
            if (phase != GamePhase.PLAYING) {
                zoneIndex = themeDefaultZoneIndex(value)
            }
        }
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
    val neonTheme: Boolean
        get() = themeMode == ThemeMode.NEON
    val plasticTheme: Boolean
        get() = themeMode == ThemeMode.PLASTIC
    var render3D: Boolean = false

    private fun themeDefaultZoneIndex(mode: ThemeMode): Int = when (mode) {
        ThemeMode.NEON -> 6
        ThemeMode.WINTER, ThemeMode.CHRISTMAS -> 4
        ThemeMode.CLASSIC, ThemeMode.PLASTIC -> 0
    }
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
    private val runRngNextFloat: () -> Float = { runRng.nextFloat() }

    // World entities
    val platforms = mutableListOf<PlatformEntity>()
    val hazards = mutableListOf<HazardEntity>()
    val collectibles = mutableListOf<CollectibleEntity>()
    val bossProjectiles = mutableListOf<BossProjectile>()
    val particles = mutableListOf<Particle>()
    val floatingTexts = mutableListOf<FloatingText>()
    var activeBoss: BossEntity? = null

    private val particlePool = ArrayList<Particle>(MAX_PARTICLES)
    private var particleEvictIdx: Int = 0
    private val floatingTextPool = ArrayList<FloatingText>(MAX_FLOATING_TEXTS)
    private var floatingTextEvictIdx: Int = 0

    private var cachedBadgeCond: WeatherCondition? = null
    private var cachedBadgeNight: Boolean = false
    private var cachedBadgeLive: Boolean = false
    private var cachedBadgeTemp: Int? = null
    private var cachedBadgeLabel: String = "SUN"

    private var hazardSpawnTimer: Float = 1.6f
    private var collectibleSpawnTimer: Float = 0.8f
    private var platformSpawnTimer: Float = 3.6f
    private var nextPlatformId: Int = 1
    private var nextBossTime: Float = 90f

    init {
        configureViewport(isPortrait = true)
        playerY = groundY - playerStandHeight
    }

    private fun ceilingY(): Float =
        if (worldHeight > VIEWPORT_SPLIT_THRESHOLD) PORTRAIT_CEILING_Y else LANDSCAPE_CEILING_Y

    fun configureViewport(isPortrait: Boolean) {
        val oldGround = groundY
        val oldPlayerX = playerX
        if (isPortrait) {
            worldWidth = PORTRAIT_WORLD_WIDTH
            worldHeight = PORTRAIT_WORLD_HEIGHT
            groundY = PORTRAIT_GROUND_Y
            basePlayerX = PORTRAIT_PLAYER_X
            playerX = PORTRAIT_PLAYER_X
        } else {
            worldWidth = LANDSCAPE_WORLD_WIDTH
            worldHeight = LANDSCAPE_WORLD_HEIGHT
            groundY = LANDSCAPE_GROUND_Y
            basePlayerX = LANDSCAPE_PLAYER_X
            playerX = LANDSCAPE_PLAYER_X
        }
        val delta = groundY - oldGround
        val deltaX = playerX - oldPlayerX
        val minPlayerY = ceilingY()
        if (delta != 0f) {
            playerY = (playerY + delta).coerceIn(minPlayerY, groundY - currentPlayerHeight())
            preJumpY += delta
            slamFallStartY += delta
            dragonBeamTargetY += delta
            voltArcTargetY += delta
            cyberCatParryTargetY += delta
            slamShockwaveY += delta
            ghostFeetY += delta
        } else {
            playerY = playerY.coerceIn(minPlayerY, groundY - currentPlayerHeight())
        }
        if (deltaX != 0f) {
            dragonBeamTargetX += deltaX
            voltArcTargetX += deltaX
            cyberCatParryTargetX += deltaX
            slamShockwaveX += deltaX
            ghostScreenX += deltaX
        }
        if (delta != 0f || deltaX != 0f) {
            for (plat in platforms) {
                plat.x += deltaX
                plat.y += delta
                plat.originX += deltaX
                plat.originY += delta
            }
            for (g in geysers) {
                g.x += deltaX
            }
            for (hz in hazards) {
                hz.x += deltaX
                hz.y += delta
                hz.baseY += delta
            }
            for (col in collectibles) {
                col.x += deltaX
                col.y += delta
            }
            for (proj in bossProjectiles) {
                proj.x += deltaX
                proj.y += delta
            }
            for (p in particles) {
                p.x += deltaX
                p.y += delta
            }
            for (ft in floatingTexts) {
                ft.x += deltaX
                ft.y += delta
            }
            for (n in physicsEngine.cloth) {
                n.x += deltaX
                n.prevX += deltaX
                n.y += delta
                n.prevY += delta
            }
            for (d in physicsEngine.debris) {
                if (d.active) {
                    d.x += deltaX
                    d.y += delta
                }
            }
            for (r in cameraController.impactRings) {
                if (r.active) {
                    r.x += deltaX
                    r.y += delta
                }
            }
            for (wp in weatherEngine.patches) {
                wp.x += deltaX
            }
            for (ls in weatherEngine.lightningStrikes) {
                ls.x += deltaX
            }
            for (th in weatherEngine.thermals) {
                th.x += deltaX
            }
        }
        activeBoss?.let {
            it.x += deltaX
            val baseY = bossBaseY(it.kind)
            it.baseY = baseY
            it.y = baseY
            it.lastOscY = baseY
            it.anchorX = if (isPortrait) {
                worldWidth - PORTRAIT_BOSS_ANCHOR_INSET
            } else {
                worldWidth - LANDSCAPE_BOSS_ANCHOR_INSET
            }
        }
    }

    fun effectiveHeroPerk(): HeroId {
        if (hero != HeroId.CUSTOM) return hero
        val inherited = customHero.perkHeroId
        return if (inherited == HeroId.CUSTOM) HeroId.STRIDE else inherited
    }

    fun hasRelic(relic: RelicId): Boolean = activeRelics.contains(relic)

    fun currentScoreMult(): Float {
        val owlMult = when {
            pet != PetId.OWL -> 1f
            hasRelic(RelicId.PET_OVERCLOCK) -> 1.13f
            else -> 1.10f
        }
        val gadgetScoreMult = if (gadgetScoreBoostActive) 1.15f else 1f
        val comboMult = 1f + (combo - 1) * 0.15f
        val glassCannonMult = if (hasRelic(RelicId.GLASS_CANNON)) 1.50f else 1f
        val flowMult = if (flowOverdriveTimer > 0f) FLOW_OVERDRIVE_SCORE_MULT else 1f
        val remixMult = if (odysseyStage > 0 && odysseyRemix) 1.50f else 1f
        return (if (doubleScoreTimer > 0f) 2f else 1f) *
            (if (mode == GameMode.HARDCORE) 2f else 1f) *
            owlMult * gadgetScoreMult * comboMult * glassCannonMult * flowMult * remixMult
    }

    fun addFlow(amount: Float) {
        if (phase != GamePhase.PLAYING || amount <= 0f) return
        if (flowOverdriveTimer > 0f) {
            flowOverdriveTimer = min(FLOW_OVERDRIVE_DURATION, flowOverdriveTimer + amount * 0.03f)
            return
        }
        flowMeter = min(FLOW_MAX, flowMeter + amount)
        if (flowMeter >= FLOW_MAX) {
            flowMeter = FLOW_MAX
            flowOverdriveTimer = FLOW_OVERDRIVE_DURATION
            cameraController.triggerPunch(0.032f, 0.22f)
            cameraController.spawnImpactRing(
                playerX + playerWidth * 0.5f,
                playerY + currentPlayerHeight() * 0.5f,
                42f,
                0xFFFFE05C.toInt(),
                2.6f,
                0.42f,
            )
            addFloatingText(playerX + 10f, playerY - 16f, "APEX FLOW 1.5X!", 0xFFFFE05C.toInt(), 1.2f)
            feedback.onPowerUp()
        }
    }

    fun spawnAfterimage(color: Int, maxLife: Float = 0.24f) {
        val g = afterimages[afterimageCursor]
        afterimageCursor = (afterimageCursor + 1) % afterimages.size
        g.active = true
        g.x = playerX
        g.y = playerY + currentPlayerHeight()
        g.ducking = ducking
        g.color = color
        g.life = maxLife
        g.maxLife = maxLife
    }

    fun registerTrick(label: String, basePoints: Float, color: Int, flowBonus: Float = 6f): Int {
        if (phase != GamePhase.PLAYING) return 0
        trickChain = if (trickTimer > 0f) min(12, trickChain + 1) else 1
        trickTimer = 3.8f
        lastTrickLabel = label
        val chainMult = 1f + (trickChain - 1) * 0.25f
        val pts = (basePoints * chainMult * currentScoreMult()).toInt()
        score += pts
        if (flowBonus > 0f) addFlow(flowBonus)
        if (trickChain >= 3) {
            val rank = when {
                trickChain >= 7 -> "OMG!!"
                trickChain >= 5 -> "S-RANK!"
                else -> "STYLE x$trickChain!"
            }
            addFloatingText(playerX + 10f, playerY - 24f, "$rank +$pts", color)
        }
        return pts
    }

    fun triggerEmote(emote: EmoteId = customHero.emote, duration: Float = EMOTE_DURATION) {
        activeEmote = emote
        emoteTimer = max(emoteTimer, duration)
    }

    fun currentPlayerHeight(): Float = if (ducking && onGround) playerDuckHeight else playerStandHeight

    fun currentBiome(): BiomePalette = when (themeMode) {
        ThemeMode.CHRISTMAS -> CHRISTMAS_BIOME_PALETTE
        ThemeMode.WINTER -> WINTER_BIOME_PALETTE
        ThemeMode.NEON -> BIOMES[6]
        ThemeMode.PLASTIC -> PLASTIC_BIOME_PALETTE
        ThemeMode.CLASSIC -> BIOMES[((zoneIndex % BIOMES.size) + BIOMES.size) % BIOMES.size]
    }

    fun effectiveWeather(): WeatherCondition {
        return when (weatherSource) {
            WeatherSource.MANUAL -> manualWeather
            WeatherSource.LIVE -> liveWeather ?: WeatherCondition.CLEAR
            WeatherSource.AUTO -> when {
                plasticTheme -> WeatherCondition.CLEAR
                winterTheme || christmasTheme -> WeatherCondition.SNOW
                neonTheme -> WeatherCondition.RAIN
                else -> when (((zoneIndex % BIOMES.size) + BIOMES.size) % BIOMES.size) {
                    2 -> WeatherCondition.FOG
                    4 -> WeatherCondition.SNOW
                    5 -> WeatherCondition.HEAT
                    6 -> WeatherCondition.RAIN
                    9 -> WeatherCondition.STORM
                    else -> WeatherCondition.CLEAR
                }
            }
        }
    }

    fun weatherBadgeLabel(): String {
        val cond = effectiveWeather()
        val isNight = cond == WeatherCondition.CLEAR && nightFactor() >= 0.62f
        val isLive = weatherSource == WeatherSource.LIVE
        val temp = if (isLive) liveTemperatureC else null
        if (cond == cachedBadgeCond && isNight == cachedBadgeNight && isLive == cachedBadgeLive && temp == cachedBadgeTemp) {
            return cachedBadgeLabel
        }
        val badge = if (isNight) "MOON" else cond.badge
        val label = if (isLive && temp != null) "$badge ${temp}C" else badge
        cachedBadgeCond = cond
        cachedBadgeNight = isNight
        cachedBadgeLive = isLive
        cachedBadgeTemp = temp
        cachedBadgeLabel = label
        return label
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

    fun startChallengeRun(spec: ChallengeSpec, loadout: RunLoadout = RunLoadout.DEFAULT) {
        mode = spec.mode
        hero = spec.hero
        startNewRun(loadout.copy(challenge = spec))
    }

    fun startOdysseyStage(stage: Int, loadout: RunLoadout = RunLoadout.DEFAULT, remix: Boolean = false) {
        val stageSpec = OdysseyCampaign.getStage(stage)
        mode = GameMode.ODYSSEY
        odysseyStage = stageSpec.stage
        odysseyRemix = remix
        startNewRunInternal(loadout, odysseySpec = stageSpec, remix = remix)
    }

    fun startNewRun(loadout: RunLoadout = RunLoadout.DEFAULT) {
        if (mode == GameMode.ODYSSEY) {
            val stageSpec = OdysseyCampaign.getStage(if (odysseyStage in 1..OdysseyCampaign.STAGE_COUNT) odysseyStage else 1)
            odysseyStage = stageSpec.stage
            startNewRunInternal(loadout, odysseySpec = stageSpec, remix = odysseyRemix)
        } else {
            odysseyStage = 0
            odysseyRemix = false
            startNewRunInternal(loadout, odysseySpec = null, remix = false)
        }
    }

    fun buildRecordedGhost(): GhostData = GhostData(
        seed = runSeed,
        mode = mode,
        stageOrLevel = if (odysseyStage in 1..OdysseyCampaign.STAGE_COUNT) odysseyStage else level.coerceIn(1, 8),
        hero = hero,
        finalDistance = distance.roundToInt().coerceIn(0, 0xFFFF),
        frames = recordedGhostFrames.toList(),
    )

    private fun startNewRunInternal(
        loadout: RunLoadout,
        odysseySpec: OdysseyStage?,
        remix: Boolean,
    ) {
        phase = GamePhase.PLAYING
        val challenge = loadout.challenge
        activeChallenge = challenge
        challengeBeaten = false
        startLevelOffset = when {
            odysseySpec != null -> odysseySpec.stage - 1
            challenge != null -> challenge.startLevel.coerceIn(1, 8) - 1
            else -> 0
        }

        val isHardcore = mode == GameMode.HARDCORE
        maxJumps = loadout.maxJumps.coerceAtLeast(1)
        secondWindReady = loadout.secondWindReady
        gadgetMagnetActive = loadout.gadgetMagnetActive
        gadgetScoreBoostActive = loadout.gadgetScoreBoostActive
        doubleCoinsRunActive = loadout.doubleCoins
        loadout.hat?.let { hat = it }
        loadout.cape?.let { cape = it }
        loadout.trailId?.let { trailId = it }
        loadout.customHero?.let { customHero = it }
        magnetBonusSec = loadout.magnetBonusSec.coerceAtLeast(0f)
        coinValueMult = loadout.coinValueMult.coerceAtLeast(1f)
        invulnBonusSec = loadout.invulnBonusSec.coerceAtLeast(0f)
        trailTimer = 0f

        activeRelics.clear()
        pendingRelicChoices.clear()
        pendingRelicDraftTimer = 0f
        vampiricStompCounter = 0

        val perkHero = effectiveHeroPerk()
        val baseHp = if (isHardcore) 1 else perkHero.maxHp
        maxHp = if (isHardcore) 1 else baseHp + loadout.extraHearts.coerceAtLeast(0)
        hp = maxHp
        hasShield = loadout.startShield
        magnetTimer = loadout.startMagnetSec.coerceAtLeast(0f)
        doubleScoreTimer = 0f
        slowMoTimer = 0f
        turboTimer = loadout.startTurboSec.coerceAtLeast(0f)
        score = loadout.startingScore.coerceAtLeast(0f)
        runCoins = 0
        distance = 0f
        stomps = 0
        closeCalls = 0
        bossesDefeated = 0
        krampusDefeatedThisRun = false
        reindeerGiftTimer = REINDEER_INITIAL_GIFT_DELAY
        cyberCatParryTimer = CYBER_CAT_INITIAL_PARRY_DELAY
        cyberCatParryFxTimer = 0f
        phoenixOrbTimer = PHOENIX_INITIAL_ORB_DELAY
        phoenixOrbFxTimer = 0f
        elapsed = 0f
        scrollX = 0f
        level = 1 + startLevelOffset
        zoneIndex = when {
            odysseySpec != null -> odysseySpec.biomeIndex
            themeMode != ThemeMode.CLASSIC -> themeDefaultZoneIndex(themeMode)
            else -> startLevelOffset % BIOMES.size
        }
        val levelSpeedBonus = startLevelOffset * 20f
        val remixMult = if (odysseySpec != null && remix) ODYSSEY_REMIX_SPEED_MULT else 1f
        currentSpeed = ((if (isHardcore) HARDCORE_START_SPEED else BASE_RUN_SPEED) + levelSpeedBonus) * remixMult
        baseRunSpeed = currentSpeed
        dropThroughTimer = 0f
        previousBestBeforeRun = bestScore
        runStartBestDistance = bestDistance
        bestDistanceFlagPassed = false

        odysseyStageCleared = false
        odysseyStarsEarned = 0
        runStarCoins = 0
        runHitsTaken = 0
        odysseyLoop = 1
        omegaDefeatedThisRun = false
        runKrakensDefeated = 0
        runAutomatonsDefeated = 0
        runOmegasDefeated = 0
        atlantisReachedThisRun = (zoneIndex == 7 || level >= 6 || odysseyStage >= 6)
        nextStarCoinIdx = 0
        odysseyBossSpawned = false

        standingPlatformId = -1
        grinding = false
        activeRailId = -1
        runGrindMeters = 0f
        railSparkTimer = 0f
        railDetachCooldown = 0f
        geyserSpawnTimer = 3.2f
        windDirection = 0
        windTelegraphTimer = 0f
        windActiveTimer = 0f
        runWindGustsSurvived = 0
        windNextCooldown = 5.5f

        if (loadout.ghost != null) {
            activeGhost = loadout.ghost
        }
        ghostPlayback = activeGhost?.let { GhostPlaybackState(it) }
        ghostVisible = false
        ghostScreenX = basePlayerX
        ghostFeetY = groundY
        ghostDucking = false
        ghostSpecial = false
        ghostSplitMeters = 0f
        ghostBeaten = false
        recordedGhostFrames.clear()
        ghostSampleTimer = 0f
        ghostLastSampleDist = 0f

        val overrideSeed = loadout.seedOverride?.takeIf { it != 0 }
        runRng = when {
            odysseySpec != null -> {
                val seed = odysseySpec.seed + (if (remix) 10000 else 0)
                runSeed = seed
                Random(seed.toLong() and 0xFFFFFFFFL)
            }
            challenge != null -> {
                runSeed = challenge.seed
                Random(challenge.seed.toLong() and 0xFFFFFFFFL)
            }
            overrideSeed != null -> {
                runSeed = overrideSeed
                Random(overrideSeed.toLong() and 0xFFFFFFFFL)
            }
            mode == GameMode.DAILY -> {
                val dateStr = LocalDate.now().toString()
                var hash = 2166136261L
                for (ch in dateStr) {
                    hash = (hash xor ch.code.toLong()) * 16777619L
                }
                runSeed = hash.toInt()
                Random(hash)
            }
            else -> {
                runSeed = 0
                Random.Default
            }
        }

        playerX = basePlayerX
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
        dashTimer = 0f
        dashCooldown = 0f
        dashMaxCooldown = AIR_DASH_COOLDOWN
        slamArmed = false
        slamFallStartY = 0f
        wasFastFalling = false
        slamShockwaveTimer = 0f
        slamShockwaveRadius = GROUND_SLAM_RADIUS
        voltArcTimer = 0f
        emoteTimer = 0f
        activeEmote = null
        runDashes = 0
        runSlamKos = 0
        screenShake = 0f
        hitstopTimer = 0f
        playerScaleX = 1f
        playerScaleY = 1f
        holdingJump = false
        combo = 1
        comboTimer = 0f
        flowMeter = 0f
        flowOverdriveTimer = 0f
        vaultBoostTimer = 0f
        boostRingTimer = 0f
        trickChain = 0
        trickTimer = 0f
        lastTrickLabel = ""
        coinStreak = 0
        coinStreakTimer = 0f
        boostRingsPassed = 0
        afterimageEmitTimer = 0f
        for (i in afterimages.indices) afterimages[i].active = false
        effectiveScrollSpeed = currentSpeed
        physicsEngine.reset(basePlayerX + 4f, groundY - playerStandHeight + 8f)
        weatherEngine.reset(effectiveWeather(), true)
        cameraController.reset(isTitle = false, preserveLaunchFromTitle = true)
        bannerText = when {
            odysseySpec != null -> if (remix) "ODYSSEY+ ${odysseySpec.stage} · ${odysseySpec.name}" else "STAGE ${odysseySpec.stage} · ${odysseySpec.name}"
            challenge != null -> "CHALLENGE · BEAT ${challenge.targetScore}"
            mode == GameMode.DAILY -> "DAILY SEED · ${LocalDate.now()}"
            else -> null
        }
        bannerTimer = when {
            odysseySpec != null -> 2.4f
            challenge != null -> 2.6f
            mode == GameMode.DAILY -> 2.2f
            else -> 0f
        }
        bannerColor = when {
            odysseySpec != null -> 0xFFFFE05C.toInt()
            challenge != null -> 0xFFFFE05C.toInt()
            else -> 0xFF78E8FF.toInt()
        }
        playerY = groundY - playerStandHeight

        resetJumpCancelState()
        clearWorldEntities()

        for (r in loadout.startingRelics) {
            applyRelic(r)
        }

        hazardSpawnTimer = 1.8f
        collectibleSpawnTimer = 0.7f
        platformSpawnTimer = 3.4f
        nextBossTime = if (mode == GameMode.BOSS_RUSH) BOSS_RUSH_INITIAL_DELAY_SEC else BOSS_NORMAL_INTERVAL_SEC
        dragonZapTimer = DRAGON_INITIAL_ZAP_DELAY
        dragonBeamTimer = 0f
        feedback.onBiomeChanged(zoneIndex)
        feedback.onBossActiveChanged(false)
    }

    fun selectRelic(index: Int): RelicId? {
        if (phase != GamePhase.PERK_DRAFT) return null
        val picked = pendingRelicChoices.getOrNull(index) ?: return null
        applyRelic(picked)
        pendingRelicChoices.clear()
        phase = GamePhase.PLAYING
        invulnTimer = max(invulnTimer, 0.5f)
        bannerText = "RELIC · ${picked.displayName}"
        bannerTimer = 2.0f
        bannerColor = picked.accentColor
        addFloatingText(playerX + 8f, playerY - 16f, picked.displayName, picked.accentColor, 1.3f)
        feedback.onRelicPicked(picked)
        return picked
    }

    private fun applyRelic(relic: RelicId) {
        if (activeRelics.contains(relic)) return
        activeRelics.add(relic)
        when (relic) {
            RelicId.GLASS_CANNON -> {
                maxHp = (maxHp - 1).coerceAtLeast(1)
                hp = hp.coerceAtMost(maxHp)
            }
            RelicId.PET_OVERCLOCK -> {
                dragonZapTimer *= 0.65f
                reindeerGiftTimer *= 0.65f
                cyberCatParryTimer *= 0.65f
                phoenixOrbTimer *= 0.65f
            }
            else -> Unit
        }
    }

    fun tryAirDash(): Boolean {
        if (phase != GamePhase.PLAYING || dashCooldown > 0f || dashTimer > 0f) return false
        val effectiveCooldown = AIR_DASH_COOLDOWN * (if (hasRelic(RelicId.ZERO_G_THRUSTERS)) 0.60f else 1f)
        val wasDuckingOnGround = ducking && onGround && !onPlatform
        ducking = false
        if (grinding) {
            grinding = false
            activeRailId = -1
            railDetachCooldown = RAIL_DETACH_COOLDOWN
        }
        if (wasDuckingOnGround) {
            playerY = groundY - playerStandHeight
        }
        dashTimer = AIR_DASH_DURATION
        dashCooldown = effectiveCooldown
        dashMaxCooldown = effectiveCooldown
        playerVy = 0f
        slamArmed = false
        wasFastFalling = false
        invulnTimer = max(invulnTimer, AIR_DASH_DURATION + 0.06f)
        runDashes++
        playerScaleX = 1.28f
        playerScaleY = 0.80f

        val isVolt = effectiveHeroPerk() == HeroId.VOLT
        val dustColor = if (isVolt) 0xFF58E8FF.toInt() else 0xFF78E8FF.toInt()
        spawnDust(playerX + 6f, playerY + currentPlayerHeight() * 0.5f, 10, dustColor)
        addFloatingText(playerX + 8f, playerY - 12f, "DASH!", dustColor)
        cameraController.triggerPunch(-0.025f)
        cameraController.spawnImpactRing(
            playerX + playerWidth * 0.5f,
            playerY + currentPlayerHeight() * 0.5f,
            24f,
            dustColor,
            2.1f,
            0.26f,
        )
        addFlow(8f)
        feedback.onAirDash()

        if (isVolt) {
            var target: HazardEntity? = null
            var bestX = Float.MAX_VALUE
            for (i in 0 until hazards.size) {
                val h = hazards[i]
                if (!h.defeated && h.x >= playerX && h.x < worldWidth && h.x < bestX) {
                    bestX = h.x
                    target = h
                }
            }
            if (target != null) {
                target.defeated = true
                target.stomped = true
                target.vy = -190f
                voltArcTimer = VOLT_ARC_DURATION
                voltArcTargetX = target.x + target.width * 0.5f
                voltArcTargetY = target.y + target.height * 0.5f
                bumpCombo()
                val zapPts = (75f * currentScoreMult()).toInt()
                score += zapPts
                spawnDust(voltArcTargetX, voltArcTargetY, 12, 0xFF58E8FF.toInt())
                addFloatingText(voltArcTargetX, target.y - 10f, "+$zapPts ZAP!", 0xFF58E8FF.toInt())
                feedback.onZap()
            }
        }
        return true
    }

    fun pressJump() {
        if (phase == GamePhase.PLAYING) {
            holdingJump = true
            jumpBufferTimer = JUMP_BUFFER_WINDOW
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
    private var preJumpInvulnTimer: Float = 0f
    private var preJumpSmokeDashTimer: Float = 0f
    private var lastGroundJumpElapsed: Float = -10f

    private fun armGroundSlamIfEligible() {
        if (!wasFastFalling) {
            slamFallStartY = playerY
            wasFastFalling = true
        }
        if (effectiveHeroPerk() == HeroId.GOLEM || (groundY - playerStandHeight) - slamFallStartY >= GROUND_SLAM_MIN_DROP_PX) {
            slamArmed = true
        }
    }

    fun setDuck(active: Boolean) {
        if (!active) {
            val wasDuck = ducking
            ducking = false
            slamArmed = false
            wasFastFalling = false
            if (phase == GamePhase.PLAYING && onGround && !onPlatform && wasDuck) {
                playerY = groundY - currentPlayerHeight()
            }
            return
        }
        if (phase != GamePhase.PLAYING) return
        val wasDuck = ducking
        ducking = true
        if (grinding) {
            grinding = false
            activeRailId = -1
            railDetachCooldown = RAIL_DETACH_COOLDOWN + 0.06f
            onPlatform = false
            onGround = false
            jumpCutActive = false
            dashTimer = 0f
            playerY += 6f
            playerVy = FAST_FALL_MIN_VY * 0.65f
        } else if (onPlatform) {
            onPlatform = false
            standingPlatformId = -1
            onGround = false
            jumpCutActive = false
            dashTimer = 0f
            dropThroughTimer = DROP_THROUGH_DURATION
            playerY += 4f
            playerVy = max(playerVy, 55f)
        } else if (!onGround) {
            dashTimer = 0f
            armGroundSlamIfEligible()
            if (playerVy < FAST_FALL_MIN_VY) {
                playerVy = FAST_FALL_MIN_VY
            }
        } else if (onGround && !onPlatform && !wasDuck) {
            playerY = groundY - currentPlayerHeight()
        }
    }

    /**
     * Cancels a jump that fired within the last 100ms (e.g. when the user starts a Swipe-Down gesture)
     * and transitions directly into Duck / platform drop-through without an accidental hop.
     */
    fun cancelRecentJumpAndDuck() {
        if (phase != GamePhase.PLAYING) return
        holdingJump = false
        jumpBufferTimer = 0f
        jumpCutActive = false
        val sinceJump = elapsed - lastGroundJumpElapsed
        if (sinceJump in 0f..JUMP_CANCEL_WINDOW && playerVy < 0f) {
            onGround = preJumpOnGround
            onPlatform = preJumpOnPlatform
            jumpsRemaining = preJumpJumps
            playerY = preJumpY
            playerVy = 0f
            playerScaleX = 1f
            playerScaleY = 1f
            invulnTimer = min(invulnTimer, max(0f, preJumpInvulnTimer - sinceJump))
            smokeDashTimer = min(smokeDashTimer, max(0f, preJumpSmokeDashTimer - sinceJump))
            lastGroundJumpElapsed = -10f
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
        clearWorldEntities()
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
        dashTimer = 0f
        dashCooldown = 0f
        dashMaxCooldown = AIR_DASH_COOLDOWN
        slamArmed = false
        slamFallStartY = 0f
        wasFastFalling = false
        slamShockwaveTimer = 0f
        slamShockwaveRadius = GROUND_SLAM_RADIUS
        voltArcTimer = 0f
        cyberCatParryFxTimer = 0f
        phoenixOrbFxTimer = 0f
        emoteTimer = 0f
        activeEmote = null
        runDashes = 0
        runSlamKos = 0
        activeRelics.clear()
        pendingRelicChoices.clear()
        pendingRelicDraftTimer = 0f
        vampiricStompCounter = 0
        activeChallenge = null
        challengeBeaten = false
        startLevelOffset = 0
        odysseyStage = 0
        odysseyRemix = false
        odysseyStageCleared = false
        odysseyStarsEarned = 0
        runStarCoins = 0
        runHitsTaken = 0
        odysseyLoop = 1
        omegaDefeatedThisRun = false
        runKrakensDefeated = 0
        runAutomatonsDefeated = 0
        runOmegasDefeated = 0
        atlantisReachedThisRun = false
        nextStarCoinIdx = 0
        odysseyBossSpawned = false
        standingPlatformId = -1
        grinding = false
        activeRailId = -1
        runGrindMeters = 0f
        railSparkTimer = 0f
        railDetachCooldown = 0f
        windDirection = 0
        windTelegraphTimer = 0f
        windActiveTimer = 0f
        runWindGustsSurvived = 0
        ghostPlayback = null
        ghostVisible = false
        ghostSplitMeters = 0f
        ghostBeaten = false
        recordedGhostFrames.clear()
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
        playerX = basePlayerX
        playerVy = 0f
        level = 1
        distance = 0f
        scrollX = 0f
        effectiveScrollSpeed = TITLE_SCROLL_SPEED
        flowMeter = 0f
        flowOverdriveTimer = 0f
        vaultBoostTimer = 0f
        zoneIndex = themeDefaultZoneIndex(themeMode)
        playerY = groundY - playerStandHeight
        physicsEngine.reset(basePlayerX + 4f, groundY - playerStandHeight + 8f)
        weatherEngine.reset(effectiveWeather(), true)
        cameraController.reset(isTitle = true, preserveLaunchFromTitle = false)
        resetJumpCancelState()
    }

    private fun clearWorldEntities() {
        platforms.clear()
        geysers.clear()
        hazards.clear()
        collectibles.clear()
        bossProjectiles.clear()
        for (i in particles.indices) {
            if (particlePool.size < MAX_PARTICLES) particlePool.add(particles[i])
        }
        particles.clear()
        for (i in floatingTexts.indices) {
            if (floatingTextPool.size < MAX_FLOATING_TEXTS) floatingTextPool.add(floatingTexts[i])
        }
        floatingTexts.clear()
        particleEvictIdx = 0
        floatingTextEvictIdx = 0
        activeBoss = null
    }

    private fun resetJumpCancelState() {
        lastGroundJumpElapsed = -10f
        preJumpY = playerY
        preJumpOnGround = true
        preJumpOnPlatform = false
        preJumpJumps = maxJumps
        preJumpInvulnTimer = 0f
        preJumpSmokeDashTimer = 0f
    }

    private fun tryConsumeJump() {
        if (jumpBufferTimer <= 0f) return
        val headwindJumpMult = if (windActiveTimer > 0f && windDirection < 0 && effectiveHeroPerk() != HeroId.GOLEM) {
            WIND_HEADWIND_JUMP_MULT
        } else {
            1f
        }
        val jumpMult = (if (hasRelic(RelicId.BOUNCY_SOLE)) BOUNCY_SOLE_JUMP_MULT else 1f) * headwindJumpMult
        if (grinding) {
            val feetY = playerY + currentPlayerHeight()
            grinding = false
            activeRailId = -1
            railDetachCooldown = RAIL_DETACH_COOLDOWN
            onGround = false
            onPlatform = false
            standingPlatformId = -1
            playerVy = ZIP_RAIL_JUMP_VELOCITY * jumpMult
            jumpsRemaining = (maxJumps - 1).coerceAtLeast(0)
            jumpBufferTimer = 0f
            jumpCutActive = false
            ducking = false
            slamArmed = false
            wasFastFalling = false
            playerScaleX = 0.80f
            playerScaleY = 1.24f
            spawnDust(playerX + 10f, feetY, 8, 0xFFFFE878.toInt())
            feedback.onJump(false)
            return
        }
        if (onGround || coyoteTimer > 0f) {
            val feetY = playerY + currentPlayerHeight()
            val wasSlidingOrHydro = ducking || weatherEngine.hydroplaneTimer > 0f
            preJumpY = playerY
            preJumpOnGround = onGround
            preJumpOnPlatform = onPlatform
            preJumpJumps = jumpsRemaining
            preJumpInvulnTimer = invulnTimer
            preJumpSmokeDashTimer = smokeDashTimer
            lastGroundJumpElapsed = elapsed
            if (ducking) {
                playerY = feetY - playerStandHeight
            }
            playerVy = JUMP_VELOCITY * jumpMult
            onGround = false
            onPlatform = false
            standingPlatformId = -1
            coyoteTimer = 0f
            jumpsRemaining = maxJumps - 1
            jumpBufferTimer = 0f
            jumpCutActive = false
            ducking = false
            slamArmed = false
            wasFastFalling = false
            playerScaleX = 0.82f
            playerScaleY = 1.22f
            if (wasSlidingOrHydro) {
                physicsEngine.vxImpulse = max(physicsEngine.vxImpulse, VAULT_JUMP_IMPULSE)
                vaultBoostTimer = VAULT_BOOST_DURATION
                physicsEngine.applySpringImpulse(-2.0f, 2.6f, 0.7f)
                cameraController.triggerPunch(-0.02f)
                cameraController.spawnImpactRing(
                    playerX + playerWidth * 0.5f,
                    feetY - 2f,
                    22f,
                    0xFF78F0FF.toInt(),
                    2.0f,
                    0.28f,
                )
                spawnDust(playerX + 10f, feetY, 10, 0xFF78F0FF.toInt())
                addFloatingText(playerX + 10f, playerY - 12f, "VAULT!", 0xFF78F0FF.toInt())
                addFlow(14f)
            } else {
                physicsEngine.applySpringImpulse(-1.5f, 2.0f, -0.35f)
                spawnDust(playerX + 10f, feetY, 6, 0xFFE8EEF8.toInt())
            }
            feedback.onJump(false)
        } else if (jumpsRemaining > 0) {
            preJumpY = playerY
            preJumpOnGround = false
            preJumpOnPlatform = false
            preJumpJumps = jumpsRemaining
            preJumpInvulnTimer = invulnTimer
            preJumpSmokeDashTimer = smokeDashTimer
            lastGroundJumpElapsed = elapsed
            playerVy = DOUBLE_JUMP_VELOCITY * jumpMult
            jumpsRemaining--
            jumpBufferTimer = 0f
            jumpCutActive = false
            ducking = false
            slamArmed = false
            wasFastFalling = false
            playerScaleX = 0.84f
            playerScaleY = 1.18f
            physicsEngine.applySpringImpulse(-1.3f, 1.9f, 0.25f)
            cameraController.spawnImpactRing(
                playerX + playerWidth * 0.5f,
                playerY + playerStandHeight - 2f,
                16f,
                0xFFFFF4A8.toInt(),
                1.6f,
                0.24f,
            )
            if (effectiveHeroPerk() == HeroId.NINJA) {
                // Shadow Ninja perk: Smoke Dash grants brief invulnerability + smooth purple shadow aura (no hurt-blink vanish!)
                invulnTimer = max(invulnTimer, NINJA_SMOKE_DASH_DURATION)
                smokeDashTimer = max(smokeDashTimer, NINJA_SMOKE_DASH_DURATION)
                spawnDust(playerX + 10f, playerY + playerStandHeight * 0.5f, 12, 0xFFC878FF.toInt())
            } else {
                spawnDust(playerX + 10f, playerY + playerStandHeight, 8, hero.accentColor)
            }
            feedback.onJump(true)
        }
    }

    fun update(rawDt: Float) {
        if (!rawDt.isFinite()) return
        val dt = rawDt.coerceIn(0f, MAX_DT)
        if (phase == GamePhase.TITLE || phase == GamePhase.WEATHER || phase == GamePhase.SHOP || phase == GamePhase.CREATOR || phase == GamePhase.DAILY || phase == GamePhase.TROPHY || phase == GamePhase.WORLD_MAP) {
            screenShake = 0f
            elapsed += dt
            if (emoteTimer > 0f) {
                emoteTimer = max(0f, emoteTimer - dt)
                if (emoteTimer <= 0f) activeEmote = null
            }
            effectiveScrollSpeed = TITLE_SCROLL_SPEED
            scrollX += TITLE_SCROLL_SPEED * dt
            weatherEngine.step(
                dt = dt,
                scrollDx = TITLE_SCROLL_SPEED * dt,
                targetRegime = effectiveWeather(),
                isPlaying = false,
                runTime = elapsed,
                worldWidth = worldWidth,
                groundY = groundY,
                playerX = playerX,
                playerY = playerY + playerStandHeight,
                playerWidth = playerWidth,
                onGround = true,
                onPlatform = false,
                isDucking = false,
                physics = physicsEngine,
            )
            physicsEngine.stepBodyDynamics(
                playerX = playerX,
                playerY = playerY + playerStandHeight,
                playerHeight = playerStandHeight,
                playerVy = 0f,
                speed = TITLE_SCROLL_SPEED,
                windVx = weatherEngine.windVx,
                elapsed = elapsed,
                onGround = true,
                isDucking = false,
                isDashing = false,
                groundY = groundY,
                dt = dt,
                zoneIndex = zoneIndex,
                plasticTheme = plasticTheme,
                winterTheme = winterTheme,
                christmasTheme = christmasTheme,
                neonTheme = neonTheme,
            )
            ScientificPhysics.updateTelemetry(
                out = physicsEngine.telemetry,
                vxPx = TITLE_SCROLL_SPEED,
                vyPx = 0f,
                axPx = 0f,
                ayPx = 0f,
                windVxPx = weatherEngine.windVx,
                altitudePx = 0f,
                onGround = true,
                surface = physicsEngine.surface,
                zoneIndex = zoneIndex,
                plasticTheme = plasticTheme,
                winterTheme = winterTheme,
                christmasTheme = christmasTheme,
                neonTheme = neonTheme,
                gravityPx = RISE_GRAVITY,
            )
            cameraController.step(
                dt = dt,
                isPlaying = false,
                speed = TITLE_SCROLL_SPEED,
                baseSpeed = BASE_RUN_SPEED,
                maxSpeed = MAX_BASE_SPEED,
                altitude = 0f,
                isDashing = false,
                isTurbo = false,
                isHydroplane = false,
                isFlowOverdrive = false,
            )
            return
        }
        if (phase == GamePhase.GAME_OVER || phase == GamePhase.RUN_CARD || phase == GamePhase.PERK_DRAFT) {
            if (screenShake > 0f) {
                shakePhase += dt
                screenShake = max(0f, screenShake - dt * SCREEN_SHAKE_DECAY)
            }
            return
        }
        if (phase != GamePhase.PLAYING) return

        // Arcade Hitstop freeze-frame (decays before physics)
        if (hitstopTimer > 0f) {
            hitstopTimer = max(0f, hitstopTimer - dt)
            if (screenShake > 0f) {
                shakePhase += dt
                screenShake = max(0f, screenShake - dt * SCREEN_SHAKE_DECAY)
            }
            return
        }

        if (dt <= 0f) return
        val substepCount = if (dt > 0.022f) {
            ceil(dt / 0.0166667f).toInt().coerceIn(2, PhysicsEngine.MAX_PHYSICS_SUBSTEPS)
        } else {
            1
        }
        val stepDt = dt / substepCount
        for (i in 0 until substepCount) {
            stepPlayingSubstep(stepDt)
            if (phase != GamePhase.PLAYING || hitstopTimer > 0f) break
        }
    }

    private fun stepPlayingSubstep(dt: Float) {
        if (screenShake > 0f) shakePhase += dt

        // Smooth analytical exponential spring-back for legacy Squash & Stretch
        playerScaleX = ScientificPhysics.expSmooth(playerScaleX, 1f, SQUASH_SPRING_RATE, dt)
        playerScaleY = ScientificPhysics.expSmooth(playerScaleY, 1f, SQUASH_SPRING_RATE, dt)

        tickTimers(dt)
        if (phase != GamePhase.PLAYING) return

        updateWind(dt)

        // Speed ramp & smooth Coulomb-coupled horizontal momentum integration
        val levelSpeedBonus = startLevelOffset * 20f
        val remixMult = if (odysseyStage > 0 && odysseyRemix) ODYSSEY_REMIX_SPEED_MULT else 1f
        val railMult = if (grinding) ZIP_RAIL_SPEED_MULT else 1f
        val headwindImmune = effectiveHeroPerk() == HeroId.GOLEM
        val windSpeedMult = when {
            windActiveTimer <= 0f || windDirection == 0 -> 1f
            windDirection > 0 -> WIND_TAILWIND_SPEED_MULT
            headwindImmune -> 1f
            else -> WIND_HEADWIND_SPEED_MULT
        }
        val chronoSurgeMult = if (activeBoss?.kind == BossKind.CHRONO_AUTOMATON && (activeBoss?.charging == true || activeBoss?.enraged == true)) {
            CHRONO_TEMPO_SURGE_MULT
        } else {
            1f
        }
        val baseSpeed = (BASE_RUN_SPEED + levelSpeedBonus + elapsed * SPEED_RAMP_PER_SEC).coerceAtMost(MAX_BASE_SPEED) *
            (if (mode == GameMode.HARDCORE) HARDCORE_SPEED_MULT else 1f) *
            remixMult * railMult * windSpeedMult * chronoSurgeMult
        val dashBoost = if (dashTimer > 0f) AIR_DASH_SPEED_BOOST else 0f
        val baseTargetSpeed = when {
            turboTimer > 0f -> baseSpeed * TURBO_SPEED_MULT
            slowMoTimer > 0f -> baseSpeed * SLOW_MO_SPEED_MULT
            else -> baseSpeed
        }

        val curPlayerH = currentPlayerHeight()
        val playerFeetY = playerY + curPlayerH
        val prevHydroplane = weatherEngine.hydroplaneTimer > 0f
        val prevSpeed = effectiveScrollSpeed

        physicsEngine.surface = weatherEngine.resolveSurface(
            playerCenterX = playerX + playerWidth * 0.5f,
            onGround = onGround,
            grinding = grinding,
            onPlatform = onPlatform,
        )
        val wxWindMult = weatherEngine.getWindSpeedMult(worldWindActive = windActiveTimer > 0f)
        physicsEngine.integrateHorizontalMomentumInto(
            currentSpeed = baseRunSpeed,
            baseTargetSpeed = baseTargetSpeed * wxWindMult,
            isDucking = ducking,
            onGround = onGround,
            dt = dt,
        )
        baseRunSpeed = physicsEngine.integratedSpeedOut
        currentSpeed = baseRunSpeed + dashBoost
        val effectiveRunSpeed = max(60f, currentSpeed + physicsEngine.vxImpulse)
        effectiveScrollSpeed = max(effectiveRunSpeed, physicsEngine.effectiveSpeedOut + dashBoost)
        val scrollDx = effectiveScrollSpeed * dt

        val wxRes = weatherEngine.step(
            dt = dt,
            scrollDx = scrollDx,
            targetRegime = effectiveWeather(),
            isPlaying = true,
            runTime = elapsed,
            worldWidth = worldWidth,
            groundY = groundY,
            playerX = playerX,
            playerY = playerFeetY,
            playerWidth = playerWidth,
            onGround = onGround,
            onPlatform = onPlatform,
            isDucking = ducking,
            physics = physicsEngine,
            rng = runRngNextFloat,
            worldWindActive = windActiveTimer > 0f,
            worldWindDirection = windDirection,
        )
        if (wxRes.triggeredHydroplane || (!prevHydroplane && weatherEngine.hydroplaneTimer > 0f)) {
            cameraController.triggerPunch(-0.022f)
            cameraController.spawnImpactRing(
                playerX + playerWidth * 0.5f,
                playerFeetY - 2f,
                24f,
                0xFF68F0FF.toInt(),
                2.0f,
                0.28f,
            )
            addFloatingText(playerX + 4f, playerY - 14f, "HYDROPLANE!", 0xFF68F0FF.toInt())
            addFlow(16f)
        }
        if (wxRes.inThermalUpdraft && dashTimer <= 0f) {
            playerVy = max(WeatherEngine.THERMAL_MAX_UP_VY, playerVy - WeatherEngine.THERMAL_LIFT * dt)
        }
        val strikeX = wxRes.lightningStrikeX
        if (strikeX != null) {
            screenShake = max(screenShake, 3.2f)
            val zapRadius = WeatherEngine.LIGHTNING_RADIUS * 1.45f
            for (i in 0 until hazards.size) {
                val h = hazards[i]
                if (h.defeated || h.stomped) continue
                val hCx = h.x + h.width * 0.5f
                if (abs(hCx - strikeX) <= zapRadius) {
                    h.stomped = true
                    h.defeated = true
                    h.vy = -170f
                    score += 50f * currentScoreMult()
                    spawnDust(hCx, h.y + h.height * 0.5f, 10, 0xFFFFFF98.toInt())
                    addFloatingText(h.x, h.y - 10f, "ZAPPED! +50", 0xFFFFFF98.toInt())
                    feedback.onZap()
                }
            }
        }
        if (wxRes.lightningHitPlayer) {
            damagePlayer()
            if (phase != GamePhase.PLAYING) return
        }
        if (vaultBoostTimer > 0f) {
            vaultBoostTimer = max(0f, vaultBoostTimer - dt)
        }
        if (boostRingTimer > 0f) {
            boostRingTimer = max(0f, boostRingTimer - dt)
        }
        if (trickTimer > 0f) {
            trickTimer = max(0f, trickTimer - dt)
            if (trickTimer == 0f) {
                trickChain = 0
                lastTrickLabel = ""
            }
        }
        if (coinStreakTimer > 0f) {
            coinStreakTimer = max(0f, coinStreakTimer - dt)
            if (coinStreakTimer == 0f) coinStreak = 0
        }
        val kineticEcho =
            dashTimer > 0f || boostRingTimer > 0f || vaultBoostTimer > 0f || slamArmed || turboTimer > 0f || flowOverdriveTimer > 0f
        if (kineticEcho) {
            afterimageEmitTimer -= dt
            if (afterimageEmitTimer <= 0f) {
                afterimageEmitTimer = if (dashTimer > 0f || boostRingTimer > 0f) 0.04f else 0.075f
                val echoCol = when {
                    slamArmed -> 0xFFFF9838.toInt()
                    boostRingTimer > 0f || flowOverdriveTimer > 0f || turboTimer > 0f -> 0xFFFFE05C.toInt()
                    else -> 0xFF68F0FF.toInt()
                }
                spawnAfterimage(echoCol, if (dashTimer > 0f) 0.24f else 0.20f)
            }
        } else {
            afterimageEmitTimer = 0f
        }
        val afterScroll = effectiveScrollSpeed * dt * 0.72f
        for (i in afterimages.indices) {
            val g = afterimages[i]
            if (!g.active) continue
            g.life -= dt
            if (g.life <= 0f) {
                g.active = false
            } else {
                g.x -= afterScroll
            }
        }
        if (flowOverdriveTimer > 0f) {
            flowOverdriveTimer = max(0f, flowOverdriveTimer - dt)
            flowMeter = if (flowOverdriveTimer > 0f) {
                (flowOverdriveTimer / FLOW_OVERDRIVE_DURATION) * FLOW_MAX
            } else {
                0f
            }
        } else if (flowMeter > 0f) {
            flowMeter = max(0f, flowMeter - FLOW_DECAY_PER_SEC * dt)
        }
        physicsEngine.stepBodyDynamics(
            playerX = playerX,
            playerY = playerFeetY,
            playerHeight = curPlayerH,
            playerVy = playerVy,
            speed = effectiveScrollSpeed,
            windVx = weatherEngine.windVx,
            elapsed = elapsed,
            onGround = onGround,
            isDucking = ducking,
            isDashing = dashTimer > 0f,
            groundY = groundY,
            dt = dt,
            zoneIndex = zoneIndex,
            plasticTheme = plasticTheme,
            winterTheme = winterTheme,
            christmasTheme = christmasTheme,
            neonTheme = neonTheme,
        )
        physicsEngine.stepDebris(
            windVx = weatherEngine.windVx,
            groundY = groundY,
            dt = dt,
            zoneIndex = zoneIndex,
            plasticTheme = plasticTheme,
            winterTheme = winterTheme,
            christmasTheme = christmasTheme,
            neonTheme = neonTheme,
        )
        cameraController.step(
            dt = dt,
            isPlaying = true,
            speed = effectiveScrollSpeed,
            baseSpeed = BASE_RUN_SPEED,
            maxSpeed = MAX_BASE_SPEED,
            altitude = max(0f, groundY - playerFeetY),
            isDashing = dashTimer > 0f,
            isTurbo = turboTimer > 0f,
            isHydroplane = weatherEngine.hydroplaneTimer > 0f,
            isFlowOverdrive = flowOverdriveTimer > 0f,
        )

        val horizAccelPx = if (dt > 1e-5f) (effectiveScrollSpeed - prevSpeed) / dt else 0f
        scrollX += scrollDx
        distance += scrollDx / PIXELS_PER_METER
        val distInt = distance.toInt()
        if (distInt > bestDistance) {
            bestDistance = distInt
        }
        if (runStartBestDistance >= BEST_FLAG_MIN_DISTANCE && !bestDistanceFlagPassed && distance >= runStartBestDistance) {
            bestDistanceFlagPassed = true
            triggerEmote(customHero.emote)
            spawnDust(playerX + playerWidth * 0.5f, groundY - 28f, 10, 0xFFFFE05C.toInt())
            spawnDust(playerX + playerWidth * 0.5f, groundY - 24f, 8, 0xFF78F0A8.toInt())
            addFloatingText(playerX + 6f, playerY - 16f, "NEW BEST DIST!", 0xFF78F0A8.toInt(), 1.3f)
            if (bannerTimer <= 0f) {
                bannerText = "NEW RECORD · ${runStartBestDistance}m+"
                bannerTimer = 2.2f
                bannerColor = 0xFF78F0A8.toInt()
            }
            feedback.onPowerUp()
        }

        val owlMult = when {
            pet != PetId.OWL -> 1f
            hasRelic(RelicId.PET_OVERCLOCK) -> 1.13f
            else -> 1.10f
        }
        val scoreMult = currentScoreMult()
        score += (scrollDx * SCORE_DISTANCE_FACTOR) * scoreMult

        // Level & biome progression + retro banners (locked to stage biome in Odyssey mode)
        if (odysseyStage == 0) {
            val newLevel = (elapsed / LEVEL_DURATION_SEC).toInt() + 1 + startLevelOffset
            if (newLevel > level) {
                level = newLevel
                if (level >= 6) atlantisReachedThisRun = true
                score += LEVEL_UP_BONUS_SCORE * owlMult
                val lvlName = LEVEL_NAMES[(level - 1) % LEVEL_NAMES.size]
                bannerText = "LEVEL $level · $lvlName"
                bannerTimer = 2.6f
                bannerColor = 0xFF78F0A8.toInt()
                addFloatingText(playerX + 20f, playerY - 18f, "LEVEL $level! +250", 0xFF78F0A8.toInt())
            }
            if (themeMode == ThemeMode.CLASSIC) {
                val nextZone = ((distance / BIOME_DISTANCE_STEP).toInt() + startLevelOffset) % BIOMES.size
                if (nextZone != zoneIndex) {
                    zoneIndex = nextZone
                    if (zoneIndex == 7) atlantisReachedThisRun = true
                    feedback.onBiomeChanged(zoneIndex)
                    if (bannerTimer <= 0f) {
                        bannerText = BIOMES[zoneIndex].name
                        bannerTimer = 2.2f
                        bannerColor = 0xFFFFE05C.toInt()
                    }
                }
            }
        } else {
            // Odyssey stage: spawn 3 Star Coins across stage length
            val stageSpec = OdysseyCampaign.getStage(odysseyStage)
            if (nextStarCoinIdx < 3) {
                val threshold = stageSpec.lengthMeters * STAR_COIN_PROGRESS[nextStarCoinIdx]
                if (distance >= threshold) {
                    val coinY = groundY - (if (nextStarCoinIdx == 1) 72f else 54f)
                    collectibles.add(
                        CollectibleEntity(
                            x = worldWidth + 24f,
                            y = coinY,
                            type = CollectibleType.STAR_COIN,
                            bobPhase = nextStarCoinIdx * 0.9f,
                        ),
                    )
                    nextStarCoinIdx++
                }
            }
        }

        updatePets(dt, scoreMult)
        updatePlatforms(dt)
        updateGeysers(dt)

        // Player vertical physics + Zip-Rail grind + Bubble Geysers + Air Dash zero-G + Astro Bot Low-G Glide + Ground Slam
        if (coyoteTimer > 0f) coyoteTimer = max(0f, coyoteTimer - dt)
        if (jumpBufferTimer > 0f) {
            jumpBufferTimer = max(0f, jumpBufferTimer - dt)
            tryConsumeJump()
        }
        val wasOnGroundAtStart = onGround
        val prevBottom = playerY + currentPlayerHeight()
        val isDashing = dashTimer > 0f
        val isFastFalling = !isDashing && !grinding && ducking && !onGround
        if (isFastFalling) {
            armGroundSlamIfEligible()
        } else if (!ducking || onGround || grinding) {
            wasFastFalling = false
        }
        val wasSlamArmedThisFrame = slamArmed

        // Active Zip-Rail grind update
        if (grinding) {
            val rail = platforms.firstOrNull { it.id == activeRailId && it.kind == PlatformKind.ZIP_RAIL && !it.collapsed }
            val stillOverRail = rail != null && (playerX + playerWidth - 4f) > rail.x && (playerX + 4f) < rail.x + rail.width
            if (stillOverRail && rail != null) {
                playerY = rail.y - currentPlayerHeight()
                playerVy = 0f
                onGround = false
                onPlatform = false
                standingPlatformId = -1
                runGrindMeters += scrollDx / PIXELS_PER_METER
                score += (scrollDx * 0.08f) * scoreMult
                addFlow(8f * dt)
                railSparkTimer -= dt
                if (railSparkTimer <= 0f) {
                    railSparkTimer = 0.05f
                    spawnParticle(
                        x = playerX + 6f,
                        y = rail.y,
                        vx = -effectiveScrollSpeed * 0.5f - Random.nextFloat() * 35f,
                        vy = -30f - Random.nextFloat() * 40f,
                        life = 0.22f,
                        maxLife = 0.22f,
                        size = 2.5f,
                        color = 0xFFFFE878.toInt(),
                    )
                }
            } else {
                grinding = false
                activeRailId = -1
                coyoteTimer = COYOTE_WINDOW
            }
        }

        val inActiveGeyser = if (!grinding && !isDashing && geysers.isNotEmpty()) {
            val gLeft = playerX + 3f
            val gRight = playerX + playerWidth - 3f
            val gBottom = playerY + currentPlayerHeight()
            geysers.any { g ->
                g.active && gRight > g.x && gLeft < g.x + g.width && gBottom >= groundY - 155f
            }
        } else {
            false
        }

        var vertAccelPx = 0f
        if (grinding) {
            playerVy = 0f
        } else if (isDashing) {
            playerVy = 0f
        } else if (inActiveGeyser) {
            onGround = false
            onPlatform = false
            standingPlatformId = -1
            val prevVy = playerVy
            playerVy = max(GEYSER_MAX_UP_VY, playerVy - GEYSER_LIFT_ACCEL * dt)
            vertAccelPx = if (dt > 1e-5f) (playerVy - prevVy) / dt else 0f
            playerY += playerVy * dt
            if (Random.nextFloat() < 0.35f) {
                spawnParticle(
                    x = playerX + Random.nextFloat() * playerWidth,
                    y = playerY + currentPlayerHeight(),
                    vx = -effectiveScrollSpeed * 0.15f,
                    vy = -90f - Random.nextFloat() * 50f,
                    life = 0.32f,
                    maxLife = 0.32f,
                    size = 2.5f,
                    color = 0xFF98FFF4.toInt(),
                )
            }
        } else {
            val astroGliding = effectiveHeroPerk() == HeroId.ASTRO && holdingJump && !onGround && !ducking && playerVy > 0f
            val isApex = !onGround && !isFastFalling && !astroGliding && !jumpCutActive && abs(playerVy) < APEX_VELOCITY_THRESHOLD
            val baseGravity = when {
                isFastFalling -> FAST_FALL_GRAVITY
                astroGliding -> ASTRO_GLIDE_GRAVITY
                isApex -> APEX_GRAVITY
                playerVy < 0f -> RISE_GRAVITY
                else -> FALL_GRAVITY
            }
            val gravity = when {
                windActiveTimer > 0f && windDirection > 0 && playerVy > 0f && !isFastFalling -> baseGravity * 0.85f
                windActiveTimer > 0f && windDirection < 0 && !headwindImmune && playerVy < 0f -> baseGravity * 1.15f
                else -> baseGravity
            }
            val maxFall = when {
                isFastFalling -> MAX_FAST_FALL_SPEED
                astroGliding -> ASTRO_GLIDE_MAX_FALL
                else -> MAX_FALL_SPEED
            }
            ScientificPhysics.stepVerticalKinematics(
                out = vertKinematicsOut,
                y = playerY,
                vy = playerVy,
                gravity = gravity,
                maxFallSpeed = maxFall,
                dt = dt,
            )
            playerY = vertKinematicsOut.y
            playerVy = vertKinematicsOut.vy
            vertAccelPx = vertKinematicsOut.effectiveAccel
        }
        val minPlayerY = ceilingY()
        if (playerY < minPlayerY) {
            playerY = minPlayerY
            if (playerVy < 0f) playerVy = 0f
        }
        val preClampVy = playerVy
        val pH = currentPlayerHeight()
        val newBottom = playerY + pH

        // Zip-Rail latch check (jumping upward into rail or dropping cleanly onto rail)
        if (!grinding && !isDashing && !ducking && railDetachCooldown <= 0f) {
            val pLeft = playerX + 4f
            val pRight = playerX + playerWidth - 4f
            for (i in 0 until platforms.size) {
                val plat = platforms[i]
                if (plat.collapsed || plat.kind != PlatformKind.ZIP_RAIL) continue
                val horizOverlap = pRight > plat.x + 2f && pLeft < plat.x + plat.width - 2f
                if (!horizOverlap) continue
                val upwardLatch = playerVy < 0f && playerY <= plat.y + plat.height + 6f && newBottom >= plat.y - 6f
                val downwardLatch = playerVy >= 0f && prevBottom <= plat.y + 8f && newBottom >= plat.y - 2f
                if (upwardLatch || downwardLatch) {
                    grinding = true
                    activeRailId = plat.id
                    playerY = plat.y - currentPlayerHeight()
                    playerVy = 0f
                    onGround = false
                    onPlatform = false
                    standingPlatformId = -1
                    jumpCutActive = false
                    slamArmed = false
                    wasFastFalling = false
                    airStompChain = 0
                    jumpsRemaining = maxJumps
                    coyoteTimer = COYOTE_WINDOW
                    spawnDust(playerX + playerWidth * 0.5f, plat.y, 8, 0xFFFFE878.toInt())
                    addFloatingText(playerX + 4f, plat.y - 14f, "GRIND!", 0xFFFFE878.toInt())
                    feedback.onRailGrind()
                    break
                }
            }
        }

        // Ground Slam shatters crumbling platforms immediately on impact/pass-through
        if (!grinding && playerVy >= 0f && ducking && slamArmed) {
            val pLeft = playerX + 4f
            val pRight = playerX + playerWidth - 4f
            for (i in 0 until platforms.size) {
                val plat = platforms[i]
                if (plat.collapsed || plat.kind != PlatformKind.CRUMBLING) continue
                val horizOverlap = pRight > plat.x + 2f && pLeft < plat.x + plat.width - 2f
                if (horizOverlap && prevBottom <= plat.y + 6f && newBottom >= plat.y) {
                    shatterCrumblingPlatform(plat)
                }
            }
        }

        var landedOnPlat = false
        var landingVy = 0f
        if (!grinding && !isDashing && playerVy >= 0f && !ducking && dropThroughTimer <= 0f) {
            val edgeCatch = if (!wasOnGroundAtStart) EDGE_CATCH_MARGIN_PX else 0f
            val pLeft = playerX + 4f - edgeCatch
            val pRight = playerX + playerWidth - 4f + edgeCatch
            val snapMargin = if (edgeCatch > 0f) 9f else 6f
            for (i in 0 until platforms.size) {
                val plat = platforms[i]
                if (plat.collapsed || plat.kind == PlatformKind.ZIP_RAIL) continue
                val horizOverlap = pRight > plat.x + 2f && pLeft < plat.x + plat.width - 2f
                if (horizOverlap && prevBottom <= plat.y + snapMargin && newBottom >= plat.y) {
                    if (plat.kind == PlatformKind.SPRING) {
                        // Spring Pad launches player sky-high! (Bouncy Sole boosts 1.30x)
                        val springMult = if (hasRelic(RelicId.BOUNCY_SOLE)) BOUNCY_SOLE_SPRING_MULT else 1f
                        playerY = plat.y - currentPlayerHeight()
                        playerVy = SPRING_LAUNCH_VELOCITY * springMult
                        onGround = false
                        onPlatform = false
                        standingPlatformId = -1
                        jumpBufferTimer = 0f
                        jumpCutActive = false
                        slamArmed = false
                        wasFastFalling = false
                        airStompChain = 0
                        jumpsRemaining = maxJumps - 1
                        coyoteTimer = 0f
                        playerScaleX = 0.74f
                        playerScaleY = 1.32f
                        physicsEngine.applySpringImpulse(-2.1f, 2.4f, -0.35f)
                        plat.springAnimTimer = 0.35f
                        spawnDust(playerX + playerWidth * 0.5f, plat.y, 12, 0xFFFFE05C.toInt())
                        addFloatingText(playerX + 4f, plat.y - 16f, "BOING!", 0xFFFFE05C.toInt())
                        feedback.onJump(true)
                        break
                    }
                    if (!onGround) {
                        landingVy = playerVy
                        applyLandingImpact(plat.y, maxExtraDust = 6, scoreMult = scoreMult)
                    }
                    if (plat.kind == PlatformKind.CRUMBLING && !plat.crumbling) {
                        plat.crumbling = true
                        plat.crumbleTimer = CRUMBLE_DELAY
                    }
                    onGround = true
                    onPlatform = true
                    standingPlatformId = plat.id
                    jumpCutActive = false
                    airStompChain = 0
                    playerY = plat.y - currentPlayerHeight()
                    playerVy = 0f
                    landedOnPlat = true
                    jumpsRemaining = maxJumps
                    coyoteTimer = COYOTE_WINDOW
                    tryConsumeJump()
                    break
                }
            }
        }

        if (!grinding && !landedOnPlat && !isDashing) {
            onPlatform = false
            standingPlatformId = -1
            val targetGroundTop = groundY - pH
            if (playerVy >= 0f && playerY >= targetGroundTop) {
                if (!onGround) {
                    landingVy = playerVy
                    applyLandingImpact(groundY, maxExtraDust = 7, scoreMult = scoreMult)
                }
                // Set onGround BEFORE snapping playerY so landing while holding Duck snaps cleanly to duck height!
                onGround = true
                jumpCutActive = false
                airStompChain = 0
                playerY = groundY - currentPlayerHeight()
                playerVy = 0f
                jumpsRemaining = maxJumps
                coyoteTimer = COYOTE_WINDOW
                tryConsumeJump()
            } else if (onGround) {
                onGround = false
            }
        }

        val telemetryAyPx = when {
            landingVy > 0f && dt > 0f -> -(landingVy / dt)
            onGround -> 0f
            else -> vertAccelPx
        }
        ScientificPhysics.updateTelemetry(
            out = physicsEngine.telemetry,
            vxPx = effectiveScrollSpeed,
            vyPx = playerVy,
            axPx = horizAccelPx,
            ayPx = telemetryAyPx,
            windVxPx = weatherEngine.windVx,
            altitudePx = max(0f, groundY - (playerY + currentPlayerHeight())),
            onGround = onGround,
            surface = physicsEngine.surface,
            zoneIndex = zoneIndex,
            plasticTheme = plasticTheme,
            winterTheme = winterTheme,
            christmasTheme = christmasTheme,
            neonTheme = neonTheme,
            gravityPx = RISE_GRAVITY,
        )

        val effectiveStompVy = if (wasOnGroundAtStart && onGround) 0f else preClampVy

        // Boss spawning & update
        if (odysseyStage in 1..OdysseyCampaign.STAGE_COUNT) {
            val stageSpec = OdysseyCampaign.getStage(odysseyStage)
            if (!odysseyBossSpawned && activeBoss == null && distance >= stageSpec.lengthMeters) {
                odysseyBossSpawned = true
                spawnBoss(stageSpec.boss)
            }
        } else if (activeBoss == null && elapsed >= nextBossTime) {
            val kind = if (christmasTheme && (bossesDefeated == 0 || bossesDefeated % 2 == 0)) {
                BossKind.FROST_KRAMPUS
            } else {
                CLASSIC_BOSSES[bossesDefeated % CLASSIC_BOSSES.size]
            }
            spawnBoss(kind)
        }
        updateBoss(dt, scoreMult, prevBottom, effectiveStompVy, wasSlamArmedThisFrame)
        if (phase != GamePhase.PLAYING) return

        // Spawning hazards (paused while boss is active except gentle cadence)
        hazardSpawnTimer -= dt
        if (hazardSpawnTimer <= 0f) {
            if (activeBoss == null) {
                spawnHazard()
                val minGap = (1.15f - elapsed * 0.004f).coerceAtLeast(0.62f)
                hazardSpawnTimer = (minGap + runRng.nextFloat() * 0.65f) / remixMult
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

        updateHazards(dt, scoreMult, prevBottom, effectiveStompVy)
        if (phase != GamePhase.PLAYING) return
        updateCollectibles(dt, scoreMult)

        // Ghost 5Hz Recording & Live Playback
        updateGhost(dt)

        // Challenge completion check
        val ch = activeChallenge
        if (ch != null && !challengeBeaten && score.toInt() >= ch.targetScore) {
            challengeBeaten = true
            triggerEmote(customHero.emote)
            bannerText = "CHALLENGE BEATEN!"
            bannerTimer = 2.6f
            bannerColor = 0xFF78F0A8.toInt()
            spawnDust(playerX + playerWidth * 0.5f, playerY, 16, 0xFFFFE05C.toInt())
            addFloatingText(playerX + 4f, playerY - 18f, "CHALLENGE CLEAR!", 0xFF78F0A8.toInt(), 1.4f)
            feedback.onPowerUp()
        }

        // Runner Trail particles (exact v3.0.3 cadence & Turbo/Air Dash sparks)
        if (trailId != TrailId.CLASSIC || turboTimer > 0f || dashTimer > 0f) {
            trailTimer -= dt
            if (trailTimer <= 0f) {
                trailTimer = if (turboTimer > 0f || dashTimer > 0f) 0.03f else 0.065f
                val palette = when {
                    turboTimer > 0f -> TURBO_TRAIL_COLORS
                    dashTimer > 0f -> DASH_TRAIL_COLORS
                    else -> trailId.colors
                }
                val color = palette[Random.nextInt(palette.size)]
                val py = playerY + currentPlayerHeight() * (0.35f + Random.nextFloat() * 0.55f)
                spawnParticle(
                    x = playerX - 2f,
                    y = py,
                    vx = -currentSpeed * 0.45f - Random.nextFloat() * 25f,
                    vy = -12f + Random.nextFloat() * 24f,
                    life = 0.28f + Random.nextFloat() * 0.14f,
                    maxLife = 0.42f,
                    size = if (turboTimer > 0f || dashTimer > 0f) 3f else 2.5f,
                    color = color,
                )
            }
        }

        updateParticles(dt)
    }

    private fun tickTimers(dt: Float) {
        elapsed += dt
        if (screenShake > 0f) screenShake = max(0f, screenShake - dt * SCREEN_SHAKE_DECAY)
        if (invulnTimer > 0f) invulnTimer = max(0f, invulnTimer - dt)
        if (hurtBlinkTimer > 0f) hurtBlinkTimer = max(0f, hurtBlinkTimer - dt)
        if (smokeDashTimer > 0f) smokeDashTimer = max(0f, smokeDashTimer - dt)
        if (magnetTimer > 0f) magnetTimer = max(0f, magnetTimer - dt)
        if (doubleScoreTimer > 0f) doubleScoreTimer = max(0f, doubleScoreTimer - dt)
        if (slowMoTimer > 0f) slowMoTimer = max(0f, slowMoTimer - dt)
        val wasTurbo = turboTimer > 0f
        if (wasTurbo) {
            turboTimer = max(0f, turboTimer - dt)
            if (turboTimer <= 0f) {
                invulnTimer = max(invulnTimer, 0.75f)
            }
        }
        if (dragonBeamTimer > 0f) dragonBeamTimer = max(0f, dragonBeamTimer - dt)
        if (voltArcTimer > 0f) voltArcTimer = max(0f, voltArcTimer - dt)
        if (cyberCatParryFxTimer > 0f) cyberCatParryFxTimer = max(0f, cyberCatParryFxTimer - dt)
        if (phoenixOrbFxTimer > 0f) phoenixOrbFxTimer = max(0f, phoenixOrbFxTimer - dt)
        if (slamShockwaveTimer > 0f) slamShockwaveTimer = max(0f, slamShockwaveTimer - dt)
        if (dashCooldown > 0f) dashCooldown = max(0f, dashCooldown - dt)
        if (railDetachCooldown > 0f) railDetachCooldown = max(0f, railDetachCooldown - dt)
        if (dropThroughTimer > 0f) dropThroughTimer = max(0f, dropThroughTimer - dt)

        val wasDashing = dashTimer > 0f
        if (wasDashing) {
            dashTimer = max(0f, dashTimer - dt)
            if (dashTimer <= 0f && hasRelic(RelicId.ZERO_G_THRUSTERS)) {
                triggerZeroGBlast()
            }
        }

        if (emoteTimer > 0f) {
            emoteTimer = max(0f, emoteTimer - dt)
            if (emoteTimer <= 0f) activeEmote = null
        }

        if (pendingRelicDraftTimer > 0f) {
            pendingRelicDraftTimer = max(0f, pendingRelicDraftTimer - dt)
            if (pendingRelicDraftTimer <= 0f) {
                openRelicDraftIfAvailable()
            }
        }

        if (bannerTimer > 0f) {
            bannerTimer = max(0f, bannerTimer - dt)
            if (bannerTimer <= 0f) bannerText = null
        }
        if (comboTimer > 0f) {
            comboTimer = max(0f, comboTimer - dt)
            if (comboTimer <= 0f) combo = 1
        }
    }

    private fun openRelicDraftIfAvailable() {
        val choices = RelicSystem.rollChoices(runRng, activeRelics.toSet(), 3)
        if (choices.isEmpty()) return
        pendingRelicChoices.clear()
        pendingRelicChoices.addAll(choices)
        phase = GamePhase.PERK_DRAFT
        feedback.onRelicDraftReady()
    }

    private fun triggerZeroGBlast() {
        val cx = playerX + playerWidth * 0.5f
        val cy = playerY + currentPlayerHeight() * 0.5f
        val radius = GROUND_SLAM_RADIUS
        val radiusSq = radius * radius
        val scoreMult = currentScoreMult()

        for (i in hazards.lastIndex downTo 0) {
            val h = hazards[i]
            if (h.defeated) continue
            val dx = (h.x + h.width * 0.5f) - cx
            val dy = (h.y + h.height * 0.5f) - cy
            if (dx * dx + dy * dy <= radiusSq) {
                h.defeated = true
                h.stomped = true
                h.vy = -180f
                bumpCombo()
                score += 60f * scoreMult
                spawnDust(h.x + h.width * 0.5f, h.y + h.height * 0.5f, 8, 0xFF78D8FF.toInt())
            }
        }
        for (i in bossProjectiles.lastIndex downTo 0) {
            val pr = bossProjectiles[i]
            val dx = pr.x - cx
            val dy = pr.y - cy
            if (dx * dx + dy * dy <= radiusSq) {
                spawnDust(pr.x, pr.y, 6, 0xFF78D8FF.toInt())
                bossProjectiles.removeAt(i)
            }
        }
        slamShockwaveTimer = 0.22f
        slamShockwaveRadius = radius
        slamShockwaveX = cx
        slamShockwaveY = cy
        screenShake = max(screenShake, 3.5f)
        spawnDust(cx, cy, 14, 0xFF78D8FF.toInt())
        addFloatingText(playerX + 4f, playerY - 12f, "ZERO-G BLAST!", 0xFF78D8FF.toInt())
        feedback.onZap()
    }

    private fun shatterCrumblingPlatform(plat: PlatformEntity) {
        plat.crumbling = true
        plat.collapsed = true
        plat.crumbleTimer = 0f
        plat.fallVy = 80f
        spawnDust(plat.x + plat.width * 0.5f, plat.y + 4f, 10, 0xFFC8A068.toInt())
    }

    private fun triggerGroundSlam(surfaceY: Float, scoreMult: Float) {
        slamArmed = false
        wasFastFalling = false
        val isGolem = effectiveHeroPerk() == HeroId.GOLEM
        val baseRadius = if (isGolem) GOLEM_SLAM_RADIUS else GROUND_SLAM_RADIUS
        val hasShockwave = hasRelic(RelicId.SHOCKWAVE_SLAM)
        val radius = baseRadius * (if (hasShockwave) 2f else 1f)
        val cx = playerX + playerWidth * 0.5f

        slamShockwaveTimer = GROUND_SLAM_SHOCKWAVE_DURATION
        slamShockwaveRadius = radius
        slamShockwaveX = cx
        slamShockwaveY = surfaceY
        screenShake = max(screenShake, 5.5f)
        playerScaleX = 1.38f
        playerScaleY = 0.66f

        val stompBase = if (effectiveHeroPerk() == HeroId.STRIDE) STRIDE_STOMP_BASE_POINTS else STOMP_BASE_POINTS
        for (i in hazards.lastIndex downTo 0) {
            val h = hazards[i]
            if (h.defeated || h.type != HazardType.HOPPER) continue
            val hCx = h.x + h.width * 0.5f
            if (abs(hCx - cx) <= radius) {
                h.defeated = true
                h.stomped = true
                h.vy = -170f
                stomps++
                runSlamKos++
                bumpCombo()
                val pts = (stompBase * scoreMult).toInt()
                score += pts
                spawnDust(hCx, h.y + h.height * 0.5f, 10, 0xFFE89848.toInt())
                addFloatingText(h.x, h.y - 10f, "+$pts SLAM!", 0xFFE89848.toInt())
                onEnemyStomped(h, scoreMult)
            }
        }

        for (i in 0 until platforms.size) {
            val plat = platforms[i]
            if (plat.collapsed || plat.kind != PlatformKind.CRUMBLING) continue
            val platCx = plat.x + plat.width * 0.5f
            if (abs(platCx - cx) <= radius + plat.width * 0.5f && abs(plat.y - surfaceY) <= 18f) {
                shatterCrumblingPlatform(plat)
            }
        }

        if (hasShockwave) {
            val radiusSq = radius * radius
            for (i in bossProjectiles.lastIndex downTo 0) {
                val pr = bossProjectiles[i]
                val dx = pr.x - cx
                val dy = pr.y - surfaceY
                if (dx * dx + dy * dy <= radiusSq) {
                    spawnDust(pr.x, pr.y, 8, 0xFFFFA848.toInt())
                    bossProjectiles.removeAt(i)
                }
            }
        }

        val slamColor = if (isGolem) 0xFFE89848.toInt() else 0xFFFFC858.toInt()
        cameraController.triggerPunch(0.04f, 0.34f)
        cameraController.spawnImpactRing(cx, surfaceY - 2f, min(72f, radius * 0.9f), slamColor, 2.6f, 0.36f)
        addFlow(16f)
        spawnDust(cx, surfaceY, 14, slamColor)
        addFloatingText(playerX + 4f, surfaceY - 24f, if (isGolem) "HEAVY SLAM!" else "SLAM!", slamColor)
        feedback.onGroundSlam()
    }

    private fun onEnemyStomped(stompedHazard: HazardEntity, scoreMult: Float) {
        if (hasRelic(RelicId.VAMPIRIC_BOOTS)) {
            vampiricStompCounter++
            if (vampiricStompCounter >= 5) {
                vampiricStompCounter -= 5
                if (hp < maxHp) {
                    hp++
                    addFloatingText(playerX + 4f, playerY - 18f, "+1 VAMP HP!", 0xFFFF4878.toInt())
                } else {
                    hasShield = true
                    addFloatingText(playerX + 4f, playerY - 18f, "VAMP SHIELD!", 0xFFFF4878.toInt())
                }
                feedback.onPowerUp()
            }
        }

        if (hasRelic(RelicId.CHAIN_LIGHTNING)) {
            val srcX = stompedHazard.x + stompedHazard.width * 0.5f
            val srcY = stompedHazard.y + stompedHazard.height * 0.5f
            val maxDistSq = CHAIN_LIGHTNING_RADIUS * CHAIN_LIGHTNING_RADIUS
            var nearest: HazardEntity? = null
            var nearestDistSq = Float.MAX_VALUE
            for (i in 0 until hazards.size) {
                val h = hazards[i]
                if (h === stompedHazard || h.defeated || h.stomped) continue
                if (h.x + h.width <= 0f || h.x >= worldWidth) continue
                val dx = (h.x + h.width * 0.5f) - srcX
                val dy = (h.y + h.height * 0.5f) - srcY
                val dSq = dx * dx + dy * dy
                if (dSq <= maxDistSq && dSq < nearestDistSq) {
                    nearestDistSq = dSq
                    nearest = h
                }
            }
            if (nearest != null) {
                nearest.defeated = true
                nearest.stomped = true
                nearest.vy = -170f
                val tx = nearest.x + nearest.width * 0.5f
                val ty = nearest.y + nearest.height * 0.5f
                voltArcTimer = VOLT_ARC_DURATION
                voltArcTargetX = tx
                voltArcTargetY = ty
                val zapPts = (60f * scoreMult).toInt()
                score += zapPts
                spawnDust(tx, ty, 10, 0xFF58E8FF.toInt())
                addFloatingText(tx, nearest.y - 10f, "+$zapPts ZAP!", 0xFF58E8FF.toInt())
                feedback.onZap()
            }
        }
    }

    private fun updatePets(dt: Float, scoreMult: Float) {
        val petCdMult = if (hasRelic(RelicId.PET_OVERCLOCK)) PET_OVERCLOCK_CD_MULT else 1f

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
                    dragonZapTimer = DRAGON_ZAP_COOLDOWN * petCdMult
                    dragonBeamTimer = DRAGON_BEAM_DURATION
                    dragonBeamTargetX = target.x + target.width / 2f
                    dragonBeamTargetY = target.y + target.height / 2f
                    bumpCombo()
                    val zapPts = (75f * scoreMult).toInt()
                    score += zapPts
                    spawnDust(dragonBeamTargetX, dragonBeamTargetY, 12, 0xFFFF9828.toInt())
                    addFloatingText(dragonBeamTargetX, target.y - 10f, "+$zapPts ZAP!", 0xFFFF9828.toInt())
                    feedback.onZap()
                }
            }
        }

        // Rudolph (Reindeer) Pet: drops a sparkling Holiday Gift Box (+3 coins) ahead every 15s!
        if (pet == PetId.REINDEER) {
            reindeerGiftTimer -= dt
            if (reindeerGiftTimer <= 0f) {
                reindeerGiftTimer = REINDEER_GIFT_COOLDOWN * petCdMult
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
                addFloatingText(playerX + 10f, playerY - 18f, "RUDOLPH GIFT!", 0xFFFFE05C.toInt())
                feedback.onCoin(2)
            }
        }

        // Cyber Cat Pet: parries 1 incoming boss projectile every 14s for +60 PARRY!
        if (pet == PetId.CYBER_CAT) {
            cyberCatParryTimer -= dt
            if (cyberCatParryTimer <= 0f) {
                var targetIdx = -1
                var bestX = Float.MAX_VALUE
                for (i in 0 until bossProjectiles.size) {
                    val pr = bossProjectiles[i]
                    if (pr.x >= playerX - 8f && pr.x < worldWidth && pr.x < bestX) {
                        bestX = pr.x
                        targetIdx = i
                    }
                }
                if (targetIdx >= 0) {
                    val pr = bossProjectiles.removeAt(targetIdx)
                    cyberCatParryTimer = CYBER_CAT_PARRY_COOLDOWN * petCdMult
                    cyberCatParryFxTimer = 0.28f
                    cyberCatParryTargetX = pr.x
                    cyberCatParryTargetY = pr.y
                    bumpCombo()
                    val pts = (60f * scoreMult).toInt()
                    score += pts
                    spawnDust(pr.x, pr.y, 12, 0xFF68F0D8.toInt())
                    addFloatingText(pr.x, pr.y - 10f, "+$pts PARRY!", 0xFF68F0D8.toInt())
                    feedback.onZap()
                }
            }
        }

        // Phoenix Pet: unleashes a Solar Flame Orb every 18s (+2.0s combo timer + 4.0s magnet surge +50 SOLAR!)
        if (pet == PetId.PHOENIX) {
            phoenixOrbTimer -= dt
            if (phoenixOrbTimer <= 0f) {
                phoenixOrbTimer = PHOENIX_ORB_COOLDOWN * petCdMult
                phoenixOrbFxTimer = 0.45f
                comboTimer += 2.0f
                magnetTimer = max(magnetTimer, 4.0f)
                val pts = (50f * scoreMult).toInt()
                score += pts
                spawnDust(playerX + 12f, playerY + 4f, 14, 0xFFFF8838.toInt())
                addFloatingText(playerX + 8f, playerY - 16f, "+$pts SOLAR!", 0xFFFF8838.toInt())
                feedback.onPowerUp()
            }
        }
    }

    private fun updatePlatforms(dt: Float) {
        // Floating platforms scroll, oscillate (MOVING), tick spring/crumble states & spawn
        platformSpawnTimer -= dt
        if (platformSpawnTimer <= 0f) {
            spawnPlatform()
            platformSpawnTimer = 4.2f + runRng.nextFloat() * 2.8f
        }
        var carriedHoriz = false
        for (i in platforms.lastIndex downTo 0) {
            val plat = platforms[i]
            if (plat.kind == PlatformKind.MOVING && !plat.collapsed) {
                val oldSin = sin(plat.patrolPhase)
                plat.originX -= effectiveScrollSpeed * dt
                plat.patrolPhase += dt * plat.patrolSpeed
                val newSin = sin(plat.patrolPhase)
                val patrolDelta = (newSin - oldSin) * plat.patrolAmp
                if (plat.patrolAxis == 0) {
                    plat.x = plat.originX + newSin * plat.patrolAmp
                    if (onPlatform && onGround && standingPlatformId == plat.id) {
                        playerX = (playerX + patrolDelta).coerceIn(16f, worldWidth - playerWidth - 16f)
                        carriedHoriz = true
                    }
                } else {
                    plat.x = plat.originX
                    plat.y = (plat.originY + newSin * plat.patrolAmp).coerceIn(ceilingY() + 28f, groundY - 26f)
                    if (onPlatform && onGround && standingPlatformId == plat.id) {
                        playerY = plat.y - currentPlayerHeight()
                    }
                }
            } else {
                plat.x -= effectiveScrollSpeed * dt
                plat.originX -= effectiveScrollSpeed * dt
            }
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
                if (standingPlatformId == plat.id) standingPlatformId = -1
                if (activeRailId == plat.id) {
                    activeRailId = -1
                    grinding = false
                }
                platforms.removeAt(i)
            }
        }
        if (!carriedHoriz && playerX != basePlayerX) {
            val diff = basePlayerX - playerX
            playerX += diff.coerceIn(-120f * dt, 120f * dt)
        }
    }

    private fun updateGeysers(dt: Float) {
        val inAtlantis = zoneIndex == 7 || odysseyStage == 6 || level == 6
        if (inAtlantis && activeBoss == null) {
            geyserSpawnTimer -= dt
            if (geyserSpawnTimer <= 0f) {
                geysers.add(
                    GeyserEntity(
                        x = worldWidth + 28f,
                        width = 24f,
                        cycleTimer = 0f,
                        active = runRng.nextBoolean(),
                    ),
                )
                geyserSpawnTimer = 2.8f + runRng.nextFloat() * 1.8f
            }
        }
        for (i in geysers.lastIndex downTo 0) {
            val g = geysers[i]
            g.x -= effectiveScrollSpeed * dt
            g.cycleTimer += dt
            if (g.active && g.cycleTimer >= GEYSER_ACTIVE_DURATION) {
                g.active = false
                g.cycleTimer = 0f
            } else if (!g.active && g.cycleTimer >= GEYSER_IDLE_DURATION) {
                g.active = true
                g.cycleTimer = 0f
            }
            if (g.x + g.width < -30f) {
                geysers.removeAt(i)
            }
        }
    }

    private fun updateWind(dt: Float) {
        if (windTelegraphTimer > 0f) {
            windTelegraphTimer = max(0f, windTelegraphTimer - dt)
            if (windTelegraphTimer <= 0f) {
                windActiveTimer = WIND_ACTIVE_SECONDS
            }
            return
        }
        if (windActiveTimer > 0f) {
            windActiveTimer = max(0f, windActiveTimer - dt)
            if (windActiveTimer <= 0f) {
                runWindGustsSurvived++
                windDirection = 0
                windNextCooldown = 5.0f + runRng.nextFloat() * 3.0f
            }
            return
        }
        val inAstral = zoneIndex == 9 || odysseyStage == 8 || level >= 8
        if (inAstral) {
            windNextCooldown -= dt
            if (windNextCooldown <= 0f) {
                windDirection = if (runRng.nextBoolean()) 1 else -1
                windTelegraphTimer = WIND_TELEGRAPH_SECONDS
                feedback.onWindGust()
            }
        }
    }

    private fun updateGhost(dt: Float) {
        // 5Hz Ghost Recording for DAILY, ODYSSEY, Challenge, or active Ghost race runs
        val shouldRecord = mode == GameMode.DAILY || mode == GameMode.ODYSSEY || activeChallenge != null || activeGhost != null
        if (shouldRecord && recordedGhostFrames.size < GhostReplayCodec.MAX_FRAMES) {
            ghostSampleTimer += dt
            while (ghostSampleTimer >= GhostReplayCodec.SAMPLE_INTERVAL_SEC && recordedGhostFrames.size < GhostReplayCodec.MAX_FRAMES) {
                ghostSampleTimer -= GhostReplayCodec.SAMPLE_INTERVAL_SEC
                val deltaDist = (distance - ghostLastSampleDist).coerceAtLeast(0f)
                val deltaStep = (deltaDist / GhostReplayCodec.DIST_STEP_METERS).roundToInt().coerceIn(0, 255)
                ghostLastSampleDist += deltaStep * GhostReplayCodec.DIST_STEP_METERS
                val feetY = playerY + currentPlayerHeight()
                val heightStep = ((groundY - feetY) / GhostReplayCodec.HEIGHT_STEP_PX).roundToInt().coerceIn(0, 63)
                val isSpecial = dashTimer > 0f || turboTimer > 0f || grinding || slamArmed
                recordedGhostFrames.add(
                    GhostKeyframe(
                        deltaDistStep = deltaStep,
                        heightStep = heightStep,
                        ducking = ducking,
                        special = isSpecial,
                    ),
                )
            }
        }

        val pb = ghostPlayback
        if (pb != null) {
            pb.advanceInPlace(elapsed)
            ghostSplitMeters = distance - pb.distanceMeters
            ghostScreenX = playerX - ghostSplitMeters * PIXELS_PER_METER
            ghostFeetY = groundY - pb.heightAboveGroundPx
            ghostDucking = pb.ducking
            ghostSpecial = pb.special
            ghostVisible = !pb.finished && ghostScreenX in -40f..(worldWidth + 40f)
            if (pb.finished && distance > pb.ghost.finalDistance) {
                ghostBeaten = true
            }
        } else {
            ghostVisible = false
        }
    }

    private fun bossBaseY(kind: BossKind): Float = when (kind) {
        BossKind.IRON_BEETLE, BossKind.SAND_GOLEM -> groundY - 32f
        BossKind.NEON_DRONE -> groundY - 54f
        BossKind.CRYSTAL_WYRM -> groundY - 48f
        BossKind.FROST_KRAMPUS -> groundY - 34f
        BossKind.ABYSS_KRAKEN -> groundY - 40f
        BossKind.CHRONO_AUTOMATON -> groundY - 34f
        BossKind.OMEGA_ECLIPSE -> groundY - 52f
    }

    private fun spawnBoss(kind: BossKind) {
        val anchor = if (worldWidth < VIEWPORT_SPLIT_THRESHOLD) {
            worldWidth - PORTRAIT_BOSS_ANCHOR_INSET
        } else {
            worldWidth - LANDSCAPE_BOSS_ANCHOR_INSET
        }
        val remixHpBonus = if (mode == GameMode.ODYSSEY && odysseyRemix) 1 else 0
        val totalHp = kind.maxHp + remixHpBonus
        val spawnY = bossBaseY(kind)
        activeBoss = BossEntity(
            kind = kind,
            x = worldWidth + 40f,
            y = spawnY,
            hp = totalHp,
            maxHp = totalHp,
            anchorX = anchor,
            omegaPhase = 1,
            baseY = spawnY,
            lastOscY = spawnY,
            oscillate = true,
        )
        feedback.onBossActiveChanged(true)
        bannerText = "BOSS · ${kind.displayName}"
        bannerTimer = 2.0f
        bannerColor = when (kind) {
            BossKind.FROST_KRAMPUS -> 0xFF78E8FF.toInt()
            BossKind.OMEGA_ECLIPSE -> 0xFFFF58D8.toInt()
            BossKind.ABYSS_KRAKEN -> 0xFF58F8E8.toInt()
            BossKind.CHRONO_AUTOMATON -> 0xFFFFE878.toInt()
            else -> 0xFFFF6880.toInt()
        }
        addFloatingText(worldWidth * 0.35f, 110f, "BOSS: ${kind.displayName}!", bannerColor, 1.5f)
    }

    private fun applyLandingImpact(surfaceY: Float, maxExtraDust: Int, scoreMult: Float) {
        if (slamArmed) {
            triggerGroundSlam(surfaceY, scoreMult)
            return
        }
        val cushion = physicsEngine.surface.landingCushion
        val impact = (((playerVy - 140f) / 480f) * cushion).coerceIn(0f, 1f)
        playerScaleX = 1.12f + impact * 0.24f
        playerScaleY = 0.88f - impact * 0.21f
        physicsEngine.applySpringImpulse(1.5f + impact * 2.0f, -(1.6f + impact * 2.2f), impact * 0.22f)
        spawnDust(playerX + 10f, surfaceY, 3 + (impact * maxExtraDust).toInt(), 0xFFD8E4F8.toInt())
        if (impact >= 0.72f) screenShake = max(screenShake, 2.4f)
    }

    private fun bumpCombo() {
        combo = (combo + 1).coerceAtMost(COMBO_MAX)
        comboTimer = COMBO_DURATION + (if (hasRelic(RelicId.COMBO_KEEPER)) COMBO_KEEPER_BONUS_SEC else 0f)
    }

    private fun fairHazardSpawnX(minX: Float, minGapPx: Float = 76f): Float {
        var x = minX
        for (i in 0 until hazards.size) {
            val h = hazards[i]
            if (h.stomped) continue
            val rightEdge = h.x + h.width
            if (rightEdge + minGapPx > x) {
                x = rightEdge + minGapPx
            }
        }
        return x
    }

    private fun rightmostPlatformEnd(): Float {
        var maxEnd = Float.NEGATIVE_INFINITY
        for (i in 0 until platforms.size) {
            val pl = platforms[i]
            if (pl.collapsed) continue
            val end = pl.x + pl.width
            if (end > maxEnd) maxEnd = end
        }
        return maxEnd
    }

    private fun spawnPlatform() {
        val allowRails = level >= 7 || zoneIndex == 8 || odysseyStage == 7
        val allowMoving = level >= 4 || zoneIndex == 3 || odysseyStage == 4 || odysseyStage >= 6
        val kind = if (elapsed >= 10f || odysseyStage >= 4) {
            if (allowRails && runRng.nextFloat() < 0.30f) {
                PlatformKind.ZIP_RAIL
            } else if (allowMoving && runRng.nextFloat() < 0.34f) {
                PlatformKind.MOVING
            } else {
                val roll = runRng.nextFloat()
                when {
                    roll < 0.25f -> PlatformKind.SPRING
                    roll < 0.50f -> PlatformKind.CRUMBLING
                    else -> PlatformKind.SOLID
                }
            }
        } else {
            PlatformKind.SOLID
        }
        val platW = when (kind) {
            PlatformKind.SPRING -> 52f
            PlatformKind.ZIP_RAIL -> 112f + runRng.nextInt(3) * 16f
            else -> (48 + runRng.nextInt(3) * 12).toFloat()
        }
        val platH = if (kind == PlatformKind.ZIP_RAIL) 6f else 10f
        val platY = when (kind) {
            PlatformKind.SPRING -> groundY - 44f
            PlatformKind.ZIP_RAIL -> groundY - (74f + runRng.nextFloat() * 18f)
            else -> groundY - (48f + runRng.nextFloat() * 24f)
        }
        val spawnX = maxOf(worldWidth + 24f, rightmostPlatformEnd() + 48f)
        val patrolAxis = if (kind == PlatformKind.MOVING && runRng.nextBoolean()) 1 else 0
        val patrolAmp = when {
            kind != PlatformKind.MOVING -> 0f
            patrolAxis == 1 -> 18f
            else -> 24f
        }
        platforms.add(
            PlatformEntity(
                id = nextPlatformId++,
                x = spawnX,
                y = platY,
                width = platW,
                height = platH,
                kind = kind,
                originX = spawnX,
                originY = platY,
                patrolAxis = patrolAxis,
                patrolAmp = patrolAmp,
                patrolSpeed = 2.2f,
            ),
        )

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
            // Place a neat row of 3-4 coins atop the platform/rail (with a Holiday Gift Box in the center during Christmas!)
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
        val spawnX = fairHazardSpawnX(worldWidth + 24f, 78f)

        // v8.1 Handcrafted Rhythmic Set-Piece Chunks (~34% of spawns after 6s) for engaging risk-reward flow
        if (elapsed >= 6f && activeBoss == null && runRng.nextFloat() < 0.34f) {
            val chunkRoll = runRng.nextFloat()
            val platClear = rightmostPlatformEnd() + 44f <= spawnX

            if (chunkRoll < 0.28f && platClear) {
                // Chunk A — High-Low Risk/Reward Split
                val platY = groundY - 46f
                platforms.add(
                    PlatformEntity(
                        id = nextPlatformId++,
                        x = spawnX,
                        y = platY,
                        width = 80f,
                        height = 10f,
                        kind = PlatformKind.SOLID,
                        originX = spawnX,
                        originY = platY,
                    ),
                )
                for (i in 0 until 4) {
                    collectibles.add(
                        CollectibleEntity(
                            x = spawnX + 10f + i * 16f,
                            y = platY - 12f,
                            type = CollectibleType.COIN,
                            bobPhase = i * 0.45f,
                        ),
                    )
                }
                hazards.add(HazardEntity(spawnX + 34f, groundY - 16f, 18f, 16f, HazardType.SPIKE))
                return
            }

            if (chunkRoll < 0.56f) {
                // Chunk B — Stomp-Chain Hopper Duo bridged by bounce coin arc
                hazards.add(HazardEntity(spawnX, groundY - 18f, 20f, 18f, HazardType.HOPPER))
                hazards.add(HazardEntity(spawnX + 76f, groundY - 18f, 20f, 18f, HazardType.HOPPER))
                for (c in 0 until 4) {
                    val t = c.toFloat() / 3f
                    collectibles.add(
                        CollectibleEntity(
                            x = spawnX + 16f + c * 18f,
                            y = groundY - 40f - sin(t * Math.PI.toFloat()) * 26f,
                            type = CollectibleType.COIN,
                            bobPhase = c * 0.5f,
                        ),
                    )
                }
                return
            }

            if (chunkRoll < 0.80f && elapsed >= 9f && platClear) {
                // Chunk C — Spring-Vault Sky Arc
                val padY = groundY - 38f
                val minCoinY = if (worldHeight > 360f) 56f else 24f
                platforms.add(
                    PlatformEntity(
                        id = nextPlatformId++,
                        x = spawnX,
                        y = padY,
                        width = 52f,
                        height = 10f,
                        kind = PlatformKind.SPRING,
                        originX = spawnX,
                        originY = padY,
                    ),
                )
                for (i in 0 until 5) {
                    val t = i.toFloat() / 4f
                    collectibles.add(
                        CollectibleEntity(
                            x = spawnX + 42f + i * 18f,
                            y = (padY - 56f - sin(t * Math.PI.toFloat()) * 32f).coerceAtLeast(minCoinY),
                            type = CollectibleType.COIN,
                            bobPhase = i * 0.5f,
                        ),
                    )
                }
                hazards.add(HazardEntity(spawnX + 86f, groundY - 16f, 18f, 16f, HazardType.SPIKE))
                return
            }

            if (elapsed >= 8f) {
                // Chunk D — Slide-Vault Weave: duckable Swooper -> cleanly spaced Spike
                val duckLaneY = groundY - 31f
                hazards.add(
                    HazardEntity(
                        x = spawnX + 26f,
                        y = duckLaneY,
                        width = 20f,
                        height = 14f,
                        type = HazardType.SWOOPER,
                        baseY = duckLaneY,
                        telegraphTimer = 0.44f,
                    ),
                )
                hazards.add(HazardEntity(spawnX + 104f, groundY - 16f, 18f, 16f, HazardType.SPIKE))
                collectibles.add(CollectibleEntity(spawnX + 32f, groundY - 14f, CollectibleType.COIN, 0f))
                collectibles.add(CollectibleEntity(spawnX + 106f, groundY - 54f, CollectibleType.COIN, 0.6f))
                return
            }
        }

        val roll = runRng.nextFloat()
        val type = when {
            elapsed < 8f -> if (roll < 0.55f) HazardType.HOPPER else HazardType.SPIKE
            roll < 0.30f -> HazardType.SPIKE
            roll < 0.60f -> HazardType.HOPPER
            roll < 0.82f -> HazardType.SWOOPER
            else -> HazardType.FLAME
        }
        val entity = when (type) {
            HazardType.SPIKE -> HazardEntity(spawnX, groundY - 16f, 18f, 16f, HazardType.SPIKE)
            HazardType.HOPPER -> HazardEntity(spawnX, groundY - 18f, 20f, 18f, HazardType.HOPPER)
            HazardType.SWOOPER -> {
                val flyY = groundY - 30f - runRng.nextFloat() * 26f
                HazardEntity(
                    x = maxOf(worldWidth + 46f, spawnX + 24f),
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
        val powerUpChance = if (hasRelic(RelicId.LUCKY_CLOVER)) (0.18f * 1.8f).coerceAtMost(0.50f) else 0.18f
        if (roll < 1f - powerUpChance) {
            // Line or arc of 3 coins (Lucky Clover boosts Gift Box chance 1.8x in Christmas & adds 15% chance in all themes)
            val isHighArc = runRng.nextBoolean()
            val baseY = groundY - (if (isHighArc) 54f else 22f)
            val spawnRing = isHighArc && elapsed >= 4.0f && activeBoss == null && runRng.nextFloat() < 0.26f
            if (spawnRing) {
                collectibles.add(
                    CollectibleEntity(
                        x = spawnX - 10f,
                        y = (baseY - 12f).coerceAtLeast(36f),
                        type = CollectibleType.BOOST_RING,
                        bobPhase = 0f,
                    ),
                )
            }
            val coinStartX = if (spawnRing) spawnX + 20f else spawnX
            val giftChance = when {
                christmasTheme && hasRelic(RelicId.LUCKY_CLOVER) -> (0.45f * 1.8f).coerceAtMost(0.85f)
                christmasTheme -> 0.45f
                hasRelic(RelicId.LUCKY_CLOVER) -> 0.15f
                else -> 0f
            }
            val centerGift = giftChance > 0f && runRng.nextFloat() < giftChance
            for (i in 0 until 3) {
                val arc = if (i == 1) -8f else 0f
                collectibles.add(
                    CollectibleEntity(
                        x = coinStartX + i * 18f,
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

    private fun updateHazards(dt: Float, scoreMult: Float, prevBottom: Float, preClampVy: Float) {
        val pH = currentPlayerHeight()
        val pLeft = playerX + 3f
        val pRight = playerX + playerWidth - 3f
        val pTop = playerY + 2f
        val pBottom = playerY + pH
        val wasFalling = preClampVy > 0f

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

            h.x -= effectiveScrollSpeed * dt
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
                    addFloatingText(h.x, h.y - 8f, "SMASH!", 0xFFFFE05C.toInt())
                    feedback.onStomp()
                } else if ((h.type == HazardType.HOPPER || h.type == HazardType.SWOOPER) && wasFalling && prevBottom <= h.y + h.height * 0.65f) {
                    // Stomp KO with upside-down topple! Hold Jump for Mario-style High-Bounce + Air-Stomp Chains!
                    h.defeated = true
                    h.stomped = true
                    h.vy = -140f
                    if (onGround) {
                        playerY = min(playerY, groundY - playerStandHeight)
                    }
                    onGround = false
                    onPlatform = false
                    slamArmed = false
                    wasFastFalling = false
                    playerVy = if (holdingJump) STOMP_HIGH_BOUNCE_VELOCITY else STOMP_BOUNCE_VELOCITY
                    jumpCutActive = false
                    airStompChain++
                    jumpsRemaining = maxJumps - 1
                    stomps++
                    bumpCombo()
                    val chainMult = 1f + min(4, airStompChain - 1) * 0.25f
                    val stompBase = if (effectiveHeroPerk() == HeroId.STRIDE) STRIDE_STOMP_BASE_POINTS else STOMP_BASE_POINTS
                    val stompPts = stompBase * scoreMult * chainMult
                    score += stompPts
                    screenShake = 3.5f
                    hitstopTimer = STOMP_HITSTOP_SEC
                    playerScaleX = 0.84f
                    playerScaleY = 1.20f
                    val isChain = airStompChain >= 2
                    val stompColor = if (isChain) 0xFF78F0FF.toInt() else 0xFF78F0A8.toInt()
                    val stompLabel = if (isChain) "CHAIN x$airStompChain! +${stompPts.toInt()}" else "+${stompPts.toInt()} STOMP!"
                    cameraController.triggerPunch(if (isChain) 0.032f else 0.025f, 0.16f)
                    cameraController.spawnImpactRing(
                        h.x + h.width * 0.5f,
                        h.y + h.height * 0.5f,
                        if (isChain) 30f else 22f,
                        stompColor,
                        2.0f,
                        0.28f,
                    )
                    addFlow(15f)
                    registerTrick(if (isChain) "CHAIN x$airStompChain!" else "STOMP!", 45f, stompColor, 3f)
                    spawnDust(h.x + h.width / 2f, h.y, if (isChain) 14 else 10, stompColor)
                    addFloatingText(h.x, h.y - 10f, stompLabel, stompColor)
                    feedback.onStomp()
                    onEnemyStomped(h, scoreMult)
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
                    val extraMargin = if (hasRelic(RelicId.CLOSE_CALL_KING)) CLOSE_CALL_KING_EXTRA_MARGIN else 0f
                    val closeJump = !onGround && jumpGap in 0f..(CLOSE_CALL_JUMP_MARGIN + extraMargin)
                    val closeDuck = ducking && h.type == HazardType.SWOOPER && duckGap in 0f..(CLOSE_CALL_DUCK_MARGIN + extraMargin)
                    if (closeJump || closeDuck) {
                        h.nearMissAwarded = true
                        closeCalls++
                        bumpCombo()
                        val closeCallMult = if (hasRelic(RelicId.CLOSE_CALL_KING)) 2f else 1f
                        val pts = (CLOSE_CALL_BONUS_POINTS * closeCallMult * scoreMult).toInt()
                        score += pts
                        cameraController.triggerPunch(0.014f, 0.08f)
                        cameraController.spawnImpactRing(
                            playerX + playerWidth * 0.5f,
                            if (closeDuck) pTop else pBottom,
                            20f,
                            0xFF58F0FF.toInt(),
                            1.8f,
                            0.26f,
                        )
                        addFlow(12f)
                        registerTrick("GRAZE!", 45f, 0xFF58F0FF.toInt(), 4f)
                        spawnAfterimage(0xFF58F0FF.toInt(), 0.20f)
                        spawnDust(playerX + playerWidth * 0.5f, if (closeDuck) pTop else pBottom, 10, 0xFF58F0FF.toInt())
                        addFloatingText(playerX + 4f, playerY - 12f, "CLOSE CALL! +$pts", 0xFF58F0FF.toInt())
                        feedback.onGraze()
                    }
                }
            }
        }
    }

    private fun spawnOmegaCrumblingArena() {
        val p1X = (playerX + 70f).coerceAtMost(worldWidth - 110f)
        val p2X = (playerX + 145f).coerceAtMost(worldWidth - 52f)
        platforms.add(
            PlatformEntity(
                id = nextPlatformId++,
                x = p1X,
                y = groundY - 52f,
                width = 52f,
                height = 10f,
                kind = PlatformKind.CRUMBLING,
                originX = p1X,
                originY = groundY - 52f,
            ),
        )
        platforms.add(
            PlatformEntity(
                id = nextPlatformId++,
                x = p2X,
                y = groundY - 68f,
                width = 52f,
                height = 10f,
                kind = PlatformKind.CRUMBLING,
                originX = p2X,
                originY = groundY - 68f,
            ),
        )
    }

    private fun updateBoss(
        dt: Float,
        scoreMult: Float,
        prevBottom: Float,
        preClampVy: Float,
        wasSlamArmedThisFrame: Boolean,
    ) {
        // Always update active boss projectiles even if boss just got KO'd
        val pH = currentPlayerHeight()
        val pLeft = playerX + 3f
        val pRight = playerX + playerWidth - 3f
        val pTop = playerY + 2f
        val pBottom = playerY + pH

        for (i in bossProjectiles.lastIndex downTo 0) {
            val pr = bossProjectiles[i]
            pr.age += dt
            if (pr.returning && !pr.reversed && pr.age >= CHRONO_BOOMERANG_RETURN_AGE) {
                pr.vx = -pr.vx * 0.85f
                pr.reversed = true
                spawnDust(pr.x, pr.y, 6, 0xFFFFE878.toInt())
            }
            pr.x += pr.vx * dt
            val half = pr.size * 0.5f
            if (pr.x + half < -20f || (pr.reversed && pr.x - half > worldWidth + 30f)) {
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

        fun applyOmegaPhaseTransitionIfNeeded() {
            val targetPhase = when {
                boss.hp >= 6 -> 1
                boss.hp >= 3 -> 2
                else -> 3
            }
            if (targetPhase == boss.omegaPhase) return
            boss.omegaPhase = targetPhase
            screenShake = max(screenShake, 7f)
            bannerText = "OMEGA PHASE $targetPhase!"
            bannerTimer = 2.0f
            bannerColor = 0xFFFF58D8.toInt()
            addFloatingText(boss.x, boss.y - 18f, "PHASE $targetPhase!", 0xFFFF58D8.toInt(), 1.4f)
            if (targetPhase == 2) {
                spawnOmegaCrumblingArena()
            } else if (targetPhase == 3) {
                boss.enraged = true
                windDirection = -1
                windTelegraphTimer = WIND_TELEGRAPH_SECONDS
            }
            feedback.onOmegaPhaseChange(targetPhase)
        }

        // Omega Eclipse 3-phase transitions (Phase 1: HP 6..8, Phase 2: HP 3..5, Phase 3: HP 1..2)
        if (boss.kind == BossKind.OMEGA_ECLIPSE) {
            applyOmegaPhaseTransitionIfNeeded()
        } else if (!boss.enraged && boss.hp <= boss.maxHp / 2) {
            // Standard Boss Enraged at <= 50% HP: faster charge + fires telegraphed pixel energy orbs!
            boss.enraged = true
            addFloatingText(boss.x, boss.y - 16f, "ENRAGED!", 0xFFFF48D8.toInt(), 1.2f)
        }

        // Smooth aerial boss vertical oscillation (mirrors Web engine.ts; preserves any external manual y override)
        if (boss.oscillate) {
            if (abs(boss.y - boss.lastOscY) > 0.01f) {
                boss.baseY = boss.y
                boss.lastOscY = boss.y
            } else {
                val oscY = when (boss.kind) {
                    BossKind.NEON_DRONE, BossKind.CRYSTAL_WYRM ->
                        boss.baseY + sin(elapsed * 3.1f) * 16f
                    BossKind.FROST_KRAMPUS ->
                        boss.baseY - abs(sin(elapsed * 3.8f)) * 14f
                    BossKind.ABYSS_KRAKEN ->
                        boss.baseY + sin(elapsed * 2.8f) * 14f
                    BossKind.CHRONO_AUTOMATON ->
                        boss.baseY + sin(elapsed * 4.2f) * 6f
                    BossKind.OMEGA_ECLIPSE -> {
                        val phase = max(1, boss.omegaPhase)
                        boss.baseY + sin(elapsed * (2.6f + phase * 0.85f)) * (12f + phase * 4f)
                    }
                    BossKind.IRON_BEETLE, BossKind.SAND_GOLEM -> boss.baseY
                }
                val clampedY = min(oscY, groundY - boss.height)
                boss.y = clampedY
                boss.lastOscY = clampedY
            }
        }

        val chargeSpeed = when {
            boss.kind == BossKind.OMEGA_ECLIPSE && boss.omegaPhase >= 3 -> BOSS_ENRAGED_CHARGE_SPEED * 1.18f
            boss.kind == BossKind.CHRONO_AUTOMATON && boss.enraged -> BOSS_ENRAGED_CHARGE_SPEED * 1.10f
            boss.enraged -> BOSS_ENRAGED_CHARGE_SPEED
            else -> BOSS_CHARGE_SPEED
        }
        val idleCooldown = when {
            boss.kind == BossKind.OMEGA_ECLIPSE && boss.omegaPhase >= 3 -> 1.0f
            boss.enraged -> BOSS_ENRAGED_IDLE_COOLDOWN
            else -> BOSS_IDLE_COOLDOWN
        }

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
            boss.telegraphing = boss.stateTimer in 0f..BOSS_TELEGRAPH_WINDOW
            if (boss.stateTimer <= 0f) {
                boss.telegraphing = false
                boss.charging = true
                if (boss.kind == BossKind.ABYSS_KRAKEN) {
                    // Abyss Kraken ground slam shock on charge launch
                    screenShake = max(screenShake, 4.5f)
                    spawnDust(boss.x + boss.width * 0.5f, groundY, 10, 0xFF58F8E8.toInt())
                }
            }
            val firesProjectiles = boss.enraged ||
                boss.kind == BossKind.ABYSS_KRAKEN ||
                boss.kind == BossKind.CHRONO_AUTOMATON ||
                boss.kind == BossKind.OMEGA_ECLIPSE
            if (firesProjectiles) {
                boss.projTimer -= dt
                if (boss.projTimer <= 0f) {
                    when (boss.kind) {
                        BossKind.ABYSS_KRAKEN -> {
                            boss.projTimer = if (boss.enraged) 1.35f else 1.75f
                            // Twin ink orb wave
                            bossProjectiles.add(
                                BossProjectile(boss.x - 6f, groundY - BOSS_LOW_SHOT_OFFSET, -(currentSpeed + 92f), size = 9f),
                            )
                            bossProjectiles.add(
                                BossProjectile(boss.x - 24f, groundY - BOSS_HIGH_SHOT_OFFSET - 8f, -(currentSpeed + 92f), size = 9f),
                            )
                        }
                        BossKind.CHRONO_AUTOMATON -> {
                            boss.projTimer = if (boss.enraged) 1.45f else 1.85f
                            val lowShot = runRng.nextBoolean()
                            val py = groundY - (if (lowShot) BOSS_LOW_SHOT_OFFSET else BOSS_HIGH_SHOT_OFFSET)
                            bossProjectiles.add(
                                BossProjectile(
                                    x = boss.x - 6f,
                                    y = py,
                                    vx = -(currentSpeed + 105f),
                                    size = 10f,
                                    returning = true,
                                ),
                            )
                        }
                        BossKind.OMEGA_ECLIPSE -> {
                            when (boss.omegaPhase) {
                                1 -> {
                                    // Phase 1: aerial laser sweep
                                    boss.projTimer = 1.55f
                                    val py = groundY - (if (runRng.nextBoolean()) BOSS_HIGH_SHOT_OFFSET + 6f else BOSS_LOW_SHOT_OFFSET)
                                    bossProjectiles.add(
                                        BossProjectile(boss.x - 8f, py, -(currentSpeed + 135f), size = 11f),
                                    )
                                }
                                2 -> {
                                    // Phase 2: crumbling platform arena + twin orbs
                                    boss.projTimer = 1.45f
                                    if (platforms.none { it.kind == PlatformKind.CRUMBLING && !it.collapsed }) {
                                        spawnOmegaCrumblingArena()
                                    }
                                    bossProjectiles.add(
                                        BossProjectile(boss.x - 6f, groundY - BOSS_LOW_SHOT_OFFSET, -(currentSpeed + 105f), size = 9f),
                                    )
                                    bossProjectiles.add(
                                        BossProjectile(boss.x - 26f, groundY - BOSS_HIGH_SHOT_OFFSET - 4f, -(currentSpeed + 105f), size = 9f),
                                    )
                                }
                                else -> {
                                    // Phase 3: enraged 3-orb barrage
                                    boss.projTimer = 1.25f
                                    bossProjectiles.add(
                                        BossProjectile(boss.x - 6f, groundY - BOSS_LOW_SHOT_OFFSET, -(currentSpeed + 115f), size = 9f),
                                    )
                                    bossProjectiles.add(
                                        BossProjectile(boss.x - 24f, groundY - BOSS_HIGH_SHOT_OFFSET, -(currentSpeed + 115f), size = 9f),
                                    )
                                    bossProjectiles.add(
                                        BossProjectile(boss.x - 42f, groundY - BOSS_HIGH_SHOT_OFFSET - 14f, -(currentSpeed + 115f), size = 9f),
                                    )
                                }
                            }
                        }
                        else -> {
                            boss.projTimer = BOSS_PROJ_COOLDOWN
                            val lowShot = runRng.nextBoolean()
                            val py = groundY - (if (lowShot) BOSS_LOW_SHOT_OFFSET else BOSS_HIGH_SHOT_OFFSET)
                            bossProjectiles.add(BossProjectile(boss.x - 6f, py, -(currentSpeed + 95f)))
                        }
                    }
                }
            }
        }

        val overlap = pRight > boss.x + 2f && pLeft < boss.x + boss.width - 2f &&
            pBottom > boss.y + 2f && pTop < boss.y + boss.height - 2f
        if (overlap) {
            val isStomp = preClampVy > 0f && prevBottom <= boss.y + boss.height * 0.55f
            if (isStomp || turboTimer > 0f) {
                val isGroundedBoss = boss.kind == BossKind.IRON_BEETLE ||
                    boss.kind == BossKind.SAND_GOLEM ||
                    boss.kind == BossKind.FROST_KRAMPUS ||
                    boss.kind == BossKind.ABYSS_KRAKEN ||
                    boss.kind == BossKind.CHRONO_AUTOMATON
                val slamHit = isStomp && (slamArmed || wasSlamArmedThisFrame) && isGroundedBoss
                val glassCannonHit = isStomp && hasRelic(RelicId.GLASS_CANNON)
                val bossDamage = if (slamHit || glassCannonHit) 2 else 1
                boss.hp -= bossDamage
                boss.hurtFlash = 0.25f
                boss.charging = false
                boss.telegraphing = false
                boss.stateTimer = idleCooldown
                boss.x = max(boss.x + 45f, boss.anchorX)
                if (onGround) {
                    playerY = min(playerY, groundY - playerStandHeight)
                }
                val bossBounceVy = if (holdingJump) STOMP_HIGH_BOUNCE_VELOCITY else STOMP_BOUNCE_VELOCITY
                playerVy = bossBounceVy * BOSS_STOMP_BOUNCE_MULT
                onGround = false
                onPlatform = false
                standingPlatformId = -1
                jumpCutActive = false
                slamArmed = false
                wasFastFalling = false
                airStompChain++
                jumpsRemaining = maxJumps - 1
                invulnTimer = max(invulnTimer, BOSS_STOMP_GRACE_INVULN) // Grace invuln prevents phantom contact damage on bounce-up!
                screenShake = 6f
                hitstopTimer = BOSS_HITSTOP_SEC
                bumpCombo()
                spawnDust(boss.x + boss.width / 2f, boss.y, 12, 0xFFFFE05C.toInt())
                if (slamHit) {
                    val isGolem = effectiveHeroPerk() == HeroId.GOLEM
                    val baseRadius = if (isGolem) GOLEM_SLAM_RADIUS else GROUND_SLAM_RADIUS
                    slamShockwaveTimer = GROUND_SLAM_SHOCKWAVE_DURATION
                    slamShockwaveRadius = baseRadius * (if (hasRelic(RelicId.SHOCKWAVE_SLAM)) 2f else 1f)
                    slamShockwaveX = boss.x + boss.width * 0.5f
                    slamShockwaveY = boss.y
                    feedback.onGroundSlam()
                }
                if (boss.hp <= 0) {
                    bossesDefeated++
                    if (slamHit) runSlamKos++
                    when (boss.kind) {
                        BossKind.FROST_KRAMPUS -> {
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
                        BossKind.ABYSS_KRAKEN -> runKrakensDefeated++
                        BossKind.CHRONO_AUTOMATON -> runAutomatonsDefeated++
                        BossKind.OMEGA_ECLIPSE -> {
                            omegaDefeatedThisRun = true
                            runOmegasDefeated++
                        }
                        else -> Unit
                    }

                    val isOmega = boss.kind == BossKind.OMEGA_ECLIPSE
                    val bonusPts = if (isOmega) OMEGA_BOSS_BONUS_SCORE else BOSS_KO_BONUS_SCORE
                    val bonusCoins = if (isOmega) OMEGA_BOSS_BONUS_COINS else BOSS_KO_COIN_REWARD
                    score += bonusPts * scoreMult
                    runCoins += bonusCoins
                    totalCoins += bonusCoins
                    if (hp < maxHp) hp++ else hasShield = true
                    triggerEmote(customHero.emote)

                    val koLabel = if (isOmega) "+1500 OMEGA KO! +50C" else "+500 BOSS KO! +25C"
                    addFloatingText(boss.x - 10f, boss.y - 16f, koLabel, 0xFFFFE05C.toInt(), 1.5f)
                    spawnDust(boss.x + boss.width / 2f, boss.y + boss.height / 2f, if (isOmega) 30 else 22, boss.kind.accentColor)
                    activeBoss = null
                    bossProjectiles.clear()
                    feedback.onBossActiveChanged(false)

                    if (mode == GameMode.ODYSSEY && odysseyStage in 1..OdysseyCampaign.STAGE_COUNT) {
                        val stageSpec = OdysseyCampaign.getStage(odysseyStage)
                        odysseyStarsEarned = OdysseyCampaign.computeStageStars(
                            cleared = true,
                            score = score.toInt(),
                            targetScore = stageSpec.targetScore,
                            hitsTaken = runHitsTaken,
                            starCoins = runStarCoins,
                        )
                        odysseyStageCleared = true
                        feedback.onBossKo()
                        feedback.onOdysseyVictory()
                        finishRun(odysseyCleared = true)
                        return
                    }

                    if (isOmega) {
                        odysseyLoop++
                        feedback.onOdysseyVictory()
                    }
                    if (activeRelics.size < RelicId.entries.size) {
                        pendingRelicDraftTimer = RELIC_DRAFT_DELAY_SEC
                    }
                    nextBossTime = elapsed + (if (mode == GameMode.BOSS_RUSH) BOSS_RUSH_RESPAWN_DELAY_SEC else BOSS_NORMAL_INTERVAL_SEC)
                    feedback.onBossKo()
                } else {
                    if (boss.kind == BossKind.OMEGA_ECLIPSE) {
                        applyOmegaPhaseTransitionIfNeeded()
                    }
                    val hitLabel = if (bossDamage >= 2) "CRIT HIT! -$bossDamage" else "BOSS HIT!"
                    addFloatingText(boss.x, boss.y - 12f, hitLabel, if (bossDamage >= 2) 0xFFFFB848.toInt() else 0xFF78E8FF.toInt())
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
        val midasMult = if (hasRelic(RelicId.MIDAS_MAGNET)) MIDAS_COIN_SCORE_MULT else 1f
        val midasExtraRadius = if (hasRelic(RelicId.MIDAS_MAGNET)) MIDAS_MAGNET_EXTRA_RADIUS else 0f
        val foxRadius = FOX_PET_MAGNET_RADIUS * (if (hasRelic(RelicId.PET_OVERCLOCK)) PET_OVERCLOCK_FOX_MULT else 1f)

        for (i in collectibles.lastIndex downTo 0) {
            val c = collectibles[i]
            c.bobPhase += dt * 5f
            c.x -= effectiveScrollSpeed * dt

            if (c.type == CollectibleType.COIN || c.type == CollectibleType.GIFT) {
                val basePull = when {
                    magnetTimer > 0f -> MAGNET_POWERUP_RADIUS
                    pet == PetId.FOX -> foxRadius
                    gadgetMagnetActive -> GADGET_MAGNET_RADIUS
                    effectiveHeroPerk() == HeroId.LILY -> LILY_AURA_RADIUS
                    else -> 0f
                }
                val pullRadius = basePull + midasExtraRadius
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

            val hitRad = if (c.type == CollectibleType.BOOST_RING) 24f else 18f
            val hit = abs(pCx - c.x) < hitRad && abs(pCy - (c.y + sin(c.bobPhase) * 3f)) < hitRad
            if (hit) {
                when (c.type) {
                    CollectibleType.COIN -> {
                        val gain = (if (mode == GameMode.HARDCORE) 2 else 1) * (if (doubleCoinsRunActive) 2 else 1)
                        runCoins += gain
                        totalCoins += gain
                        coinStreak = if (coinStreakTimer > 0f) min(16, coinStreak + 1) else 1
                        coinStreakTimer = 1.45f
                        bumpCombo()
                        score += 15f * scoreMult * coinValueMult * midasMult
                        spawnDust(c.x, c.y, 5, 0xFFFFD838.toInt())
                        feedback.onCoin(max(combo, coinStreak))
                    }
                    CollectibleType.BOOST_RING -> {
                        boostRingsPassed++
                        dashCooldown = 0f
                        jumpsRemaining = max(jumpsRemaining, 1)
                        physicsEngine.vxImpulse = max(physicsEngine.vxImpulse, 78f)
                        boostRingTimer = 0.65f
                        if (!onGround && playerVy > -65f) {
                            playerVy = -125f
                        }
                        playerScaleX = 1.24f
                        playerScaleY = 0.82f
                        bumpCombo()
                        hitstopTimer = 0.028f
                        val pts = (150f * scoreMult).toInt()
                        score += pts
                        cameraController.triggerPunch(-0.028f, 0.18f)
                        cameraController.spawnImpactRing(c.x, c.y, 40f, 0xFFFFE05C.toInt(), 2.8f, 0.36f)
                        cameraController.spawnImpactRing(c.x, c.y, 28f, 0xFF58F0FF.toInt(), 2.0f, 0.28f)
                        addFlow(22f)
                        registerTrick("BOOST RING!", 90f, 0xFFFFE05C.toInt(), 6f)
                        spawnAfterimage(0xFFFFE05C.toInt(), 0.26f)
                        spawnDust(c.x, c.y, 14, 0xFFFFE05C.toInt())
                        spawnDust(c.x, c.y, 8, 0xFF58F0FF.toInt())
                        addFloatingText(c.x - 10f, c.y - 14f, "BOOST RING! +$pts", 0xFFFFE05C.toInt(), 1.15f)
                        feedback.onBoostRing()
                    }
                    CollectibleType.GIFT -> {
                        val gain = 3 * (if (mode == GameMode.HARDCORE) 2 else 1) * (if (doubleCoinsRunActive) 2 else 1)
                        runCoins += gain
                        totalCoins += gain
                        bumpCombo()
                        val pts = (75f * scoreMult * coinValueMult * midasMult).toInt()
                        score += pts
                        spawnDust(c.x, c.y, 10, 0xFFFF4858.toInt())
                        spawnDust(c.x, c.y, 6, 0xFF48E088.toInt())
                        addFloatingText(c.x, c.y - 10f, "+${gain}C GIFT! +$pts", 0xFFFFE05C.toInt())
                        feedback.onPowerUp()
                    }
                    CollectibleType.STAR_COIN -> {
                        runStarCoins++
                        bumpCombo()
                        val pts = (200f * scoreMult).toInt()
                        score += pts
                        spawnDust(c.x, c.y, 12, 0xFFFFE858.toInt())
                        addFloatingText(c.x, c.y - 12f, "STAR COIN ${runStarCoins}/3! +$pts", 0xFFFFE858.toInt(), 1.2f)
                        feedback.onStarCoin()
                    }
                    CollectibleType.SHIELD -> {
                        hasShield = true
                        addFloatingText(c.x, c.y - 8f, "SHIELD!", 0xFF58E8FF.toInt())
                        feedback.onPowerUp()
                    }
                    CollectibleType.HEART -> {
                        hp = min(maxHp, hp + 1)
                        addFloatingText(c.x, c.y - 8f, "+1 HEART!", 0xFFFF5878.toInt())
                        feedback.onPowerUp()
                    }
                    CollectibleType.MAGNET -> {
                        magnetTimer = MAGNET_DURATION + magnetBonusSec
                        addFloatingText(c.x, c.y - 8f, "MAGNET!", 0xFFC878FF.toInt())
                        feedback.onPowerUp()
                    }
                    CollectibleType.DOUBLE_SCORE -> {
                        doubleScoreTimer = DOUBLE_SCORE_DURATION
                        addFloatingText(c.x, c.y - 8f, "2X SCORE!", 0xFFFFE05C.toInt())
                        feedback.onPowerUp()
                    }
                    CollectibleType.SLOW_MO -> {
                        slowMoTimer = SLOW_MO_DURATION
                        addFloatingText(c.x, c.y - 8f, "SLOW-MO!", 0xFF78E8FF.toInt())
                        feedback.onPowerUp()
                    }
                    CollectibleType.TURBO_DASH -> {
                        turboTimer = TURBO_DASH_DURATION
                        addFloatingText(c.x, c.y - 8f, "TURBO DASH!", 0xFFFF9828.toInt())
                        feedback.onPowerUp()
                    }
                }
                collectibles.removeAt(i)
            }
        }
    }

    private fun finishRun(odysseyCleared: Boolean) {
        val pb = ghostPlayback
        if (pb != null && (distance > pb.ghost.finalDistance || (odysseyCleared && distance >= pb.ghost.finalDistance))) {
            ghostBeaten = true
        }
        val finalScore = score.toInt()
        val isNewBest = finalScore > previousBestBeforeRun
        recordModeBestScore(mode, finalScore)
        val encodedGhost = if (recordedGhostFrames.isNotEmpty()) {
            GhostReplayCodec.encode(buildRecordedGhost())
        } else {
            null
        }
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
            activeRelics = activeRelics.toList(),
            dashes = runDashes,
            slamKos = runSlamKos,
            challengeCode = activeChallenge?.let { ChallengeCodec.encode(it) },
            challengeBeaten = challengeBeaten,
            odysseyStage = odysseyStage,
            odysseyStarsEarned = odysseyStarsEarned,
            odysseyCleared = odysseyCleared,
            omegaDefeated = omegaDefeatedThisRun,
            odysseyLoop = odysseyLoop,
            ghostBeaten = ghostBeaten,
            ghostCode = encodedGhost,
            grindMeters = runGrindMeters.roundToInt(),
            windGustsSurvived = runWindGustsSurvived,
            krakensDefeated = runKrakensDefeated,
            automatonsDefeated = runAutomatonsDefeated,
            omegasDefeated = runOmegasDefeated,
            starCoins = runStarCoins,
            atlantisReached = atlantisReachedThisRun,
        )
        lastRun = snap
        phase = GamePhase.GAME_OVER
        feedback.onBossActiveChanged(false)
        feedback.onGameOver(snap)
    }

    private fun damagePlayer() {
        if (invulnTimer > 0f || turboTimer > 0f) return
        if (hasRelic(RelicId.COMBO_KEEPER)) {
            combo = max(1, combo / 2)
            comboTimer = if (combo > 1) max(comboTimer, 2.0f) else 0f
        } else {
            combo = 1
            comboTimer = 0f
        }
        airStompChain = 0
        if (hasShield) {
            hasShield = false
            invulnTimer = SHIELD_INVULN_DURATION + invulnBonusSec
            hurtBlinkTimer = invulnTimer
            screenShake = 5f
            cameraController.triggerPunch(0.03f, 0.35f)
            cameraController.spawnImpactRing(
                playerX + playerWidth * 0.5f,
                playerY + currentPlayerHeight() * 0.5f,
                34f,
                0xFF58E8FF.toInt(),
                2.4f,
                0.34f,
            )
            if (hasRelic(RelicId.CHRONO_SHIELD)) {
                slowMoTimer = max(slowMoTimer, CHRONO_SHIELD_SLOW_MO_SEC)
                bossProjectiles.clear()
                addFloatingText(playerX, playerY - 22f, "CHRONO SLOW!", 0xFF78A8FF.toInt())
            }
            spawnDust(playerX + 10f, playerY + 10f, 12, 0xFF58E8FF.toInt())
            addFloatingText(playerX, playerY - 12f, "SHIELD SAVED!", 0xFF58E8FF.toInt())
            feedback.onHit()
            return
        }
        hp--
        runHitsTaken++
        flowMeter = 0f
        flowOverdriveTimer = 0f
        trickChain = 0
        trickTimer = 0f
        lastTrickLabel = ""
        coinStreak = 0
        coinStreakTimer = 0f
        cameraController.triggerPunch(0.036f, 0.55f)
        cameraController.spawnImpactRing(
            playerX + playerWidth * 0.5f,
            playerY + currentPlayerHeight() * 0.5f,
            30f,
            0xFFFF4868.toInt(),
            2.5f,
            0.32f,
        )
        if (hp <= 0 && secondWindReady) {
            secondWindReady = false
            hp = 1
            invulnTimer = SECOND_WIND_INVULN_DURATION + invulnBonusSec
            hurtBlinkTimer = invulnTimer
            screenShake = 6f
            for (i in hazards.size - 1 downTo 0) {
                val h = hazards[i]
                if (h.x >= playerX - 20f && h.x <= playerX + 150f) {
                    hazards.removeAt(i)
                }
            }
            bossProjectiles.clear()
            spawnDust(playerX + 10f, playerY + 10f, 18, 0xFFFFE05C.toInt())
            addFloatingText(playerX + 10f, playerY - 16f, "SECOND WIND!", 0xFFFFE05C.toInt(), 1.2f)
            feedback.onPowerUp()
            return
        }
        invulnTimer = HIT_INVULN_DURATION + invulnBonusSec
        hurtBlinkTimer = invulnTimer
        screenShake = 7f
        spawnDust(playerX + 10f, playerY + 10f, 14, 0xFFFF4868.toInt())
        feedback.onHit()
        if (hp <= 0) {
            finishRun(odysseyCleared = false)
        }
    }

    private fun spawnParticle(
        x: Float,
        y: Float,
        vx: Float,
        vy: Float,
        life: Float,
        maxLife: Float,
        size: Float,
        color: Int,
    ) {
        if (particles.size >= MAX_PARTICLES) {
            val slot = particles[particleEvictIdx % particles.size]
            particleEvictIdx = (particleEvictIdx + 1) % MAX_PARTICLES
            slot.x = x
            slot.y = y
            slot.vx = vx
            slot.vy = vy
            slot.life = life
            slot.maxLife = maxLife
            slot.size = size
            slot.color = color
            return
        }
        val p = if (particlePool.isNotEmpty()) {
            particlePool.removeAt(particlePool.lastIndex).also {
                it.x = x
                it.y = y
                it.vx = vx
                it.vy = vy
                it.life = life
                it.maxLife = maxLife
                it.size = size
                it.color = color
            }
        } else {
            Particle(x, y, vx, vy, life, maxLife, size, color)
        }
        particles.add(p)
    }

    private fun addFloatingText(
        x: Float,
        y: Float,
        text: String,
        color: Int,
        life: Float = 0.85f,
    ) {
        if (floatingTexts.size >= MAX_FLOATING_TEXTS) {
            val slot = floatingTexts[floatingTextEvictIdx % floatingTexts.size]
            floatingTextEvictIdx = (floatingTextEvictIdx + 1) % MAX_FLOATING_TEXTS
            slot.x = x
            slot.y = y
            slot.text = text
            slot.color = color
            slot.life = life
            return
        }
        val ft = if (floatingTextPool.isNotEmpty()) {
            floatingTextPool.removeAt(floatingTextPool.lastIndex).also {
                it.x = x
                it.y = y
                it.text = text
                it.color = color
                it.life = life
            }
        } else {
            FloatingText(x, y, text, color, life)
        }
        floatingTexts.add(ft)
    }

    private fun spawnDust(x: Float, y: Float, count: Int, color: Int) {
        for (i in 0 until count) {
            val vx = Random.nextFloat() * 110f - 55f
            val vy = -Random.nextFloat() * 120f - 20f
            val life = 0.25f + Random.nextFloat() * 0.25f
            spawnParticle(x, y, vx, vy, life, life, 2f + Random.nextFloat() * 2f, color)
        }
    }

    private fun updateParticles(dt: Float) {
        while (particles.size > MAX_PARTICLES) {
            val removed = particles.removeAt(particles.lastIndex)
            if (particlePool.size < MAX_PARTICLES) particlePool.add(removed)
        }
        for (i in particles.lastIndex downTo 0) {
            val p = particles[i]
            p.life -= dt
            if (p.life <= 0f) {
                val lastIdx = particles.lastIndex
                if (i != lastIdx) {
                    particles[i] = particles[lastIdx]
                }
                particles.removeAt(lastIdx)
                if (particlePool.size < MAX_PARTICLES) particlePool.add(p)
                continue
            }
            p.vy += 320f * dt
            p.x += p.vx * dt
            p.y += p.vy * dt
        }
        while (floatingTexts.size > MAX_FLOATING_TEXTS) {
            val removed = floatingTexts.removeAt(floatingTexts.lastIndex)
            if (floatingTextPool.size < MAX_FLOATING_TEXTS) floatingTextPool.add(removed)
        }
        for (i in floatingTexts.lastIndex downTo 0) {
            val ft = floatingTexts[i]
            ft.life -= dt
            ft.y -= 26f * dt
            if (ft.life <= 0f) {
                val lastIdx = floatingTexts.lastIndex
                if (i != lastIdx) {
                    floatingTexts[i] = floatingTexts[lastIdx]
                }
                floatingTexts.removeAt(lastIdx)
                if (floatingTextPool.size < MAX_FLOATING_TEXTS) floatingTextPool.add(ft)
            }
        }
    }

    companion object {
        // Viewport dimensions & bounds
        const val PORTRAIT_WORLD_WIDTH = 300f
        const val PORTRAIT_WORLD_HEIGHT = 520f
        const val PORTRAIT_GROUND_Y = 340f
        const val PORTRAIT_PLAYER_X = 48f
        const val LANDSCAPE_WORLD_WIDTH = 480f
        const val LANDSCAPE_WORLD_HEIGHT = 270f
        const val LANDSCAPE_GROUND_Y = 220f
        const val LANDSCAPE_PLAYER_X = 76f
        private const val VIEWPORT_SPLIT_THRESHOLD = 360f
        const val PORTRAIT_CEILING_Y = 40f
        const val LANDSCAPE_CEILING_Y = 10f
        private const val PORTRAIT_BOSS_ANCHOR_INSET = 78f
        private const val LANDSCAPE_BOSS_ANCHOR_INSET = 110f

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
        const val ASTRO_GLIDE_GRAVITY = 340f
        const val ASTRO_GLIDE_MAX_FALL = 72f
        const val CLOSE_CALL_JUMP_MARGIN = 16f
        const val CLOSE_CALL_DUCK_MARGIN = 14f
        const val CLOSE_CALL_BONUS_POINTS = 50f
        const val BEST_FLAG_MIN_DISTANCE = 25

        // Timing, feel & combo tuning
        private const val MAX_DT = 0.05f
        private const val TITLE_SCROLL_SPEED = 65f
        private const val SCREEN_SHAKE_DECAY = 18f
        private const val SQUASH_SPRING_RATE = 14f
        const val JUMP_BUFFER_WINDOW = 0.12f
        const val COYOTE_WINDOW = 0.11f
        const val JUMP_CANCEL_WINDOW = 0.10f
        const val NINJA_SMOKE_DASH_DURATION = 0.45f
        const val COMBO_MAX = 8
        const val COMBO_DURATION = 3.2f

        // Speed, distance & progression
        const val BASE_RUN_SPEED = 165f
        const val HARDCORE_START_SPEED = 205f
        const val SPEED_RAMP_PER_SEC = 2.2f
        const val MAX_BASE_SPEED = 310f
        const val HARDCORE_SPEED_MULT = 1.25f
        const val TURBO_SPEED_MULT = 1.45f
        const val SLOW_MO_SPEED_MULT = 0.62f
        private const val PIXELS_PER_METER = 14f
        private const val SCORE_DISTANCE_FACTOR = 0.14f
        private const val LEVEL_DURATION_SEC = 90f
        private const val BIOME_DISTANCE_STEP = 400f
        private const val LEVEL_UP_BONUS_SCORE = 250f

        // Power-ups & magnet pull radii
        const val MAGNET_DURATION = 9f
        const val DOUBLE_SCORE_DURATION = 10f
        const val SLOW_MO_DURATION = 6f
        const val TURBO_DASH_DURATION = 4.5f
        const val MAGNET_POWERUP_RADIUS = 125f
        const val FOX_PET_MAGNET_RADIUS = 95f
        const val GADGET_MAGNET_RADIUS = 80f
        const val LILY_AURA_RADIUS = 58f

        // v5.0 Movement Tech (Air Dash & Ground Slam) & Emote constants — synced with Web src/game/constants.ts
        const val AIR_DASH_DURATION = 0.16f
        const val AIR_DASH_COOLDOWN = 2.80f
        const val AIR_DASH_SPEED_BOOST = 220f
        const val GROUND_SLAM_MIN_DROP_PX = 42f
        const val GROUND_SLAM_RADIUS = 46f
        const val GOLEM_SLAM_RADIUS = 68f
        const val GROUND_SLAM_SHOCKWAVE_DURATION = 0.28f
        const val VOLT_ARC_DURATION = 0.24f
        const val EMOTE_DURATION = 0.90f
        const val RELIC_DRAFT_DELAY_SEC = 0.55f

        // v5.0 Relic tuning constants
        const val CHAIN_LIGHTNING_RADIUS = 140f
        const val MIDAS_MAGNET_EXTRA_RADIUS = 50f
        const val MIDAS_COIN_SCORE_MULT = 1.35f
        const val CHRONO_SHIELD_SLOW_MO_SEC = 3.0f
        const val BOUNCY_SOLE_JUMP_MULT = 1.14f
        const val BOUNCY_SOLE_SPRING_MULT = 1.30f
        const val CLOSE_CALL_KING_EXTRA_MARGIN = 6f
        const val PET_OVERCLOCK_CD_MULT = 0.65f
        const val PET_OVERCLOCK_FOX_MULT = 1.30f
        const val COMBO_KEEPER_BONUS_SEC = 2.0f

        // Pet companion cooldowns
        private const val DRAGON_INITIAL_ZAP_DELAY = 12f
        private const val DRAGON_ZAP_COOLDOWN = 20f
        private const val DRAGON_BEAM_DURATION = 0.28f
        private const val REINDEER_INITIAL_GIFT_DELAY = 10f
        private const val REINDEER_GIFT_COOLDOWN = 15f
        private const val CYBER_CAT_INITIAL_PARRY_DELAY = 8f
        const val CYBER_CAT_PARRY_COOLDOWN = 14f
        private const val PHOENIX_INITIAL_ORB_DELAY = 12f
        const val PHOENIX_ORB_COOLDOWN = 18f

        // Stomp, boss & damage tuning
        private const val STOMP_BASE_POINTS = 50f
        private const val STRIDE_STOMP_BASE_POINTS = 62.5f
        private const val STOMP_HITSTOP_SEC = 0.042f
        private const val BOSS_NORMAL_INTERVAL_SEC = 90f
        private const val BOSS_RUSH_INITIAL_DELAY_SEC = 5f
        private const val BOSS_RUSH_RESPAWN_DELAY_SEC = 4.5f
        private const val BOSS_CHARGE_SPEED = 265f
        private const val BOSS_ENRAGED_CHARGE_SPEED = 315f
        private const val BOSS_IDLE_COOLDOWN = 2.0f
        private const val BOSS_ENRAGED_IDLE_COOLDOWN = 1.45f
        private const val BOSS_TELEGRAPH_WINDOW = 0.7f
        private const val BOSS_PROJ_COOLDOWN = 1.65f
        private const val BOSS_LOW_SHOT_OFFSET = 14f
        private const val BOSS_HIGH_SHOT_OFFSET = 21f
        private const val BOSS_STOMP_BOUNCE_MULT = 1.05f
        private const val BOSS_STOMP_GRACE_INVULN = 0.35f
        private const val BOSS_HITSTOP_SEC = 0.05f
        private const val BOSS_KO_BONUS_SCORE = 500f
        private const val BOSS_KO_COIN_REWARD = 25
        const val SHIELD_INVULN_DURATION = 1.2f
        const val SECOND_WIND_INVULN_DURATION = 2.2f
        const val HIT_INVULN_DURATION = 1.35f
        const val DROP_THROUGH_DURATION = 0.22f

        // v6.0 World Odyssey environmental, boss & ghost constants — synced with Web src/game/constants.ts
        const val ZIP_RAIL_SPEED_MULT = 1.15f
        const val ZIP_RAIL_JUMP_VELOCITY = -340f
        const val RAIL_DETACH_COOLDOWN = 0.18f
        const val GEYSER_LIFT_ACCEL = 1520f
        const val GEYSER_MAX_UP_VY = -230f
        const val GEYSER_ACTIVE_DURATION = 1.6f
        const val GEYSER_IDLE_DURATION = 1.4f
        const val WIND_TELEGRAPH_SECONDS = 1.1f
        const val WIND_ACTIVE_SECONDS = 3.2f
        const val WIND_TAILWIND_SPEED_MULT = 1.14f
        const val WIND_HEADWIND_SPEED_MULT = 0.88f
        const val WIND_HEADWIND_JUMP_MULT = 0.90f
        const val CHRONO_BOOMERANG_RETURN_AGE = 0.65f
        const val CHRONO_TEMPO_SURGE_MULT = 1.10f
        const val OMEGA_BOSS_BONUS_SCORE = 1500f
        const val OMEGA_BOSS_BONUS_COINS = 50
        const val ODYSSEY_REMIX_SPEED_MULT = 1.14f
        private val STAR_COIN_PROGRESS = floatArrayOf(0.25f, 0.55f, 0.82f)

        // v8.0 "Apex Overdrive" movement tech & Flow Overdrive constants — synced with Web src/game/constants.ts
        const val EDGE_CATCH_MARGIN_PX = 5f
        const val VAULT_JUMP_IMPULSE = 78f
        const val VAULT_BOOST_DURATION = 0.42f
        const val FLOW_MAX = 100f
        const val FLOW_DECAY_PER_SEC = 3.2f
        const val FLOW_OVERDRIVE_DURATION = 8.0f
        const val FLOW_OVERDRIVE_SCORE_MULT = 1.5f

        const val MAX_PARTICLES = 96
        const val MAX_FLOATING_TEXTS = 24
        private val TURBO_TRAIL_COLORS = intArrayOf(0xFFFFFFFF.toInt(), 0xFFFFE848.toInt(), 0xFFFF9820.toInt())
        private val DASH_TRAIL_COLORS = intArrayOf(0xFFFFFFFF.toInt(), 0xFF58E8FF.toInt(), 0xFF78A8FF.toInt())
        private val CLASSIC_BOSSES = listOf(
            BossKind.IRON_BEETLE,
            BossKind.SAND_GOLEM,
            BossKind.NEON_DRONE,
            BossKind.CRYSTAL_WYRM,
            BossKind.ABYSS_KRAKEN,
            BossKind.CHRONO_AUTOMATON,
            BossKind.OMEGA_ECLIPSE,
        )
    }
}
