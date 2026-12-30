package com.gabigtr123.pixelstride.nativealpha

/**
 * Shared binary & Base64URL wire-format primitives used by [ChallengeCodec] (`PS5C-`)
 * and [GhostReplayCodec] (`PS6G-`) to stay byte-for-byte compatible with Web `src/game/codec.ts`.
 */
internal object ShareCodeCodec {
    private const val B64URL_ALPHABET =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"

    private val B64URL_DECODE = IntArray(128) { -1 }.apply {
        for (i in B64URL_ALPHABET.indices) {
            this[B64URL_ALPHABET[i].code] = i
        }
    }

    fun computeChecksum(bytes: ByteArray, payloadLen: Int): Int {
        var h = 0xFFFF
        for (i in 0 until payloadLen) {
            h = h xor (bytes[i].toInt() and 0xFF)
            h = ((h * 31) + 0x9E37) and 0xFFFF
        }
        return h
    }

    fun writeIntBE(buf: ByteArray, offset: Int, value: Int) {
        buf[offset] = ((value ushr 24) and 0xFF).toByte()
        buf[offset + 1] = ((value ushr 16) and 0xFF).toByte()
        buf[offset + 2] = ((value ushr 8) and 0xFF).toByte()
        buf[offset + 3] = (value and 0xFF).toByte()
    }

    fun readIntBE(buf: ByteArray, offset: Int): Int =
        ((buf[offset].toInt() and 0xFF) shl 24) or
            ((buf[offset + 1].toInt() and 0xFF) shl 16) or
            ((buf[offset + 2].toInt() and 0xFF) shl 8) or
            (buf[offset + 3].toInt() and 0xFF)

    fun writeShortBE(buf: ByteArray, offset: Int, value: Int) {
        buf[offset] = ((value ushr 8) and 0xFF).toByte()
        buf[offset + 1] = (value and 0xFF).toByte()
    }

    fun readShortBE(buf: ByteArray, offset: Int): Int =
        ((buf[offset].toInt() and 0xFF) shl 8) or (buf[offset + 1].toInt() and 0xFF)

    fun modeToCode(mode: GameMode): Int = when (mode) {
        GameMode.ENDLESS -> 0
        GameMode.DAILY -> 1
        GameMode.HARDCORE -> 2
        GameMode.BOSS_RUSH -> 3
        GameMode.ODYSSEY -> 4
    }

    fun codeToMode(code: Int): GameMode? = when (code) {
        0 -> GameMode.ENDLESS
        1 -> GameMode.DAILY
        2 -> GameMode.HARDCORE
        3 -> GameMode.BOSS_RUSH
        4 -> GameMode.ODYSSEY
        else -> null
    }

    fun heroToCode(hero: HeroId): Int = when (hero) {
        HeroId.STRIDE -> 0
        HeroId.LILY -> 1
        HeroId.KNIGHT -> 2
        HeroId.NINJA -> 3
        HeroId.ASTRO -> 4
        HeroId.VOLT -> 5
        HeroId.GOLEM -> 6
        HeroId.CUSTOM -> 7
    }

    fun codeToHero(code: Int): HeroId? = when (code) {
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

    fun encodeBase64UrlNoPad(bytes: ByteArray): String {
        val sb = StringBuilder(((bytes.size + 2) / 3) * 4)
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

    fun decodeBase64UrlNoPad(str: String): ByteArray? {
        val len = str.length
        if (len == 0 || len % 4 == 1) return null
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
