package com.gabigtr123.pixelstride.nativealpha

data class ChallengeSpec(
    val seed: Int,
    val mode: GameMode,
    val startLevel: Int,
    val hero: HeroId,
    val targetScore: Int,
)

/**
 * Cross-platform offline Challenge Code encoder/decoder (wire-identical to Web `src/game/challenge.ts`).
 *
 * Binary layout (14 bytes Big-Endian, Base64URL without '=' padding -> 19 chars -> 24 chars with "PS5C-"):
 *  - Byte 0      : version (1)
 *  - Bytes 1..4  : seed (UInt32 BE)
 *  - Byte 5      : modeCode (0=ENDLESS, 1=DAILY, 2=HARDCORE, 3=BOSS_RUSH, 4=ODYSSEY)
 *  - Byte 6      : startLevel (1..8)
 *  - Byte 7      : heroCode (0=STRIDE, 1=LILY, 2=KNIGHT, 3=NINJA, 4=ASTRO, 5=VOLT, 6=GOLEM, 7=CUSTOM)
 *  - Bytes 8..11 : targetScore (UInt32 BE, >= 0)
 *  - Bytes 12..13: checksum (UInt16 BE)
 */
object ChallengeCodec {
    const val PREFIX = "PS5C-"
    const val VERSION = 1
    private const val PAYLOAD_BYTES = 14
    private const val CHECKSUM_OFFSET = 12
    private const val ENCODED_PAYLOAD_LEN = 19

    fun encode(spec: ChallengeSpec): String {
        val bytes = ByteArray(PAYLOAD_BYTES)
        bytes[0] = VERSION.toByte()
        ShareCodeCodec.writeIntBE(bytes, 1, spec.seed)
        bytes[5] = ShareCodeCodec.modeToCode(spec.mode).toByte()
        bytes[6] = spec.startLevel.coerceIn(1, 8).toByte()
        bytes[7] = ShareCodeCodec.heroToCode(spec.hero).toByte()
        ShareCodeCodec.writeIntBE(bytes, 8, spec.targetScore.coerceAtLeast(0))
        val checksum = ShareCodeCodec.computeChecksum(bytes, CHECKSUM_OFFSET)
        ShareCodeCodec.writeShortBE(bytes, CHECKSUM_OFFSET, checksum)
        return PREFIX + ShareCodeCodec.encodeBase64UrlNoPad(bytes)
    }

    fun decode(code: String): ChallengeSpec? {
        val trimmed = code.trim()
        if (!trimmed.startsWith(PREFIX)) return null
        val payload = trimmed.substring(PREFIX.length)
        if (payload.length != ENCODED_PAYLOAD_LEN) return null
        val bytes = ShareCodeCodec.decodeBase64UrlNoPad(payload) ?: return null
        if (bytes.size != PAYLOAD_BYTES) return null

        val version = bytes[0].toInt() and 0xFF
        if (version != VERSION) return null

        val expectedChecksum = ShareCodeCodec.computeChecksum(bytes, CHECKSUM_OFFSET)
        val actualChecksum = ShareCodeCodec.readShortBE(bytes, CHECKSUM_OFFSET)
        if (actualChecksum != expectedChecksum) return null

        val seed = ShareCodeCodec.readIntBE(bytes, 1)
        val mode = ShareCodeCodec.codeToMode(bytes[5].toInt() and 0xFF) ?: return null
        val startLevel = bytes[6].toInt() and 0xFF
        if (startLevel !in 1..8) return null
        val hero = ShareCodeCodec.codeToHero(bytes[7].toInt() and 0xFF) ?: return null
        val targetScore = ShareCodeCodec.readIntBE(bytes, 8)
        if (targetScore < 0) return null

        return ChallengeSpec(
            seed = seed,
            mode = mode,
            startLevel = startLevel,
            hero = hero,
            targetScore = targetScore,
        )
    }
}
