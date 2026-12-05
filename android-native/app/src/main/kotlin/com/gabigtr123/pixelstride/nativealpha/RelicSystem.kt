package com.gabigtr123.pixelstride.nativealpha

import kotlin.random.Random

enum class RelicId(
    val displayName: String,
    val shortDesc: String,
    val accentColor: Int,
) {
    VAMPIRIC_BOOTS("VAMPIRIC BOOTS", "5 STOMPS -> +1 HP/SHIELD", 0xFFFF4878.toInt()),
    CHAIN_LIGHTNING("CHAIN LIGHTNING", "STOMP ZAPS NEARBY FOE", 0xFF58E8FF.toInt()),
    ZERO_G_THRUSTERS("ZERO-G THRUST", "-40% DASH CD + BLAST", 0xFF78D8FF.toInt()),
    MIDAS_MAGNET("MIDAS MAGNET", "+50PX PULL & +35% COINS", 0xFFFFD848.toInt()),
    GLASS_CANNON("GLASS CANNON", "-1 HP, +50% PTS, 2X BOSS", 0xFFFF5848.toInt()),
    CHRONO_SHIELD("CHRONO SHIELD", "SHIELD HIT -> 3S SLOW-MO", 0xFF78A8FF.toInt()),
    BOUNCY_SOLE("BOUNCY SOLE", "+14% JUMP & +30% SPRING", 0xFF78F0A8.toInt()),
    CLOSE_CALL_KING("CLOSE CALL KING", "+6PX MARGIN & 2X BONUS", 0xFF58F0FF.toInt()),
    PET_OVERCLOCK("PET OVERCLOCK", "-35% PET CD & +BUFFS", 0xFFC878FF.toInt()),
    SHOCKWAVE_SLAM("SHOCKWAVE SLAM", "2X SLAM RADIUS + ORBS", 0xFFFFA848.toInt()),
    COMBO_KEEPER("COMBO KEEPER", "+2S COMBO & KEEP HALF", 0xFFFFE05C.toInt()),
    LUCKY_CLOVER("LUCKY CLOVER", "1.8X POWER-UP & GIFTS", 0xFF58E878.toInt()),
}

object RelicSystem {
    /**
     * Deterministically rolls up to [count] unique relics not present in [owned]
     * using Fisher-Yates partial shuffle driven by [rng].
     */
    fun rollChoices(
        rng: Random,
        owned: Set<RelicId>,
        count: Int = 3,
    ): List<RelicId> {
        if (count <= 0) return emptyList()
        val pool = RelicId.entries.filterTo(mutableListOf()) { !owned.contains(it) }
        if (pool.isEmpty()) return emptyList()
        val pickCount = minOf(count, pool.size)
        for (i in 0 until pickCount) {
            val j = i + rng.nextInt(pool.size - i)
            if (i != j) {
                val tmp = pool[i]
                pool[i] = pool[j]
                pool[j] = tmp
            }
        }
        return pool.subList(0, pickCount).toList()
    }
}
