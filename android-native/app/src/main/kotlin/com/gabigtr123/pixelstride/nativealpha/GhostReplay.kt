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

    fun advanceInPlace(elapsedSec: Float) {
        val frames = ghost.frames
        val safeElapsed = if (elapsedSec.isFinite() && elapsedSec > 0f) elapsedSec else 0f
        if (frames.isEmpty()) {
            val done = safeElapsed > 0f
            distanceMeters = if (done) ghost.finalDistance.toFloat() else 0f
            heightAboveGroundPx = 0f
            ducking = false
            special = false
            finished = done
            return
        }

        val floatIdx = safeElapsed / GhostReplayCodec.SAMPLE_INTERVAL_SEC
        val idx = floatIdx.toInt()
        if (idx >= frames.size) {
            val last = frames[frames.lastIndex]
            distanceMeters = max(cumDistMeters[frames.size], ghost.finalDistance.toFloat())
            heightAboveGroundPx = last.heightStep.coerceIn(0, 63) * GhostReplayCodec.HEIGHT_STEP_PX
            ducking = last.ducking
            special = last.special
            finished = true
            return
        }

        val frac = floatIdx - idx
        val curr = frames[idx]
        val next = if (idx + 1 < frames.size) frames[idx + 1] else curr
        val distStart = cumDistMeters[idx]
        val distEnd = cumDistMeters[idx + 1]
        val h0 = curr.heightStep.coerceIn(0, 63) * GhostReplayCodec.HEIGHT_STEP_PX
        val h1 = next.heightStep.coerceIn(0, 63) * GhostReplayCodec.HEIGHT_STEP_PX
        distanceMeters = distStart + (distEnd - distStart) * frac
        heightAboveGroundPx = h0 + (h1 - h0) * frac
        ducking = curr.ducking
        special = curr.special
        finished = false
    }

    fun advanceTo(elapsedSec: Float): GhostSample {
        advanceInPlace(elapsedSec)
        return GhostSample(
            distanceMeters = distanceMeters,
            heightAboveGroundPx = heightAboveGroundPx,
            ducking = ducking,
            special = special,
            finished = finished,
        )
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
        ShareCodeCodec.writeIntBE(bytes, 1, data.seed)
        bytes[5] = ShareCodeCodec.modeToCode(data.mode).toByte()
        bytes[6] = data.stageOrLevel.coerceIn(1, 8).toByte()
        bytes[7] = ShareCodeCodec.heroToCode(data.hero).toByte()
        ShareCodeCodec.writeShortBE(bytes, 8, frameCount)
        ShareCodeCodec.writeShortBE(bytes, 10, data.finalDistance.coerceIn(0, 0xFFFF))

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

        val checksum = ShareCodeCodec.computeChecksum(bytes, payloadLen)
        ShareCodeCodec.writeShortBE(bytes, payloadLen, checksum)
        return PREFIX + ShareCodeCodec.encodeBase64UrlNoPad(bytes)
    }

    fun decode(code: String): GhostData? {
        val trimmed = code.trim()
        if (!trimmed.startsWith(PREFIX)) return null
        val payload = trimmed.substring(PREFIX.length)
        if (payload.isEmpty()) return null
        val bytes = ShareCodeCodec.decodeBase64UrlNoPad(payload) ?: return null
        if (bytes.size < HEADER_BYTES + TRAILER_BYTES) return null

        val version = bytes[0].toInt() and 0xFF
        if (version != VERSION) return null

        val frameCount = ShareCodeCodec.readShortBE(bytes, 8)
        if (frameCount > MAX_FRAMES) return null

        val payloadLen = HEADER_BYTES + frameCount * 2
        if (bytes.size != payloadLen + TRAILER_BYTES) return null

        val expectedChecksum = ShareCodeCodec.computeChecksum(bytes, payloadLen)
        val actualChecksum = ShareCodeCodec.readShortBE(bytes, payloadLen)
        if (actualChecksum != expectedChecksum) return null

        val mode = ShareCodeCodec.codeToMode(bytes[5].toInt() and 0xFF) ?: return null
        val stageOrLevel = bytes[6].toInt() and 0xFF
        if (stageOrLevel !in 1..8) return null
        val hero = ShareCodeCodec.codeToHero(bytes[7].toInt() and 0xFF) ?: return null

        val seed = ShareCodeCodec.readIntBE(bytes, 1)
        val finalDistance = ShareCodeCodec.readShortBE(bytes, 10)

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
}
