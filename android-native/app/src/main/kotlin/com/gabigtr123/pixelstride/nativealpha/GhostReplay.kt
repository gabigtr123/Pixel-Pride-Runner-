package com.gabigtr123.pixelstride.nativealpha

import kotlin.math.max

data class GhostKeyframe(
    val deltaDistStep: Int,
    val heightStep: Int,
    val ducking: Boolean,
    val special: Boolean,
)

data class GhostData(
    val seed: Int,
    val mode: GameMode,
    val stageOrLevel: Int,
    val hero: HeroId,
    val finalDistance: Int,
    val frames: List<GhostKeyframe>,
)

data class GhostSample(
    val distanceMeters: Float,
    val heightAboveGroundPx: Float,
    val ducking: Boolean,
    val special: Boolean,
    val finished: Boolean,
)

class GhostPlaybackState(val ghost: GhostData) {
    private val cumDistMeters: FloatArray = FloatArray(ghost.frames.size + 1).apply {
        var acc = 0f
        for (i in ghost.frames.indices) {
            this[i] = acc
            acc += ghost.frames[i].deltaDistStep.coerceIn(0, 255) * GhostReplayCodec.DIST_STEP_METERS
        }
        this[ghost.frames.size] = acc
    }

    var distanceMeters: Float = 0f
        private set
    var heightAboveGroundPx: Float = 0f
        private set
    var ducking: Boolean = false
        private set
    var special: Boolean = false
        private set
    var finished: Boolean = false
        private set

    fun sampleAt(elapsedSec: Float): GhostSample {
        val frames = ghost.frames
        val safeElapsed = if (elapsedSec.isFinite() && elapsedSec > 0f) elapsedSec else 0f
        if (frames.isEmpty()) {
            val done = safeElapsed > 0f
            return GhostSample(
                distanceMeters = if (done) ghost.finalDistance.toFloat() else 0f,
                heightAboveGroundPx = 0f,
                ducking = false,
                special = false,
                finished = done,
            )
        }

        val floatIdx = safeElapsed / GhostReplayCodec.SAMPLE_INTERVAL_SEC
        val idx = floatIdx.toInt()
        if (idx >= frames.size) {
            val last = frames[frames.lastIndex]
            val hPx = last.heightStep.coerceIn(0, 63) * GhostReplayCodec.HEIGHT_STEP_PX
            return GhostSample(
                distanceMeters = max(cumDistMeters[frames.size], ghost.finalDistance.toFloat()),
                heightAboveGroundPx = hPx,
                ducking = last.ducking,
                special = last.special,
                finished = true,
            )
        }

        val frac = floatIdx - idx
        val curr = frames[idx]
        val next = if (idx + 1 < frames.size) frames[idx + 1] else curr
        val distStart = cumDistMeters[idx]
        val distEnd = cumDistMeters[idx + 1]
        val dist = distStart + (distEnd - distStart) * frac
        val h0 = curr.heightStep.coerceIn(0, 63) * GhostReplayCodec.HEIGHT_STEP_PX
        val h1 = next.heightStep.coerceIn(0, 63) * GhostReplayCodec.HEIGHT_STEP_PX
        return GhostSample(
            distanceMeters = dist,
            heightAboveGroundPx = h0 + (h1 - h0) * frac,
            ducking = curr.ducking,
            special = curr.special,
            finished = false,
        )
    }

    fun advanceTo(elapsedSec: Float): GhostSample {
        val sample = sampleAt(elapsedSec)
        distanceMeters = sample.distanceMeters
        heightAboveGroundPx = sample.heightAboveGroundPx
        ducking = sample.ducking
        special = sample.special
        finished = sample.finished
        return sample
    }
}

/**
 * Cross-platform offline Ghost Replay encoder/decoder (wire-identical to Web `src/game/ghost.ts`).
 *
 * Binary layout (Big-Endian, Base64URL without '=' padding, prefixed with "PS6G-"):
 *  - Byte 0          : version (1)
 *  - Bytes 1..4      : seed (UInt32 BE)
 *  - Byte 5          : modeCode (0=ENDLESS, 1=DAILY, 2=HARDCORE, 3=BOSS_RUSH, 4=ODYSSEY)
 *  - Byte 6          : stageOrLevel (1..8)
 *  - Byte 7          : heroCode (0..7)
 *  - Bytes 8..9      : frameCount (UInt16 BE, 0..600)
 *  - Bytes 10..11    : finalDistance (UInt16 BE)
 *  - Frames (2B each): deltaDistDeci (0..255 = 0.2m units), yAndFlags = (heightStep & 0x3F) | (duck?0x40:0) | (special?0x80:0)
 *  - Trailer (2B BE) : checksum h = 0xFFFF; for b in 0 until payloadLen: h = ((h xor b) * 31 + 0x9E37) and 0xFFFF
 */
object GhostReplayCodec {
    const val PREFIX = "PS6G-"
    const val VERSION = 1
    const val HEADER_BYTES = 12
    const val TRAILER_BYTES = 2
    const val MAX_FRAMES = 600
    const val SAMPLE_INTERVAL_SEC = 0.20f
    const val DIST_STEP_METERS = 0.2f
    const val HEIGHT_STEP_PX = 4f

    private const val B64URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
    private val B64URL_DECODE = IntArray(128) { -1 }.apply {
        for (i in B64URL_ALPHABET.indices) {
            this[B64URL_ALPHABET[i].code] = i
        }
    }

    private val ODYSSEY_KEY_REGEX = Regex("^odyssey_[1-8]$")
    private val DAILY_KEY_REGEX = Regex("^daily_\\d{4}-\\d{2}-\\d{2}$")

    fun odysseyGhostKey(stage: Int): String = "odyssey_${stage.coerceIn(1, OdysseyCampaign.STAGE_COUNT)}"

    fun dailyGhostKey(dateKey: String): String = "daily_$dateKey"

    fun isValidGhostKey(key: String): Boolean =
        ODYSSEY_KEY_REGEX.matches(key) || DAILY_KEY_REGEX.matches(key)

    fun encode(data: GhostData): String {
        val frameCount = data.frames.size.coerceIn(0, MAX_FRAMES)
        val payloadLen = HEADER_BYTES + frameCount * 2
        val bytes = ByteArray(payloadLen + TRAILER_BYTES)

        bytes[0] = VERSION.toByte()
        writeIntBE(bytes, 1, data.seed)
        bytes[5] = modeToCode(data.mode).toByte()
        bytes[6] = data.stageOrLevel.coerceIn(1, 8).toByte()
        bytes[7] = heroToCode(data.hero).toByte()
        writeShortBE(bytes, 8, frameCount)
        writeShortBE(bytes, 10, data.finalDistance.coerceIn(0, 0xFFFF))

        for (i in 0 until frameCount) {
            val f = data.frames[i]
            val delta = f.deltaDistStep.coerceIn(0, 255)
            val hStep = f.heightStep.coerceIn(0, 63)
            val flags = (hStep and 0x3F) or
                (if (f.ducking) 0x40 else 0) or
                (if (f.special) 0x80 else 0)
            bytes[HEADER_BYTES + i * 2] = delta.toByte()
            bytes[HEADER_BYTES + i * 2 + 1] = flags.toByte()
        }

        val checksum = computeChecksum(bytes, payloadLen)
        writeShortBE(bytes, payloadLen, checksum)
        return PREFIX + encodeBase64UrlNoPad(bytes)
    }

    fun decode(code: String): GhostData? {
        val trimmed = code.trim()
        if (!trimmed.startsWith(PREFIX)) return null
        val payload = trimmed.substring(PREFIX.length)
        if (payload.isEmpty()) return null
        val bytes = decodeBase64UrlNoPad(payload) ?: return null
        if (bytes.size < HEADER_BYTES + TRAILER_BYTES) return null

        val version = bytes[0].toInt() and 0xFF
        if (version != VERSION) return null

        val frameCount = readShortBE(bytes, 8)
        if (frameCount > MAX_FRAMES) return null

        val payloadLen = HEADER_BYTES + frameCount * 2
        if (bytes.size != payloadLen + TRAILER_BYTES) return null

        val expectedChecksum = computeChecksum(bytes, payloadLen)
        val actualChecksum = readShortBE(bytes, payloadLen)
        if (actualChecksum != expectedChecksum) return null

        val mode = codeToMode(bytes[5].toInt() and 0xFF) ?: return null
        val stageOrLevel = bytes[6].toInt() and 0xFF
        if (stageOrLevel !in 1..8) return null
        val hero = codeToHero(bytes[7].toInt() and 0xFF) ?: return null

        val seed = readIntBE(bytes, 1)
        val finalDistance = readShortBE(bytes, 10)

        val frames = ArrayList<GhostKeyframe>(frameCount)
        for (i in 0 until frameCount) {
            val delta = bytes[HEADER_BYTES + i * 2].toInt() and 0xFF
            val yAndFlags = bytes[HEADER_BYTES + i * 2 + 1].toInt() and 0xFF
            frames.add(
                GhostKeyframe(
                    deltaDistStep = delta,
                    heightStep = yAndFlags and 0x3F,
                    ducking = (yAndFlags and 0x40) != 0,
                    special = (yAndFlags and 0x80) != 0,
                ),
            )
        }

        return GhostData(
            seed = seed,
            mode = mode,
            stageOrLevel = stageOrLevel,
            hero = hero,
            finalDistance = finalDistance,
            frames = frames,
        )
    }

    private fun computeChecksum(bytes: ByteArray, payloadLen: Int): Int {
        var h = 0xFFFF
        for (i in 0 until payloadLen) {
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

    private fun writeShortBE(buf: ByteArray, offset: Int, value: Int) {
        buf[offset] = ((value ushr 8) and 0xFF).toByte()
        buf[offset + 1] = (value and 0xFF).toByte()
    }

    private fun readShortBE(buf: ByteArray, offset: Int): Int =
        ((buf[offset].toInt() and 0xFF) shl 8) or (buf[offset + 1].toInt() and 0xFF)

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

    private fun decodeBase64UrlNoPad(str: String): ByteArray? {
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
