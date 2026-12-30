package com.gabigtr123.pixelstride.nativealpha

import android.content.SharedPreferences
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate

enum class HatId(val label: String, val price: Int) {
    NONE("NO HAT", 0),
    CROWN("CROWN", 150),
    WIZARD("WIZARD", 180),
    SANTA("SANTA", 120),
    VISOR("VISOR", 200),
    HALO("HALO", 260),
}

enum class CapeId(val label: String, val price: Int) {
    NONE("NO CAPE", 0),
    HERO("HERO CAPE", 160),
    JETPACK("JETPACK", 240),
    WINGS("WINGS", 300),
}

enum class GadgetId(val label: String, val desc: String, val price: Int) {
    TRIPLE_JUMP("FEATHER BOOTS", "TRIPLE JUMP", 220),
    SECOND_WIND("PHOENIX CHARM", "1X REVIVE", 320),
    COIN_MAGNET("MAGNET RING", "80PX PULL", 200),
    SCORE_BOOST("GOLD EMBLEM", "+15% SCORE", 260),
    SHIELD_START("AEGIS BUCKLE", "START SHIELD", 280),
}

enum class BoosterId(val label: String, val desc: String, val price: Int) {
    HEAD_START("TURBO START", "4.5S TURBO", 60),
    EXTRA_HEART("HEART FLASK", "+1 MAX HP", 50),
    DOUBLE_COINS("2X COINS", "2X COIN RUN", 75),
}

enum class TrailId(val label: String, val price: Int, val colors: IntArray) {
    CLASSIC("CLASSIC", 0, intArrayOf(0xFFE8EEF8.toInt(), 0xFFB8C8E0.toInt())),
    RAINBOW("RAINBOW", 140, intArrayOf(0xFFFF4868.toInt(), 0xFFFFB838.toInt(), 0xFF78F0A8.toInt(), 0xFF58D8FF.toInt(), 0xFFC878FF.toInt())),
    BLOSSOM("BLOSSOM", 120, intArrayOf(0xFFFFB8D8.toInt(), 0xFFFF78B4.toInt(), 0xFFFFFFFF.toInt())),
    EMBER("EMBER", 160, intArrayOf(0xFFFFE05C.toInt(), 0xFFFF8828.toInt(), 0xFFE83828.toInt())),
    HOLIDAY("HOLIDAY", 140, intArrayOf(0xFFFF4858.toInt(), 0xFFFFFFFF.toInt(), 0xFF48E088.toInt(), 0xFFFFE05C.toInt())),
}

enum class UpgradeId(val label: String, val desc: String, val basePrice: Int, val maxLevel: Int = 3) {
    MAGNET_DURATION("MAGNET+", "+3S MAGNET / LV", 100, 3),
    COIN_VALUE("GOLD LUCK", "+20% COIN PTS / LV", 120, 3),
    SHIELD_INVULN("AEGIS+", "+0.4S INVULN / LV", 140, 3),
}

enum class ShopTab(val label: String) {
    WARDROBE("WARDROBE"),
    GADGETS("GADGETS"),
    BOOSTS("BOOSTS"),
    TOP5("TOP 5"),
}

data class CustomHeroConfig(
    val hairIndex: Int = 0,
    val tunicIndex: Int = 0,
    val scarfIndex: Int = 0,
    val bootsIndex: Int = 0,
    val isFemale: Boolean = false,
    val skinIndex: Int = 0,
    val perkHeroId: HeroId = HeroId.STRIDE,
    val emote: EmoteId = EmoteId.SALUTE,
) {
    private val cachedPalette: Map<Char, Int> = run {
        val hair = HAIR_COLORS[hairIndex.mod(HAIR_COLORS.size)]
        val tunic = TUNIC_COLORS[tunicIndex.mod(TUNIC_COLORS.size)]
        val scarf = SCARF_COLORS[scarfIndex.mod(SCARF_COLORS.size)]
        val boots = BOOTS_COLORS[bootsIndex.mod(BOOTS_COLORS.size)]
        val skin = SKIN_COLORS[skinIndex.mod(SKIN_COLORS.size)]
        mapOf(
            'K' to 0xFF121324.toInt(),
            'H' to hair.first,
            'h' to hair.second,
            'V' to 0xFF68F0FF.toInt(),
            'E' to 0xFF223868.toInt(),
            'F' to 0xFFFFFDF5.toInt(),
            'L' to 0xFF48C868.toInt(),
            'S' to skin,
            'R' to scarf.first,
            'r' to scarf.second,
            'T' to tunic.first,
            't' to tunic.second,
            'B' to 0xFF283668.toInt(),
            'O' to boots.first,
            'o' to boots.second,
        )
    }

    fun toPalette(): Map<Char, Int> = cachedPalette

    companion object {
        val PERK_HERO_OPTIONS: List<HeroId> = listOf(
            HeroId.STRIDE,
            HeroId.LILY,
            HeroId.KNIGHT,
            HeroId.NINJA,
            HeroId.ASTRO,
            HeroId.VOLT,
            HeroId.GOLEM,
        )
        val SKIN_COLORS = listOf(
            0xFFFFD4A8.toInt(), // Light Peach
            0xFFF2BC8E.toInt(), // Warm Beige
            0xFFD89864.toInt(), // Golden Tan
            0xFFA66B42.toInt(), // Rich Brown
            0xFF6E4428.toInt(), // Deep Espresso
        )
        val HAIR_COLORS = listOf(
            0xFF304488.toInt() to 0xFF5878D0.toInt(), // Navy
            0xFFB83868.toInt() to 0xFFFF78B4.toInt(), // Rose
            0xFF288858.toInt() to 0xFF58E898.toInt(), // Emerald
            0xFFC87818.toInt() to 0xFFFFE05C.toInt(), // Gold
            0xFF6838B8.toInt() to 0xFFC878FF.toInt(), // Violet
            0xFFD8E4F8.toInt() to 0xFFFFFFFF.toInt(), // Frost
            0xFFD84820.toInt() to 0xFFFFB838.toInt(), // Solar Flame (Career unlock: 5 runs)
            0xFF1898B8.toInt() to 0xFF58F8FF.toInt(), // Cyber Neon (Career unlock: 2 bosses)
        )
        val TUNIC_COLORS = listOf(
            0xFFF4F2E8.toInt() to 0xFFB8C2DC.toInt(), // Ivory
            0xFF283460.toInt() to 0xFF161C38.toInt(), // Shadow
            0xFF38B87C.toInt() to 0xFF207C58.toInt(), // Forest
            0xFFE84858.toInt() to 0xFFA41E34.toInt(), // Crimson
            0xFF3888E8.toInt() to 0xFF1E4C98.toInt(), // Cobalt
            0xFF9848E8.toInt() to 0xFF582098.toInt(), // Arcane
            0xFFD8A828.toInt() to 0xFF8C6214.toInt(), // Royal Gold (Career unlock: 100 coins)
            0xFF1A2238.toInt() to 0xFF58E8FF.toInt(), // Obsidian Volt (Career unlock: 15 stomps)
        )
        val SCARF_COLORS = listOf(
            0xFFE83B48.toInt() to 0xFFA41E34.toInt(), // Crimson
            0xFF58E8FF.toInt() to 0xFF2088C8.toInt(), // Cyan
            0xFFFFE05C.toInt() to 0xFFC88818.toInt(), // Gold
            0xFF78F0A8.toInt() to 0xFF289858.toInt(), // Mint
            0xFFFF78D8.toInt() to 0xFFB83088.toInt(), // Neon Pink
            0xFFFFFFFF.toInt() to 0xFFB8C4E0.toInt(), // Snow
        )
        val BOOTS_COLORS = listOf(
            0xFFF09028.toInt() to 0xFF9E4C14.toInt(), // Amber
            0xFF58E8FF.toInt() to 0xFF2078B8.toInt(), // Cyber
            0xFFE83858.toInt() to 0xFF981834.toInt(), // Ruby
            0xFFFFE05C.toInt() to 0xFFB88418.toInt(), // Gilded
            0xFF78F0A8.toInt() to 0xFF288848.toInt(), // Jade
            0xFFB8C4E0.toInt() to 0xFF687898.toInt(), // Steel
        )
    }
}

data class LeaderboardEntry(
    val score: Int,
    val hero: String,
    val mode: String,
    val date: String,
)

data class DailyMissionItem(
    val id: String,
    val title: String,
    val target: Int,
    var progress: Int,
    val rewardCoins: Int,
    var claimed: Boolean = false,
) {
    val completed: Boolean get() = progress >= target
}

data class AchievementDef(
    val id: String,
    val title: String,
    val desc: String,
    val rewardCoins: Int,
)

val ALL_ACHIEVEMENTS: List<AchievementDef> = listOf(
    AchievementDef("first_run", "FIRST STRIDE", "Complete your 1st run", 50),
    AchievementDef("score_2500", "ARCADE PRO", "Score 2,500+ in a run", 75),
    AchievementDef("score_10000", "LEGEND RUNNER", "Score 10,000+ in a run", 200),
    AchievementDef("coins_100", "TREASURE HUNTER", "Collect 100+ career coins", 60),
    AchievementDef("stomps_15", "HOPPER CRUSHER", "Stomp 15+ career hoppers", 75),
    AchievementDef("first_boss", "BOSS SLAYER", "Defeat your 1st Mini-Boss", 80),
    AchievementDef("boss_5", "BOSS HUNTER", "Defeat 5+ career Mini-Bosses", 150),
    AchievementDef("hardcore_2k", "IRON NERVES", "Score 2,000+ in Hardcore", 150),
    AchievementDef("boss_rush_ko", "GAUNTLET ACE", "KO 2+ bosses in Boss Rush", 150),
    AchievementDef("gadget_fan", "GADGETEER", "Own 2+ Gadgets in Shop", 80),
    AchievementDef("wardrobe_fan", "STYLE ICON", "Own 2+ Wardrobe items", 75),
    AchievementDef("pet_lover", "PET KEEPER", "Adopt any Pet Companion", 100),
    AchievementDef("holiday_hero", "HOLIDAY HERO", "KO Frost Krampus or 1,500+ in Xmas", 150),
    AchievementDef("relic_hunter", "RELIC HUNTER", "Pick 3+ Relics in one run", 100),
    AchievementDef("air_dasher", "SKY DASHER", "Perform 10+ career Air Dashes", 80),
    AchievementDef("slam_master", "SLAM MASTER", "KO 3+ foes with Ground Slam", 100),
    AchievementDef("atlantis_diver", "ATLANTIS DIVER", "Reach Sunken Atlantis (World 6)", 100),
    AchievementDef("rail_grinder", "RAIL GRINDER", "Grind 150m+ on Zip-Rails", 100),
    AchievementDef("wind_walker", "WIND WALKER", "Survive 5+ Astral Wind Gusts", 100),
    AchievementDef("kraken_slayer", "KRAKEN SLAYER", "Defeat the Abyss Kraken", 120),
    AchievementDef("chrono_breaker", "CHRONO BREAKER", "Defeat the Chrono Automaton", 150),
    AchievementDef("omega_vanquisher", "OMEGA VANQUISHER", "Defeat Omega Eclipse", 250),
    AchievementDef("odyssey_master", "ODYSSEY MASTER", "Earn 18+ Odyssey Campaign Stars", 300),
    AchievementDef("ghost_racer", "GHOST RACER", "Finish ahead of a Ghost Replay", 120),
)

interface KeyValueStore {
    fun getString(key: String, defaultValue: String? = null): String?
    fun putString(key: String, value: String)
}

interface Base64Codec {
    fun encode(bytes: ByteArray): String
    fun decode(encoded: String): ByteArray
}

private class SharedPrefsStore(private val prefs: SharedPreferences) : KeyValueStore {
    override fun getString(key: String, defaultValue: String?): String? =
        prefs.getString(key, defaultValue)

    override fun putString(key: String, value: String) {
        prefs.edit().putString(key, value).apply()
    }
}

private object AndroidBase64Codec : Base64Codec {
    override fun encode(bytes: ByteArray): String =
        android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP)

    override fun decode(encoded: String): ByteArray =
        android.util.Base64.decode(encoded, android.util.Base64.DEFAULT)
}

class MetaProgressionManager(
    private val store: KeyValueStore,
    private val base64: Base64Codec = AndroidBase64Codec,
    private val todayProvider: () -> LocalDate = { LocalDate.now() },
    private val readOnly: Boolean = false,
) {
    constructor(prefs: SharedPreferences, readOnly: Boolean = false) : this(
        store = SharedPrefsStore(prefs),
        base64 = AndroidBase64Codec,
        todayProvider = { LocalDate.now() },
        readOnly = readOnly,
    )

    // Wardrobe & Shop 2.0
    val ownedHeroes = DEFAULT_OWNED_HEROES.toMutableSet()
    val ownedHats = mutableSetOf(HatId.NONE)
    val ownedCapes = mutableSetOf(CapeId.NONE)
    val ownedPets = mutableSetOf(PetId.NONE) // Fox is FREE (0C) to adopt in Shop; Owl/Dragon/Cyber Cat/Phoenix buyable!
    val ownedTrails = mutableSetOf(TrailId.CLASSIC)
    val ownedGadgets = mutableSetOf<GadgetId>()
    val equippedGadgets = mutableListOf<GadgetId>()
    var thirdSlotUnlocked: Boolean = false

    var equippedHat: HatId = HatId.NONE
    var equippedCape: CapeId = CapeId.NONE
    var equippedTrail: TrailId = TrailId.CLASSIC
    val upgradeLevels = mutableMapOf(
        UpgradeId.MAGNET_DURATION to 0,
        UpgradeId.COIN_VALUE to 0,
        UpgradeId.SHIELD_INVULN to 0,
    )
    val boosters = mutableMapOf(
        BoosterId.HEAD_START to 0,
        BoosterId.EXTRA_HEART to 0,
        BoosterId.DOUBLE_COINS to 0,
    )
    var customHero = CustomHeroConfig()
    val topScores = mutableListOf<LeaderboardEntry>()

    fun upgradeLevel(id: UpgradeId): Int = upgradeLevels[id] ?: 0

    fun upgradePrice(id: UpgradeId): Int = id.basePrice * (upgradeLevel(id) + 1)

    fun isHeroOwned(hero: HeroId): Boolean = ownedHeroes.contains(hero)

    fun heroPrice(hero: HeroId): Int = when (hero) {
        HeroId.VOLT -> 350
        HeroId.GOLEM -> 400
        else -> 0
    }

    fun buyOrEquipHero(hero: HeroId, engine: GameEngine): String {
        if (ownedHeroes.contains(hero)) {
            engine.hero = hero
            save()
            return "HERO: ${hero.displayName}"
        }
        val price = heroPrice(hero)
        if (engine.totalCoins < price) return "NEED ${price}C!"
        engine.totalCoins -= price
        ownedHeroes.add(hero)
        engine.hero = hero
        save()
        return "UNLOCKED ${hero.displayName}!"
    }

    fun buyOrEquipHero(hero: HeroId, coinBank: Int): Triple<Int, Boolean, String> {
        if (ownedHeroes.contains(hero)) {
            return Triple(coinBank, true, "HERO: ${hero.displayName}")
        }
        val price = heroPrice(hero)
        if (coinBank < price) return Triple(coinBank, false, "NEED ${price}C!")
        ownedHeroes.add(hero)
        save()
        return Triple(coinBank - price, true, "UNLOCKED ${hero.displayName}!")
    }

    fun isHairColorUnlocked(index: Int): Boolean = when (index.mod(CustomHeroConfig.HAIR_COLORS.size)) {
        6 -> careerRuns >= 5
        7 -> careerBosses >= 2
        else -> true
    }

    fun isTunicColorUnlocked(index: Int): Boolean = when (index.mod(CustomHeroConfig.TUNIC_COLORS.size)) {
        6 -> careerCoins >= 100
        7 -> careerStomps >= 15
        else -> true
    }

    fun hairColorUnlockHint(index: Int): String? = when (index.mod(CustomHeroConfig.HAIR_COLORS.size)) {
        6 -> if (careerRuns >= 5) null else "UNLOCK: 5 RUNS"
        7 -> if (careerBosses >= 2) null else "UNLOCK: 2 BOSSES"
        else -> null
    }

    fun tunicColorUnlockHint(index: Int): String? = when (index.mod(CustomHeroConfig.TUNIC_COLORS.size)) {
        6 -> if (careerCoins >= 100) null else "UNLOCK: 100 COINS"
        7 -> if (careerStomps >= 15) null else "UNLOCK: 15 STOMPS"
        else -> null
    }

    fun buyOrEquipTrail(trail: TrailId, engine: GameEngine): String {
        if (ownedTrails.contains(trail)) {
            equippedTrail = trail
            engine.trailId = trail
            save()
            return "EQUIPPED ${trail.label} TRAIL!"
        }
        if (engine.totalCoins < trail.price) return "NEED ${trail.price} COINS!"
        engine.totalCoins -= trail.price
        ownedTrails.add(trail)
        equippedTrail = trail
        engine.trailId = trail
        checkShopTrophies()
        save()
        return "UNLOCKED ${trail.label} TRAIL!"
    }

    fun buyUpgrade(id: UpgradeId, engine: GameEngine): String {
        val cur = upgradeLevel(id)
        if (cur >= id.maxLevel) return "${id.label} MAXED!"
        val price = upgradePrice(id)
        if (engine.totalCoins < price) return "NEED $price COINS!"
        engine.totalCoins -= price
        upgradeLevels[id] = cur + 1
        save()
        return "${id.label} LV ${cur + 1}!"
    }

    // Daily Missions + 7-Day Streak
    var streakDays: Int = 1
    var lastPlayDate: String = ""
    var dailyDate: String = ""
    val dailyMissions = mutableListOf<DailyMissionItem>()

    // Trophy Room + Career Stats
    val unlockedTrophies = mutableSetOf<String>()
    val claimedTrophies = mutableSetOf<String>()
    var careerRuns: Int = 0
    var careerDistance: Int = 0
    var careerCoins: Int = 0
    var careerStomps: Int = 0
    var careerBosses: Int = 0
    var careerDashes: Int = 0
    var careerSlamKos: Int = 0
    var careerGrindMeters: Int = 0
    var careerWindGusts: Int = 0
    var careerKrakens: Int = 0
    var careerAutomatons: Int = 0
    var careerOmegas: Int = 0
    var careerGhostWins: Int = 0

    // v6.0 World Odyssey, Jukebox & Offline Ghost Storage
    val odysseyStars: IntArray = IntArray(OdysseyCampaign.STAGE_COUNT)
    var odysseyPlusUnlocked: Boolean = false
    var selectedMusicTrack: MusicTrack = MusicTrack.AUTO
    val pbGhosts: MutableMap<String, String> = mutableMapOf()

    // Transient game-over banner
    val newlyUnlockedTrophies = mutableListOf<AchievementDef>()

    init {
        load()
        if (!readOnly) {
            ensureDailyState()
        }
    }

    fun isOdysseyStageUnlocked(stage: Int): Boolean {
        if (stage == 1) return true
        if (stage !in 2..OdysseyCampaign.STAGE_COUNT) return false
        return odysseyStars[stage - 2] >= 1
    }

    fun totalOdysseyStars(): Int {
        var total = 0
        for (i in odysseyStars.indices) {
            total += odysseyStars[i].coerceIn(0, 3)
        }
        return total
    }

    fun recordOdysseyResult(stage: Int, stars: Int, omegaCleared: Boolean = false) {
        if (stage !in 1..OdysseyCampaign.STAGE_COUNT) return
        val idx = stage - 1
        val clamped = stars.coerceIn(0, 3)
        if (clamped > odysseyStars[idx]) {
            odysseyStars[idx] = clamped
        }
        if (omegaCleared || (stage == OdysseyCampaign.STAGE_COUNT && clamped >= 1)) {
            odysseyPlusUnlocked = true
        }
        if (omegaCleared || odysseyPlusUnlocked) {
            unlockedTrophies.add("omega_vanquisher")
        }
        if (totalOdysseyStars() >= 18) {
            unlockedTrophies.add("odyssey_master")
        }
        save()
    }

    fun setMusicTrack(track: MusicTrack) {
        selectedMusicTrack = track
        save()
    }

    fun getGhost(key: String): GhostData? {
        val code = pbGhosts[key] ?: return null
        return GhostReplayCodec.decode(code)
    }

    fun saveGhostIfBetter(key: String, ghost: GhostData): Boolean {
        if (!GhostReplayCodec.isValidGhostKey(key)) return false
        val existing = getGhost(key)
        if (existing != null && existing.finalDistance >= ghost.finalDistance) {
            return false
        }
        pbGhosts[key] = GhostReplayCodec.encode(ghost)
        pruneGhostMapInPlace(pbGhosts)
        save()
        return true
    }

    fun maxGadgetSlots(): Int = if (thirdSlotUnlocked) 3 else 2

    fun hasGadget(g: GadgetId): Boolean = equippedGadgets.contains(g)

    fun petPrice(pet: PetId): Int = when (pet) {
        PetId.NONE -> 0
        PetId.FOX -> 0
        PetId.OWL -> 380
        PetId.REINDEER -> 420
        PetId.DRAGON -> 550
        PetId.CYBER_CAT -> 380
        PetId.PHOENIX -> 480
    }

    fun hasUnclaimedTrophy(): Boolean = unlockedTrophies.any { !claimedTrophies.contains(it) }

    fun hasUnclaimedDaily(): Boolean = dailyMissions.any { it.completed && !it.claimed }

    fun completedDailyCount(): Int = dailyMissions.count { it.completed }

    fun todayKey(): String = todayProvider().toString()

    private fun yesterdayKey(): String = todayProvider().minusDays(1).toString()

    fun ensureDailyState() {
        val today = todayKey()
        var dirty = false
        if (lastPlayDate != today) {
            streakDays = if (lastPlayDate == yesterdayKey()) {
                (streakDays + 1).coerceAtMost(7)
            } else {
                1
            }
            lastPlayDate = today
            dirty = true
        }
        if (dailyDate != today || dailyMissions.isEmpty()) {
            dailyDate = today
            dailyMissions.clear()
            val seed = today.hashCode().mod(DAILY_MISSION_POOL.size)
            for (i in 0 until 3) {
                val item = DAILY_MISSION_POOL[(seed + i * 2).mod(DAILY_MISSION_POOL.size)]
                dailyMissions.add(item.copy())
            }
            dirty = true
        }
        if (dirty) {
            save()
        }
    }

    fun consumeRunBoosters(isHardcore: Boolean = false): Triple<Boolean, Boolean, Boolean> {
        val headStart = (boosters[BoosterId.HEAD_START] ?: 0) > 0
        val extraHeart = !isHardcore && (boosters[BoosterId.EXTRA_HEART] ?: 0) > 0
        val doubleCoins = (boosters[BoosterId.DOUBLE_COINS] ?: 0) > 0
        if (headStart) boosters[BoosterId.HEAD_START] = (boosters[BoosterId.HEAD_START] ?: 1) - 1
        if (extraHeart) boosters[BoosterId.EXTRA_HEART] = (boosters[BoosterId.EXTRA_HEART] ?: 1) - 1
        if (doubleCoins) boosters[BoosterId.DOUBLE_COINS] = (boosters[BoosterId.DOUBLE_COINS] ?: 1) - 1
        if (headStart || extraHeart || doubleCoins) save()
        return Triple(headStart, extraHeart, doubleCoins)
    }

    fun buildRunLoadout(mode: GameMode): RunLoadout {
        ensureDailyState()
        val isHardcore = mode == GameMode.HARDCORE
        val (headStart, extraHeart, doubleCoins) = consumeRunBoosters(isHardcore = isHardcore)
        val streak = streakDays
        val magnetBonus = upgradeLevel(UpgradeId.MAGNET_DURATION) * MAGNET_UPGRADE_STEP_SEC
        return RunLoadout(
            maxJumps = if (hasGadget(GadgetId.TRIPLE_JUMP)) 3 else 2,
            extraHearts = if (extraHeart && !isHardcore) 1 else 0,
            startShield = hasGadget(GadgetId.SHIELD_START) || streak >= 3,
            secondWindReady = hasGadget(GadgetId.SECOND_WIND),
            gadgetMagnetActive = hasGadget(GadgetId.COIN_MAGNET),
            gadgetScoreBoostActive = hasGadget(GadgetId.SCORE_BOOST),
            doubleCoins = doubleCoins,
            startTurboSec = if (headStart) GameEngine.TURBO_DASH_DURATION else 0f,
            startMagnetSec = if (streak >= 5) STREAK_MAGNET_BASE_SEC + magnetBonus else 0f,
            startingScore = if (streak >= 2) STREAK_SCORE_BONUS else 0f,
            magnetBonusSec = magnetBonus,
            coinValueMult = 1f + upgradeLevel(UpgradeId.COIN_VALUE) * COIN_UPGRADE_STEP_MULT,
            invulnBonusSec = upgradeLevel(UpgradeId.SHIELD_INVULN) * INVULN_UPGRADE_STEP_SEC,
            hat = equippedHat,
            cape = equippedCape,
            trailId = equippedTrail,
            customHero = customHero,
        )
    }

    fun recordRunCompleted(snap: RunSnapshot) {
        ensureDailyState()
        careerRuns++
        careerDistance += snap.distance
        careerCoins += snap.coins
        careerStomps += snap.stomps
        careerBosses += snap.bossesDefeated
        careerDashes += snap.dashes
        careerSlamKos += snap.slamKos
        careerGrindMeters += snap.grindMeters.coerceAtLeast(0)
        careerWindGusts += snap.windGustsSurvived.coerceAtLeast(0)
        careerKrakens += snap.krakensDefeated.coerceAtLeast(0)
        careerAutomatons += snap.automatonsDefeated.coerceAtLeast(0)
        careerOmegas += snap.omegasDefeated.coerceAtLeast(0)
        if (snap.omegaDefeated && snap.omegasDefeated == 0) {
            careerOmegas++
        }
        if (snap.ghostBeaten) {
            careerGhostWins++
        }

        if (snap.odysseyCleared && snap.odysseyStage in 1..OdysseyCampaign.STAGE_COUNT) {
            val idx = snap.odysseyStage - 1
            val clamped = snap.odysseyStarsEarned.coerceIn(0, 3)
            if (clamped > odysseyStars[idx]) {
                odysseyStars[idx] = clamped
            }
            if (snap.omegaDefeated || (snap.odysseyStage == OdysseyCampaign.STAGE_COUNT && clamped >= 1)) {
                odysseyPlusUnlocked = true
            }
        } else if (snap.omegaDefeated) {
            odysseyPlusUnlocked = true
        }

        // Top-5 Leaderboard (skip 0-score runs)
        if (snap.score > 0) {
            topScores.add(
                LeaderboardEntry(
                    score = snap.score,
                    hero = snap.hero.displayName,
                    mode = snap.mode.shortLabel,
                    date = todayKey().substring(5),
                ),
            )
            topScores.sortByDescending { it.score }
            while (topScores.size > 5) topScores.removeAt(topScores.lastIndex)
        }

        // Daily Mission Progress
        for (m in dailyMissions) {
            if (m.completed) continue
            when (m.id) {
                "score" -> m.progress = maxOf(m.progress, snap.score).coerceAtMost(m.target)
                "coins" -> m.progress = (m.progress + snap.coins).coerceAtMost(m.target)
                "stomps" -> m.progress = (m.progress + snap.stomps).coerceAtMost(m.target)
                "dist" -> m.progress = (m.progress + snap.distance).coerceAtMost(m.target)
                "boss" -> m.progress = (m.progress + snap.bossesDefeated).coerceAtMost(m.target)
            }
        }

        // Evaluate all 24 Trophies
        newlyUnlockedTrophies.clear()
        val wardrobeOwnedCount = (ownedHats.size - 1) + (ownedCapes.size - 1) + (ownedTrails.size - 1)
        val checks = mapOf(
            "first_run" to (careerRuns >= 1),
            "score_2500" to (snap.score >= 2500),
            "score_10000" to (snap.score >= 10000),
            "coins_100" to (careerCoins >= 100),
            "stomps_15" to (careerStomps >= 15),
            "first_boss" to (careerBosses >= 1),
            "boss_5" to (careerBosses >= 5),
            "hardcore_2k" to (snap.mode == GameMode.HARDCORE && snap.score >= 2000),
            "boss_rush_ko" to (snap.mode == GameMode.BOSS_RUSH && snap.bossesDefeated >= 2),
            "gadget_fan" to (ownedGadgets.size >= 2),
            "wardrobe_fan" to (wardrobeOwnedCount >= 2),
            "pet_lover" to ownedPets.any { it != PetId.NONE },
            "holiday_hero" to (snap.krampusDefeated || (snap.themeMode == ThemeMode.CHRISTMAS && snap.score >= 1500)),
            "relic_hunter" to (snap.activeRelics.size >= 3),
            "air_dasher" to (careerDashes >= 10),
            "slam_master" to (careerSlamKos >= 3),
            "atlantis_diver" to (snap.atlantisReached || snap.level >= 6 || snap.zoneIndex >= 7 || snap.odysseyStage >= 6),
            "rail_grinder" to (careerGrindMeters >= 150),
            "wind_walker" to (careerWindGusts >= 5),
            "kraken_slayer" to (careerKrakens >= 1),
            "chrono_breaker" to (careerAutomatons >= 1),
            "omega_vanquisher" to (careerOmegas >= 1 || snap.omegaDefeated || odysseyPlusUnlocked),
            "odyssey_master" to (totalOdysseyStars() >= 18),
            "ghost_racer" to (careerGhostWins >= 1 || snap.ghostBeaten),
        )
        for (def in ALL_ACHIEVEMENTS) {
            if (checks[def.id] == true && !unlockedTrophies.contains(def.id)) {
                unlockedTrophies.add(def.id)
                newlyUnlockedTrophies.add(def)
            }
        }
        save()
    }

    fun claimDaily(index: Int): Int {
        val m = dailyMissions.getOrNull(index) ?: return 0
        if (!m.completed || m.claimed) return 0
        m.claimed = true
        save()
        return m.rewardCoins
    }

    fun claimTrophy(id: String): Int {
        val def = ALL_ACHIEVEMENTS.firstOrNull { it.id == id } ?: return 0
        if (!unlockedTrophies.contains(id) || claimedTrophies.contains(id)) return 0
        claimedTrophies.add(id)
        save()
        return def.rewardCoins
    }

    fun toggleOrBuyGadget(g: GadgetId, coinBank: Int): Pair<Int, String> {
        if (ownedGadgets.contains(g)) {
            if (equippedGadgets.contains(g)) {
                equippedGadgets.remove(g)
                save()
                return coinBank to "UNEQUIPPED ${g.label}"
            }
            val replaced = if (equippedGadgets.size >= maxGadgetSlots()) {
                equippedGadgets.removeAt(0)
            } else {
                null
            }
            equippedGadgets.add(g)
            save()
            val msg = if (replaced != null) "SWAPPED ${replaced.label} -> ${g.label}" else "EQUIPPED ${g.label}"
            return coinBank to msg
        }
        if (coinBank < g.price) return coinBank to "NEED ${g.price}C!"
        ownedGadgets.add(g)
        if (equippedGadgets.size < maxGadgetSlots()) equippedGadgets.add(g)
        checkShopTrophies()
        save()
        return (coinBank - g.price) to "BOUGHT ${g.label}!"
    }

    fun unlockThirdSlot(coinBank: Int): Pair<Int, String> {
        if (thirdSlotUnlocked) return coinBank to "SLOT #3 ALREADY OPEN"
        if (coinBank < 400) return coinBank to "NEED 400C FOR SLOT #3!"
        thirdSlotUnlocked = true
        save()
        return (coinBank - 400) to "SLOT #3 UNLOCKED!"
    }

    fun buyBooster(b: BoosterId, coinBank: Int): Pair<Int, String> {
        if (coinBank < b.price) return coinBank to "NEED ${b.price}C!"
        boosters[b] = (boosters[b] ?: 0) + 1
        save()
        return (coinBank - b.price) to "+1 ${b.label}!"
    }

    fun buyOrEquipHat(hat: HatId, coinBank: Int): Pair<Int, String> {
        if (ownedHats.contains(hat)) {
            equippedHat = hat
            save()
            return coinBank to "HAT: ${hat.label}"
        }
        if (coinBank < hat.price) return coinBank to "NEED ${hat.price}C!"
        ownedHats.add(hat)
        equippedHat = hat
        checkShopTrophies()
        save()
        return (coinBank - hat.price) to "BOUGHT ${hat.label}!"
    }

    fun buyOrEquipCape(cape: CapeId, coinBank: Int): Pair<Int, String> {
        if (ownedCapes.contains(cape)) {
            equippedCape = cape
            save()
            return coinBank to "CAPE: ${cape.label}"
        }
        if (coinBank < cape.price) return coinBank to "NEED ${cape.price}C!"
        ownedCapes.add(cape)
        equippedCape = cape
        checkShopTrophies()
        save()
        return (coinBank - cape.price) to "BOUGHT ${cape.label}!"
    }

    fun buyOrEquipPet(pet: PetId, coinBank: Int): Triple<Int, Boolean, String> {
        if (ownedPets.contains(pet)) {
            return Triple(coinBank, true, "PET: ${pet.displayName}")
        }
        val price = petPrice(pet)
        if (coinBank < price) return Triple(coinBank, false, "NEED ${price}C!")
        ownedPets.add(pet)
        checkShopTrophies()
        save()
        return Triple(coinBank - price, true, "ADOPTED ${pet.displayName}!")
    }

    private fun checkShopTrophies() {
        if (ownedGadgets.size >= 2) unlockedTrophies.add("gadget_fan")
        if ((ownedHats.size - 1) + (ownedCapes.size - 1) + (ownedTrails.size - 1) >= 2) unlockedTrophies.add("wardrobe_fan")
        if (ownedPets.any { it != PetId.NONE }) unlockedTrophies.add("pet_lover")
    }

    fun toJson(): JSONObject = JSONObject().apply {
        put("schemaVersion", SCHEMA_VERSION)
        put("ownedHeroes", JSONArray().apply { for (h in ownedHeroes) put(h.name) })
        put("ownedHats", JSONArray().apply { for (h in ownedHats) put(h.name) })
        put("ownedCapes", JSONArray().apply { for (c in ownedCapes) put(c.name) })
        put("ownedPets", JSONArray().apply { for (p in ownedPets) put(p.name) })
        put("ownedTrails", JSONArray().apply { for (t in ownedTrails) put(t.name) })
        put("ownedGadgets", JSONArray().apply { for (g in ownedGadgets) put(g.name) })
        put("equippedGadgets", JSONArray().apply { for (g in equippedGadgets) put(g.name) })
        put("thirdSlotUnlocked", thirdSlotUnlocked)
        put("equippedHat", equippedHat.name)
        put("equippedCape", equippedCape.name)
        put("equippedTrail", equippedTrail.name)
        put("uMag", upgradeLevel(UpgradeId.MAGNET_DURATION))
        put("uCoin", upgradeLevel(UpgradeId.COIN_VALUE))
        put("uInvuln", upgradeLevel(UpgradeId.SHIELD_INVULN))
        put("bHead", boosters[BoosterId.HEAD_START] ?: 0)
        put("bHeart", boosters[BoosterId.EXTRA_HEART] ?: 0)
        put("bCoins", boosters[BoosterId.DOUBLE_COINS] ?: 0)
        put("cHair", customHero.hairIndex)
        put("cTunic", customHero.tunicIndex)
        put("cScarf", customHero.scarfIndex)
        put("cBoots", customHero.bootsIndex)
        put("cFemale", customHero.isFemale)
        put("cSkin", customHero.skinIndex)
        put("cPerkHero", customHero.perkHeroId.name)
        put("cEmote", customHero.emote.name)
        put("streakDays", streakDays)
        put("lastPlayDate", lastPlayDate)
        put("dailyDate", dailyDate)
        put(
            "dailyMissions",
            JSONArray().apply {
                for (m in dailyMissions) {
                    put(
                        JSONObject().apply {
                            put("id", m.id)
                            put("title", m.title)
                            put("target", m.target)
                            put("progress", m.progress)
                            put("reward", m.rewardCoins)
                            put("claimed", m.claimed)
                        },
                    )
                }
            },
        )
        put("unlockedTrophies", JSONArray().apply { for (t in unlockedTrophies) put(t) })
        put("claimedTrophies", JSONArray().apply { for (t in claimedTrophies) put(t) })
        put("careerRuns", careerRuns)
        put("careerDistance", careerDistance)
        put("careerCoins", careerCoins)
        put("careerStomps", careerStomps)
        put("careerBosses", careerBosses)
        put("careerDashes", careerDashes)
        put("careerSlamKos", careerSlamKos)
        put("careerGrindMeters", careerGrindMeters)
        put("careerWindGusts", careerWindGusts)
        put("careerKrakens", careerKrakens)
        put("careerAutomatons", careerAutomatons)
        put("careerOmegas", careerOmegas)
        put("careerGhostWins", careerGhostWins)
        put("odysseyStars", JSONArray().apply { for (s in odysseyStars) put(s.coerceIn(0, 3)) })
        put("odysseyPlusUnlocked", odysseyPlusUnlocked)
        put("selectedMusicTrack", selectedMusicTrack.name)
        put(
            "pbGhosts",
            JSONObject().apply {
                for ((k, v) in pbGhosts) {
                    put(k, v)
                }
            },
        )
        put(
            "topScores",
            JSONArray().apply {
                for (e in topScores) {
                    put(
                        JSONObject().apply {
                            put("score", e.score)
                            put("hero", e.hero)
                            put("mode", e.mode)
                            put("date", e.date)
                        },
                    )
                }
            },
        )
    }

    fun save() {
        store.putString(META_JSON_KEY, toJson().toString())
    }

    private data class ParsedMetaState(
        val ownedHeroes: Set<HeroId>,
        val ownedHats: Set<HatId>,
        val ownedCapes: Set<CapeId>,
        val ownedPets: Set<PetId>,
        val ownedTrails: Set<TrailId>,
        val ownedGadgets: Set<GadgetId>,
        val equippedGadgets: List<GadgetId>,
        val thirdSlotUnlocked: Boolean,
        val equippedHat: HatId,
        val equippedCape: CapeId,
        val equippedTrail: TrailId,
        val upgradeLevels: Map<UpgradeId, Int>,
        val boosters: Map<BoosterId, Int>,
        val customHero: CustomHeroConfig,
        val streakDays: Int,
        val lastPlayDate: String,
        val dailyDate: String,
        val dailyMissions: List<DailyMissionItem>,
        val unlockedTrophies: Set<String>,
        val claimedTrophies: Set<String>,
        val careerRuns: Int,
        val careerDistance: Int,
        val careerCoins: Int,
        val careerStomps: Int,
        val careerBosses: Int,
        val careerDashes: Int,
        val careerSlamKos: Int,
        val careerGrindMeters: Int,
        val careerWindGusts: Int,
        val careerKrakens: Int,
        val careerAutomatons: Int,
        val careerOmegas: Int,
        val careerGhostWins: Int,
        val odysseyStars: List<Int>,
        val odysseyPlusUnlocked: Boolean,
        val selectedMusicTrack: MusicTrack,
        val pbGhosts: Map<String, String>,
        val topScores: List<LeaderboardEntry>,
    )

    private fun parseMetaJson(raw: String): ParsedMetaState {
        val j = JSONObject(raw)

        val parsedHeroes = DEFAULT_OWNED_HEROES.toMutableSet()
        j.optJSONArray("ownedHeroes")?.let { arr ->
            for (i in 0 until arr.length()) {
                val name = arr.opt(i) as? String ?: continue
                runCatching { parsedHeroes.add(HeroId.valueOf(name)) }
            }
        }

        val parsedHats = mutableSetOf(HatId.NONE)
        j.optJSONArray("ownedHats")?.let { arr ->
            for (i in 0 until arr.length()) {
                val name = arr.opt(i) as? String ?: continue
                runCatching { parsedHats.add(HatId.valueOf(name)) }
            }
        }

        val parsedCapes = mutableSetOf(CapeId.NONE)
        j.optJSONArray("ownedCapes")?.let { arr ->
            for (i in 0 until arr.length()) {
                val name = arr.opt(i) as? String ?: continue
                runCatching { parsedCapes.add(CapeId.valueOf(name)) }
            }
        }

        val parsedPets = mutableSetOf(PetId.NONE)
        j.optJSONArray("ownedPets")?.let { arr ->
            for (i in 0 until arr.length()) {
                val name = arr.opt(i) as? String ?: continue
                runCatching { parsedPets.add(PetId.valueOf(name)) }
            }
        }

        val parsedTrails = mutableSetOf(TrailId.CLASSIC)
        j.optJSONArray("ownedTrails")?.let { arr ->
            for (i in 0 until arr.length()) {
                val name = arr.opt(i) as? String ?: continue
                runCatching { parsedTrails.add(TrailId.valueOf(name)) }
            }
        }

        val parsedOwnedGadgets = mutableSetOf<GadgetId>()
        j.optJSONArray("ownedGadgets")?.let { arr ->
            for (i in 0 until arr.length()) {
                val name = arr.opt(i) as? String ?: continue
                runCatching { parsedOwnedGadgets.add(GadgetId.valueOf(name)) }
            }
        }

        val parsedThirdSlot = j.optBoolean("thirdSlotUnlocked", false)
        val maxSlots = if (parsedThirdSlot) 3 else 2
        val parsedEquippedGadgets = mutableListOf<GadgetId>()
        j.optJSONArray("equippedGadgets")?.let { arr ->
            for (i in 0 until arr.length()) {
                val name = arr.opt(i) as? String ?: continue
                val g = runCatching { GadgetId.valueOf(name) }.getOrNull() ?: continue
                if (parsedOwnedGadgets.contains(g) && !parsedEquippedGadgets.contains(g) && parsedEquippedGadgets.size < maxSlots) {
                    parsedEquippedGadgets.add(g)
                }
            }
        }

        val loadedHat = (j.opt("equippedHat") as? String)?.let { runCatching { HatId.valueOf(it) }.getOrNull() } ?: HatId.NONE
        val parsedEquippedHat = if (parsedHats.contains(loadedHat)) loadedHat else HatId.NONE

        val loadedCape = (j.opt("equippedCape") as? String)?.let { runCatching { CapeId.valueOf(it) }.getOrNull() } ?: CapeId.NONE
        val parsedEquippedCape = if (parsedCapes.contains(loadedCape)) loadedCape else CapeId.NONE

        val loadedTrail = (j.opt("equippedTrail") as? String)?.let { runCatching { TrailId.valueOf(it) }.getOrNull() } ?: TrailId.CLASSIC
        val parsedEquippedTrail = if (parsedTrails.contains(loadedTrail)) loadedTrail else TrailId.CLASSIC

        val parsedUpgrades = mapOf(
            UpgradeId.MAGNET_DURATION to j.optInt("uMag", 0).coerceIn(0, UpgradeId.MAGNET_DURATION.maxLevel),
            UpgradeId.COIN_VALUE to j.optInt("uCoin", 0).coerceIn(0, UpgradeId.COIN_VALUE.maxLevel),
            UpgradeId.SHIELD_INVULN to j.optInt("uInvuln", 0).coerceIn(0, UpgradeId.SHIELD_INVULN.maxLevel),
        )
        val parsedBoosters = mapOf(
            BoosterId.HEAD_START to j.optInt("bHead", 0).coerceAtLeast(0),
            BoosterId.EXTRA_HEART to j.optInt("bHeart", 0).coerceAtLeast(0),
            BoosterId.DOUBLE_COINS to j.optInt("bCoins", 0).coerceAtLeast(0),
        )
        val loadedPerkHero = (j.opt("cPerkHero") as? String)?.let {
            runCatching { HeroId.valueOf(it) }.getOrNull()
        }?.takeIf { it != HeroId.CUSTOM } ?: HeroId.STRIDE
        val loadedEmote = (j.opt("cEmote") as? String)?.let {
            runCatching { EmoteId.valueOf(it) }.getOrNull()
        } ?: EmoteId.SALUTE
        val parsedCustomHero = CustomHeroConfig(
            hairIndex = j.optInt("cHair", 0).coerceIn(0, CustomHeroConfig.HAIR_COLORS.lastIndex),
            tunicIndex = j.optInt("cTunic", 0).coerceIn(0, CustomHeroConfig.TUNIC_COLORS.lastIndex),
            scarfIndex = j.optInt("cScarf", 0).coerceIn(0, CustomHeroConfig.SCARF_COLORS.lastIndex),
            bootsIndex = j.optInt("cBoots", 0).coerceIn(0, CustomHeroConfig.BOOTS_COLORS.lastIndex),
            isFemale = j.optBoolean("cFemale", false),
            skinIndex = j.optInt("cSkin", 0).coerceIn(0, CustomHeroConfig.SKIN_COLORS.lastIndex),
            perkHeroId = loadedPerkHero,
            emote = loadedEmote,
        )
        val parsedStreakDays = j.optInt("streakDays", 1).coerceIn(1, 7)
        val parsedLastPlayDate = (j.opt("lastPlayDate") as? String) ?: ""
        val parsedDailyDate = (j.opt("dailyDate") as? String) ?: ""

        val parsedMissions = mutableListOf<DailyMissionItem>()
        j.optJSONArray("dailyMissions")?.let { arr ->
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val id = (o.opt("id") as? String)?.takeIf { it.isNotEmpty() } ?: continue
                val title = (o.opt("title") as? String)?.takeIf { it.isNotEmpty() } ?: continue
                val target = o.optInt("target", -1)
                val progress = o.optInt("progress", -1)
                val reward = o.optInt("reward", -1)
                if (target < 1 || progress < 0 || reward < 0) continue
                parsedMissions.add(
                    DailyMissionItem(
                        id = id,
                        title = title,
                        target = target,
                        progress = progress.coerceAtMost(target),
                        rewardCoins = reward,
                        claimed = o.optBoolean("claimed", false),
                    ),
                )
            }
        }

        val parsedUnlocked = mutableSetOf<String>()
        j.optJSONArray("unlockedTrophies")?.let { arr ->
            for (i in 0 until arr.length()) {
                val id = (arr.opt(i) as? String)?.takeIf { it.isNotEmpty() } ?: continue
                parsedUnlocked.add(id)
            }
        }
        val parsedClaimed = mutableSetOf<String>()
        j.optJSONArray("claimedTrophies")?.let { arr ->
            for (i in 0 until arr.length()) {
                val id = (arr.opt(i) as? String)?.takeIf { it.isNotEmpty() } ?: continue
                if (parsedUnlocked.contains(id)) parsedClaimed.add(id)
            }
        }

        val parsedCareerRuns = j.optInt("careerRuns", 0).coerceAtLeast(0)
        val parsedCareerDistance = j.optInt("careerDistance", 0).coerceAtLeast(0)
        val parsedCareerCoins = j.optInt("careerCoins", 0).coerceAtLeast(0)
        val parsedCareerStomps = j.optInt("careerStomps", 0).coerceAtLeast(0)
        val parsedCareerBosses = j.optInt("careerBosses", 0).coerceAtLeast(0)
        val parsedCareerDashes = j.optInt("careerDashes", 0).coerceAtLeast(0)
        val parsedCareerSlamKos = j.optInt("careerSlamKos", 0).coerceAtLeast(0)
        val parsedCareerGrindMeters = j.optInt("careerGrindMeters", 0).coerceAtLeast(0)
        val parsedCareerWindGusts = j.optInt("careerWindGusts", 0).coerceAtLeast(0)
        val parsedCareerKrakens = j.optInt("careerKrakens", 0).coerceAtLeast(0)
        val parsedCareerAutomatons = j.optInt("careerAutomatons", 0).coerceAtLeast(0)
        val parsedCareerOmegas = j.optInt("careerOmegas", 0).coerceAtLeast(0)
        val parsedCareerGhostWins = j.optInt("careerGhostWins", 0).coerceAtLeast(0)

        val parsedOdysseyStars = MutableList(OdysseyCampaign.STAGE_COUNT) { 0 }
        j.optJSONArray("odysseyStars")?.let { arr ->
            val count = minOf(arr.length(), OdysseyCampaign.STAGE_COUNT)
            for (i in 0 until count) {
                parsedOdysseyStars[i] = arr.optInt(i, 0).coerceIn(0, 3)
            }
        }
        val parsedOdysseyPlus = j.optBoolean("odysseyPlusUnlocked", false) ||
            parsedOdysseyStars[OdysseyCampaign.STAGE_COUNT - 1] >= 1
        val parsedMusicTrack = (j.opt("selectedMusicTrack") as? String)?.let {
            runCatching { MusicTrack.valueOf(it) }.getOrNull()
        } ?: MusicTrack.AUTO
        val parsedGhosts = mutableMapOf<String, String>()
        j.optJSONObject("pbGhosts")?.let { gObj ->
            val keysIter = gObj.keys()
            while (keysIter.hasNext()) {
                val k = keysIter.next()
                val v = gObj.opt(k) as? String ?: continue
                if (GhostReplayCodec.isValidGhostKey(k) && v.startsWith(GhostReplayCodec.PREFIX)) {
                    parsedGhosts[k] = v
                }
            }
        }
        pruneGhostMapInPlace(parsedGhosts)

        val parsedTopScores = mutableListOf<LeaderboardEntry>()
        j.optJSONArray("topScores")?.let { arr ->
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val score = o.optInt("score", -1)
                val hero = (o.opt("hero") as? String)?.takeIf { it.isNotEmpty() } ?: continue
                val mode = (o.opt("mode") as? String)?.takeIf { it.isNotEmpty() } ?: continue
                val date = (o.opt("date") as? String) ?: ""
                if (score <= 0) continue
                parsedTopScores.add(
                    LeaderboardEntry(
                        score = score,
                        hero = hero,
                        mode = mode,
                        date = date,
                    ),
                )
            }
        }
        parsedTopScores.sortByDescending { it.score }
        while (parsedTopScores.size > 5) parsedTopScores.removeAt(parsedTopScores.lastIndex)

        return ParsedMetaState(
            ownedHeroes = parsedHeroes,
            ownedHats = parsedHats,
            ownedCapes = parsedCapes,
            ownedPets = parsedPets,
            ownedTrails = parsedTrails,
            ownedGadgets = parsedOwnedGadgets,
            equippedGadgets = parsedEquippedGadgets,
            thirdSlotUnlocked = parsedThirdSlot,
            equippedHat = parsedEquippedHat,
            equippedCape = parsedEquippedCape,
            equippedTrail = parsedEquippedTrail,
            upgradeLevels = parsedUpgrades,
            boosters = parsedBoosters,
            customHero = parsedCustomHero,
            streakDays = parsedStreakDays,
            lastPlayDate = parsedLastPlayDate,
            dailyDate = parsedDailyDate,
            dailyMissions = parsedMissions,
            unlockedTrophies = parsedUnlocked,
            claimedTrophies = parsedClaimed,
            careerRuns = parsedCareerRuns,
            careerDistance = parsedCareerDistance,
            careerCoins = parsedCareerCoins,
            careerStomps = parsedCareerStomps,
            careerBosses = parsedCareerBosses,
            careerDashes = parsedCareerDashes,
            careerSlamKos = parsedCareerSlamKos,
            careerGrindMeters = parsedCareerGrindMeters,
            careerWindGusts = parsedCareerWindGusts,
            careerKrakens = parsedCareerKrakens,
            careerAutomatons = parsedCareerAutomatons,
            careerOmegas = parsedCareerOmegas,
            careerGhostWins = parsedCareerGhostWins,
            odysseyStars = parsedOdysseyStars,
            odysseyPlusUnlocked = parsedOdysseyPlus,
            selectedMusicTrack = parsedMusicTrack,
            pbGhosts = parsedGhosts,
            topScores = parsedTopScores,
        )
    }

    private fun applyParsedState(state: ParsedMetaState) {
        ownedHeroes.clear()
        ownedHeroes.addAll(state.ownedHeroes)
        ownedHats.clear()
        ownedHats.addAll(state.ownedHats)
        ownedCapes.clear()
        ownedCapes.addAll(state.ownedCapes)
        ownedPets.clear()
        ownedPets.addAll(state.ownedPets)
        ownedTrails.clear()
        ownedTrails.addAll(state.ownedTrails)
        ownedGadgets.clear()
        ownedGadgets.addAll(state.ownedGadgets)
        equippedGadgets.clear()
        equippedGadgets.addAll(state.equippedGadgets)
        thirdSlotUnlocked = state.thirdSlotUnlocked
        equippedHat = state.equippedHat
        equippedCape = state.equippedCape
        equippedTrail = state.equippedTrail
        upgradeLevels.clear()
        upgradeLevels.putAll(state.upgradeLevels)
        boosters.clear()
        boosters.putAll(state.boosters)
        customHero = state.customHero
        streakDays = state.streakDays
        lastPlayDate = state.lastPlayDate
        dailyDate = state.dailyDate
        dailyMissions.clear()
        dailyMissions.addAll(state.dailyMissions)
        unlockedTrophies.clear()
        unlockedTrophies.addAll(state.unlockedTrophies)
        claimedTrophies.clear()
        claimedTrophies.addAll(state.claimedTrophies)
        careerRuns = state.careerRuns
        careerDistance = state.careerDistance
        careerCoins = state.careerCoins
        careerStomps = state.careerStomps
        careerBosses = state.careerBosses
        careerDashes = state.careerDashes
        careerSlamKos = state.careerSlamKos
        careerGrindMeters = state.careerGrindMeters
        careerWindGusts = state.careerWindGusts
        careerKrakens = state.careerKrakens
        careerAutomatons = state.careerAutomatons
        careerOmegas = state.careerOmegas
        careerGhostWins = state.careerGhostWins
        for (i in odysseyStars.indices) {
            odysseyStars[i] = state.odysseyStars.getOrElse(i) { 0 }.coerceIn(0, 3)
        }
        odysseyPlusUnlocked = state.odysseyPlusUnlocked
        selectedMusicTrack = state.selectedMusicTrack
        pbGhosts.clear()
        pbGhosts.putAll(state.pbGhosts)
        topScores.clear()
        topScores.addAll(state.topScores)
    }

    private fun pruneGhostMapInPlace(map: MutableMap<String, String>) {
        val invalidKeys = map.keys.filter { k ->
            val v = map[k]
            !GhostReplayCodec.isValidGhostKey(k) || v == null || !v.startsWith(GhostReplayCodec.PREFIX)
        }
        for (k in invalidKeys) map.remove(k)

        val dailyKeys = map.keys.filter { it.startsWith("daily_") }.sortedDescending()
        if (dailyKeys.size > MAX_DAILY_GHOSTS) {
            for (i in MAX_DAILY_GHOSTS until dailyKeys.size) {
                map.remove(dailyKeys[i])
            }
        }
    }

    private fun load() {
        val raw = store.getString(META_JSON_KEY, null) ?: return
        try {
            val state = parseMetaJson(raw)
            applyParsedState(state)
        } catch (e: Exception) {
            logWarn("Failed to load meta progression JSON; keeping defaults", e)
        }
    }

    fun exportSaveCode(engine: GameEngine): String {
        val metaStr = toJson().toString()
        store.putString(META_JSON_KEY, metaStr)
        val payload = JSONObject().apply {
            put("v", 600)
            put("best", engine.bestScore)
            put("bestDist", engine.bestDistance)
            put("modeBest", JSONObject().apply {
                for (m in GameMode.entries) {
                    put(m.name, engine.bestScoreForMode(m))
                }
            })
            put("coins", engine.totalCoins)
            put("hero", engine.hero.name)
            put("pet", engine.pet.name)
            put("mode", engine.mode.name)
            put("meta", metaStr)
        }.toString()
        val b64 = base64.encode(payload.toByteArray(Charsets.UTF_8))
        return "PS4:$b64"
    }

    fun importSaveCode(raw: String, engine: GameEngine): String {
        val trimmed = raw.trim()
        if (!trimmed.startsWith("PS4:") || trimmed.length > 65_536) return "INVALID SAVE CODE!"
        return try {
            val bytes = base64.decode(trimmed.removePrefix("PS4:"))
            val obj = JSONObject(String(bytes, Charsets.UTF_8))

            // Validate and parse everything into temporaries BEFORE mutating store, meta, or engine
            val best = obj.optInt("best", engine.bestScore).coerceAtLeast(0)
            val bestDist = obj.optInt("bestDist", engine.bestDistance).coerceAtLeast(0)
            val coins = obj.optInt("coins", engine.totalCoins).coerceAtLeast(0)

            val metaRaw = if (obj.has("meta") && !obj.isNull("meta")) {
                when (val rawVal = obj.get("meta")) {
                    is String -> rawVal
                    is JSONObject -> rawVal.toString()
                    else -> throw IllegalArgumentException("Invalid meta payload type")
                }
            } else {
                ""
            }
            val parsedMeta = if (metaRaw.isNotEmpty()) parseMetaJson(metaRaw) else null

            val parsedModeBests = mutableMapOf<GameMode, Int>()
            val modeBestObj = obj.optJSONObject("modeBest")
            if (modeBestObj != null) {
                for (m in GameMode.entries) {
                    parsedModeBests[m] = modeBestObj.optInt(m.name, 0).coerceAtLeast(0)
                }
            } else {
                for (m in GameMode.entries) {
                    parsedModeBests[m] = if (m == GameMode.ENDLESS) best else 0
                }
            }
            val reconciledBest = maxOf(best, parsedModeBests.values.maxOrNull() ?: 0)

            val parsedHero = (obj.opt("hero") as? String)?.takeIf { it.isNotEmpty() }?.let { h ->
                runCatching { HeroId.valueOf(h) }.getOrNull()
            }
            val parsedPet = (obj.opt("pet") as? String)?.takeIf { it.isNotEmpty() }?.let { p ->
                runCatching { PetId.valueOf(p) }.getOrNull()
            }
            val parsedMode = (obj.opt("mode") as? String)?.takeIf { it.isNotEmpty() }?.let { m ->
                runCatching { GameMode.valueOf(m) }.getOrNull()
            }

            // All parsing succeeded; now commit atomically
            if (parsedMeta != null) {
                applyParsedState(parsedMeta)
                ensureDailyState()
                save()
            }
            engine.bestScore = reconciledBest
            engine.bestDistance = bestDist
            for (m in GameMode.entries) {
                engine.modeBestScores[m] = parsedModeBests[m] ?: 0
            }
            engine.totalCoins = coins
            if (parsedHero != null) {
                engine.hero = if (ownedHeroes.contains(parsedHero)) parsedHero else HeroId.STRIDE
            }
            if (!ownedHeroes.contains(engine.hero)) engine.hero = HeroId.STRIDE
            if (parsedPet != null) {
                engine.pet = if (ownedPets.contains(parsedPet)) parsedPet else PetId.NONE
            }
            if (!ownedPets.contains(engine.pet)) engine.pet = PetId.NONE
            if (parsedMode != null) {
                engine.mode = parsedMode
            }
            engine.hat = equippedHat
            engine.cape = equippedCape
            engine.trailId = equippedTrail
            engine.customHero = customHero
            "SAVE RESTORED! (${coins}C)"
        } catch (e: Exception) {
            logWarn("Failed to import save code", e)
            "INVALID SAVE CODE!"
        }
    }

    private fun logWarn(msg: String, e: Exception) {
        try {
            Log.w(TAG, msg, e)
        } catch (_: RuntimeException) {
            // android.util.Log is stubbed in JVM unit tests
        }
    }

    companion object {
        private const val TAG = "MetaProgression"
        const val SCHEMA_VERSION = 6
        const val META_JSON_KEY = "meta_v4_json"
        const val MAX_DAILY_GHOSTS = 3
        const val STREAK_SCORE_BONUS = 150f
        const val STREAK_MAGNET_BASE_SEC = 8f
        const val MAGNET_UPGRADE_STEP_SEC = 3f
        const val COIN_UPGRADE_STEP_MULT = 0.20f
        const val INVULN_UPGRADE_STEP_SEC = 0.4f

        val DEFAULT_OWNED_HEROES: Set<HeroId> = setOf(
            HeroId.STRIDE,
            HeroId.LILY,
            HeroId.KNIGHT,
            HeroId.NINJA,
            HeroId.ASTRO,
            HeroId.CUSTOM,
        )

        private val DAILY_MISSION_POOL = listOf(
            DailyMissionItem("score", "SCORE 1,500+ IN A RUN", 1500, 0, 60),
            DailyMissionItem("coins", "COLLECT 25 COINS", 25, 0, 50),
            DailyMissionItem("stomps", "STOMP 4 HOPPERS", 4, 0, 65),
            DailyMissionItem("dist", "RUN 250M TOTAL", 250, 0, 55),
            DailyMissionItem("boss", "DEFEAT 1 MINI-BOSS", 1, 0, 100),
        )
    }
}

fun GameEngine.startNewRun(meta: MetaProgressionManager?) {
    startNewRun(meta?.buildRunLoadout(mode) ?: RunLoadout.DEFAULT)
}
