package com.gabigtr123.pixelstride.nativealpha

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.os.Process
import androidx.core.content.ContextCompat
import kotlin.math.abs
import kotlin.math.tanh
import kotlin.random.Random

/**
 * 100% native procedural 8-bit chiptune SFX & 7-biome + Boss Battle music loop engine
 * using Android AudioTrack (zero audio asset files).
 * Static SFX are pre-baked off the UI thread into compact PCM buffers for O(1) zero-allocation playback.
 */
class ChiptuneSynth(context: Context? = null) {
    private val appContext: Context? = context?.applicationContext
    private val audioManager: AudioManager? = appContext?.getSystemService(AudioManager::class.java)
    private val sampleRate: Int = runCatching {
        audioManager?.getProperty(AudioManager.PROPERTY_OUTPUT_SAMPLE_RATE)?.toIntOrNull()
    }.getOrNull()?.takeIf { it in 8000..192000 } ?: 44100
    private val sampleRateF: Float = sampleRate.toFloat()

    private val musicLock = Any()
    private val sfxLock = Any()
    private val focusLock = Any()
    private val noisyLock = Any()

    private class ManagedTrack(val track: AudioTrack) {
        private val lock = Any()
        private var isReleased = false

        fun stopAndFlush() {
            synchronized(lock) {
                if (isReleased) return
                runCatching {
                    if (track.state == AudioTrack.STATE_INITIALIZED) {
                        track.pause()
                        track.flush()
                        track.stop()
                    }
                }
            }
        }

        fun releaseSafely() {
            synchronized(lock) {
                if (isReleased) return
                isReleased = true
                runCatching {
                    if (track.state == AudioTrack.STATE_INITIALIZED) {
                        track.stop()
                    }
                }
                runCatching { track.release() }
            }
        }
    }

    private class SfxBank(
        val jumpSingle: ShortArray,
        val jumpDouble: ShortArray,
        val coins: Array<ShortArray>,
        val stomp: ShortArray,
        val powerUp: ShortArray,
        val zap: ShortArray,
        val hit: ShortArray,
        val bossKo: ShortArray,
        val gameOver: ShortArray,
        val dash: ShortArray,
        val slam: ShortArray,
        val relic: ShortArray,
        val grind: ShortArray,
        val starCoin: ShortArray,
        val wind: ShortArray,
        val victory: ShortArray,
        val bossAlert: ShortArray,
        val boostRing: ShortArray,
        val graze: ShortArray,
    )

    private class SfxVoice(val pcm: ShortArray, var pos: Int = 0)
    private val activeVoices = ArrayList<SfxVoice>(8)

    @Volatile
    private var sfxBank: SfxBank? = null
    @Volatile
    private var released: Boolean = false

    @Volatile
    private var sfxRunning: Boolean = false
    @Volatile
    private var sfxGen: Int = 0
    @Volatile
    private var activeSfxTrack: ManagedTrack? = null
    private var sfxThread: Thread? = null

    @Volatile
    var musicMuted: Boolean = false
        set(value) {
            field = value
            if (value) stopMusic()
        }

    @Volatile
    var sfxMuted: Boolean = false

    var muted: Boolean
        get() = musicMuted && sfxMuted
        set(value) {
            musicMuted = value
            sfxMuted = value
        }

    @Volatile
    var onAudioBecomingNoisy: (() -> Unit)? = null

    @Volatile
    var jukeboxOverride: MusicTrack = MusicTrack.AUTO

    @Volatile
    var isOmegaBossActive: Boolean = false

    @Volatile
    private var biomeIndex: Int = 0

    @Volatile
    private var bossMode: Boolean = false

    @Volatile
    private var christmasMode: Boolean = false

    @Volatile
    private var musicRunning: Boolean = false
    @Volatile
    private var musicGen: Int = 0
    @Volatile
    private var activeMusicTrack: ManagedTrack? = null
    private var musicThread: Thread? = null

    @Volatile
    private var hasAudioFocus: Boolean = false
    private var focusPausedMusic: Boolean = false
    @Volatile
    private var duckGain: Float = 1.0f
    private var noisyReceiverRegistered: Boolean = false

    private val focusChangeListener = AudioManager.OnAudioFocusChangeListener { focusChange ->
        when (focusChange) {
            AudioManager.AUDIOFOCUS_LOSS -> {
                synchronized(focusLock) {
                    hasAudioFocus = false
                    focusPausedMusic = false
                    duckGain = 1.0f
                }
                stopMusicInternal(clearFocusResume = false)
                stopSfxMixer()
            }
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> {
                val wasPlaying = musicRunning
                synchronized(focusLock) {
                    hasAudioFocus = false
                    if (wasPlaying) focusPausedMusic = true
                    duckGain = 1.0f
                }
                stopMusicInternal(clearFocusResume = false)
                stopSfxMixer()
            }
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {
                duckGain = 0.25f
            }
            AudioManager.AUDIOFOCUS_GAIN -> {
                val shouldResume = synchronized(focusLock) {
                    hasAudioFocus = true
                    duckGain = 1.0f
                    val resume = focusPausedMusic
                    focusPausedMusic = false
                    resume
                }
                if (shouldResume && !musicMuted && !released) {
                    startMusic()
                }
            }
        }
    }

    private val audioFocusRequest: AudioFocusRequest? = audioManager?.let {
        AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_GAME)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build(),
            )
            .setWillPauseWhenDucked(false)
            .setOnAudioFocusChangeListener(focusChangeListener)
            .build()
    }

    private val noisyReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY) {
                synchronized(focusLock) {
                    focusPausedMusic = false
                }
                stopMusic()
                stopSfxMixer()
                onAudioBecomingNoisy?.invoke()
            }
        }
    }

    // leadWave: 0=50% square, 1=triangle/aquatic, 2=25% brass pulse, 3=sawtooth
    private data class Theme(
        val lead: FloatArray,
        val bass: FloatArray,
        val leadWave: Int = 0,
        val doubleTime: Boolean = false,
    )

    // 10-biome chiptune themes matching BIOMES[0..9]
    private val biomeThemes = arrayOf(
        // 0: Sunlit Highlands (C-major adventure)
        Theme(
            floatArrayOf(523.25f, 0f, 659.25f, 783.99f, 659.25f, 0f, 880f, 783.99f, 659.25f, 587.33f, 523.25f, 0f, 587.33f, 659.25f, 783.99f, 0f),
            floatArrayOf(130.81f, 130.81f, 196f, 130.81f, 174.61f, 174.61f, 220f, 174.61f, 146.83f, 146.83f, 220f, 146.83f, 196f, 196f, 246.94f, 196f),
        ),
        // 1: Amber Canyon (D-minor desert groove)
        Theme(
            floatArrayOf(587.33f, 0f, 659.25f, 698.46f, 880f, 0f, 698.46f, 659.25f, 587.33f, 523.25f, 587.33f, 0f, 698.46f, 659.25f, 523.25f, 0f),
            floatArrayOf(146.83f, 146.83f, 220f, 146.83f, 174.61f, 174.61f, 220f, 174.61f, 130.81f, 130.81f, 196f, 130.81f, 164.81f, 164.81f, 220f, 164.81f),
        ),
        // 2: Starlight Citadel (A-minor synth arp)
        Theme(
            floatArrayOf(440f, 523.25f, 659.25f, 880f, 783.99f, 0f, 659.25f, 523.25f, 493.88f, 587.33f, 783.99f, 0f, 659.25f, 587.33f, 523.25f, 0f),
            floatArrayOf(110f, 110f, 164.81f, 110f, 130.81f, 130.81f, 196f, 130.81f, 123.47f, 123.47f, 185f, 123.47f, 164.81f, 164.81f, 220f, 164.81f),
        ),
        // 3: Dawn Peaks (G-major heroic climb)
        Theme(
            floatArrayOf(392f, 0f, 493.88f, 587.33f, 783.99f, 0f, 659.25f, 587.33f, 523.25f, 587.33f, 659.25f, 0f, 783.99f, 659.25f, 587.33f, 0f),
            floatArrayOf(196f, 196f, 146.83f, 196f, 164.81f, 164.81f, 246.94f, 164.81f, 130.81f, 130.81f, 196f, 130.81f, 146.83f, 146.83f, 220f, 146.83f),
        ),
        // 4: Frost Tundra (F-major crystalline sparkle)
        Theme(
            floatArrayOf(698.46f, 0f, 880f, 1046.5f, 880f, 0f, 783.99f, 698.46f, 659.25f, 0f, 783.99f, 880f, 698.46f, 0f, 523.25f, 0f),
            floatArrayOf(174.61f, 174.61f, 261.63f, 174.61f, 146.83f, 146.83f, 220f, 146.83f, 130.81f, 130.81f, 196f, 130.81f, 174.61f, 174.61f, 220f, 174.61f),
        ),
        // 5: Volcanic Forge (E-minor intensity)
        Theme(
            floatArrayOf(659.25f, 659.25f, 0f, 783.99f, 739.99f, 659.25f, 0f, 587.33f, 659.25f, 0f, 987.77f, 880f, 783.99f, 739.99f, 659.25f, 0f),
            floatArrayOf(164.81f, 164.81f, 164.81f, 246.94f, 146.83f, 146.83f, 146.83f, 220f, 130.81f, 130.81f, 196f, 130.81f, 146.83f, 164.81f, 196f, 246.94f),
        ),
        // 6: Cyber Neon Skyway (Synthwave arp)
        Theme(
            floatArrayOf(659.25f, 783.99f, 987.77f, 783.99f, 659.25f, 587.33f, 659.25f, 0f, 523.25f, 659.25f, 783.99f, 987.77f, 880f, 783.99f, 659.25f, 0f),
            floatArrayOf(164.81f, 164.81f, 246.94f, 164.81f, 130.81f, 130.81f, 196f, 130.81f, 146.83f, 146.83f, 220f, 146.83f, 164.81f, 164.81f, 246.94f, 196f),
        ),
        // 7: Sunken Atlantis (32-step flowing aquatic arpeggio in D Dorian)
        Theme(
            floatArrayOf(
                587.33f, 659.25f, 698.46f, 880f, 987.77f, 880f, 698.46f, 0f,
                659.25f, 783.99f, 880f, 1046.5f, 987.77f, 880f, 659.25f, 0f,
                587.33f, 698.46f, 880f, 987.77f, 1174.66f, 987.77f, 880f, 783.99f,
                698.46f, 659.25f, 587.33f, 523.25f, 587.33f, 659.25f, 587.33f, 0f,
            ),
            floatArrayOf(
                146.83f, 220f, 146.83f, 220f, 196f, 246.94f, 196f, 220f,
                174.61f, 261.63f, 174.61f, 261.63f, 164.81f, 246.94f, 164.81f, 220f,
                146.83f, 220f, 293.66f, 220f, 196f, 246.94f, 293.66f, 246.94f,
                174.61f, 220f, 130.81f, 196f, 146.83f, 220f, 146.83f, 196f,
            ),
            leadWave = 1,
        ),
        // 8: Clockwork Skyship (32-step bouncy mechanical brass swing in A minor)
        Theme(
            floatArrayOf(
                440f, 0f, 523.25f, 659.25f, 587.33f, 523.25f, 493.88f, 0f,
                440f, 523.25f, 659.25f, 783.99f, 659.25f, 0f, 523.25f, 493.88f,
                587.33f, 0f, 698.46f, 880f, 783.99f, 698.46f, 659.25f, 0f,
                523.25f, 493.88f, 440f, 415.30f, 440f, 523.25f, 659.25f, 0f,
            ),
            floatArrayOf(
                110f, 164.81f, 220f, 164.81f, 146.83f, 220f, 164.81f, 123.47f,
                110f, 164.81f, 130.81f, 196f, 164.81f, 196f, 146.83f, 123.47f,
                146.83f, 220f, 174.61f, 220f, 130.81f, 196f, 164.81f, 196f,
                130.81f, 123.47f, 110f, 164.81f, 110f, 164.81f, 220f, 164.81f,
            ),
            leadWave = 2,
        ),
        // 9: Astral Citadel (32-step ethereal cosmic synthwave in F# minor)
        Theme(
            floatArrayOf(
                739.99f, 880f, 1108.73f, 987.77f, 880f, 739.99f, 659.25f, 0f,
                739.99f, 987.77f, 1174.66f, 1318.51f, 1108.73f, 987.77f, 739.99f, 0f,
                880f, 1108.73f, 1318.51f, 1174.66f, 1108.73f, 987.77f, 880f, 739.99f,
                659.25f, 739.99f, 880f, 987.77f, 830.61f, 739.99f, 554.37f, 0f,
            ),
            floatArrayOf(
                185f, 185f, 277.18f, 185f, 146.83f, 146.83f, 220f, 146.83f,
                164.81f, 164.81f, 246.94f, 164.81f, 138.59f, 185f, 220f, 277.18f,
                220f, 220f, 277.18f, 220f, 146.83f, 146.83f, 220f, 185f,
                164.81f, 164.81f, 246.94f, 164.81f, 207.65f, 185f, 138.59f, 185f,
            ),
            leadWave = 0,
        ),
    )

    private val bossTheme = Theme(
        floatArrayOf(440f, 466.16f, 523.25f, 0f, 587.33f, 523.25f, 466.16f, 440f, 659.25f, 0f, 587.33f, 523.25f, 466.16f, 440f, 392f, 0f),
        floatArrayOf(110f, 110f, 146.83f, 110f, 130.81f, 130.81f, 164.81f, 130.81f, 116.54f, 116.54f, 146.83f, 116.54f, 110f, 130.81f, 146.83f, 164.81f),
        leadWave = 2,
    )

    // 32-step intense double-time Omega Eclipse final boss anthem in C minor
    private val omegaBossTheme = Theme(
        floatArrayOf(
            523.25f, 523.25f, 622.25f, 783.99f, 739.99f, 622.25f, 523.25f, 493.88f,
            523.25f, 587.33f, 622.25f, 830.61f, 783.99f, 698.46f, 622.25f, 0f,
            1046.50f, 932.33f, 830.61f, 783.99f, 830.61f, 932.33f, 1046.50f, 0f,
            783.99f, 698.46f, 622.25f, 587.33f, 523.25f, 622.25f, 783.99f, 987.77f,
        ),
        floatArrayOf(
            130.81f, 130.81f, 196f, 130.81f, 123.47f, 123.47f, 196f, 123.47f,
            116.54f, 116.54f, 174.61f, 116.54f, 103.83f, 103.83f, 155.56f, 196f,
            130.81f, 155.56f, 196f, 130.81f, 138.59f, 174.61f, 207.65f, 174.61f,
            146.83f, 174.61f, 196f, 146.83f, 123.47f, 130.81f, 155.56f, 196f,
        ),
        leadWave = 3,
        doubleTime = true,
    )

    // 32-step Festive Christmas Theme (C-major Jingle Bells-inspired chiptune loop)
    private val christmasTheme = Theme(
        floatArrayOf(
            659.25f, 659.25f, 659.25f, 0f, 659.25f, 659.25f, 659.25f, 0f,
            659.25f, 783.99f, 523.25f, 587.33f, 659.25f, 0f, 0f, 0f,
            698.46f, 698.46f, 698.46f, 698.46f, 698.46f, 659.25f, 659.25f, 659.25f,
            659.25f, 587.33f, 587.33f, 659.25f, 587.33f, 0f, 783.99f, 0f,
        ),
        floatArrayOf(
            130.81f, 196f, 130.81f, 196f, 130.81f, 196f, 130.81f, 196f,
            130.81f, 196f, 130.81f, 196f, 130.81f, 164.81f, 196f, 130.81f,
            174.61f, 220f, 174.61f, 220f, 130.81f, 196f, 130.81f, 196f,
            146.83f, 196f, 146.83f, 196f, 196f, 246.94f, 196f, 146.83f,
        ),
    )

    init {
        // Pre-bake static SFX buffers off the UI thread so first jump/coin never stalls a frame
        Thread({
            if (released) return@Thread
            val bank = SfxBank(
                jumpSingle = bakeTone(300f, 640f, 0.10f, 0.22f),
                jumpDouble = bakeTone(420f, 860f, 0.10f, 0.22f),
                coins = Array(8) { idx ->
                    val pentatonic = floatArrayOf(587.33f, 659.25f, 783.99f, 880f, 1046.5f, 1174.66f, 1318.51f, 1567.98f)
                    val root = pentatonic[idx.coerceIn(0, pentatonic.lastIndex)]
                    val fifth = root * 1.498f
                    bakeSequence(
                        floatArrayOf(root, fifth),
                        floatArrayOf(root, fifth),
                        floatArrayOf(0.05f, 0.105f),
                        volume = 0.20f,
                    )
                },
                stomp = bakeSequence(
                    floatArrayOf(520f, 680f),
                    floatArrayOf(260f, 920f),
                    floatArrayOf(0.06f, 0.08f),
                    volume = 0.24f,
                ),
                powerUp = bakeSequence(
                    floatArrayOf(523.25f, 659.25f, 783.99f, 1046.50f),
                    floatArrayOf(523.25f, 659.25f, 783.99f, 1046.50f),
                    floatArrayOf(0.055f, 0.055f, 0.055f, 0.12f),
                    volume = 0.22f,
                ),
                zap = bakeTone(1240f, 280f, 0.13f, 0.22f),
                hit = bakeNoise(0.16f, 0.25f),
                bossKo = bakeSequence(
                    floatArrayOf(523.25f, 659.25f, 783.99f, 1046.50f),
                    floatArrayOf(523.25f, 659.25f, 783.99f, 1318.51f),
                    floatArrayOf(0.07f, 0.07f, 0.07f, 0.20f),
                    volume = 0.26f,
                ),
                gameOver = bakeSequence(
                    floatArrayOf(440f, 392f, 349.23f),
                    floatArrayOf(415f, 370f, 220f),
                    floatArrayOf(0.11f, 0.11f, 0.24f),
                    volume = 0.22f,
                ),
                dash = bakeDash(),
                slam = bakeSlam(),
                relic = bakeRelicFanfare(),
                grind = bakeGrind(),
                starCoin = bakeStarCoin(),
                wind = bakeWind(),
                victory = bakeVictory(),
                bossAlert = bakeBossAlert(),
                boostRing = bakeSequence(
                    floatArrayOf(523.25f, 659.25f, 1046.5f),
                    floatArrayOf(783.99f, 1046.5f, 1567.98f),
                    floatArrayOf(0.06f, 0.065f, 0.14f),
                    volume = 0.24f,
                ),
                graze = bakeSequence(
                    floatArrayOf(740f, 1180f),
                    floatArrayOf(1680f, 2120f),
                    floatArrayOf(0.055f, 0.065f),
                    volume = 0.19f,
                ),
            )
            if (!released) {
                sfxBank = bank
            }
        }, "PixelStrideSfxBake").apply {
            isDaemon = true
            start()
        }
    }

    private fun registerNoisyReceiver() {
        val ctx = appContext ?: return
        synchronized(noisyLock) {
            if (noisyReceiverRegistered || released) return
            runCatching {
                ContextCompat.registerReceiver(
                    ctx,
                    noisyReceiver,
                    IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
                    ContextCompat.RECEIVER_NOT_EXPORTED,
                )
                noisyReceiverRegistered = true
            }
        }
    }

    private fun unregisterNoisyReceiver() {
        val ctx = appContext ?: return
        synchronized(noisyLock) {
            if (!noisyReceiverRegistered) return
            noisyReceiverRegistered = false
            runCatching { ctx.unregisterReceiver(noisyReceiver) }
        }
    }

    private fun ensureAudioFocus(): Boolean {
        val am = audioManager ?: return true
        val req = audioFocusRequest ?: return true
        synchronized(focusLock) {
            if (hasAudioFocus) {
                registerNoisyReceiver()
                return true
            }
            val res = runCatching { am.requestAudioFocus(req) }.getOrDefault(AudioManager.AUDIOFOCUS_REQUEST_FAILED)
            if (res == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
                hasAudioFocus = true
                focusPausedMusic = false
                duckGain = 1.0f
                registerNoisyReceiver()
                return true
            }
            return false
        }
    }

    private fun abandonAudioFocus() {
        val am = audioManager ?: return
        val req = audioFocusRequest ?: return
        synchronized(focusLock) {
            focusPausedMusic = false
            duckGain = 1.0f
            if (hasAudioFocus) {
                hasAudioFocus = false
                runCatching { am.abandonAudioFocusRequest(req) }
            }
        }
    }

    fun setBiome(zoneIndex: Int) {
        biomeIndex = abs(zoneIndex) % biomeThemes.size
    }

    fun setBossMode(active: Boolean) {
        bossMode = active
        if (!active) isOmegaBossActive = false
    }

    @Volatile
    private var neonMode: Boolean = false

    @Volatile
    private var plasticMode: Boolean = false

    fun setChristmasMode(active: Boolean) {
        christmasMode = active
    }

    fun setNeonMode(active: Boolean) {
        neonMode = active
    }

    fun setPlasticMode(active: Boolean) {
        plasticMode = active
    }

    private fun resolveActiveTheme(): Theme = when (jukeboxOverride) {
        MusicTrack.AUTO -> when {
            isOmegaBossActive -> omegaBossTheme
            bossMode -> bossTheme
            christmasMode -> christmasTheme
            neonMode -> biomeThemes[6]
            else -> biomeThemes[biomeIndex]
        }
        MusicTrack.HIGHLANDS -> biomeThemes[0]
        MusicTrack.CANYON -> biomeThemes[1]
        MusicTrack.STARLIGHT -> biomeThemes[2]
        MusicTrack.PEAKS -> biomeThemes[3]
        MusicTrack.CYBER -> biomeThemes[6]
        MusicTrack.ATLANTIS -> biomeThemes[7]
        MusicTrack.CLOCKWORK -> biomeThemes[8]
        MusicTrack.ASTRAL -> biomeThemes[9]
        MusicTrack.XMAS -> christmasTheme
        MusicTrack.BOSS -> bossTheme
        MusicTrack.OMEGA_BOSS -> omegaBossTheme
    }

    fun startMusic() {
        if (released || musicMuted) return
        if (!ensureAudioFocus()) return
        synchronized(musicLock) {
            if (released || musicMuted || musicRunning) return
            musicRunning = true
            val myGen = ++musicGen
            musicThread = Thread {
                runCatching { Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO) }
                var managed: ManagedTrack? = null
                try {
                    val minBuf = AudioTrack.getMinBufferSize(
                        sampleRate,
                        AudioFormat.CHANNEL_OUT_MONO,
                        AudioFormat.ENCODING_PCM_16BIT,
                    )
                    if (minBuf <= 0) return@Thread

                    val stepSamples = (sampleRate * 0.145f).toInt().coerceAtLeast(256)
                    val invSampleRate = 1f / sampleRateF
                    val bufBytes = maxOf(minBuf, stepSamples * 4)
                    val track = AudioTrack.Builder()
                        .setAudioAttributes(
                            AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_GAME)
                                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                                .build(),
                        )
                        .setAudioFormat(
                            AudioFormat.Builder()
                                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                                .setSampleRate(sampleRate)
                                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                                .build(),
                        )
                        .setBufferSizeInBytes(bufBytes)
                        .setTransferMode(AudioTrack.MODE_STREAM)
                        .build()
                    managed = ManagedTrack(track)
                    if (track.state != AudioTrack.STATE_INITIALIZED) return@Thread

                    synchronized(musicLock) {
                        if (musicGen != myGen || !musicRunning || musicMuted || released) return@Thread
                        activeMusicTrack = managed
                    }
                    track.play()

                    val pcm = ShortArray(stepSamples)
                    var step = 0
                    var leadPhase = 0f
                    var bassPhase = 0f

                    while (musicRunning && musicGen == myGen && !musicMuted && !released) {
                        val theme = resolveActiveTheme()
                        val idx = step % theme.lead.size
                        val leadFreq = theme.lead[idx]
                        val bassFreq = theme.bass[idx]
                        val leadInc = leadFreq * invSampleRate
                        val bassInc = bassFreq * invSampleRate
                        val activeSamples = if (theme.doubleTime) ((stepSamples * 3) / 4).coerceAtLeast(256) else stepSamples
                        val invActiveSamples = 1f / activeSamples
                        step = (step + 1) and 31
                        val gain = duckGain

                        for (i in 0 until activeSamples) {
                            val t = i * invActiveSamples
                            // 4ms attack + 6ms release fade-to-zero eliminates periodic DC click artifacts
                            val fadeOut = if (t > 0.94f) (1f - t) / 0.06f else 1f
                            var mix = 0f
                            if (leadFreq > 0f) {
                                leadPhase += leadInc
                                if (leadPhase >= 1f) leadPhase -= 1f
                                val wave = when (theme.leadWave) {
                                    1 -> 4f * abs(leadPhase - 0.5f) - 1f
                                    2 -> if (leadPhase < 0.25f) 1f else -1f
                                    3 -> leadPhase * 2f - 1f
                                    else -> if (leadPhase < 0.5f) 1f else -1f
                                }
                                val env = (if (t < 0.04f) t / 0.04f else (1f - t * 0.78f).coerceAtLeast(0f)) * fadeOut
                                mix += wave * (if (theme.leadWave == 1) 0.075f else 0.065f) * env
                            }
                            if (bassFreq > 0f) {
                                bassPhase += bassInc
                                if (bassPhase >= 1f) bassPhase -= 1f
                                val tri = 4f * abs(bassPhase - 0.5f) - 1f
                                val env = (if (t < 0.03f) t / 0.03f else (1f - t * 0.65f).coerceAtLeast(0f)) * fadeOut
                                mix += tri * 0.085f * env
                            }
                            pcm[i] = ((mix * gain).coerceIn(-0.9f, 0.9f) * 32767f).toInt().toShort()
                        }
                        if (musicGen == myGen && musicRunning && !musicMuted && !released) {
                            val written = track.write(pcm, 0, activeSamples)
                            if (written < 0) break
                        }
                    }
                } catch (_: Throwable) {
                } finally {
                    synchronized(musicLock) {
                        if (activeMusicTrack === managed) activeMusicTrack = null
                        if (musicGen == myGen) {
                            musicRunning = false
                            musicThread = null
                        }
                    }
                    managed?.releaseSafely()
                }
            }.apply {
                name = "PixelStrideMusicThread-$myGen"
                isDaemon = true
                start()
            }
        }
    }

    fun stopMusic() {
        stopMusicInternal(clearFocusResume = true)
    }

    private fun stopMusicInternal(clearFocusResume: Boolean) {
        if (clearFocusResume) {
            synchronized(focusLock) {
                focusPausedMusic = false
            }
        }
        val t: Thread?
        val managed: ManagedTrack?
        synchronized(musicLock) {
            musicRunning = false
            musicGen++
            t = musicThread
            musicThread = null
            managed = activeMusicTrack
            activeMusicTrack = null
        }
        // Immediately flush & stop active AudioTrack safely against worker release()
        managed?.stopAndFlush()
        t?.interrupt()
    }

    fun playJump(isDouble: Boolean = false) {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(if (isDouble) bank.jumpDouble else bank.jumpSingle)
    }

    fun playCoin(combo: Int = 1) {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.coins[(combo - 1).coerceIn(0, bank.coins.lastIndex)])
    }

    fun playStomp() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.stomp)
    }

    fun playPowerUp() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.powerUp)
    }

    fun playZap() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.zap)
    }

    fun playHit() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.hit)
    }

    fun playBossKo() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.bossKo)
    }

    fun playGameOver() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.gameOver)
    }

    fun playDash() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.dash)
    }

    fun playSlam() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.slam)
    }

    fun playRelic() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.relic)
    }

    fun playGrind() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.grind)
    }

    fun playStarCoin() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.starCoin)
    }

    fun playBoostRing() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.boostRing)
    }

    fun playGraze() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.graze)
    }

    fun playWind() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.wind)
    }

    fun playVictory() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.victory)
    }

    fun playBossAlert() {
        if (sfxMuted || released) return
        val bank = sfxBank ?: return
        enqueueSfxPcm(bank.bossAlert)
    }

    private fun bakeTone(startFreq: Float, endFreq: Float, durationSec: Float, volume: Float): ShortArray {
        val count = (sampleRateF * durationSec).toInt().coerceAtLeast(1)
        val invCount = 1f / count
        val invSr = 1f / sampleRateF
        val pcm = ShortArray(count)
        var phase = 0f
        for (i in 0 until count) {
            val t = i * invCount
            val freq = startFreq + (endFreq - startFreq) * t
            val attack = if (t < 0.04f) t / 0.04f else 1f
            val env = (1f - t).coerceIn(0f, 1f) * attack
            phase += freq * invSr
            if (phase >= 1f) phase -= 1f
            val sample = if (phase < 0.5f) 1f else -1f
            pcm[i] = (sample * volume * env * 32767f).toInt().toShort()
        }
        return pcm
    }

    private fun bakeSequence(f0s: FloatArray, f1s: FloatArray, durs: FloatArray, volume: Float): ShortArray {
        var totalSamples = 0
        for (d in durs) totalSamples += (sampleRateF * d).toInt().coerceAtLeast(1)
        val pcm = ShortArray(totalSamples)
        val invSr = 1f / sampleRateF
        var offset = 0
        for (n in durs.indices) {
            val f0 = f0s[n]
            val f1 = f1s[n]
            val count = (sampleRateF * durs[n]).toInt().coerceAtLeast(1)
            val invCount = 1f / count
            var phase = 0f
            for (i in 0 until count) {
                val t = i * invCount
                val freq = f0 + (f1 - f0) * t
                val attack = if (t < 0.05f) t / 0.05f else 1f
                val release = if (t > 0.90f) (1f - t) / 0.10f else 1f
                val env = (1f - t * 0.85f).coerceIn(0f, 1f) * attack * release
                phase += freq * invSr
                if (phase >= 1f) phase -= 1f
                val wave = if (phase < 0.5f) 1f else -1f
                if (offset + i < pcm.size) {
                    pcm[offset + i] = (wave * volume * env * 32767f).toInt().toShort()
                }
            }
            offset += count
        }
        return pcm
    }

    private fun bakeNoise(durationSec: Float, volume: Float): ShortArray {
        val count = (sampleRateF * durationSec).toInt().coerceAtLeast(1)
        val invCount = 1f / count
        val pcm = ShortArray(count)
        val rng = Random(0x51A7E)
        for (i in 0 until count) {
            val t = i * invCount
            val env = (1f - t) * (1f - t)
            val n = rng.nextFloat() * 2f - 1f
            pcm[i] = (n * volume * env * 32767f).toInt().toShort()
        }
        return pcm
    }

    /** Crisp upward high-pass noise + square whoosh for Air Dash. */
    private fun bakeDash(): ShortArray {
        val count = (sampleRateF * 0.11f).toInt().coerceAtLeast(1)
        val invCount = 1f / count
        val invSr = 1f / sampleRateF
        val pcm = ShortArray(count)
        val rng = Random(0xDA54)
        var sqPhase = 0f
        var prevNoise = 0f
        for (i in 0 until count) {
            val t = i * invCount
            val attack = if (t < 0.06f) t / 0.06f else 1f
            val env = (1f - t) * (1f - t * 0.5f) * attack
            val freq = 380f + 720f * t
            sqPhase += freq * invSr
            if (sqPhase >= 1f) sqPhase -= 1f
            val sq = if (sqPhase < 0.35f) 1f else -1f
            val rawNoise = rng.nextFloat() * 2f - 1f
            val hpNoise = (rawNoise - prevNoise) * 0.5f
            prevNoise = rawNoise
            val noiseEnv = (1f - t * 1.35f).coerceIn(0f, 1f) * attack
            val mix = sq * 0.15f * env + hpNoise * 0.18f * noiseEnv
            pcm[i] = (mix.coerceIn(-0.9f, 0.9f) * 32767f).toInt().toShort()
        }
        return pcm
    }

    /** Punchy sub-bass downward pitch sweep + impact thump for Ground Slam. */
    private fun bakeSlam(): ShortArray {
        val count = (sampleRateF * 0.20f).toInt().coerceAtLeast(1)
        val invCount = 1f / count
        val invSr = 1f / sampleRateF
        val pcm = ShortArray(count)
        val rng = Random(0x51A3)
        var subPhase = 0f
        var punchPhase = 0f
        var lpNoise = 0f
        for (i in 0 until count) {
            val t = i * invCount
            val attack = if (t < 0.02f) t / 0.02f else 1f
            val subEnv = (1f - t) * (1f - t * 0.4f) * attack
            val subFreq = 185f - 143f * (t * (2f - t))
            subPhase += subFreq * invSr
            if (subPhase >= 1f) subPhase -= 1f
            val tri = 4f * abs(subPhase - 0.5f) - 1f

            val punchFreq = 125f - 78f * t
            punchPhase += punchFreq * invSr
            if (punchPhase >= 1f) punchPhase -= 1f
            val sq = if (punchPhase < 0.5f) 1f else -1f
            val punchEnv = (1f - t * 1.6f).coerceIn(0f, 1f) * attack

            val raw = rng.nextFloat() * 2f - 1f
            lpNoise = lpNoise * 0.72f + raw * 0.28f
            val thumpEnv = (1f - t * 1.9f).coerceIn(0f, 1f) * attack

            val mix = tri * 0.28f * subEnv + sq * 0.11f * punchEnv + lpNoise * 0.19f * thumpEnv
            pcm[i] = (mix.coerceIn(-0.92f, 0.92f) * 32767f).toInt().toShort()
        }
        return pcm
    }

    private fun bakeHarmonicSequence(
        notes: FloatArray,
        harmony: FloatArray,
        durs: FloatArray,
        leadVol: Float = 0.18f,
        harmVol: Float = 0.10f,
    ): ShortArray {
        var totalSamples = 0
        for (d in durs) totalSamples += (sampleRateF * d).toInt().coerceAtLeast(1)
        val pcm = ShortArray(totalSamples)
        val invSr = 1f / sampleRateF
        var offset = 0
        for (n in durs.indices) {
            val f0 = notes[n]
            val fH = harmony[n]
            val count = (sampleRateF * durs[n]).toInt().coerceAtLeast(1)
            val invCount = 1f / count
            var phase = 0f
            var hPhase = 0f
            for (i in 0 until count) {
                val t = i * invCount
                val attack = if (t < 0.05f) t / 0.05f else 1f
                val release = if (t > 0.88f) (1f - t) / 0.12f else 1f
                val env = (1f - t * 0.65f).coerceIn(0f, 1f) * attack * release
                phase += f0 * invSr
                if (phase >= 1f) phase -= 1f
                var mix = (if (phase < 0.5f) 1f else -1f) * leadVol * env
                if (fH > 0f) {
                    hPhase += fH * invSr
                    if (hPhase >= 1f) hPhase -= 1f
                    mix += (if (hPhase < 0.25f) 1f else -1f) * harmVol * env
                }
                if (offset + i < pcm.size) {
                    pcm[offset + i] = (mix.coerceIn(-0.9f, 0.9f) * 32767f).toInt().toShort()
                }
            }
            offset += count
        }
        return pcm
    }

    /** Bright ascending 8-bit 4-note fanfare chord (C5-E5-G5-C6+E6) for Relic Draft & Pick. */
    private fun bakeRelicFanfare(): ShortArray = bakeHarmonicSequence(
        notes = floatArrayOf(523.25f, 659.25f, 783.99f, 1046.50f),
        harmony = floatArrayOf(0f, 0f, 523.25f, 1318.51f),
        durs = floatArrayOf(0.055f, 0.055f, 0.060f, 0.165f),
    )

    /** Metallic spark burst for Zip-Rail grinding. */
    private fun bakeGrind(): ShortArray {
        val count = (sampleRateF * 0.075f).toInt().coerceAtLeast(1)
        val invCount = 1f / count
        val invSr = 1f / sampleRateF
        val pcm = ShortArray(count)
        val rng = Random(0x621D)
        var phase = 0f
        var prevNoise = 0f
        for (i in 0 until count) {
            val t = i * invCount
            val attack = if (t < 0.08f) t / 0.08f else 1f
            val env = (1f - t) * attack
            val freq = 760f + 620f * t
            phase += freq * invSr
            if (phase >= 1f) phase -= 1f
            val saw = phase * 2f - 1f
            val raw = rng.nextFloat() * 2f - 1f
            val hp = (raw - prevNoise) * 0.5f
            prevNoise = raw
            val mix = saw * 0.13f * env + hp * 0.16f * env
            pcm[i] = (mix.coerceIn(-0.9f, 0.9f) * 32767f).toInt().toShort()
        }
        return pcm
    }

    /** Shimmering 3-note star arpeggio (G5-C6-G6 w/ octave sparkle) for Odyssey Star Coins. */
    private fun bakeStarCoin(): ShortArray = bakeHarmonicSequence(
        notes = floatArrayOf(783.99f, 1046.50f, 1567.98f),
        harmony = floatArrayOf(1174.66f, 1567.98f, 2093.00f),
        durs = floatArrayOf(0.055f, 0.060f, 0.155f),
        leadVol = 0.19f,
        harmVol = 0.11f,
    )

    /** Filtered airy wind whoosh for World 8 Astral Wind Gusts. */
    private fun bakeWind(): ShortArray {
        val count = (sampleRateF * 0.24f).toInt().coerceAtLeast(1)
        val invCount = 1f / count
        val invSr = 1f / sampleRateF
        val pcm = ShortArray(count)
        val rng = Random(0xA14D)
        var lp1 = 0f
        var lp2 = 0f
        var whistlePhase = 0f
        for (i in 0 until count) {
            val t = i * invCount
            val env = (if (t < 0.25f) t / 0.25f else (1f - (t - 0.25f) / 0.75f)).coerceIn(0f, 1f)
            val raw = rng.nextFloat() * 2f - 1f
            // Simple resonant band-pass via cascaded 1-pole difference
            lp1 = lp1 * 0.86f + raw * 0.14f
            lp2 = lp2 * 0.96f + lp1 * 0.04f
            val bpNoise = lp1 - lp2
            val whistleFreq = 260f + 260f * env
            whistlePhase += whistleFreq * invSr
            if (whistlePhase >= 1f) whistlePhase -= 1f
            val tri = 4f * abs(whistlePhase - 0.5f) - 1f
            val mix = bpNoise * 0.42f * env + tri * 0.09f * env
            pcm[i] = (mix.coerceIn(-0.9f, 0.9f) * 32767f).toInt().toShort()
        }
        return pcm
    }

    /** Heroic 6-note Odyssey victory fanfare (C5-E5-G5-C6-E6-G6). */
    private fun bakeVictory(): ShortArray = bakeHarmonicSequence(
        notes = floatArrayOf(523.25f, 659.25f, 783.99f, 1046.50f, 1318.51f, 1567.98f),
        harmony = floatArrayOf(0f, 0f, 523.25f, 659.25f, 783.99f, 1046.50f),
        durs = floatArrayOf(0.075f, 0.075f, 0.080f, 0.095f, 0.105f, 0.260f),
        leadVol = 0.20f,
        harmVol = 0.11f,
    )

    /** Urgent 2-pulse warning siren for Omega Eclipse boss phase transitions. */
    private fun bakeBossAlert(): ShortArray = bakeSequence(
        f0s = floatArrayOf(587.33f, 659.25f),
        f1s = floatArrayOf(987.77f, 1174.66f),
        durs = floatArrayOf(0.095f, 0.135f),
        volume = 0.23f,
    )

    private fun enqueueSfxPcm(pcm: ShortArray) {
        if (released) return
        if (!hasAudioFocus && !ensureAudioFocus()) return
        synchronized(sfxLock) {
            if (released || sfxMuted) return
            if (activeVoices.size >= 8) {
                activeVoices.removeAt(0)
            }
            activeVoices.add(SfxVoice(pcm))
            if (!sfxRunning) {
                startSfxMixerLocked()
            }
        }
    }

    private fun startSfxMixerLocked() {
        sfxRunning = true
        val myGen = ++sfxGen
        sfxThread = Thread {
            runCatching { Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO) }
            var managed: ManagedTrack? = null
            try {
                val chunkSamples = (sampleRate / 50).coerceAtLeast(256) // ~20ms low-latency mixing slice
                val minBuf = AudioTrack.getMinBufferSize(
                    sampleRate,
                    AudioFormat.CHANNEL_OUT_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                )
                if (minBuf <= 0) return@Thread

                val bufBytes = maxOf(minBuf, chunkSamples * 4)
                val track = AudioTrack.Builder()
                    .setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_GAME)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build(),
                    )
                    .setAudioFormat(
                        AudioFormat.Builder()
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setSampleRate(sampleRate)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                            .build(),
                    )
                    .setBufferSizeInBytes(bufBytes)
                    .setTransferMode(AudioTrack.MODE_STREAM)
                    .setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY)
                    .build()
                managed = ManagedTrack(track)
                if (track.state != AudioTrack.STATE_INITIALIZED) return@Thread

                synchronized(sfxLock) {
                    if (sfxGen != myGen || !sfxRunning || released) return@Thread
                    activeSfxTrack = managed
                }
                track.play()

                val mixBuf = ShortArray(chunkSamples)
                var silentChunks = 0
                while (sfxRunning && sfxGen == myGen && !released) {
                    var hasAudio = false
                    val gain = duckGain
                    synchronized(sfxLock) {
                        if (activeVoices.isNotEmpty() && !sfxMuted) {
                            hasAudio = true
                            for (i in 0 until chunkSamples) {
                                var sum = 0
                                for (vIdx in activeVoices.lastIndex downTo 0) {
                                    val v = activeVoices[vIdx]
                                    if (v.pos < v.pcm.size) {
                                        sum += v.pcm[v.pos++].toInt()
                                    } else {
                                        activeVoices.removeAt(vIdx)
                                    }
                                }
                                // Smooth tanh soft-limiter prevents harsh clipping when multiple SFX overlap
                                val norm = (sum * (1f / 32768f)) * gain
                                val limited = tanh(norm)
                                mixBuf[i] = (limited * 32767f).toInt()
                                    .coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt())
                                    .toShort()
                            }
                        } else {
                            if (sfxMuted) activeVoices.clear()
                            mixBuf.fill(0)
                        }
                    }
                    if (sfxGen != myGen || !sfxRunning || released) break
                    if (hasAudio) {
                        silentChunks = 0
                        val written = track.write(mixBuf, 0, mixBuf.size)
                        if (written < 0) break
                    } else {
                        silentChunks++
                        if (silentChunks > 75) {
                            // Auto-sleep after ~1.5s of silence to save battery
                            val shouldExit = synchronized(sfxLock) {
                                if (activeVoices.isEmpty() && sfxGen == myGen) {
                                    sfxRunning = false
                                    sfxThread = null
                                    true
                                } else {
                                    false
                                }
                            }
                            if (shouldExit) break
                        } else {
                            val written = track.write(mixBuf, 0, mixBuf.size)
                            if (written < 0) break
                        }
                    }
                }
            } catch (_: Throwable) {
            } finally {
                synchronized(sfxLock) {
                    if (activeSfxTrack === managed) activeSfxTrack = null
                    if (sfxGen == myGen) {
                        sfxRunning = false
                        sfxThread = null
                    }
                }
                managed?.releaseSafely()
            }
        }.apply {
            name = "PixelStrideSfxMixer-$myGen"
            isDaemon = true
            start()
        }
    }

    private fun stopSfxMixer() {
        val t: Thread?
        val managed: ManagedTrack?
        synchronized(sfxLock) {
            sfxRunning = false
            sfxGen++
            activeVoices.clear()
            t = sfxThread
            sfxThread = null
            managed = activeSfxTrack
            activeSfxTrack = null
        }
        managed?.stopAndFlush()
        t?.interrupt()
    }

    /**
     * Stops both music and SFX mixer, abandons AudioFocus, and unregisters noisy output receiver.
     */
    fun pauseAll() {
        stopMusic()
        stopSfxMixer()
        abandonAudioFocus()
        unregisterNoisyReceiver()
    }

    fun release() {
        released = true
        onAudioBecomingNoisy = null
        pauseAll()
    }
}
