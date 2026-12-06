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
    private const val ENCODED_PAYLOAD_LEN = 19

    private const val B64URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
    private val B64URL_DECODE = IntArray(128) { -1 }.apply {
        for (i in B64URL_ALPHABET.indices) {
            this[B64URL_ALPHABET[i].code] = i
        }
    }

    fun encode(spec: ChallengeSpec): String {
        val bytes = ByteArray(PAYLOAD_BYTES)
        bytes[0] = VERSION.toByte()
        writeIntBE(bytes, 1, spec.seed)
        bytes[5] = modeToCode(spec.mode).toByte()
        bytes[6] = spec.startLevel.coerceIn(1, 8).toByte()
        bytes[7] = heroToCode(spec.hero).toByte()
        writeIntBE(bytes, 8, spec.targetScore.coerceAtLeast(0))
        val checksum = computeChecksum(bytes)
        bytes[12] = ((checksum ushr 8) and 0xFF).toByte()
        bytes[13] = (checksum and 0xFF).toByte()
        return PREFIX + encodeBase64UrlNoPad(bytes)
    }

    fun decode(code: String): ChallengeSpec? {
        val trimmed = code.trim()
        if (!trimmed.startsWith(PREFIX)) return null
        val payload = trimmed.substring(PREFIX.length)
        if (payload.length != ENCODED_PAYLOAD_LEN) return null
        val bytes = decodeBase64UrlNoPad(payload) ?: return null
        if (bytes.size != PAYLOAD_BYTES) return null

        val version = bytes[0].toInt() and 0xFF
        if (version != VERSION) return null

        val expectedChecksum = computeChecksum(bytes)
        val actualChecksum = ((bytes[12].toInt() and 0xFF) shl 8) or (bytes[13].toInt() and 0xFF)
        if (actualChecksum != expectedChecksum) return null

        val seed = readIntBE(bytes, 1)
        val mode = codeToMode(bytes[5].toInt() and 0xFF) ?: return null
        val startLevel = bytes[6].toInt() and 0xFF
        if (startLevel !in 1..8) return null
        val hero = codeToHero(bytes[7].toInt() and 0xFF) ?: return null
        val targetScore = readIntBE(bytes, 8)
        if (targetScore < 0) return null

        return ChallengeSpec(
            seed = seed,
            mode = mode,
            startLevel = startLevel,
            hero = hero,
            targetScore = targetScore,
        )
    }

    private fun computeChecksum(bytes: ByteArray): Int {
        var h = 0xFFFF
        for (i in 0 until 12) {
            h = h xor (bytes[i].toInt() and 0xFF)
            h = ((h * 31) + 0x9E37) and 0xFFFF
        }
        return h
    }

    private fun writeIntBE(buf: ByteArray, offset: Int, value: Int) {
        buf[offset] = ((value ushr 24) and 0xFF).toByte()
        buf[offset + 1] = ((value ushr 16) and 0xFF).toByte()
        buf[offset + 2] = ((value ushr 8) and 0xFF).toByte()
        buf[offset + 3] = (value and 0xFF).toByte()
    }

    private fun readIntBE(buf: ByteArray, offset: Int): Int =
        ((buf[offset].toInt() and 0xFF) shl 24) or
            ((buf[offset + 1].toInt() and 0xFF) shl 16) or
            ((buf[offset + 2].toInt() and 0xFF) shl 8) or
            (buf[offset + 3].toInt() and 0xFF)

    private fun modeToCode(mode: GameMode): Int = when (mode) {
        GameMode.ENDLESS -> 0
        GameMode.DAILY -> 1
        GameMode.HARDCORE -> 2
        GameMode.BOSS_RUSH -> 3
        GameMode.ODYSSEY -> 4
    }

    private fun codeToMode(code: Int): GameMode? = when (code) {
        0 -> GameMode.ENDLESS
        1 -> GameMode.DAILY
        2 -> GameMode.HARDCORE
        3 -> GameMode.BOSS_RUSH
        4 -> GameMode.ODYSSEY
        else -> null
    }

    private fun heroToCode(hero: HeroId): Int = when (hero) {
        HeroId.STRIDE -> 0
        HeroId.LILY -> 1
        HeroId.KNIGHT -> 2
        HeroId.NINJA -> 3
        HeroId.ASTRO -> 4
        HeroId.VOLT -> 5
        HeroId.GOLEM -> 6
        HeroId.CUSTOM -> 7
    }

    private fun codeToHero(code: Int): HeroId? = when (code) {
        0 -> HeroId.STRIDE
        1 -> HeroId.LILY
        2 -> HeroId.KNIGHT
        3 -> HeroId.NINJA
        4 -> HeroId.ASTRO
        5 -> HeroId.VOLT
        6 -> HeroId.GOLEM
        7 -> HeroId.CUSTOM
        else -> null
    }

    private fun encodeBase64UrlNoPad(bytes: ByteArray): String {
        val sb = StringBuilder(ENCODED_PAYLOAD_LEN)
        var i = 0
        while (i + 3 <= bytes.size) {
            val b0 = bytes[i].toInt() and 0xFF
            val b1 = bytes[i + 1].toInt() and 0xFF
            val b2 = bytes[i + 2].toInt() and 0xFF
            sb.append(B64URL_ALPHABET[b0 ushr 2])
            sb.append(B64URL_ALPHABET[((b0 and 0x03) shl 4) or (b1 ushr 4)])
            sb.append(B64URL_ALPHABET[((b1 and 0x0F) shl 2) or (b2 ushr 6)])
            sb.append(B64URL_ALPHABET[b2 and 0x3F])
            i += 3
        }
        val rem = bytes.size - i
        if (rem == 1) {
            val b0 = bytes[i].toInt() and 0xFF
            sb.append(B64URL_ALPHABET[b0 ushr 2])
            sb.append(B64URL_ALPHABET[(b0 and 0x03) shl 4])
        } else if (rem == 2) {
            val b0 = bytes[i].toInt() and 0xFF
            val b1 = bytes[i + 1].toInt() and 0xFF
            sb.append(B64URL_ALPHABET[b0 ushr 2])
            sb.append(B64URL_ALPHABET[((b0 and 0x03) shl 4) or (b1 ushr 4)])
            sb.append(B64URL_ALPHABET[(b1 and 0x0F) shl 2])
        }
        return sb.toString()
    }

    private fun decodeBase64UrlNoPad(str: String): ByteArray? {
        val len = str.length
        if (len % 4 == 1) return null
        val outLen = (len / 4) * 3 + when (len % 4) {
            2 -> 1
            3 -> 2
            else -> 0
        }
        val out = ByteArray(outLen)
        var sIdx = 0
        var oIdx = 0
        fun sextet(ch: Char): Int {
            val c = ch.code
            return if (c < 128) B64URL_DECODE[c] else -1
        }
        while (sIdx + 4 <= len) {
            val v0 = sextet(str[sIdx])
            val v1 = sextet(str[sIdx + 1])
            val v2 = sextet(str[sIdx + 2])
            val v3 = sextet(str[sIdx + 3])
            if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return null
            out[oIdx] = ((v0 shl 2) or (v1 ushr 4)).toByte()
            out[oIdx + 1] = (((v1 and 0x0F) shl 4) or (v2 ushr 2)).toByte()
            out[oIdx + 2] = (((v2 and 0x03) shl 6) or v3).toByte()
            sIdx += 4
            oIdx += 3
        }
        when (len - sIdx) {
            2 -> {
                val v0 = sextet(str[sIdx])
                val v1 = sextet(str[sIdx + 1])
                if (v0 < 0 || v1 < 0 || (v1 and 0x0F) != 0) return null
                out[oIdx] = ((v0 shl 2) or (v1 ushr 4)).toByte()
            }
            3 -> {
                val v0 = sextet(str[sIdx])
                val v1 = sextet(str[sIdx + 1])
                val v2 = sextet(str[sIdx + 2])
                if (v0 < 0 || v1 < 0 || v2 < 0 || (v2 and 0x03) != 0) return null
                out[oIdx] = ((v0 shl 2) or (v1 ushr 4)).toByte()
                out[oIdx + 1] = (((v1 and 0x0F) shl 4) or (v2 ushr 2)).toByte()
            }
        }
        return out
    }
}
