package com.gabigtr123.pixelstride.nativealpha

data class OdysseyStage(
    val stage: Int,
    val name: String,
    val biomeIndex: Int,
    val seed: Int,
    val boss: BossKind,
    val targetScore: Int,
    val lengthMeters: Int,
    val mechanicHint: String,
)

object OdysseyCampaign {
    const val STAGE_COUNT = 8

    val STAGES: List<OdysseyStage> = listOf(
        OdysseyStage(
            stage = 1,
            name = "HIGHLAND MEADOWS",
            biomeIndex = 0,
            seed = 60101,
            boss = BossKind.IRON_BEETLE,
            targetScore = 1500,
            lengthMeters = 400,
            mechanicHint = "JUMP & STOMP",
        ),
        OdysseyStage(
            stage = 2,
            name = "PYRAMID CANYON",
            biomeIndex = 1,
            seed = 60202,
            boss = BossKind.SAND_GOLEM,
            targetScore = 2200,
            lengthMeters = 400,
            mechanicHint = "SPRING PADS & SLAM",
        ),
        OdysseyStage(
            stage = 3,
            name = "STARLIGHT CITY",
            biomeIndex = 2,
            seed = 60303,
            boss = BossKind.NEON_DRONE,
            targetScore = 3000,
            lengthMeters = 400,
            mechanicHint = "SWOOPERS & AIR DASH",
        ),
        OdysseyStage(
            stage = 4,
            name = "CRYSTAL PEAKS",
            biomeIndex = 3,
            seed = 60404,
            boss = BossKind.CRYSTAL_WYRM,
            targetScore = 3800,
            lengthMeters = 400,
            mechanicHint = "MOVING PLATFORMS",
        ),
        OdysseyStage(
            stage = 5,
            name = "CYBER SKYWAY",
            biomeIndex = 6,
            seed = 60505,
            boss = BossKind.NEON_DRONE,
            targetScore = 4500,
            lengthMeters = 400,
            mechanicHint = "CRUMBLING & SPEED",
        ),
        OdysseyStage(
            stage = 6,
            name = "SUNKEN ATLANTIS",
            biomeIndex = 7,
            seed = 60606,
            boss = BossKind.ABYSS_KRAKEN,
            targetScore = 5200,
            lengthMeters = 420,
            mechanicHint = "BUBBLE GEYSERS",
        ),
        OdysseyStage(
            stage = 7,
            name = "CLOCKWORK SKYSHIP",
            biomeIndex = 8,
            seed = 60707,
            boss = BossKind.CHRONO_AUTOMATON,
            targetScore = 6000,
            lengthMeters = 420,
            mechanicHint = "ZIP-RAILS & GEARS",
        ),
        OdysseyStage(
            stage = 8,
            name = "ASTRAL CITADEL",
            biomeIndex = 9,
            seed = 60808,
            boss = BossKind.OMEGA_ECLIPSE,
            targetScore = 7500,
            lengthMeters = 450,
            mechanicHint = "WIND GUSTS & OMEGA",
        ),
    )

    fun getStage(stage: Int): OdysseyStage {
        val idx = (stage - 1).coerceIn(0, STAGES.lastIndex)
        return STAGES[idx]
    }

    fun computeStageStars(
        cleared: Boolean,
        score: Int,
        targetScore: Int,
        hitsTaken: Int,
        starCoins: Int,
    ): Int {
        if (!cleared) return 0
        var stars = 1
        if (score >= targetScore || hitsTaken <= 1) {
            stars += 1
        }
        if (starCoins >= 3) {
            stars += 1
        }
        return stars
    }
}

val ODYSSEY_STAGES: List<OdysseyStage> get() = OdysseyCampaign.STAGES

fun computeStageStars(
    cleared: Boolean,
    score: Int,
    targetScore: Int,
    hitsTaken: Int,
    starCoins: Int,
): Int = OdysseyCampaign.computeStageStars(cleared, score, targetScore, hitsTaken, starCoins)
