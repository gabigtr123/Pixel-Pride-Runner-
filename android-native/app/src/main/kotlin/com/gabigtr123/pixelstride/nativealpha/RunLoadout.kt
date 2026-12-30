package com.gabigtr123.pixelstride.nativealpha

/**
 * Immutable snapshot of meta-progression perks, run boosters, permanent upgrades,
 * streak bonuses, and equipped cosmetics applied when starting a run in [GameEngine].
 *
 * Cosmetic properties default to `null` so starting a run with [DEFAULT] preserves
 * any cosmetics already configured on the [GameEngine] instance.
 */
data class RunLoadout(
    val maxJumps: Int = 2,
    val extraHearts: Int = 0,
    val startShield: Boolean = false,
    val secondWindReady: Boolean = false,
    val gadgetMagnetActive: Boolean = false,
    val gadgetScoreBoostActive: Boolean = false,
    val doubleCoins: Boolean = false,
    val startTurboSec: Float = 0f,
    val startMagnetSec: Float = 0f,
    val startingScore: Float = 0f,
    val magnetBonusSec: Float = 0f,
    val coinValueMult: Float = 1f,
    val invulnBonusSec: Float = 0f,
    val hat: HatId? = null,
    val cape: CapeId? = null,
    val trailId: TrailId? = null,
    val customHero: CustomHeroConfig? = null,
    val startingRelics: List<RelicId> = emptyList(),
    val challenge: ChallengeSpec? = null,
    val ghost: GhostData? = null,
    val seedOverride: Int? = null,
) {
    companion object {
        val DEFAULT = RunLoadout()
    }
}
