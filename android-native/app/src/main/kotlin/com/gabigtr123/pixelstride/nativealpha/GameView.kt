package com.gabigtr123.pixelstride.nativealpha

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Rect
import android.graphics.Typeface
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.Choreographer
import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import android.view.accessibility.AccessibilityEvent
import android.widget.Button
import androidx.core.content.res.ResourcesCompat
import androidx.core.view.ViewCompat
import androidx.core.view.accessibility.AccessibilityNodeInfoCompat
import androidx.customview.widget.ExploreByTouchHelper
import java.time.LocalDate
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import kotlin.math.abs
import kotlin.math.roundToInt

class GameView(context: Context) : SurfaceView(context), SurfaceHolder.Callback, EngineFeedback {
    companion object {
        private const val LIVE_WEATHER_TTL_MS = 3L * 60L * 60L * 1000L // 3 hours
        private const val TOAST_VIRTUAL_ID = 10_000
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val prefs = context.getSharedPreferences("pixel_stride_native_v4", Context.MODE_PRIVATE)
    private val meta = MetaProgressionManager(prefs)
    private val synth = ChiptuneSynth(context.applicationContext)
    private val engine = GameEngine(this)
    private val displayFont = ResourcesCompat.getFont(context, R.font.press_start_2p)
        ?: Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
    private val uiFont = ResourcesCompat.getFont(context, R.font.silkscreen)
        ?: Typeface.create(Typeface.MONOSPACE, Typeface.NORMAL)
    private val renderer = GameRenderer(displayFont, uiFont, context.assets)

    private val runCardExecutor: ExecutorService = Executors.newSingleThreadExecutor { r ->
        Thread(r, "PixelStride-RunCard").apply { isDaemon = true }
    }

    @Volatile
    private var destroyed = false
    @Volatile
    private var hostResumed = false
    @Volatile
    private var surfaceReady = false
    @Volatile
    private var running = false
    @Volatile
    private var frameCallbackScheduled = false
    @Volatile
    private var renderDirty = true

    private var lastFrameNs: Long = 0L
    private var lastObservedPhase: GamePhase = engine.phase
    private var runCardPreview: Bitmap? = null
    private var lastGhostCode: String? = null
    private var shopTab: ShopTab = ShopTab.WARDROBE
    private var trophyPage: Int = 0
    private var hapticsEnabled: Boolean = true
    private var swipeEnabled: Boolean = true
    private var lang: AppLang = AppLang.EN
    private var leftHanded: Boolean = false
    private var showTouchButtons: Boolean = true
    private var liveWeatherFetchedAtMs: Long = 0L

    private val cachedVibrator: Vibrator? by lazy {
        runCatching {
            context.applicationContext.getSystemService(VibratorManager::class.java)?.defaultVibrator
        }.getOrNull()
    }

    private val touchVibrationAttributes: VibrationAttributes by lazy {
        VibrationAttributes.createForUsage(VibrationAttributes.USAGE_TOUCH)
    }

    private val initialDensity = resources.displayMetrics.density.coerceAtLeast(1f)
    var insetTopPx: Float = 24f * initialDensity
    var insetBottomPx: Float = 16f * initialDensity
    var insetLeftPx: Float = 0f
    var insetRightPx: Float = 0f
    var onRequestGpsLocation: (() -> Unit)? = null
    var onPhaseChanged: ((GamePhase) -> Unit)? = null

    val currentPhase: GamePhase
        get() = synchronized(engine) { engine.phase }

    @Volatile
    private var cardExportBusy: Boolean = false

    private var duckPointerId: Int = MotionEvent.INVALID_POINTER_ID
    private var jumpPointerId: Int = MotionEvent.INVALID_POINTER_ID
    private var swipePointerId: Int = MotionEvent.INVALID_POINTER_ID
    private var swipeStartX: Float = 0f
    private var swipeStartY: Float = 0f
    private var swipeStartTimeMs: Long = 0L
    private var swipeTriggered: Boolean = false
    private var swipeInitiatedJump: Boolean = false

    private var pressedButton: HitButton? = null
    private var pressedPointerId: Int = MotionEvent.INVALID_POINTER_ID
    private var pendingOutsideModalDismissPointerId: Int = MotionEvent.INVALID_POINTER_ID

    private var hatUpPressed: Boolean = false
    private var hatDownPressed: Boolean = false

    private val accessibilityHelper = GameAccessibilityHelper()

    init {
        holder.addCallback(this)
        isFocusable = true
        isFocusableInTouchMode = true
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
        renderer.displayDensity = resources.displayMetrics.density
        ViewCompat.setAccessibilityDelegate(this, accessibilityHelper)

        synth.onAudioBecomingNoisy = {
            mainHandler.post {
                if (destroyed) return@post
                synchronized(engine) {
                    if (engine.phase == GamePhase.PLAYING) {
                        resetTouchPointersLocked()
                        engine.phase = GamePhase.PAUSED
                        syncPhaseTransitionLocked()
                    }
                }
                requestRender()
            }
        }

        loadSave()
        lastObservedPhase = engine.phase
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        requestFocus()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        synchronized(engine) {
            renderer.displayDensity = resources.displayMetrics.density
            if (w > 0 && h > 0) {
                engine.configureViewport(isPortrait = h >= w)
            }
            renderDirty = true
        }
        requestRender()
    }

    override fun onConfigurationChanged(newConfig: Configuration?) {
        super.onConfigurationChanged(newConfig)
        synchronized(engine) {
            renderer.displayDensity = resources.displayMetrics.density
            renderDirty = true
        }
        requestRender()
    }

    fun updateInsets(top: Float, bottom: Float, left: Float, right: Float) {
        synchronized(engine) {
            insetTopPx = top
            insetBottomPx = bottom
            insetLeftPx = left
            insetRightPx = right
            renderDirty = true
        }
        requestRender()
    }

    private inline fun <reified T : Enum<T>> loadEnumOrNull(
        nameKey: String,
        ordinalKey: String,
    ): T? {
        prefs.getString(nameKey, null)?.let { savedName ->
            runCatching { enumValueOf<T>(savedName) }.getOrNull()?.let { return it }
        }
        if (prefs.contains(ordinalKey)) {
            val ord = prefs.getInt(ordinalKey, -1)
            enumValues<T>().getOrNull(ord)?.let { return it }
        }
        return null
    }

    private inline fun <reified T : Enum<T>> loadEnum(
        nameKey: String,
        ordinalKey: String,
        default: T,
    ): T = loadEnumOrNull<T>(nameKey, ordinalKey) ?: default

    private fun loadSave() {
        synchronized(engine) {
            engine.bestScore = prefs.getInt("best_score", 0)
            var anyModeBest = false
            for (m in GameMode.entries) {
                val v = prefs.getInt("best_score_${m.name}", 0).coerceAtLeast(0)
                engine.modeBestScores[m] = v
                if (v > 0) anyModeBest = true
            }
            if (!anyModeBest && engine.bestScore > 0) {
                engine.modeBestScores[GameMode.ENDLESS] = engine.bestScore
            }
            engine.bestDistance = prefs.getInt("best_distance", 0)
            engine.totalCoins = prefs.getInt("total_coins", 0)
            val savedHero = loadEnum("hero_name", "hero_ordinal", HeroId.STRIDE)
            engine.hero = if (meta.isHeroOwned(savedHero)) savedHero else HeroId.STRIDE
            engine.pet = loadEnum("pet_name", "pet_ordinal", PetId.NONE)
            engine.mode = loadEnum("mode_name", "mode_ordinal", GameMode.ENDLESS)
            engine.timeOfDayMode = loadEnum("tod_name", "tod_ordinal", TimeOfDayMode.AUTO)
            engine.weatherSource = loadEnum("wx_src_name", "wx_src_ordinal", WeatherSource.AUTO)
            engine.manualWeather = loadEnum("wx_man_name", "wx_man_ordinal", WeatherCondition.RAIN)

            val savedLiveWeather = loadEnumOrNull<WeatherCondition>("wx_live_name", "wx_live_ordinal")
            val savedFetchedAt = prefs.getLong("wx_live_fetched_at", 0L)
            val nowMs = System.currentTimeMillis()
            val liveFresh = savedLiveWeather != null &&
                savedFetchedAt > 0L &&
                (nowMs - savedFetchedAt) in 0L..LIVE_WEATHER_TTL_MS

            if (liveFresh) {
                engine.liveWeather = savedLiveWeather
                liveWeatherFetchedAtMs = savedFetchedAt
                engine.liveIsDay = if (prefs.contains("wx_live_is_day")) prefs.getBoolean("wx_live_is_day", true) else null
                engine.liveTemperatureC = if (prefs.contains("wx_live_temp_c")) prefs.getInt("wx_live_temp_c", 20) else null
                engine.liveLocationName = prefs.getString("wx_live_location", "") ?: ""
            } else {
                engine.liveWeather = null
                liveWeatherFetchedAtMs = 0L
                if (engine.weatherSource == WeatherSource.LIVE) {
                    engine.weatherSource = WeatherSource.AUTO
                }
            }

            engine.hat = meta.equippedHat
            engine.cape = meta.equippedCape
            engine.trailId = meta.equippedTrail
            engine.customHero = meta.customHero
            engine.themeMode = when {
                prefs.contains("theme_mode_name") || prefs.contains("theme_mode_ordinal") ->
                    loadEnum("theme_mode_name", "theme_mode_ordinal", ThemeMode.CLASSIC)
                prefs.getBoolean("winter_theme", false) -> ThemeMode.WINTER
                else -> ThemeMode.CLASSIC
            }
            engine.render3D = prefs.getBoolean("render_3d", false)
            engine.camera3D = loadEnum("camera_3d_name", "camera_3d_ordinal", Camera3DMode.DIORAMA)
            synth.setChristmasMode(engine.christmasTheme)
            synth.setNeonMode(engine.neonTheme)
            synth.setPlasticMode(engine.plasticTheme)
            synth.jukeboxOverride = meta.selectedMusicTrack
            val legacyMuted = prefs.getBoolean("muted", false)
            synth.musicMuted = prefs.getBoolean("music_muted", legacyMuted)
            synth.sfxMuted = prefs.getBoolean("sfx_muted", legacyMuted)
            hapticsEnabled = prefs.getBoolean("haptics_enabled", true)
            swipeEnabled = prefs.getBoolean("swipe_enabled", true)
            lang = if (prefs.contains("lang_name") || prefs.contains("lang_ordinal")) {
                loadEnum("lang_name", "lang_ordinal", AppLang.EN)
            } else {
                AppLang.defaultForLocale()
            }
            leftHanded = prefs.getBoolean("left_handed", false)
            showTouchButtons = prefs.getBoolean("show_touch_buttons", true)
            if (!showTouchButtons && !swipeEnabled) {
                swipeEnabled = true
            }
        }
    }

    private fun persistSave(saveMeta: Boolean = true) {
        synchronized(engine) {
            val editor = prefs.edit()
                .putInt("best_score", engine.bestScore)
                .putInt("best_distance", engine.bestDistance)
                .putInt("total_coins", engine.totalCoins)
            for (m in GameMode.entries) {
                editor.putInt("best_score_${m.name}", engine.bestScoreForMode(m))
            }
            val heroToPersist = if (meta.isHeroOwned(engine.hero)) engine.hero else HeroId.STRIDE
            editor
                .putString("hero_name", heroToPersist.name)
                .putString("pet_name", engine.pet.name)
                .putString("mode_name", engine.mode.name)
                .putString("tod_name", engine.timeOfDayMode.name)
                .putString("wx_src_name", engine.weatherSource.name)
                .putString("wx_man_name", engine.manualWeather.name)
                .putString("theme_mode_name", engine.themeMode.name)
                .putBoolean("winter_theme", engine.winterTheme)
                .putBoolean("render_3d", engine.render3D)
                .putString("camera_3d_name", engine.camera3D.name)
                .putBoolean("muted", synth.muted)
                .putBoolean("music_muted", synth.musicMuted)
                .putBoolean("sfx_muted", synth.sfxMuted)
                .putBoolean("haptics_enabled", hapticsEnabled)
                .putBoolean("swipe_enabled", swipeEnabled)
                .putString("lang_name", lang.name)
                .putBoolean("left_handed", leftHanded)
                .putBoolean("show_touch_buttons", showTouchButtons)
            val liveWx = engine.liveWeather
            if (liveWx != null && liveWeatherFetchedAtMs > 0L) {
                editor.putString("wx_live_name", liveWx.name)
                editor.putLong("wx_live_fetched_at", liveWeatherFetchedAtMs)
                engine.liveIsDay?.let { editor.putBoolean("wx_live_is_day", it) }
                engine.liveTemperatureC?.let { editor.putInt("wx_live_temp_c", it) }
                editor.putString("wx_live_location", engine.liveLocationName)
            } else {
                editor
                    .remove("wx_live_name")
                    .remove("wx_live_ordinal")
                    .remove("wx_live_fetched_at")
                    .remove("wx_live_is_day")
                    .remove("wx_live_temp_c")
                    .remove("wx_live_location")
            }
            editor.apply()
            if (saveMeta) {
                meta.save()
            }
        }
        PixelStrideWidgets.requestUpdateAll(context)
    }

    private fun vibrateNow(ms: Long, amplitude: Int = 80) {
        if (!hapticsEnabled || destroyed) return
        val vib = cachedVibrator ?: return
        runCatching {
            if (!vib.hasVibrator()) return
            val amp = if (vib.hasAmplitudeControl()) {
                amplitude.coerceIn(1, 255)
            } else {
                VibrationEffect.DEFAULT_AMPLITUDE
            }
            vib.vibrate(VibrationEffect.createOneShot(ms, amp), touchVibrationAttributes)
        }
    }

    private fun vibrate(ms: Long, amplitude: Int = 80) {
        if (!hapticsEnabled || destroyed) return
        if (Thread.holdsLock(engine)) {
            mainHandler.post { vibrateNow(ms, amplitude) }
        } else {
            vibrateNow(ms, amplitude)
        }
    }

    private fun syncPhaseTransitionLocked() {
        val current = engine.phase
        if (current != lastObservedPhase) {
            lastObservedPhase = current
            renderer.clearHitTargets()
            pressedButton = null
            pressedPointerId = MotionEvent.INVALID_POINTER_ID
            pendingOutsideModalDismissPointerId = MotionEvent.INVALID_POINTER_ID
            renderDirty = true
            mainHandler.post {
                if (destroyed) return@post
                onPhaseChanged?.invoke(current)
                accessibilityHelper.invalidateRoot()
            }
        }
    }

    override fun surfaceCreated(holder: SurfaceHolder) {
        surfaceReady = true
        synchronized(engine) {
            renderer.displayDensity = resources.displayMetrics.density
            if (width > 0 && height > 0) {
                engine.configureViewport(isPortrait = height >= width)
            }
            renderDirty = true
        }
        if (hostResumed) {
            startLoop()
        } else {
            renderCurrentFrame()
        }
    }

    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
        surfaceReady = true
        synchronized(engine) {
            renderer.displayDensity = resources.displayMetrics.density
            if (width > 0 && height > 0) {
                engine.configureViewport(isPortrait = height >= width)
            }
            renderDirty = true
        }
        if (hostResumed) {
            if (!running) startLoop() else requestRender()
        } else {
            renderCurrentFrame()
        }
    }

    override fun surfaceDestroyed(holder: SurfaceHolder) {
        surfaceReady = false
        stopLoop()
    }

    private fun resetTouchPointersLocked() {
        duckPointerId = MotionEvent.INVALID_POINTER_ID
        jumpPointerId = MotionEvent.INVALID_POINTER_ID
        swipePointerId = MotionEvent.INVALID_POINTER_ID
        swipeTriggered = false
        swipeInitiatedJump = false
        pressedButton = null
        pressedPointerId = MotionEvent.INVALID_POINTER_ID
        pendingOutsideModalDismissPointerId = MotionEvent.INVALID_POINTER_ID
        hatUpPressed = false
        hatDownPressed = false
        engine.releaseJump()
        engine.setDuck(false)
    }

    fun handleBackPress(): Boolean {
        val handled = synchronized(engine) {
            renderDirty = true
            val res = when (engine.phase) {
                GamePhase.SHOP, GamePhase.CREATOR, GamePhase.DAILY, GamePhase.TROPHY, GamePhase.WEATHER, GamePhase.WORLD_MAP -> {
                    engine.phase = GamePhase.TITLE
                    true
                }
                GamePhase.RUN_CARD -> {
                    engine.phase = GamePhase.GAME_OVER
                    true
                }
                GamePhase.PLAYING -> {
                    resetTouchPointersLocked()
                    engine.phase = GamePhase.PAUSED
                    synth.stopMusic()
                    true
                }
                GamePhase.PAUSED -> {
                    engine.phase = GamePhase.PLAYING
                    synth.startMusic()
                    true
                }
                GamePhase.PERK_DRAFT -> {
                    showToastLocked(Strings.pickRelicToContinue(lang))
                    vibrate(10, 50)
                    true
                }
                GamePhase.GAME_OVER -> {
                    runCardPreview?.recycle()
                    runCardPreview = null
                    engine.returnToTitle()
                    true
                }
                GamePhase.TITLE -> false
            }
            syncPhaseTransitionLocked()
            res
        }
        if (handled) requestRender()
        return handled
    }

    fun onHostResume() {
        if (destroyed) return
        hostResumed = true
        requestFocus()
        synchronized(engine) {
            meta.ensureDailyState()
            renderer.displayDensity = resources.displayMetrics.density
            renderDirty = true
        }
        if (surfaceReady && holder.surface?.isValid == true) {
            startLoop()
        }
    }

    fun onHostPause() {
        hostResumed = false
        var shouldDrawPausedFrame = false
        synchronized(engine) {
            resetTouchPointersLocked()
            if (engine.phase == GamePhase.PLAYING) {
                engine.phase = GamePhase.PAUSED
                syncPhaseTransitionLocked()
                shouldDrawPausedFrame = true
            }
            renderDirty = true
        }
        stopLoop()
        if (shouldDrawPausedFrame && surfaceReady && holder.surface?.isValid == true) {
            renderCurrentFrame()
        }
        synth.pauseAll()
        persistSave(saveMeta = true)
    }

    fun onHostDestroy() {
        destroyed = true
        hostResumed = false
        surfaceReady = false
        stopLoop()
        WeatherService.cancelAll()
        onRequestGpsLocation = null
        onPhaseChanged = null
        synth.onAudioBecomingNoisy = null
        holder.removeCallback(this)
        mainHandler.removeCallbacksAndMessages(null)
        runCardExecutor.shutdownNow()
        synchronized(engine) {
            runCardPreview?.recycle()
            runCardPreview = null
            renderer.releaseTransientCaches()
        }
        synth.release()
    }

    fun onHostStop() {
        if (destroyed) return
        synchronized(engine) {
            renderer.releaseTransientCaches()
            renderDirty = true
        }
        PixelStrideWidgets.requestUpdateAll(context)
    }

    fun onTrimMemoryLevel(level: Int) {
        if (destroyed) return
        val action = Android18Compat.classifyTrimMemoryLevel(level)
        if (action == Android18Compat.MemoryTrimAction.NONE) return
        synchronized(engine) {
            renderer.releaseTransientCaches()
            if (action == Android18Compat.MemoryTrimAction.RELEASE_ALL_CACHES && engine.phase != GamePhase.RUN_CARD) {
                runCardPreview?.recycle()
                runCardPreview = null
            }
            renderDirty = true
        }
    }

    fun handleWidgetLaunchAction(action: WidgetLaunchAction) {
        if (destroyed) return
        synchronized(engine) {
            renderDirty = true
            when (action) {
                WidgetLaunchAction.PLAY_ENDLESS -> {
                    engine.mode = GameMode.ENDLESS
                    beginRunLocked()
                }
                WidgetLaunchAction.PLAY_DAILY -> {
                    engine.mode = GameMode.DAILY
                    beginRunLocked()
                }
                WidgetLaunchAction.OPEN_MISSIONS -> {
                    if (engine.phase == GamePhase.PLAYING) {
                        synth.stopMusic()
                    }
                    meta.ensureDailyState()
                    engine.phase = GamePhase.DAILY
                    syncPhaseTransitionLocked()
                }
                WidgetLaunchAction.OPEN_ODYSSEY -> {
                    if (engine.phase == GamePhase.PLAYING) {
                        synth.stopMusic()
                    }
                    engine.phase = GamePhase.WORLD_MAP
                    syncPhaseTransitionLocked()
                }
            }
        }
        requestRender()
    }

    fun onLocationPermissionResult(granted: Boolean) {
        if (destroyed) return
        if (!granted) {
            synchronized(engine) {
                engine.weatherStatusMsg = Strings.locationDenied(lang)
                renderDirty = true
            }
            requestRender()
            return
        }
        synchronized(engine) {
            engine.weatherStatusMsg = Strings.gettingGpsFix(lang)
            renderDirty = true
        }
        requestRender()
        WeatherService.requestCurrentLocation(
            context = context,
            onLocation = { loc ->
                mainHandler.post {
                    if (destroyed) return@post
                    syncWeatherForCoords(loc.latitude, loc.longitude, Strings.myLocationLabel(lang))
                }
            },
            onError = { errMsg ->
                mainHandler.post {
                    if (destroyed) return@post
                    synchronized(engine) {
                        engine.weatherStatusMsg = errMsg
                        renderDirty = true
                    }
                    requestRender()
                }
            },
        )
    }

    private fun syncWeatherForCoords(lat: Double, lon: Double, label: String) {
        if (destroyed) return
        synchronized(engine) {
            engine.weatherStatusMsg = Strings.syncingLocation(lang, label)
            renderDirty = true
        }
        requestRender()
        WeatherService.fetchAsync(
            lat = lat,
            lon = lon,
            label = label,
            onSuccess = { res ->
                mainHandler.post {
                    if (destroyed) return@post
                    synchronized(engine) {
                        engine.weatherSource = WeatherSource.LIVE
                        engine.liveWeather = res.condition
                        engine.liveIsDay = res.isDay
                        engine.liveTemperatureC = res.temperatureC
                        engine.liveLocationName = res.locationLabel
                        engine.weatherEngine.liveWindKmh = res.windSpeedKmh
                        engine.weatherEngine.livePrecipMm = res.precipitationMm
                        liveWeatherFetchedAtMs = System.currentTimeMillis()
                        engine.weatherStatusMsg = Strings.liveWeatherStatus(
                            lang,
                            res.locationLabel,
                            res.condition.label,
                            res.temperatureC,
                            res.isDay,
                        )
                        renderDirty = true
                        persistSave(saveMeta = false)
                    }
                    requestRender()
                }
            },
            onError = { errMsg ->
                mainHandler.post {
                    if (destroyed) return@post
                    synchronized(engine) {
                        engine.weatherStatusMsg = errMsg
                        renderDirty = true
                    }
                    requestRender()
                }
            },
        )
    }

    private fun renderCurrentFrame() {
        if (destroyed || !surfaceReady || holder.surface?.isValid != true || width <= 0 || height <= 0) return
        val canvas = runCatching { holder.lockHardwareCanvas() }.getOrNull()
            ?: runCatching { holder.lockCanvas() }.getOrNull()
            ?: return
        try {
            synchronized(engine) {
                renderer.render(
                    canvas = canvas,
                    viewWidth = width,
                    viewHeight = height,
                    insetTopPx = insetTopPx,
                    insetBottomPx = insetBottomPx,
                    engine = engine,
                    meta = meta,
                    shopTab = shopTab,
                    trophyPage = trophyPage,
                    muted = synth.muted,
                    runCardPreview = runCardPreview,
                    musicMuted = synth.musicMuted,
                    sfxMuted = synth.sfxMuted,
                    hapticsEnabled = hapticsEnabled,
                    swipeEnabled = swipeEnabled,
                    lang = lang,
                    leftHanded = leftHanded,
                    showTouchButtons = showTouchButtons,
                    insetLeftPx = insetLeftPx,
                    insetRightPx = insetRightPx,
                )
                renderDirty = false
            }
        } finally {
            runCatching { holder.unlockCanvasAndPost(canvas) }
        }
    }

    private val frameCallback = object : Choreographer.FrameCallback {
        override fun doFrame(frameTimeNanos: Long) {
            frameCallbackScheduled = false
            if (!running || destroyed) return
            val dt = if (lastFrameNs == 0L) 0.016f else ((frameTimeNanos - lastFrameNs) / 1_000_000_000f).coerceIn(0f, 0.05f)
            lastFrameNs = frameTimeNanos

            var shouldRender = true
            var keepLooping = true
            synchronized(engine) {
                val wasShaking = engine.screenShake > 0f
                engine.update(dt)
                if (wasShaking) renderDirty = true
                syncPhaseTransitionLocked()
                if (renderer.toastTimer > 0f) {
                    renderer.toastTimer = (renderer.toastTimer - dt).coerceAtLeast(0f)
                    if (renderer.toastTimer <= 0f) {
                        renderer.toastMessage = null
                        mainHandler.post { if (!destroyed) accessibilityHelper.invalidateRoot() }
                    }
                    renderDirty = true
                }
                val isStaticPhase = engine.phase == GamePhase.PAUSED ||
                    engine.phase == GamePhase.PERK_DRAFT ||
                    engine.phase == GamePhase.RUN_CARD ||
                    engine.phase == GamePhase.WORLD_MAP ||
                    (engine.phase == GamePhase.GAME_OVER && engine.screenShake <= 0f && renderer.toastTimer <= 0f)
                if (isStaticPhase && !renderDirty) {
                    shouldRender = false
                    keepLooping = false
                } else {
                    keepLooping = !isStaticPhase
                }
            }

            if (shouldRender) {
                renderCurrentFrame()
            }

            val scheduleNext = running && !destroyed && (
                keepLooping || synchronized(engine) { renderDirty || renderer.toastTimer > 0f }
                )
            if (scheduleNext) {
                scheduleNextFrame()
            } else {
                // Parked on a static screen: 0Hz Choreographer wakeups until requestRender() wakes us
                lastFrameNs = 0L
            }
        }
    }

    private fun scheduleNextFrame() {
        if (!running || destroyed || frameCallbackScheduled) return
        frameCallbackScheduled = true
        Choreographer.getInstance().postFrameCallback(frameCallback)
    }

    private fun requestRender() {
        renderDirty = true
        if (destroyed || !surfaceReady) return
        if (running) {
            if (Looper.myLooper() == Looper.getMainLooper()) {
                scheduleNextFrame()
            } else {
                mainHandler.post { if (running && !destroyed) scheduleNextFrame() }
            }
        } else if (!hostResumed) {
            if (Looper.myLooper() == Looper.getMainLooper()) {
                renderCurrentFrame()
            } else {
                mainHandler.post { if (!destroyed && surfaceReady && !running) renderCurrentFrame() }
            }
        }
    }

    private val startLoopRunnable = Runnable {
        if (running && !destroyed && surfaceReady && hostResumed) {
            Choreographer.getInstance().removeFrameCallback(frameCallback)
            frameCallbackScheduled = false
            scheduleNextFrame()
        }
    }

    private fun startLoop() {
        if (destroyed || !surfaceReady || !hostResumed) return
        if (running) {
            requestRender()
            return
        }
        running = true
        renderDirty = true
        lastFrameNs = 0L
        if (Looper.myLooper() == Looper.getMainLooper()) {
            Choreographer.getInstance().removeFrameCallback(frameCallback)
            frameCallbackScheduled = false
            scheduleNextFrame()
        } else {
            mainHandler.removeCallbacks(startLoopRunnable)
            mainHandler.post(startLoopRunnable)
        }
    }

    private fun stopLoop() {
        running = false
        frameCallbackScheduled = false
        mainHandler.removeCallbacks(startLoopRunnable)
        if (Looper.myLooper() == Looper.getMainLooper()) {
            Choreographer.getInstance().removeFrameCallback(frameCallback)
        } else {
            mainHandler.post { Choreographer.getInstance().removeFrameCallback(frameCallback) }
        }
    }

    private fun beginRunLocked() {
        if (engine.mode == GameMode.ODYSSEY) {
            val stage = if (engine.odysseyStage in 1..OdysseyCampaign.STAGE_COUNT) engine.odysseyStage else 1
            startOdysseyStageLocked(stage)
            return
        }
        resetTouchPointersLocked()
        runCardPreview?.recycle()
        runCardPreview = null
        engine.activeGhost = null
        val baseLoadout = meta.buildRunLoadout(engine.mode)
        val loadout = if (engine.mode == GameMode.DAILY) {
            val pbGhost = meta.getGhost(GhostReplayCodec.dailyGhostKey(LocalDate.now().toString()))
            baseLoadout.copy(ghost = pbGhost)
        } else {
            baseLoadout
        }
        engine.startNewRun(loadout)
        syncPhaseTransitionLocked()
        renderDirty = true
        persistSave(saveMeta = false)
        syncMusicForActiveRunLocked()
    }

    private fun startOdysseyStageLocked(stage: Int) {
        if (stage !in 1..OdysseyCampaign.STAGE_COUNT) return
        if (!meta.isOdysseyStageUnlocked(stage)) {
            showToastLocked(Strings.stageLocked(lang))
            vibrate(10, 50)
            return
        }
        resetTouchPointersLocked()
        runCardPreview?.recycle()
        runCardPreview = null
        engine.activeGhost = null
        val pbGhost = meta.getGhost(GhostReplayCodec.odysseyGhostKey(stage))
        val loadout = meta.buildRunLoadout(GameMode.ODYSSEY).copy(ghost = pbGhost)
        val remix = meta.odysseyPlusUnlocked && renderer.odysseyRemixEnabled
        engine.startOdysseyStage(stage, loadout, remix = remix)
        syncPhaseTransitionLocked()
        renderDirty = true
        persistSave(saveMeta = false)
        syncMusicForActiveRunLocked()
    }

    private fun syncMusicForActiveRunLocked() {
        synth.setBiome(engine.zoneIndex)
        synth.setChristmasMode(engine.christmasTheme)
        synth.setNeonMode(engine.neonTheme)
        synth.setPlasticMode(engine.plasticTheme)
        synth.isOmegaBossActive = engine.activeBoss?.kind == BossKind.OMEGA_ECLIPSE
        synth.setBossMode(engine.activeBoss != null)
        synth.startMusic()
    }

    override fun performClick(): Boolean {
        super.performClick()
        return true
    }

    override fun dispatchHoverEvent(event: MotionEvent): Boolean {
        if (accessibilityHelper.dispatchHoverEvent(event)) return true
        return super.dispatchHoverEvent(event)
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (Android18Compat.isSystemMetaNavigationEvent(event)) {
            return super.dispatchKeyEvent(event)
        }
        if (currentPhase != GamePhase.PLAYING && accessibilityHelper.dispatchKeyEvent(event)) {
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    override fun onFocusChanged(gainFocus: Boolean, direction: Int, previouslyFocusedRect: Rect?) {
        super.onFocusChanged(gainFocus, direction, previouslyFocusedRect)
        accessibilityHelper.onFocusChanged(gainFocus, direction, previouslyFocusedRect)
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        val action = event.actionMasked
        val index = event.actionIndex
        val pointerId = event.getPointerId(index)
        val x = event.getX(index)
        val y = event.getY(index)

        var triggerPerformClick = false
        var pendingVibeMs = 0L
        var pendingVibeAmp = 0

        synchronized(engine) {
            when (action) {
                MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> {
                    renderDirty = true
                    var consumedByUi = false
                    if (action == MotionEvent.ACTION_DOWN || engine.phase == GamePhase.PLAYING) {
                        val hit = renderer.buttons.lastOrNull { it.rect.contains(x, y) }
                        if (hit != null) {
                            when (hit.action) {
                                UiAction.JUMP_BTN -> {
                                    if (jumpPointerId == MotionEvent.INVALID_POINTER_ID) {
                                        jumpPointerId = pointerId
                                    }
                                    engine.pressJump()
                                }
                                UiAction.DUCK_BTN -> {
                                    if (duckPointerId == MotionEvent.INVALID_POINTER_ID) {
                                        duckPointerId = pointerId
                                    }
                                    engine.setDuck(true)
                                }
                                UiAction.DASH_BTN -> {
                                    engine.tryAirDash()
                                }
                                else -> {
                                    // Non-gameplay UI buttons capture on ACTION_DOWN and activate on ACTION_UP inside bounds
                                    if (pressedPointerId == MotionEvent.INVALID_POINTER_ID) {
                                        pressedPointerId = pointerId
                                        pressedButton = hit
                                    }
                                }
                            }
                            consumedByUi = true
                        } else if (action == MotionEvent.ACTION_DOWN) {
                            val panelRect = renderer.activeModalPanelRect
                            if (panelRect != null && !panelRect.contains(x, y)) {
                                pendingOutsideModalDismissPointerId = pointerId
                                consumedByUi = true
                            }
                        }
                    }
                    if (!consumedByUi && engine.phase == GamePhase.PLAYING) {
                        if (swipePointerId == MotionEvent.INVALID_POINTER_ID) {
                            swipePointerId = pointerId
                            swipeStartX = x
                            swipeStartY = y
                            swipeStartTimeMs = System.currentTimeMillis()
                            swipeTriggered = false
                            swipeInitiatedJump = (jumpPointerId == MotionEvent.INVALID_POINTER_ID)
                        }
                        if (jumpPointerId == MotionEvent.INVALID_POINTER_ID) {
                            jumpPointerId = pointerId
                        }
                        engine.pressJump()
                    }
                }
                MotionEvent.ACTION_MOVE -> {
                    if ((swipeEnabled || !showTouchButtons) && engine.phase == GamePhase.PLAYING && swipePointerId != MotionEvent.INVALID_POINTER_ID && !swipeTriggered) {
                        val ptrIdx = event.findPointerIndex(swipePointerId)
                        if (ptrIdx >= 0) {
                            val dx = event.getX(ptrIdx) - swipeStartX
                            val dy = event.getY(ptrIdx) - swipeStartY
                            val threshold = resources.displayMetrics.density * 24f
                            val dashThreshold = resources.displayMetrics.density * 28f
                            if (dx > dashThreshold && dx > abs(dy) * 1.4f) {
                                // Swipe Right -> Air Dash (works even when Touch Buttons are OFF; releases jump/duck cleanly)
                                swipeTriggered = true
                                if (jumpPointerId == swipePointerId) {
                                    jumpPointerId = MotionEvent.INVALID_POINTER_ID
                                    engine.releaseJump()
                                }
                                if (duckPointerId == swipePointerId) {
                                    duckPointerId = MotionEvent.INVALID_POINTER_ID
                                    engine.setDuck(false)
                                }
                                engine.tryAirDash()
                            } else if (swipeEnabled && dy > threshold) {
                                // Swipe Down -> Duck / Fast-Fall / Platform Drop-Through (cancels accidental tap-jump if quick!)
                                swipeTriggered = true
                                if (jumpPointerId == swipePointerId) {
                                    jumpPointerId = MotionEvent.INVALID_POINTER_ID
                                    engine.releaseJump()
                                }
                                if (duckPointerId == MotionEvent.INVALID_POINTER_ID) {
                                    duckPointerId = swipePointerId
                                }
                                if (swipeInitiatedJump && (System.currentTimeMillis() - swipeStartTimeMs) <= 95L) {
                                    engine.cancelRecentJumpAndDuck()
                                } else {
                                    engine.setDuck(true)
                                }
                            } else if (swipeEnabled && dy < -threshold) {
                                // Swipe Up -> Extra Jump / Double Jump
                                swipeTriggered = true
                                engine.pressJump()
                            }
                        }
                    }
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_POINTER_UP -> {
                    if (pointerId == pressedPointerId) {
                        val btn = pressedButton
                        pressedButton = null
                        pressedPointerId = MotionEvent.INVALID_POINTER_ID
                        if (btn != null && btn.rect.contains(x, y)) {
                            handleButtonPressLocked(btn, pointerId)
                            triggerPerformClick = true
                        }
                    }
                    if (pointerId == pendingOutsideModalDismissPointerId) {
                        pendingOutsideModalDismissPointerId = MotionEvent.INVALID_POINTER_ID
                        val panelRect = renderer.activeModalPanelRect
                        if (panelRect != null && !panelRect.contains(x, y)) {
                            val dismissed = when (engine.phase) {
                                GamePhase.SHOP, GamePhase.CREATOR, GamePhase.DAILY, GamePhase.TROPHY, GamePhase.WEATHER, GamePhase.WORLD_MAP -> {
                                    engine.phase = GamePhase.TITLE
                                    true
                                }
                                GamePhase.RUN_CARD -> {
                                    engine.phase = GamePhase.GAME_OVER
                                    true
                                }
                                GamePhase.PAUSED -> {
                                    engine.phase = GamePhase.PLAYING
                                    synth.startMusic()
                                    true
                                }
                                else -> false
                            }
                            if (dismissed) {
                                syncPhaseTransitionLocked()
                                pendingVibeMs = 8L
                                pendingVibeAmp = 40
                                triggerPerformClick = true
                            }
                        }
                    }
                    if (pointerId == swipePointerId) {
                        swipePointerId = MotionEvent.INVALID_POINTER_ID
                        swipeTriggered = false
                        swipeInitiatedJump = false
                    }
                    if (pointerId == duckPointerId) {
                        duckPointerId = MotionEvent.INVALID_POINTER_ID
                        engine.setDuck(false)
                    }
                    if (pointerId == jumpPointerId) {
                        jumpPointerId = MotionEvent.INVALID_POINTER_ID
                        engine.releaseJump()
                    }
                }
                MotionEvent.ACTION_CANCEL -> {
                    // System gesture / palm rejection cancels ALL active pointers simultaneously
                    resetTouchPointersLocked()
                }
            }
        }

        if (pendingVibeMs > 0L) {
            vibrateNow(pendingVibeMs, pendingVibeAmp)
        }
        if (triggerPerformClick) {
            performClick()
        }
        requestRender()
        return true
    }

    private fun handleButtonPressLocked(hit: HitButton, pointerId: Int) {
        renderDirty = true
        when (hit.action) {
            UiAction.START_RUN, UiAction.RESTART -> {
                beginRunLocked()
                vibrate(14, 70)
            }
            UiAction.SELECT_HERO_STRIDE -> selectHeroLocked(HeroId.STRIDE)
            UiAction.SELECT_HERO_LILY -> selectHeroLocked(HeroId.LILY)
            UiAction.SELECT_HERO_KNIGHT -> selectHeroLocked(HeroId.KNIGHT)
            UiAction.SELECT_HERO_NINJA -> selectHeroLocked(HeroId.NINJA)
            UiAction.SELECT_HERO_ASTRO -> selectHeroLocked(HeroId.ASTRO)
            UiAction.SELECT_HERO_CUSTOM -> {
                if (engine.hero == HeroId.CUSTOM) {
                    engine.phase = GamePhase.CREATOR
                    syncPhaseTransitionLocked()
                    vibrate(10, 50)
                } else {
                    selectHeroLocked(HeroId.CUSTOM)
                }
            }
            UiAction.OPEN_SHOP -> {
                engine.phase = GamePhase.SHOP
                syncPhaseTransitionLocked()
                vibrate(10, 50)
            }
            UiAction.OPEN_CREATOR -> {
                engine.phase = GamePhase.CREATOR
                syncPhaseTransitionLocked()
                vibrate(10, 50)
            }
            UiAction.OPEN_DAILY -> {
                meta.ensureDailyState()
                engine.phase = GamePhase.DAILY
                syncPhaseTransitionLocked()
                vibrate(10, 50)
            }
            UiAction.OPEN_TROPHY -> {
                engine.phase = GamePhase.TROPHY
                syncPhaseTransitionLocked()
                vibrate(10, 50)
            }
            UiAction.OPEN_WEATHER -> {
                engine.phase = GamePhase.WEATHER
                syncPhaseTransitionLocked()
                vibrate(10, 50)
            }
            UiAction.CLOSE_MODAL, UiAction.CLOSE_WEATHER -> {
                engine.phase = GamePhase.TITLE
                syncPhaseTransitionLocked()
                vibrate(8, 40)
            }
            UiAction.SHOP_TAB -> {
                runCatching { shopTab = ShopTab.valueOf(hit.payload) }
                mainHandler.post { if (!destroyed) accessibilityHelper.invalidateRoot() }
                vibrate(8, 40)
            }
            UiAction.SHOP_HAT -> {
                runCatching {
                    val hat = HatId.valueOf(hit.payload)
                    val (coins, msg) = meta.buyOrEquipHat(hat, engine.totalCoins)
                    engine.totalCoins = coins
                    engine.hat = meta.equippedHat
                    persistSave(saveMeta = false)
                    showToastLocked(msg)
                    vibrate(12, 60)
                }
            }
            UiAction.SHOP_CAPE -> {
                runCatching {
                    val cape = CapeId.valueOf(hit.payload)
                    val (coins, msg) = meta.buyOrEquipCape(cape, engine.totalCoins)
                    engine.totalCoins = coins
                    engine.cape = meta.equippedCape
                    persistSave(saveMeta = false)
                    showToastLocked(msg)
                    vibrate(12, 60)
                }
            }
            UiAction.SHOP_PET -> {
                runCatching {
                    val pet = PetId.valueOf(hit.payload)
                    val (coins, equipped, msg) = meta.buyOrEquipPet(pet, engine.totalCoins)
                    engine.totalCoins = coins
                    if (equipped) engine.pet = pet
                    persistSave(saveMeta = false)
                    showToastLocked(msg)
                    vibrate(12, 60)
                }
            }
            UiAction.SHOP_TRAIL -> {
                runCatching {
                    val t = TrailId.valueOf(hit.payload)
                    val msg = meta.buyOrEquipTrail(t, engine)
                    persistSave(saveMeta = false)
                    showToastLocked(msg)
                    vibrate(12, 60)
                }
            }
            UiAction.SHOP_GADGET -> {
                runCatching {
                    val g = GadgetId.valueOf(hit.payload)
                    val (coins, msg) = meta.toggleOrBuyGadget(g, engine.totalCoins)
                    engine.totalCoins = coins
                    persistSave(saveMeta = false)
                    showToastLocked(msg)
                    vibrate(12, 60)
                }
            }
            UiAction.SHOP_UNLOCK_SLOT3 -> {
                val (coins, msg) = meta.unlockThirdSlot(engine.totalCoins)
                engine.totalCoins = coins
                persistSave(saveMeta = false)
                showToastLocked(msg)
                vibrate(15, 80)
            }
            UiAction.SHOP_BOOSTER -> {
                runCatching {
                    val b = BoosterId.valueOf(hit.payload)
                    val (coins, msg) = meta.buyBooster(b, engine.totalCoins)
                    engine.totalCoins = coins
                    persistSave(saveMeta = false)
                    showToastLocked(msg)
                    vibrate(12, 60)
                }
            }
            UiAction.SHOP_UPGRADE -> {
                runCatching {
                    val u = UpgradeId.valueOf(hit.payload)
                    val msg = meta.buyUpgrade(u, engine)
                    persistSave(saveMeta = false)
                    showToastLocked(msg)
                    vibrate(14, 70)
                }
            }
            UiAction.CREATOR_CYCLE -> {
                val c = meta.customHero
                val payload = hit.payload
                meta.customHero = when {
                    payload == "STYLE" -> c.copy(isFemale = !c.isFemale)
                    payload == "SKIN" -> c.copy(skinIndex = (c.skinIndex + 1) % CustomHeroConfig.SKIN_COLORS.size)
                    payload == "HAIR" -> {
                        val size = CustomHeroConfig.HAIR_COLORS.size
                        var next = (c.hairIndex + 1).mod(size)
                        if (!meta.isHairColorUnlocked(next)) {
                            val hint = meta.hairColorUnlockHint(next)
                            showToastLocked(if (hint != null) Strings.lockedColorHint(lang, hint) else Strings.lockedColor(lang))
                            for (step in 1 until size) {
                                val probe = (next + step).mod(size)
                                if (meta.isHairColorUnlocked(probe)) {
                                    next = probe
                                    break
                                }
                            }
                        }
                        c.copy(hairIndex = next)
                    }
                    payload.startsWith("HAIR:") -> {
                        val idx = payload.substringAfter(':').toIntOrNull()?.mod(CustomHeroConfig.HAIR_COLORS.size)
                        if (idx != null) {
                            if (meta.isHairColorUnlocked(idx)) {
                                c.copy(hairIndex = idx)
                            } else {
                                val hint = meta.hairColorUnlockHint(idx)
                                showToastLocked(if (hint != null) Strings.lockedColorHint(lang, hint) else Strings.lockedColor(lang))
                                c
                            }
                        } else {
                            c
                        }
                    }
                    payload == "TUNIC" -> {
                        val size = CustomHeroConfig.TUNIC_COLORS.size
                        var next = (c.tunicIndex + 1).mod(size)
                        if (!meta.isTunicColorUnlocked(next)) {
                            val hint = meta.tunicColorUnlockHint(next)
                            showToastLocked(if (hint != null) Strings.lockedColorHint(lang, hint) else Strings.lockedColor(lang))
                            for (step in 1 until size) {
                                val probe = (next + step).mod(size)
                                if (meta.isTunicColorUnlocked(probe)) {
                                    next = probe
                                    break
                                }
                            }
                        }
                        c.copy(tunicIndex = next)
                    }
                    payload.startsWith("TUNIC:") -> {
                        val idx = payload.substringAfter(':').toIntOrNull()?.mod(CustomHeroConfig.TUNIC_COLORS.size)
                        if (idx != null) {
                            if (meta.isTunicColorUnlocked(idx)) {
                                c.copy(tunicIndex = idx)
                            } else {
                                val hint = meta.tunicColorUnlockHint(idx)
                                showToastLocked(if (hint != null) Strings.lockedColorHint(lang, hint) else Strings.lockedColor(lang))
                                c
                            }
                        } else {
                            c
                        }
                    }
                    payload == "SCARF" -> c.copy(scarfIndex = (c.scarfIndex + 1) % CustomHeroConfig.SCARF_COLORS.size)
                    payload == "BOOTS" -> c.copy(bootsIndex = (c.bootsIndex + 1) % CustomHeroConfig.BOOTS_COLORS.size)
                    else -> c
                }
                engine.customHero = meta.customHero
                persistSave(saveMeta = true)
                vibrate(10, 50)
            }
            UiAction.CREATOR_PERK -> {
                val delta = hit.payload.toIntOrNull()?.let { if (it < 0) -1 else 1 } ?: 1
                val unlocked = CustomHeroConfig.PERK_HERO_OPTIONS.filter { meta.isHeroOwned(it) }
                if (unlocked.isNotEmpty()) {
                    val curIdx = unlocked.indexOf(meta.customHero.perkHeroId).let { if (it < 0) 0 else it }
                    val nextHero = unlocked[(curIdx + delta).mod(unlocked.size)]
                    meta.customHero = meta.customHero.copy(perkHeroId = nextHero)
                    engine.customHero = meta.customHero
                    persistSave(saveMeta = true)
                    vibrate(10, 50)
                }
            }
            UiAction.CREATOR_EMOTE -> {
                val delta = hit.payload.toIntOrNull()?.let { if (it < 0) -1 else 1 } ?: 1
                val emotes = EmoteId.entries
                val curIdx = emotes.indexOf(meta.customHero.emote).let { if (it < 0) 0 else it }
                val nextEmote = emotes[(curIdx + delta).mod(emotes.size)]
                meta.customHero = meta.customHero.copy(emote = nextEmote)
                engine.customHero = meta.customHero
                engine.triggerEmote(nextEmote)
                persistSave(saveMeta = true)
                vibrate(10, 50)
            }
            UiAction.BUY_HERO -> {
                runCatching {
                    val h = HeroId.valueOf(hit.payload)
                    if (meta.isHeroOwned(h)) {
                        engine.hero = h
                        persistSave(saveMeta = false)
                        showToastLocked("HERO: ${h.displayName}")
                        vibrate(10, 50)
                    } else {
                        val msg = meta.buyOrEquipHero(h, engine)
                        persistSave(saveMeta = false)
                        if (meta.isHeroOwned(h)) {
                            synth.playPowerUp()
                            showToastLocked(Strings.heroUnlocked(lang, h.displayName))
                            vibrate(18, 95)
                        } else {
                            showToastLocked(msg)
                            vibrate(12, 60)
                        }
                    }
                }
            }
            UiAction.CREATOR_USE -> {
                engine.hero = HeroId.CUSTOM
                engine.customHero = meta.customHero
                engine.phase = GamePhase.TITLE
                syncPhaseTransitionLocked()
                persistSave(saveMeta = true)
                showToastLocked(Strings.customHeroReady(lang))
                vibrate(12, 60)
            }
            UiAction.CLAIM_DAILY -> {
                val idx = hit.payload.toIntOrNull() ?: return
                val reward = meta.claimDaily(idx)
                if (reward > 0) {
                    engine.totalCoins += reward
                    persistSave(saveMeta = false)
                    synth.playPowerUp()
                    showToastLocked(Strings.claimedReward(lang, reward))
                    vibrate(14, 70)
                }
            }
            UiAction.CLAIM_TROPHY -> {
                val reward = meta.claimTrophy(hit.payload)
                if (reward > 0) {
                    engine.totalCoins += reward
                    persistSave(saveMeta = false)
                    synth.playPowerUp()
                    showToastLocked(Strings.trophyReward(lang, reward))
                    vibrate(14, 70)
                }
            }
            UiAction.TROPHY_PAGE -> {
                trophyPage = hit.payload.toIntOrNull() ?: 0
                mainHandler.post { if (!destroyed) accessibilityHelper.invalidateRoot() }
                vibrate(8, 40)
            }
            UiAction.SET_TOD_AUTO -> setTimeOfDayLocked(TimeOfDayMode.AUTO)
            UiAction.SET_TOD_DAY -> setTimeOfDayLocked(TimeOfDayMode.DAY)
            UiAction.SET_TOD_NIGHT -> setTimeOfDayLocked(TimeOfDayMode.NIGHT)
            UiAction.SET_WX_AUTO -> {
                engine.weatherSource = WeatherSource.AUTO
                engine.weatherEngine.liveWindKmh = null
                engine.weatherEngine.livePrecipMm = null
                engine.weatherStatusMsg = Strings.weatherAutoStatus(lang)
                persistSave(saveMeta = false)
                vibrate(8, 40)
            }
            UiAction.SET_WX_CLEAR -> setManualWeatherLocked(WeatherCondition.CLEAR)
            UiAction.SET_WX_RAIN -> setManualWeatherLocked(WeatherCondition.RAIN)
            UiAction.SET_WX_STORM -> setManualWeatherLocked(WeatherCondition.STORM)
            UiAction.SET_WX_SNOW -> setManualWeatherLocked(WeatherCondition.SNOW)
            UiAction.SET_WX_FOG -> setManualWeatherLocked(WeatherCondition.FOG)
            UiAction.DETECT_GPS_WEATHER -> {
                engine.weatherStatusMsg = Strings.requestingGpsPermission(lang)
                vibrate(10, 50)
                mainHandler.post {
                    if (!destroyed) onRequestGpsLocation?.invoke()
                }
            }
            UiAction.CITY_0 -> syncPresetCityLocked(0)
            UiAction.CITY_1 -> syncPresetCityLocked(1)
            UiAction.CITY_2 -> syncPresetCityLocked(2)
            UiAction.CITY_3 -> syncPresetCityLocked(3)
            UiAction.CITY_4 -> syncPresetCityLocked(4)
            UiAction.CITY_5 -> syncPresetCityLocked(5)
            UiAction.SELECT_MODE_ENDLESS -> selectModeLocked(GameMode.ENDLESS)
            UiAction.SELECT_MODE_DAILY -> selectModeLocked(GameMode.DAILY)
            UiAction.SELECT_MODE_HARDCORE -> selectModeLocked(GameMode.HARDCORE)
            UiAction.SELECT_MODE_BOSS_RUSH -> selectModeLocked(GameMode.BOSS_RUSH)
            UiAction.TOGGLE_WINTER_THEME -> {
                setThemeModeLocked(if (engine.winterTheme) ThemeMode.CLASSIC else ThemeMode.WINTER)
            }
            UiAction.SET_THEME_CLASSIC -> setThemeModeLocked(ThemeMode.CLASSIC)
            UiAction.SET_THEME_WINTER -> setThemeModeLocked(ThemeMode.WINTER)
            UiAction.SET_THEME_CHRISTMAS -> setThemeModeLocked(ThemeMode.CHRISTMAS)
            UiAction.SET_THEME_NEON -> setThemeModeLocked(ThemeMode.NEON)
            UiAction.SET_THEME_PLASTIC -> setThemeModeLocked(ThemeMode.PLASTIC)
            UiAction.TOGGLE_3D -> {
                engine.render3D = !engine.render3D
                showToastLocked(Strings.mode3dStatus(lang, engine.render3D))
                persistSave(saveMeta = false)
                synth.playCoin(if (engine.render3D) 4 else 2)
                vibrate(10, 48)
            }
            UiAction.CYCLE_CAMERA_3D -> {
                engine.camera3D = if (engine.camera3D == Camera3DMode.DIORAMA) Camera3DMode.CHASE else Camera3DMode.DIORAMA
                if (!engine.render3D) {
                    engine.render3D = true
                }
                showToastLocked(Strings.camera3dStatus(lang, engine.camera3D))
                persistSave(saveMeta = false)
                synth.playCoin(3)
                vibrate(8, 40)
            }
            UiAction.TOGGLE_PAUSE -> {
                resetTouchPointersLocked()
                engine.togglePause()
                syncPhaseTransitionLocked()
                if (engine.phase == GamePhase.PAUSED) synth.stopMusic() else synth.startMusic()
                vibrate(8, 40)
            }
            UiAction.RESUME -> {
                engine.phase = GamePhase.PLAYING
                syncPhaseTransitionLocked()
                synth.startMusic()
                vibrate(8, 40)
            }
            UiAction.TITLE -> {
                runCardPreview?.recycle()
                runCardPreview = null
                synth.stopMusic()
                val wasPaused = engine.phase == GamePhase.PAUSED
                engine.returnToTitle()
                syncPhaseTransitionLocked()
                if (wasPaused) {
                    persistSave(saveMeta = false)
                }
                vibrate(8, 40)
            }
            UiAction.TOGGLE_MUTE -> {
                synth.muted = !synth.muted
                if (!synth.muted && engine.phase == GamePhase.PLAYING) {
                    synth.startMusic()
                }
                persistSave(saveMeta = false)
                vibrate(8, 40)
            }
            UiAction.TOGGLE_MUSIC -> {
                synth.musicMuted = !synth.musicMuted
                if (!synth.musicMuted && engine.phase == GamePhase.PLAYING) {
                    synth.startMusic()
                }
                persistSave(saveMeta = false)
                vibrate(10, 50)
            }
            UiAction.TOGGLE_SFX -> {
                synth.sfxMuted = !synth.sfxMuted
                persistSave(saveMeta = false)
                vibrate(10, 50)
            }
            UiAction.TOGGLE_HAPTICS -> {
                hapticsEnabled = !hapticsEnabled
                persistSave(saveMeta = false)
                if (hapticsEnabled) vibrate(14, 70)
            }
            UiAction.TOGGLE_SWIPE -> {
                swipeEnabled = !swipeEnabled
                if (!swipeEnabled && !showTouchButtons) {
                    showTouchButtons = true
                    showToastLocked(Strings.touchButtonsAutoOn(lang))
                }
                persistSave(saveMeta = false)
                vibrate(10, 50)
            }
            UiAction.TOGGLE_LANG -> {
                lang = if (lang == AppLang.EN) AppLang.RO else AppLang.EN
                persistSave(saveMeta = false)
                vibrate(10, 50)
                showToastLocked(Strings.languageChanged(lang))
            }
            UiAction.TOGGLE_LEFT_HAND -> {
                leftHanded = !leftHanded
                persistSave(saveMeta = false)
                vibrate(10, 50)
                showToastLocked(Strings.controlsHandedness(lang, leftHanded))
            }
            UiAction.TOGGLE_TOUCH_BTNS -> {
                showTouchButtons = !showTouchButtons
                if (!showTouchButtons && !swipeEnabled) {
                    swipeEnabled = true
                    showToastLocked(Strings.swipeAutoOn(lang))
                } else {
                    showToastLocked(Strings.touchButtonsState(lang, showTouchButtons))
                }
                persistSave(saveMeta = false)
                vibrate(10, 50)
            }
            UiAction.EXPORT_SAVE -> {
                val code = meta.exportSaveCode(engine)
                val currentLang = lang
                mainHandler.post {
                    if (destroyed) return@post
                    runCatching {
                        val cm = context.getSystemService(ClipboardManager::class.java)
                        if (cm != null) {
                            cm.setPrimaryClip(ClipData.newPlainText("Pixel Stride Save", code))
                            showToast(Strings.saveCodeCopied(currentLang))
                        } else {
                            showToast(Strings.exportFailed(currentLang))
                        }
                    }.onFailure {
                        showToast(Strings.exportFailed(currentLang))
                    }
                }
                vibrate(12, 65)
            }
            UiAction.IMPORT_SAVE -> {
                mainHandler.post {
                    if (destroyed) return@post
                    val currentLang = synchronized(engine) { lang }
                    runCatching {
                        val cm = context.getSystemService(ClipboardManager::class.java)
                        val clip = cm?.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(context)?.toString() ?: ""
                        var updated = false
                        synchronized(engine) {
                            // Guard against importing if destroyed or gameplay already resumed
                            if (!destroyed && engine.phase != GamePhase.PLAYING) {
                                val wasPaused = engine.phase == GamePhase.PAUSED
                                val msg = meta.importSaveCode(clip, engine)
                                val restored = msg.startsWith("SAVE RESTORED")
                                if (restored) {
                                    synth.jukeboxOverride = meta.selectedMusicTrack
                                    if (wasPaused) {
                                        synth.stopMusic()
                                        engine.returnToTitle()
                                        syncPhaseTransitionLocked()
                                    }
                                }
                                renderDirty = true
                                persistSave(saveMeta = true)
                                showToastLocked(msg)
                                updated = true
                            }
                        }
                        if (updated) requestRender()
                    }.onFailure {
                        showToast(Strings.importFailed(currentLang))
                    }
                }
                vibrate(12, 65)
            }
            UiAction.JUMP_BTN -> {
                if (pointerId != MotionEvent.INVALID_POINTER_ID && jumpPointerId == MotionEvent.INVALID_POINTER_ID) {
                    jumpPointerId = pointerId
                }
                engine.pressJump()
            }
            UiAction.DUCK_BTN -> {
                if (pointerId != MotionEvent.INVALID_POINTER_ID && duckPointerId == MotionEvent.INVALID_POINTER_ID) {
                    duckPointerId = pointerId
                }
                engine.setDuck(true)
            }
            UiAction.VIEW_RUN_CARD -> {
                val snap = engine.lastRun ?: return
                if (cardExportBusy || destroyed) return
                cardExportBusy = true
                vibrate(10, 50)
                val appCtx = context.applicationContext
                val font = displayFont
                try {
                    runCardExecutor.execute {
                        if (destroyed) {
                            cardExportBusy = false
                            return@execute
                        }
                        val bmp = runCatching { RunCardExporter.renderCardBitmap(appCtx, snap, font) }.getOrNull()
                        if (destroyed) {
                            bmp?.recycle()
                            cardExportBusy = false
                            return@execute
                        }
                        val posted = mainHandler.post {
                            if (destroyed) {
                                bmp?.recycle()
                                cardExportBusy = false
                                return@post
                            }
                            synchronized(engine) {
                                cardExportBusy = false
                                if (bmp != null && engine.phase == GamePhase.GAME_OVER && engine.lastRun === snap) {
                                    runCardPreview?.recycle()
                                    runCardPreview = bmp
                                    engine.phase = GamePhase.RUN_CARD
                                    syncPhaseTransitionLocked()
                                    renderDirty = true
                                } else {
                                    bmp?.recycle()
                                    if (bmp == null && engine.phase == GamePhase.GAME_OVER && engine.lastRun === snap) {
                                        showToastLocked(Strings.cardRenderFailed(lang))
                                    }
                                }
                            }
                            requestRender()
                        }
                        if (!posted) {
                            bmp?.recycle()
                            cardExportBusy = false
                        }
                    }
                } catch (_: RejectedExecutionException) {
                    cardExportBusy = false
                }
            }
            UiAction.CLOSE_RUN_CARD -> {
                engine.phase = GamePhase.GAME_OVER
                syncPhaseTransitionLocked()
                renderDirty = true
                vibrate(8, 40)
            }
            UiAction.SHARE_CARD -> {
                val snap = engine.lastRun ?: return
                if (cardExportBusy || destroyed) return
                cardExportBusy = true
                showToastLocked(Strings.preparingPng(lang))
                val appCtx = context.applicationContext
                val font = displayFont
                try {
                    runCardExecutor.execute {
                        val chooser = if (!destroyed) {
                            RunCardExporter.prepareShareIntent(appCtx, snap, font)
                        } else {
                            null
                        }
                        cardExportBusy = false
                        if (destroyed) return@execute
                        mainHandler.post {
                            if (destroyed) return@post
                            val currentLang = synchronized(engine) { lang }
                            if (chooser != null) {
                                val ok = runCatching { context.startActivity(chooser) }.isSuccess
                                showToast(
                                    if (ok) Strings.openingShareSheet(currentLang) else Strings.shareFailed(currentLang),
                                )
                            } else {
                                showToast(Strings.shareFailed(currentLang))
                            }
                        }
                    }
                } catch (_: RejectedExecutionException) {
                    cardExportBusy = false
                }
            }
            UiAction.SAVE_CARD -> {
                val snap = engine.lastRun ?: return
                if (cardExportBusy || destroyed) return
                cardExportBusy = true
                showToastLocked(Strings.savingPng(lang))
                val appCtx = context.applicationContext
                val font = displayFont
                try {
                    runCardExecutor.execute {
                        val ok = if (!destroyed) {
                            RunCardExporter.saveCardToGallery(appCtx, snap, font)
                        } else {
                            false
                        }
                        cardExportBusy = false
                        if (destroyed) return@execute
                        mainHandler.post {
                            if (destroyed) return@post
                            val currentLang = synchronized(engine) { lang }
                            showToast(
                                if (ok) Strings.savedToGallery(currentLang) else Strings.saveFailed(currentLang),
                            )
                        }
                    }
                } catch (_: RejectedExecutionException) {
                    cardExportBusy = false
                }
            }
            UiAction.DASH_BTN -> {
                engine.tryAirDash()
            }
            UiAction.PICK_RELIC -> {
                val idx = hit.payload.toIntOrNull() ?: return
                pickRelicLocked(idx)
            }
            UiAction.COPY_CHALLENGE -> {
                val spec = buildShareChallengeSpecLocked()
                val code = ChallengeCodec.encode(spec)
                val currentLang = lang
                mainHandler.post {
                    if (destroyed) return@post
                    runCatching {
                        val cm = context.getSystemService(ClipboardManager::class.java)
                        if (cm != null) {
                            cm.setPrimaryClip(ClipData.newPlainText("Pixel Stride Challenge", code))
                            showToast(Strings.challengeCodeCopied(currentLang))
                        } else {
                            showToast(Strings.exportFailed(currentLang))
                        }
                    }.onFailure {
                        showToast(Strings.exportFailed(currentLang))
                    }
                }
                vibrate(12, 65)
            }
            UiAction.IMPORT_CHALLENGE -> {
                mainHandler.post {
                    if (destroyed) return@post
                    val currentLang = synchronized(engine) { lang }
                    val clip = runCatching {
                        val cm = context.getSystemService(ClipboardManager::class.java)
                        cm?.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(context)?.toString() ?: ""
                    }.getOrDefault("")
                    val decodedGhost = GhostReplayCodec.decode(clip)
                    val spec = if (decodedGhost == null) ChallengeCodec.decode(clip) else null
                    if (decodedGhost == null && spec == null) {
                        showToast(Strings.invalidCode(currentLang))
                        return@post
                    }
                    var started = false
                    synchronized(engine) {
                        if (!destroyed && engine.phase != GamePhase.PLAYING) {
                            resetTouchPointersLocked()
                            runCardPreview?.recycle()
                            runCardPreview = null
                            engine.activeGhost = null
                            if (decodedGhost != null) {
                                val loadout = meta.buildRunLoadout(decodedGhost.mode).copy(ghost = decodedGhost)
                                when (decodedGhost.mode) {
                                    GameMode.ODYSSEY -> {
                                        val stageSpec = OdysseyCampaign.getStage(decodedGhost.stageOrLevel)
                                        val isRemixSeed = decodedGhost.seed == stageSpec.seed + 10000
                                        engine.startOdysseyStage(stageSpec.stage, loadout, remix = isRemixSeed)
                                    }
                                    GameMode.DAILY -> {
                                        engine.mode = GameMode.DAILY
                                        engine.startNewRun(loadout)
                                    }
                                    else -> {
                                        if (decodedGhost.seed != 0) {
                                            val ghostSpec = ChallengeSpec(
                                                seed = decodedGhost.seed,
                                                mode = decodedGhost.mode,
                                                startLevel = decodedGhost.stageOrLevel.coerceIn(1, 8),
                                                hero = engine.hero,
                                                targetScore = 500,
                                            )
                                            engine.startChallengeRun(ghostSpec, loadout)
                                        } else {
                                            engine.mode = decodedGhost.mode
                                            engine.startNewRun(loadout)
                                        }
                                    }
                                }
                                syncPhaseTransitionLocked()
                                renderDirty = true
                                persistSave(saveMeta = false)
                                syncMusicForActiveRunLocked()
                                showToastLocked(Strings.ghostRaceStarted(lang))
                                started = true
                            } else if (spec != null) {
                                val loadout = meta.buildRunLoadout(spec.mode)
                                engine.startChallengeRun(spec, loadout)
                                syncPhaseTransitionLocked()
                                renderDirty = true
                                persistSave(saveMeta = false)
                                syncMusicForActiveRunLocked()
                                showToastLocked(Strings.challengeStarted(lang))
                                started = true
                            }
                        }
                    }
                    if (started) {
                        vibrateNow(16, 80)
                        requestRender()
                    }
                }
                vibrate(10, 50)
            }
            UiAction.OPEN_WORLD_MAP -> {
                engine.phase = GamePhase.WORLD_MAP
                syncPhaseTransitionLocked()
                vibrate(10, 50)
            }
            UiAction.TOGGLE_ODYSSEY_REMIX -> {
                if (meta.odysseyPlusUnlocked) {
                    renderer.odysseyRemixEnabled = !renderer.odysseyRemixEnabled
                    showToastLocked(Strings.odysseyRemixState(lang, renderer.odysseyRemixEnabled))
                    vibrate(12, 65)
                } else {
                    showToastLocked(Strings.stageLocked(lang))
                    vibrate(10, 50)
                }
            }
            UiAction.START_ODYSSEY_STAGE, UiAction.NEXT_ODYSSEY_STAGE -> {
                val stage = hit.payload.toIntOrNull() ?: return
                startOdysseyStageLocked(stage)
                if (engine.phase == GamePhase.PLAYING) {
                    vibrate(14, 70)
                }
            }
            UiAction.CYCLE_JUKEBOX -> {
                val delta = hit.payload.toIntOrNull()?.let { if (it < 0) -1 else 1 } ?: 1
                val tracks = MusicTrack.entries
                val curIdx = tracks.indexOf(meta.selectedMusicTrack).let { if (it < 0) 0 else it }
                val nextTrack = tracks[(curIdx + delta).mod(tracks.size)]
                meta.setMusicTrack(nextTrack)
                synth.jukeboxOverride = nextTrack
                showToastLocked(Strings.jukeboxTrack(lang, nextTrack.label))
                persistSave(saveMeta = false)
                vibrate(10, 50)
            }
            UiAction.COPY_GHOST -> {
                val code = lastGhostCode
                    ?: engine.lastRun?.ghostCode
                    ?: GhostReplayCodec.encode(engine.buildRecordedGhost())
                val currentLang = lang
                mainHandler.post {
                    if (destroyed) return@post
                    runCatching {
                        val cm = context.getSystemService(ClipboardManager::class.java)
                        if (cm != null) {
                            cm.setPrimaryClip(ClipData.newPlainText("Pixel Stride Ghost", code))
                            showToast(Strings.ghostCodeCopied(currentLang))
                        } else {
                            showToast(Strings.exportFailed(currentLang))
                        }
                    }.onFailure {
                        showToast(Strings.exportFailed(currentLang))
                    }
                }
                vibrate(12, 65)
            }
        }
    }

    private fun pickRelicLocked(index: Int): Boolean {
        if (engine.phase != GamePhase.PERK_DRAFT || engine.pendingRelicChoices.isEmpty()) return false
        val clamped = index.coerceIn(0, engine.pendingRelicChoices.lastIndex)
        if (engine.selectRelic(clamped) != null) {
            syncPhaseTransitionLocked()
            renderDirty = true
            return true
        }
        return false
    }

    private fun buildShareChallengeSpecLocked(): ChallengeSpec {
        val snap = if (engine.phase == GamePhase.GAME_OVER || engine.phase == GamePhase.RUN_CARD) {
            engine.lastRun
        } else {
            null
        }
        val existing = engine.activeChallenge
        val mode = snap?.mode ?: engine.mode
        val hero = snap?.hero ?: engine.hero
        val rawScore = snap?.score ?: maxOf(engine.score.toInt(), engine.bestScoreForMode(mode))
        val targetScore = rawScore.coerceAtLeast(500)
        val startLevel = when {
            engine.odysseyStage in 1..OdysseyCampaign.STAGE_COUNT -> engine.odysseyStage
            else -> existing?.startLevel?.coerceIn(1, 8) ?: 1
        }
        val seed = existing?.seed ?: computeDeterministicChallengeSeed(mode, hero, targetScore)
        return ChallengeSpec(
            seed = seed,
            mode = mode,
            startLevel = startLevel,
            hero = hero,
            targetScore = targetScore,
        )
    }

    private fun computeDeterministicChallengeSeed(mode: GameMode, hero: HeroId, scoreHint: Int): Int {
        val dayStr = LocalDate.now().toString()
        var h = 2166136261L
        for (ch in "$dayStr:${mode.name}:${hero.name}:$scoreHint") {
            h = (h xor ch.code.toLong()) * 16777619L
        }
        return (h and 0x7FFFFFFFL).toInt().coerceAtLeast(1)
    }

    private fun selectHeroLocked(hero: HeroId) {
        engine.hero = hero
        persistSave(saveMeta = false)
        vibrate(10, 50)
    }

    private fun selectModeLocked(mode: GameMode) {
        engine.mode = mode
        persistSave(saveMeta = false)
        vibrate(10, 50)
    }

    private fun setTimeOfDayLocked(tod: TimeOfDayMode) {
        engine.timeOfDayMode = tod
        persistSave(saveMeta = false)
        vibrate(8, 40)
    }

    private fun setThemeModeLocked(mode: ThemeMode) {
        engine.themeMode = mode
        engine.weatherStatusMsg = Strings.themeStatus(lang, mode)
        synth.setChristmasMode(engine.christmasTheme)
        synth.setNeonMode(engine.neonTheme)
        synth.setPlasticMode(engine.plasticTheme)
        persistSave(saveMeta = false)
        vibrate(12, 60)
    }

    private fun setManualWeatherLocked(cond: WeatherCondition) {
        engine.weatherSource = WeatherSource.MANUAL
        engine.weatherEngine.liveWindKmh = null
        engine.weatherEngine.livePrecipMm = null
        engine.manualWeather = cond
        engine.weatherStatusMsg = Strings.manualWeatherStatus(lang, cond.label)
        persistSave(saveMeta = false)
        vibrate(8, 40)
    }

    private fun syncPresetCityLocked(index: Int) {
        val city = WeatherService.PRESET_CITIES.getOrNull(index) ?: return
        vibrate(8, 40)
        syncWeatherForCoords(city.lat, city.lon, city.label)
    }

    private fun showToastLocked(msg: String) {
        val wasEmpty = renderer.toastMessage == null
        renderer.toastMessage = msg
        renderer.toastTimer = 2.4f
        renderDirty = true
        mainHandler.post {
            if (!destroyed) {
                if (wasEmpty) accessibilityHelper.invalidateRoot()
                accessibilityHelper.invalidateVirtualView(
                    TOAST_VIRTUAL_ID,
                    AccessibilityEvent.CONTENT_CHANGE_TYPE_TEXT,
                )
            }
        }
    }

    private fun showToast(msg: String) {
        synchronized(engine) {
            showToastLocked(msg)
        }
        requestRender()
    }

    override fun onJump(isDouble: Boolean) {
        synth.playJump(isDouble)
        vibrate(if (isDouble) 14 else 10, 55)
    }

    override fun onCoin(combo: Int) {
        synth.playCoin(combo)
    }

    override fun onStomp() {
        synth.playStomp()
        vibrate(20, 110)
    }

    override fun onPowerUp() {
        synth.playPowerUp()
        vibrate(18, 95)
    }

    override fun onZap() {
        synth.playZap()
        vibrate(16, 100)
    }

    override fun onHit() {
        synth.playHit()
        vibrate(45, 180)
    }

    override fun onBossKo() {
        synth.playBossKo()
        vibrate(65, 220)
    }

    override fun onAirDash() {
        synth.playDash()
        vibrate(14, 85)
    }

    override fun onGroundSlam() {
        synth.playSlam()
        vibrate(38, 175)
    }

    override fun onRelicPicked(relic: RelicId) {
        synth.playRelic()
        vibrate(18, 100)
        showToastLocked(Strings.relicPicked(lang, relic.displayName))
    }

    override fun onRelicDraftReady() {
        resetTouchPointersLocked()
        synth.playRelic()
        vibrate(22, 110)
        syncPhaseTransitionLocked()
        renderDirty = true
        requestRender()
    }

    override fun onRailGrind() {
        synth.playGrind()
        vibrate(8, 45)
    }

    override fun onStarCoin() {
        synth.playStarCoin()
        vibrate(18, 100)
    }

    override fun onWindGust() {
        synth.playWind()
    }

    override fun onOdysseyVictory() {
        synth.playVictory()
        vibrate(55, 200)
    }

    override fun onOmegaPhaseChange(phase: Int) {
        synth.isOmegaBossActive = true
        synth.playBossAlert()
        vibrate(35, 160)
    }

    override fun onBiomeChanged(zoneIndex: Int) {
        synth.setBiome(zoneIndex)
    }

    override fun onBossActiveChanged(active: Boolean) {
        synth.isOmegaBossActive = active && engine.activeBoss?.kind == BossKind.OMEGA_ECLIPSE
        synth.setBossMode(active)
    }

    override fun onGameOver(snapshot: RunSnapshot) {
        resetTouchPointersLocked()
        syncPhaseTransitionLocked()
        renderDirty = true
        synth.stopMusic()
        if (!snapshot.odysseyCleared) {
            synth.playGameOver()
            vibrate(80, 200)
        }
        val recorded = engine.buildRecordedGhost()
        val ghostCode = snapshot.ghostCode ?: GhostReplayCodec.encode(recorded)
        lastGhostCode = ghostCode
        val finalSnapshot = if (snapshot.ghostCode == null) {
            snapshot.copy(ghostCode = ghostCode).also { engine.lastRun = it }
        } else {
            snapshot
        }
        meta.recordRunCompleted(finalSnapshot)
        if (engine.mode == GameMode.ODYSSEY && engine.odysseyStage in 1..OdysseyCampaign.STAGE_COUNT) {
            meta.recordOdysseyResult(
                engine.odysseyStage,
                engine.odysseyStarsEarned,
                engine.omegaDefeatedThisRun,
            )
            if (recorded.frames.isNotEmpty() || recorded.finalDistance > 0) {
                meta.saveGhostIfBetter(GhostReplayCodec.odysseyGhostKey(engine.odysseyStage), recorded)
            }
        } else if (engine.mode == GameMode.DAILY) {
            if (recorded.frames.isNotEmpty() || recorded.finalDistance > 0) {
                meta.saveGhostIfBetter(GhostReplayCodec.dailyGhostKey(LocalDate.now().toString()), recorded)
            }
        }
        persistSave(saveMeta = false)
    }

    override fun onGenericMotionEvent(event: MotionEvent): Boolean {
        if ((event.source and InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK ||
            (event.source and InputDevice.SOURCE_DPAD) == InputDevice.SOURCE_DPAD
        ) {
            if (event.action == MotionEvent.ACTION_MOVE) {
                val hatY = event.getAxisValue(MotionEvent.AXIS_HAT_Y)
                val upNow = hatY < -0.5f
                val downNow = hatY > 0.5f
                var handled = false
                synchronized(engine) {
                    if (upNow != hatUpPressed) {
                        hatUpPressed = upNow
                        handled = true
                        if (upNow) {
                            when (engine.phase) {
                                GamePhase.PLAYING -> engine.pressJump()
                                GamePhase.TITLE, GamePhase.GAME_OVER -> beginRunLocked()
                                GamePhase.PAUSED -> {
                                    engine.phase = GamePhase.PLAYING
                                    syncPhaseTransitionLocked()
                                    synth.startMusic()
                                }
                                else -> Unit
                            }
                        } else if (engine.phase == GamePhase.PLAYING) {
                            engine.releaseJump()
                        }
                    }
                    if (downNow != hatDownPressed) {
                        hatDownPressed = downNow
                        handled = true
                        if (engine.phase == GamePhase.PLAYING) {
                            engine.setDuck(downNow)
                        }
                    }
                }
                if (handled) {
                    requestRender()
                    return true
                }
            }
        }
        return super.onGenericMotionEvent(event)
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        if (Android18Compat.isSystemMetaNavigationEvent(event)) {
            return super.onKeyDown(keyCode, event)
        }
        if (event.repeatCount > 0) return true
        return when (keyCode) {
            KeyEvent.KEYCODE_SPACE,
            KeyEvent.KEYCODE_DPAD_UP,
            KeyEvent.KEYCODE_W,
            KeyEvent.KEYCODE_BUTTON_A,
            KeyEvent.KEYCODE_ENTER,
            KeyEvent.KEYCODE_DPAD_CENTER,
            -> {
                synchronized(engine) {
                    renderDirty = true
                    when (engine.phase) {
                        GamePhase.PLAYING -> engine.pressJump()
                        GamePhase.TITLE, GamePhase.GAME_OVER -> beginRunLocked()
                        GamePhase.PAUSED -> {
                            engine.phase = GamePhase.PLAYING
                            syncPhaseTransitionLocked()
                            synth.startMusic()
                        }
                        GamePhase.PERK_DRAFT -> {
                            if (keyCode == KeyEvent.KEYCODE_BUTTON_A ||
                                keyCode == KeyEvent.KEYCODE_DPAD_CENTER ||
                                keyCode == KeyEvent.KEYCODE_ENTER
                            ) {
                                pickRelicLocked(if (engine.pendingRelicChoices.size >= 2) 1 else 0)
                            }
                        }
                        else -> Unit
                    }
                }
                requestRender()
                true
            }
            KeyEvent.KEYCODE_SHIFT_LEFT,
            KeyEvent.KEYCODE_SHIFT_RIGHT,
            KeyEvent.KEYCODE_X,
            KeyEvent.KEYCODE_BUTTON_R1,
            KeyEvent.KEYCODE_BUTTON_X,
            -> {
                val dashed = synchronized(engine) {
                    if (engine.phase == GamePhase.PLAYING) {
                        renderDirty = true
                        engine.tryAirDash()
                    } else {
                        false
                    }
                }
                if (dashed) requestRender()
                true
            }
            KeyEvent.KEYCODE_1, KeyEvent.KEYCODE_2, KeyEvent.KEYCODE_3 -> {
                val idx = keyCode - KeyEvent.KEYCODE_1
                val picked = synchronized(engine) { pickRelicLocked(idx) }
                if (picked) {
                    requestRender()
                    true
                } else {
                    super.onKeyDown(keyCode, event)
                }
            }
            KeyEvent.KEYCODE_DPAD_LEFT -> {
                val picked = synchronized(engine) { pickRelicLocked(0) }
                if (picked) {
                    requestRender()
                    true
                } else {
                    super.onKeyDown(keyCode, event)
                }
            }
            KeyEvent.KEYCODE_DPAD_RIGHT -> {
                val picked = synchronized(engine) {
                    pickRelicLocked((engine.pendingRelicChoices.size - 1).coerceAtLeast(0))
                }
                if (picked) {
                    requestRender()
                    true
                } else {
                    super.onKeyDown(keyCode, event)
                }
            }
            KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_S -> {
                synchronized(engine) {
                    renderDirty = true
                    if (engine.phase == GamePhase.PLAYING) engine.setDuck(true)
                }
                requestRender()
                true
            }
            KeyEvent.KEYCODE_BUTTON_B -> {
                val isPlaying = synchronized(engine) {
                    if (engine.phase == GamePhase.PLAYING) {
                        renderDirty = true
                        engine.setDuck(true)
                        true
                    } else {
                        false
                    }
                }
                if (isPlaying) {
                    requestRender()
                    true
                } else {
                    handleBackPress()
                }
            }
            KeyEvent.KEYCODE_P, KeyEvent.KEYCODE_BUTTON_START, KeyEvent.KEYCODE_ESCAPE -> {
                handleBackPress()
            }
            KeyEvent.KEYCODE_M -> {
                synchronized(engine) {
                    renderDirty = true
                    synth.muted = !synth.muted
                    if (!synth.muted && engine.phase == GamePhase.PLAYING) synth.startMusic()
                    persistSave(saveMeta = false)
                }
                requestRender()
                true
            }
            KeyEvent.KEYCODE_3 -> {
                val handled = synchronized(engine) {
                    if (engine.phase == GamePhase.PERK_DRAFT) {
                        false
                    } else {
                        engine.render3D = !engine.render3D
                        showToastLocked(Strings.mode3dStatus(lang, engine.render3D))
                        persistSave(saveMeta = false)
                        renderDirty = true
                        true
                    }
                }
                if (handled) {
                    synth.playCoin(if (engine.render3D) 4 else 2)
                    requestRender()
                    true
                } else {
                    super.onKeyDown(keyCode, event)
                }
            }
            KeyEvent.KEYCODE_C -> {
                val handled = synchronized(engine) {
                    if (engine.phase == GamePhase.PERK_DRAFT) {
                        false
                    } else {
                        if (!engine.render3D) {
                            engine.render3D = true
                        }
                        engine.camera3D = if (engine.camera3D == Camera3DMode.DIORAMA) Camera3DMode.CHASE else Camera3DMode.DIORAMA
                        showToastLocked(Strings.camera3dStatus(lang, engine.camera3D))
                        persistSave(saveMeta = false)
                        renderDirty = true
                        true
                    }
                }
                if (handled) {
                    synth.playCoin(3)
                    requestRender()
                    true
                } else {
                    super.onKeyDown(keyCode, event)
                }
            }
            else -> super.onKeyDown(keyCode, event)
        }
    }

    override fun onKeyUp(keyCode: Int, event: KeyEvent): Boolean {
        if (Android18Compat.isSystemMetaNavigationEvent(event)) {
            return super.onKeyUp(keyCode, event)
        }
        return when (keyCode) {
            KeyEvent.KEYCODE_SPACE,
            KeyEvent.KEYCODE_DPAD_UP,
            KeyEvent.KEYCODE_W,
            KeyEvent.KEYCODE_BUTTON_A,
            KeyEvent.KEYCODE_ENTER,
            KeyEvent.KEYCODE_DPAD_CENTER,
            -> {
                synchronized(engine) {
                    if (engine.phase == GamePhase.PLAYING) engine.releaseJump()
                }
                true
            }
            KeyEvent.KEYCODE_DPAD_DOWN, KeyEvent.KEYCODE_S, KeyEvent.KEYCODE_BUTTON_B -> {
                synchronized(engine) {
                    engine.setDuck(false)
                }
                true
            }
            else -> super.onKeyUp(keyCode, event)
        }
    }

    private fun isHudGameplayButton(action: UiAction): Boolean {
        return action == UiAction.TOGGLE_PAUSE ||
            action == UiAction.TOGGLE_MUTE ||
            action == UiAction.TOGGLE_3D ||
            action == UiAction.CYCLE_CAMERA_3D ||
            action == UiAction.JUMP_BTN ||
            action == UiAction.DUCK_BTN ||
            action == UiAction.DASH_BTN
    }

    private fun accessibleButtonsLocked(): List<HitButton> {
        return if (engine.phase == GamePhase.PLAYING) {
            renderer.buttons.filter { isHudGameplayButton(it.action) }
        } else {
            renderer.buttons.toList()
        }
    }

    private fun accessibleLabelForLocked(hit: HitButton): String {
        if (hit.contentDescription.isNotBlank()) return hit.contentDescription
        return when (hit.action) {
            UiAction.START_RUN -> Strings.startRun(lang)
            UiAction.RESTART -> Strings.restart(lang)
            UiAction.RESUME -> Strings.resume(lang)
            UiAction.TITLE -> Strings.title(lang)
            UiAction.SELECT_HERO_STRIDE -> "Hero ${HeroId.STRIDE.displayName}"
            UiAction.SELECT_HERO_LILY -> "Hero ${HeroId.LILY.displayName}"
            UiAction.SELECT_HERO_KNIGHT -> "Hero ${HeroId.KNIGHT.displayName}"
            UiAction.SELECT_HERO_NINJA -> "Hero ${HeroId.NINJA.displayName}"
            UiAction.SELECT_HERO_ASTRO -> "Hero ${HeroId.ASTRO.displayName}"
            UiAction.SELECT_HERO_CUSTOM -> "Hero ${HeroId.CUSTOM.displayName}"
            UiAction.OPEN_SHOP -> Strings.shopTitle(lang)
            UiAction.OPEN_CREATOR -> Strings.creatorTitle(lang)
            UiAction.OPEN_DAILY -> Strings.dailyTitle(lang)
            UiAction.OPEN_TROPHY -> Strings.trophyTitle(lang)
            UiAction.OPEN_WEATHER -> Strings.weatherTitle(lang)
            UiAction.CLOSE_MODAL, UiAction.CLOSE_WEATHER, UiAction.CLOSE_RUN_CARD -> "Close"
            UiAction.SHOP_TAB -> "Shop tab ${hit.payload}"
            UiAction.SHOP_HAT -> "Hat ${hit.payload}"
            UiAction.SHOP_CAPE -> "Cape ${hit.payload}"
            UiAction.SHOP_PET -> "Pet ${hit.payload}"
            UiAction.SHOP_TRAIL -> "Trail ${hit.payload}"
            UiAction.SHOP_GADGET -> "Gadget ${hit.payload}"
            UiAction.SHOP_UNLOCK_SLOT3 -> "Unlock third gadget slot"
            UiAction.SHOP_BOOSTER -> "Booster ${hit.payload}"
            UiAction.SHOP_UPGRADE -> "Upgrade ${hit.payload}"
            UiAction.CREATOR_CYCLE -> "Customize ${hit.payload}"
            UiAction.CREATOR_PERK -> "${Strings.perk(lang)} ${meta.customHero.perkHeroId.displayName}"
            UiAction.CREATOR_EMOTE -> "${Strings.emote(lang)} ${meta.customHero.emote.label}"
            UiAction.CREATOR_USE -> Strings.useCustomHero(lang)
            UiAction.BUY_HERO -> "Hero ${hit.payload}"
            UiAction.CLAIM_DAILY -> "Claim daily quest"
            UiAction.CLAIM_TROPHY -> "Claim trophy ${hit.payload}"
            UiAction.TROPHY_PAGE -> "Trophy page ${hit.payload}"
            UiAction.SET_TOD_AUTO -> "Time of day Auto"
            UiAction.SET_TOD_DAY -> "Time of day Day"
            UiAction.SET_TOD_NIGHT -> "Time of day Night"
            UiAction.SET_WX_AUTO -> "Weather Auto"
            UiAction.SET_WX_CLEAR -> "Weather Clear"
            UiAction.SET_WX_RAIN -> "Weather Rain"
            UiAction.SET_WX_STORM -> "Weather Storm"
            UiAction.SET_WX_SNOW -> "Weather Snow"
            UiAction.SET_WX_FOG -> "Weather Fog"
            UiAction.DETECT_GPS_WEATHER -> "Detect live weather"
            UiAction.CITY_0 -> WeatherService.PRESET_CITIES.getOrNull(0)?.name ?: "City 1"
            UiAction.CITY_1 -> WeatherService.PRESET_CITIES.getOrNull(1)?.name ?: "City 2"
            UiAction.CITY_2 -> WeatherService.PRESET_CITIES.getOrNull(2)?.name ?: "City 3"
            UiAction.CITY_3 -> WeatherService.PRESET_CITIES.getOrNull(3)?.name ?: "City 4"
            UiAction.CITY_4 -> WeatherService.PRESET_CITIES.getOrNull(4)?.name ?: "City 5"
            UiAction.CITY_5 -> WeatherService.PRESET_CITIES.getOrNull(5)?.name ?: "City 6"
            UiAction.SELECT_MODE_ENDLESS -> "Mode ${GameMode.ENDLESS.label}"
            UiAction.SELECT_MODE_DAILY -> "Mode ${GameMode.DAILY.label}"
            UiAction.SELECT_MODE_HARDCORE -> "Mode ${GameMode.HARDCORE.label}"
            UiAction.SELECT_MODE_BOSS_RUSH -> "Mode ${GameMode.BOSS_RUSH.label}"
            UiAction.TOGGLE_WINTER_THEME -> "Toggle winter theme"
            UiAction.SET_THEME_CLASSIC -> "Classic theme"
            UiAction.SET_THEME_WINTER -> "Winter theme"
            UiAction.SET_THEME_CHRISTMAS -> "Christmas theme"
            UiAction.SET_THEME_NEON -> "Neon Overdrive theme"
            UiAction.SET_THEME_PLASTIC -> "Plastic Brick mode"
            UiAction.TOGGLE_3D -> if (engine.render3D) "3D Voxel Mode enabled" else "Enable 3D Voxel Mode Beta"
            UiAction.CYCLE_CAMERA_3D -> "3D camera ${engine.camera3D.label}"
            UiAction.TOGGLE_PAUSE -> Strings.paused(lang)
            UiAction.TOGGLE_MUTE -> if (synth.muted) "Unmute audio" else "Mute audio"
            UiAction.TOGGLE_MUSIC -> if (synth.musicMuted) "Unmute music" else "Mute music"
            UiAction.TOGGLE_SFX -> if (synth.sfxMuted) "Unmute sound effects" else "Mute sound effects"
            UiAction.TOGGLE_HAPTICS -> if (hapticsEnabled) "Disable haptics" else "Enable haptics"
            UiAction.TOGGLE_SWIPE -> if (swipeEnabled) "Disable swipe controls" else "Enable swipe controls"
            UiAction.TOGGLE_LANG -> "Switch language"
            UiAction.TOGGLE_LEFT_HAND -> "Switch left or right handed controls"
            UiAction.TOGGLE_TOUCH_BTNS -> "Toggle on-screen buttons"
            UiAction.EXPORT_SAVE -> Strings.exportSave(lang)
            UiAction.IMPORT_SAVE -> Strings.importSave(lang)
            UiAction.COPY_CHALLENGE -> Strings.shareCode(lang)
            UiAction.IMPORT_CHALLENGE -> Strings.challenge(lang)
            UiAction.VIEW_RUN_CARD -> Strings.viewCard(lang)
            UiAction.SHARE_CARD -> Strings.sharePng(lang)
            UiAction.SAVE_CARD -> Strings.savePng(lang)
            UiAction.JUMP_BTN -> Strings.jumpBtn(lang)
            UiAction.DUCK_BTN -> Strings.duckBtn(lang)
            UiAction.DASH_BTN -> Strings.dashBtn(lang)
            UiAction.PICK_RELIC -> {
                val idx = hit.payload.toIntOrNull()
                val relic = idx?.let { engine.pendingRelicChoices.getOrNull(it) }
                if (relic != null) {
                    "Relic ${idx + 1}: ${relic.displayName}, ${relic.shortDesc}"
                } else {
                    "${Strings.chooseRelic(lang)} ${hit.payload}"
                }
            }
            UiAction.OPEN_WORLD_MAP -> Strings.odysseyMap(lang)
            UiAction.START_ODYSSEY_STAGE -> {
                val stageNum = hit.payload.toIntOrNull()
                if (stageNum != null && stageNum in 1..OdysseyCampaign.STAGE_COUNT) {
                    val spec = OdysseyCampaign.getStage(stageNum)
                    val unlocked = meta.isOdysseyStageUnlocked(stageNum)
                    val stars = meta.odysseyStars.getOrElse(stageNum - 1) { 0 }
                    if (unlocked) {
                        "Stage ${spec.stage}: ${spec.name}, $stars of 3 stars"
                    } else {
                        "Stage ${spec.stage}: ${spec.name}, ${Strings.stageLocked(lang)}"
                    }
                } else {
                    "Stage ${hit.payload}"
                }
            }
            UiAction.TOGGLE_ODYSSEY_REMIX -> Strings.odysseyRemix(lang)
            UiAction.NEXT_ODYSSEY_STAGE -> "${Strings.nextStage(lang)} ${hit.payload}".trim()
            UiAction.CYCLE_JUKEBOX -> "${Strings.jukebox(lang)} ${meta.selectedMusicTrack.label}"
            UiAction.COPY_GHOST -> Strings.copyGhost(lang)
        }
    }

    private inner class GameAccessibilityHelper : ExploreByTouchHelper(this@GameView) {
        override fun getVirtualViewAt(x: Float, y: Float): Int {
            return synchronized(engine) {
                val list = accessibleButtonsLocked()
                for (i in list.lastIndex downTo 0) {
                    if (list[i].rect.contains(x, y)) return@synchronized i
                }
                INVALID_ID
            }
        }

        override fun getVisibleVirtualViews(virtualViewIds: MutableList<Int>) {
            synchronized(engine) {
                val list = accessibleButtonsLocked()
                for (i in list.indices) {
                    virtualViewIds.add(i)
                }
                if (renderer.toastMessage != null) {
                    virtualViewIds.add(TOAST_VIRTUAL_ID)
                }
            }
        }

        override fun onPopulateNodeForVirtualView(
            virtualViewId: Int,
            node: AccessibilityNodeInfoCompat,
        ) {
            if (virtualViewId == TOAST_VIRTUAL_ID) {
                val msg = synchronized(engine) { renderer.toastMessage ?: "" }
                node.text = msg
                node.contentDescription = msg.ifEmpty { "Status" }
                node.liveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
                @Suppress("DEPRECATION")
                node.setBoundsInParent(Rect(0, 0, width.coerceAtLeast(1), (48 * initialDensity).roundToInt().coerceAtLeast(1)))
                return
            }

            val hitAndLabel = synchronized(engine) {
                val hit = accessibleButtonsLocked().getOrNull(virtualViewId)
                if (hit != null) {
                    hit to accessibleLabelForLocked(hit)
                } else {
                    null
                }
            }

            if (hitAndLabel == null) {
                node.contentDescription = ""
                @Suppress("DEPRECATION")
                node.setBoundsInParent(Rect(0, 0, 1, 1))
                return
            }

            val (hit, label) = hitAndLabel
            val left = hit.rect.left.roundToInt().coerceAtLeast(0)
            val top = hit.rect.top.roundToInt().coerceAtLeast(0)
            val right = hit.rect.right.roundToInt().coerceAtLeast(left + 1)
            val bottom = hit.rect.bottom.roundToInt().coerceAtLeast(top + 1)
            val bounds = Rect(left, top, right, bottom)
            node.className = Button::class.java.name
            node.contentDescription = label
            node.text = label
            node.isClickable = true
            node.addAction(AccessibilityNodeInfoCompat.ACTION_CLICK)
            @Suppress("DEPRECATION")
            node.setBoundsInParent(bounds)
        }

        override fun onPerformActionForVirtualView(
            virtualViewId: Int,
            action: Int,
            arguments: Bundle?,
        ): Boolean {
            if (action != AccessibilityNodeInfoCompat.ACTION_CLICK || virtualViewId == TOAST_VIRTUAL_ID) {
                return false
            }
            val performed = synchronized(engine) {
                val hit = accessibleButtonsLocked().getOrNull(virtualViewId) ?: return@synchronized false
                handleButtonPressLocked(hit, MotionEvent.INVALID_POINTER_ID)
                if (hit.action == UiAction.JUMP_BTN) {
                    engine.releaseJump()
                } else if (hit.action == UiAction.DUCK_BTN) {
                    engine.setDuck(false)
                }
                true
            }
            if (performed) {
                requestRender()
                sendEventForVirtualView(virtualViewId, AccessibilityEvent.TYPE_VIEW_CLICKED)
            }
            return performed
        }
    }
}
