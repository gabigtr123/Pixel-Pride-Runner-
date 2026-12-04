package com.gabigtr123.pixelstride.nativealpha

import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import java.util.Locale
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.roundToInt
import kotlin.math.sin

enum class UiAction {
    START_RUN,
    SELECT_HERO_STRIDE,
    SELECT_HERO_LILY,
    SELECT_HERO_KNIGHT,
    SELECT_HERO_NINJA,
    SELECT_HERO_ASTRO,
    SELECT_HERO_CUSTOM,
    OPEN_SHOP,
    OPEN_CREATOR,
    OPEN_DAILY,
    OPEN_TROPHY,
    OPEN_WEATHER,
    CLOSE_MODAL,
    CLOSE_WEATHER,
    SHOP_TAB,
    SHOP_HAT,
    SHOP_CAPE,
    SHOP_PET,
    SHOP_TRAIL,
    SHOP_GADGET,
    SHOP_UNLOCK_SLOT3,
    SHOP_BOOSTER,
    SHOP_UPGRADE,
    CREATOR_CYCLE,
    CREATOR_USE,
    CLAIM_DAILY,
    CLAIM_TROPHY,
    TROPHY_PAGE,
    SET_TOD_AUTO,
    SET_TOD_DAY,
    SET_TOD_NIGHT,
    SET_WX_AUTO,
    SET_WX_CLEAR,
    SET_WX_RAIN,
    SET_WX_STORM,
    SET_WX_SNOW,
    SET_WX_FOG,
    DETECT_GPS_WEATHER,
    CITY_0,
    CITY_1,
    CITY_2,
    CITY_3,
    CITY_4,
    CITY_5,
    SELECT_MODE_ENDLESS,
    SELECT_MODE_DAILY,
    SELECT_MODE_HARDCORE,
    SELECT_MODE_BOSS_RUSH,
    TOGGLE_WINTER_THEME,
    SET_THEME_CLASSIC,
    SET_THEME_WINTER,
    SET_THEME_CHRISTMAS,
    TOGGLE_PAUSE,
    TOGGLE_MUTE,
    TOGGLE_MUSIC,
    TOGGLE_SFX,
    TOGGLE_HAPTICS,
    TOGGLE_SWIPE,
    TOGGLE_LANG,
    TOGGLE_LEFT_HAND,
    TOGGLE_TOUCH_BTNS,
    EXPORT_SAVE,
    IMPORT_SAVE,
    RESUME,
    RESTART,
    TITLE,
    VIEW_RUN_CARD,
    CLOSE_RUN_CARD,
    SHARE_CARD,
    SAVE_CARD,
    JUMP_BTN,
    DUCK_BTN,
}

data class HitButton(val action: UiAction, val rect: RectF, val payload: String = "")

class GameRenderer(
    private val displayFont: Typeface,
    private val uiFont: Typeface,
) {
    private val paint = Paint().apply {
        isAntiAlias = false
        style = Paint.Style.FILL
    }
    private val bmpPaint = Paint().apply {
        isAntiAlias = false
        isFilterBitmap = false
    }
    private val strokePaint = Paint().apply {
        isAntiAlias = false
        style = Paint.Style.STROKE
        strokeWidth = 2f
    }
    private val displayPaint = Paint().apply {
        isAntiAlias = false
        typeface = displayFont
    }
    private val uiPaint = Paint().apply {
        isAntiAlias = false
        typeface = uiFont
    }

    // Cached BitmapShaders eliminate ~1,100 JNI drawRect calls/frame (underground bricks + sky dither seams!)
    private val brickPaint = Paint().apply {
        isAntiAlias = false
        isFilterBitmap = false
    }
    private val brickMatrix = Matrix()
    private var cachedBrickMain = 0
    private var cachedBrickDark = 0
    private var cachedBrickAccent = 0
    private var brickShader: BitmapShader? = null

    private val ditherPaint1 = Paint().apply {
        isAntiAlias = false
        isFilterBitmap = false
    }
    private val ditherPaint2 = Paint().apply {
        isAntiAlias = false
        isFilterBitmap = false
    }
    private val ditherMatrix = Matrix()
    private var cachedDither1 = 0
    private var cachedDither2 = 0
    private var ditherShader1: BitmapShader? = null
    private var ditherShader2: BitmapShader? = null

    val buttons = mutableListOf<HitButton>()
    var activeModalPanelRect: RectF? = null

    private val metaModals = MetaModalsRenderer(
        paint = paint,
        strokePaint = strokePaint,
        displayPaint = displayPaint,
        uiPaint = uiPaint,
        buttons = buttons,
        onModalPanelRect = { rect -> activeModalPanelRect = rect },
        drawPixelPanel = { c, r, dp -> drawPixelPanel(c, r, dp) },
        drawPrimaryBtn = { c, r, label, sz, dp, dimmed -> drawPixelButtonPrimary(c, r, label, sz, dp, dimmed = dimmed) },
        drawSecondaryBtn = { c, r, label, sz, dp, col, icon -> drawPixelButtonSecondary(c, r, label, sz, dp, col, icon) },
        drawModePill = { c, r, label, sel, dp, icon, accent, owned, dimmed -> drawModePill(c, r, label, sel, dp, icon, accent, owned, dimmed) },
        drawShadowTitle = { c, txt, x, y, sz, col, dp, al, maxW -> drawShadowDisplayText(c, txt, x, y, sz, col, dp, al, maxW) },
    )

    var toastMessage: String? = null
    var toastTimer: Float = 0f
    private val activePillsBuilder = StringBuilder(48)
    private val hudScoreBuilder = StringBuilder(16)
    private val hudStatsBuilder = StringBuilder(40)

    companion object {
        // Hoisted constant parallax & UI option geometry (zero per-frame array allocations at 120Hz)
        private val CLOUD_DEFS = arrayOf(
            floatArrayOf(28f, -40f, 44f, 12f),
            floatArrayOf(158f, -22f, 32f, 10f),
            floatArrayOf(292f, -48f, 52f, 14f),
            floatArrayOf(410f, -10f, 36f, 10f),
        )
        private val CITY_TOWERS = arrayOf(
            floatArrayOf(6f, 22f, 68f),
            floatArrayOf(32f, 28f, 86f),
            floatArrayOf(64f, 20f, 58f),
            floatArrayOf(88f, 26f, 74f),
        )
        private val MEGA_TOWERS = arrayOf(
            floatArrayOf(4f, 26f, 78f, 0f),
            floatArrayOf(34f, 32f, 94f, 1f),
            floatArrayOf(70f, 22f, 64f, 0f),
            floatArrayOf(96f, 22f, 84f, 1f),
        )
        private val HERO_ACTIONS = arrayOf(
            HeroId.STRIDE to UiAction.SELECT_HERO_STRIDE,
            HeroId.LILY to UiAction.SELECT_HERO_LILY,
            HeroId.KNIGHT to UiAction.SELECT_HERO_KNIGHT,
            HeroId.NINJA to UiAction.SELECT_HERO_NINJA,
            HeroId.ASTRO to UiAction.SELECT_HERO_ASTRO,
            HeroId.CUSTOM to UiAction.SELECT_HERO_CUSTOM,
        )
        private val MODE_ACTIONS = arrayOf(
            GameMode.ENDLESS to UiAction.SELECT_MODE_ENDLESS,
            GameMode.DAILY to UiAction.SELECT_MODE_DAILY,
            GameMode.HARDCORE to UiAction.SELECT_MODE_HARDCORE,
            GameMode.BOSS_RUSH to UiAction.SELECT_MODE_BOSS_RUSH,
        )
        private val TOD_OPTIONS = arrayOf(
            TimeOfDayMode.AUTO to UiAction.SET_TOD_AUTO,
            TimeOfDayMode.DAY to UiAction.SET_TOD_DAY,
            TimeOfDayMode.NIGHT to UiAction.SET_TOD_NIGHT,
        )
        private val CITY_ACTIONS = arrayOf(
            UiAction.CITY_0,
            UiAction.CITY_1,
            UiAction.CITY_2,
            UiAction.CITY_3,
            UiAction.CITY_4,
            UiAction.CITY_5,
        )
    }

    private fun computeWorldOffsetY(vw: Float, vh: Float, isPortrait: Boolean, engine: GameEngine, scale: Float): Float {
        val base = (vh - engine.worldHeight * scale) / 2f
        // On shorter portrait screens (16:9 / 4:3 tablets), nudge the Title diorama up so the running hero
        // stands cleanly above the START RUN arcade deck instead of getting occluded behind it.
        if (isPortrait && engine.phase == GamePhase.TITLE) {
            val aspect = vh / vw
            if (aspect < 1.95f) {
                val lift = ((1.95f - aspect) * 0.24f * vh).coerceIn(0f, 0.14f * vh)
                return base - lift
            }
        }
        return base
    }

    fun render(
        canvas: Canvas,
        viewWidth: Int,
        viewHeight: Int,
        insetTopPx: Float,
        insetBottomPx: Float,
        engine: GameEngine,
        meta: MetaProgressionManager,
        shopTab: ShopTab,
        trophyPage: Int,
        muted: Boolean,
        runCardPreview: Bitmap?,
        musicMuted: Boolean = muted,
        sfxMuted: Boolean = muted,
        hapticsEnabled: Boolean = true,
        swipeEnabled: Boolean = true,
        lang: AppLang = AppLang.EN,
        leftHanded: Boolean = false,
        showTouchButtons: Boolean = true,
        insetLeftPx: Float = 0f,
        insetRightPx: Float = 0f,
    ) {
        buttons.clear()
        activeModalPanelRect = null
        val vw = viewWidth.toFloat().coerceAtLeast(1f)
        val vh = viewHeight.toFloat().coerceAtLeast(1f)
        val isPortrait = vh >= vw
        val scale = if (isPortrait) vw / engine.worldWidth else vh / engine.worldHeight
        val visibleWorldW = vw / scale
        val visibleWorldH = vh / scale
        val offsetX = (vw - engine.worldWidth * scale) / 2f
        val offsetY = computeWorldOffsetY(vw, vh, isPortrait, engine, scale)

        canvas.save()
        canvas.translate(offsetX, offsetY)
        canvas.scale(scale, scale)

        if ((engine.phase == GamePhase.PLAYING || engine.phase == GamePhase.GAME_OVER) && engine.screenShake > 0.2f) {
            val sx = ((engine.shakePhase * 90f).toInt() % 3 - 1) * engine.screenShake * 0.5f
            val sy = ((engine.shakePhase * 70f).toInt() % 3 - 1) * engine.screenShake * 0.4f
            canvas.translate(sx, sy)
        }

        val worldLeft = -offsetX / scale - 8f
        val worldTop = -offsetY / scale - 8f
        val worldRight = worldLeft + visibleWorldW + 16f
        val worldBottom = worldTop + visibleWorldH + 16f
        drawWorld(canvas, engine, isPortrait, worldLeft, worldTop, worldRight, worldBottom)
        canvas.restore()

        // Exact v3.0.3 screen-edge status borders (Slow-Mo cyan + Low-HP crimson pulse)
        if (engine.phase == GamePhase.PLAYING) {
            val borderPx = (3f * scale).coerceAtLeast(4f)
            if (engine.slowMoTimer > 0f) {
                paint.color = Color.argb(56, 104, 224, 255)
                canvas.drawRect(0f, 0f, vw, borderPx, paint)
                canvas.drawRect(0f, vh - borderPx, vw, vh, paint)
            }
            if (engine.hp == 1) {
                val pulse = 0.14f + 0.10f * sin(engine.elapsed * 7f)
                paint.color = Color.argb((pulse * 255f).toInt().coerceIn(0, 255), 232, 48, 72)
                val warnPx = (4f * scale).coerceAtLeast(6f)
                canvas.drawRect(0f, 0f, vw, warnPx, paint)
                canvas.drawRect(0f, vh - warnPx, vw, vh, paint)
                canvas.drawRect(0f, 0f, warnPx, vh, paint)
                canvas.drawRect(vw - warnPx, 0f, vw, vh, paint)
            }
        }

        val topSafe = insetTopPx + 10f
        val bottomSafe = insetBottomPx + 12f
        val leftSafe = insetLeftPx + 8f
        val rightSafe = insetRightPx + 8f
        when (engine.phase) {
            GamePhase.TITLE -> drawTitleOverlay(canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, meta, muted, lang)
            GamePhase.WEATHER -> drawWeatherModal(canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, lang)
            GamePhase.SHOP -> metaModals.drawShopModal(canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, meta, shopTab, lang)
            GamePhase.CREATOR -> metaModals.drawCreatorModal(canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, meta, lang)
            GamePhase.DAILY -> metaModals.drawDailyModal(canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, meta, lang)
            GamePhase.TROPHY -> metaModals.drawTrophyModal(canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, meta, trophyPage, lang)
            GamePhase.PLAYING -> drawPlayingHud(canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, muted, lang, leftHanded, showTouchButtons)
            GamePhase.PAUSED -> {
                drawPlayingHud(canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, muted, lang, leftHanded, showTouchButtons)
                buttons.clear() // Prevent background HUD buttons from intercepting Pause modal taps!
                drawPauseOverlay(canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, musicMuted, sfxMuted, hapticsEnabled, swipeEnabled, lang, leftHanded, showTouchButtons)
            }
            GamePhase.GAME_OVER -> drawGameOverOverlay(canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, meta, lang)
            GamePhase.RUN_CARD -> drawRunCardModal(canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, runCardPreview, lang)
        }

        if (toastMessage != null && toastTimer > 0f) {
            drawToast(canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, toastMessage!!)
        }
    }

    private fun getBlendedBiome(engine: GameEngine): BiomePalette {
        if (engine.christmasTheme) return CHRISTMAS_BIOME_PALETTE
        if (engine.winterTheme) return WINTER_BIOME_PALETTE
        val currIdx = engine.zoneIndex % BIOMES.size
        val nextIdx = (currIdx + 1) % BIOMES.size
        val curr = BIOMES[currIdx]
        val next = BIOMES[nextIdx]
        val zoneProgress = (engine.distance % 400f) / 400f
        if (zoneProgress < 0.85f || engine.phase == GamePhase.TITLE) return curr
        val t = ((zoneProgress - 0.85f) / 0.15f).coerceIn(0f, 1f)
        return BiomePalette(
            name = curr.name,
            skyTop = blendColor(curr.skyTop, next.skyTop, t),
            skyMid = blendColor(curr.skyMid, next.skyMid, t),
            skyHorizon = blendColor(curr.skyHorizon, next.skyHorizon, t),
            celestialType = curr.celestialType,
            celestialColor = blendColor(curr.celestialColor, next.celestialColor, t),
            starAlpha = curr.starAlpha + (next.starAlpha - curr.starAlpha) * t,
            cloudMain = blendColor(curr.cloudMain, next.cloudMain, t),
            cloudShadow = blendColor(curr.cloudShadow, next.cloudShadow, t),
            farMountain = blendColor(curr.farMountain, next.farMountain, t),
            nearHill = blendColor(curr.nearHill, next.nearHill, t),
            ruinColor = blendColor(curr.ruinColor, next.ruinColor, t),
            ruinHighlight = blendColor(curr.ruinHighlight, next.ruinHighlight, t),
            grassTop = blendColor(curr.grassTop, next.grassTop, t),
            grassTrim = blendColor(curr.grassTrim, next.grassTrim, t),
            dirtMain = blendColor(curr.dirtMain, next.dirtMain, t),
            dirtDark = blendColor(curr.dirtDark, next.dirtDark, t),
            dirtAccent = blendColor(curr.dirtAccent, next.dirtAccent, t),
            weather = curr.weather,
        )
    }

    private fun applyDayNightCycle(biome: BiomePalette, nightFactor: Float): BiomePalette {
        val nf = nightFactor.coerceIn(0f, 1f)
        if (nf <= 0.01f) return biome
        val duskGlow = (1f - abs(nf - 0.5f) * 2.6f).coerceIn(0f, 1f)
        val baseSkyMid = blendColor(biome.skyMid, 0xFF16224A.toInt(), nf * 0.88f)
        val baseSkyHor = blendColor(biome.skyHorizon, 0xFF283A6E.toInt(), nf * 0.85f)
        return biome.copy(
            celestialType = when {
                nf >= 0.62f -> CelestialType.MOON
                nf >= 0.34f -> CelestialType.SUNSET
                else -> CelestialType.SUN
            },
            celestialColor = when {
                nf >= 0.62f -> 0xFFF2F6FF.toInt()
                nf >= 0.34f -> blendColor(0xFFFFE478.toInt(), 0xFFFF9858.toInt(), duskGlow)
                else -> biome.celestialColor
            },
            starAlpha = maxOf(biome.starAlpha, ((nf - 0.35f) / 0.65f).coerceIn(0f, 1f) * 0.92f),
            skyTop = blendColor(biome.skyTop, 0xFF0B1028.toInt(), nf * 0.90f),
            skyMid = if (duskGlow > 0.05f) blendColor(baseSkyMid, 0xFFC86068.toInt(), duskGlow * 0.42f) else baseSkyMid,
            skyHorizon = if (duskGlow > 0.05f) blendColor(baseSkyHor, 0xFFF4A262.toInt(), duskGlow * 0.55f) else baseSkyHor,
            cloudMain = blendColor(biome.cloudMain, 0xFF485888.toInt(), nf * 0.68f),
            cloudShadow = blendColor(biome.cloudShadow, 0xFF263056.toInt(), nf * 0.72f),
            farMountain = blendColor(biome.farMountain, 0xFF1A2446.toInt(), nf * 0.58f),
            nearHill = blendColor(biome.nearHill, 0xFF1F2C4C.toInt(), nf * 0.52f),
            ruinColor = blendColor(biome.ruinColor, 0xFF2A3458.toInt(), nf * 0.52f),
            ruinHighlight = blendColor(biome.ruinHighlight, 0xFF586A9C.toInt(), nf * 0.45f),
        )
    }

    private fun drawWorld(
        c: Canvas,
        engine: GameEngine,
        isPortrait: Boolean,
        worldLeft: Float,
        worldTop: Float,
        worldRight: Float,
        worldBottom: Float,
    ) {
        val w = engine.worldWidth
        val groundY = engine.groundY
        val baseBiome = getBlendedBiome(engine)
        val night = engine.nightFactor()
        val christmasTheme = engine.christmasTheme
        val winterTheme = engine.winterTheme
        val biome = if (christmasTheme) baseBiome else applyDayNightCycle(baseBiome, night)
        val wx = engine.effectiveWeather()
        val isWet = wx == WeatherCondition.RAIN || wx == WeatherCondition.STORM
        val isSnow = winterTheme || christmasTheme || wx == WeatherCondition.SNOW
        val isEmbers = !isWet && !isSnow && wx != WeatherCondition.FOG && baseBiome.weather == "embers"
        val landscapeIdx = (engine.level - 1).coerceAtLeast(0) % 5

        // 1. Exact v3.0.3 stepped 3-band 8-bit sky + 2px pixel dither seams
        val band1Y = groundY - 150f
        val band2Y = groundY - 74f
        paint.color = biome.skyTop
        c.drawRect(worldLeft, worldTop, worldRight, band1Y, paint)
        paint.color = biome.skyMid
        c.drawRect(worldLeft, band1Y, worldRight, band2Y, paint)
        paint.color = biome.skyHorizon
        c.drawRect(worldLeft, band2Y, worldRight, groundY, paint)

        // Cached 4x2px sky dither seams (2 drawRect calls instead of ~240 JNI calls/frame!)
        val sh1 = ensureDitherShader(1, biome.skyMid)
        ditherMatrix.setTranslate(0f, band1Y - 2f)
        sh1.setLocalMatrix(ditherMatrix)
        c.drawRect(worldLeft, band1Y - 2f, worldRight, band1Y, ditherPaint1)

        val sh2 = ensureDitherShader(2, biome.skyHorizon)
        ditherMatrix.setTranslate(2f, band2Y - 2f)
        sh2.setLocalMatrix(ditherMatrix)
        c.drawRect(worldLeft, band2Y - 2f, worldRight, band2Y, ditherPaint2)

        // 2. Deterministic 42-star twinkling starfield
        if (biome.starAlpha > 0.02f) {
            val starSpanY = (band2Y - worldTop - 16f).coerceAtLeast(40f).toInt()
            for (i in 0 until 42) {
                val sx = ((i * 73 + 19) % 480).toFloat()
                val sy = worldTop + 10f + ((i * 41 + 11) % starSpanY).toFloat()
                if (sx < worldLeft || sx > worldRight) continue
                val twinkle = 0.45f + 0.55f * sin(engine.elapsed * 3.2f + i * 0.9f)
                paint.color = Color.argb((biome.starAlpha * twinkle * 255f).toInt().coerceIn(0, 255), 255, 249, 224)
                val sz = if (i % 5 == 0) 2f else 1f
                c.drawRect(sx, sy, sx + sz, sy + sz, paint)
            }
        }

        // 2b. Christmas Theme: Animated Aurora Borealis curtains + Santa's Sleigh & 2 Reindeer in the sky!
        if (christmasTheme) {
            val auroraBaseY = band1Y - 36f
            var ax = floor(worldLeft / 12f) * 12f
            var colIdx = 0
            while (ax < worldRight + 12f) {
                val wave = sin(engine.elapsed * 1.5f + ax * 0.035f) * 10f
                val h1 = 22f + sin(engine.elapsed * 2.1f + ax * 0.05f) * 8f
                paint.color = if (colIdx % 3 == 0) Color.argb(66, 68, 242, 176) else Color.argb(50, 88, 212, 255)
                c.drawRect(ax, auroraBaseY + wave, ax + 10f, auroraBaseY + wave + h1, paint)
                paint.color = Color.argb(38, 178, 108, 255)
                c.drawRect(ax + 2f, auroraBaseY + wave - 8f, ax + 10f, auroraBaseY + wave + 8f, paint)
                ax += 12f
                colIdx++
            }

            // Santa's Sleigh + 2 Reindeer (lead Rudolph with blinking red nose!) flying left-to-right across upper sky
            val sleighSpan = (worldRight - worldLeft) + 140f
            val sleighX = (worldLeft - 70f + ((engine.elapsed * 22f) % sleighSpan)).roundToInt().toFloat()
            val sleighY = (band1Y - 22f + sin(engine.elapsed * 2.4f) * 5f).roundToInt().toFloat()
            // Sleigh golden runners & crimson body
            paint.color = 0xFFFFD848.toInt()
            c.drawRect(sleighX, sleighY + 8f, sleighX + 18f, sleighY + 10f, paint)
            c.drawRect(sleighX + 16f, sleighY + 6f, sleighX + 19f, sleighY + 9f, paint)
            paint.color = 0xFFD82438.toInt()
            c.drawRect(sleighX + 2f, sleighY + 3f, sleighX + 15f, sleighY + 8f, paint)
            c.drawRect(sleighX + 1f, sleighY + 1f, sleighX + 5f, sleighY + 5f, paint)
            // Santa + white hat trim + gift sack
            paint.color = 0xFF9C5C30.toInt()
            c.drawRect(sleighX + 3f, sleighY - 1f, sleighX + 8f, sleighY + 3f, paint)
            paint.color = 0xFFE83040.toInt()
            c.drawRect(sleighX + 8f, sleighY - 2f, sleighX + 13f, sleighY + 3f, paint)
            paint.color = 0xFFFFFFFF.toInt()
            c.drawRect(sleighX + 9f, sleighY - 3f, sleighX + 12f, sleighY - 1f, paint)
            // Golden reins
            paint.color = 0xFFFFE078.toInt()
            c.drawRect(sleighX + 14f, sleighY + 4f, sleighX + 46f, sleighY + 5f, paint)
            // 2 Reindeer silhouettes
            val legBob = ((engine.elapsed * 8f).toInt() % 2).toFloat()
            for (r in 0 until 2) {
                val rx = sleighX + 24f + r * 16f
                val ry = sleighY + 2f + (if (r == 1) -1f else 0f)
                paint.color = 0xFF9C5C30.toInt()
                c.drawRect(rx, ry + 1f, rx + 8f, ry + 5f, paint)
                c.drawRect(rx + 6f, ry - 2f, rx + 10f, ry + 2f, paint)
                paint.color = 0xFFD8A860.toInt()
                c.drawRect(rx + 7f, ry - 5f, rx + 9f, ry - 2f, paint)
                paint.color = 0xFF683618.toInt()
                c.drawRect(rx + 1f, ry + 5f, rx + 3f, ry + 7f + legBob, paint)
                c.drawRect(rx + 6f, ry + 5f, rx + 8f, ry + 8f - legBob, paint)
                if (r == 1) {
                    val blinkNose = ((engine.elapsed * 7f).toInt() % 2) == 0
                    paint.color = if (blinkNose) 0xFFFF2838.toInt() else 0xFFFF98A0.toInt()
                    c.drawRect(rx + 10f, ry - 1f, rx + 12f, ry + 1f, paint)
                }
            }
        }

        // 3. Exact v3.0.3 Pixel Sun / Sunset Disc / Crescent Moon
        val celX = w - (if (isPortrait) 54f else 82f)
        val celY = when {
            biome.celestialType == CelestialType.SUNSET -> groundY - 96f
            isPortrait -> band1Y - 56f
            else -> band1Y - 20f
        }
        paint.color = biome.celestialColor
        c.drawRect(celX - 10f, celY - 14f, celX + 10f, celY + 14f, paint)
        c.drawRect(celX - 14f, celY - 10f, celX + 14f, celY + 10f, paint)
        if (biome.celestialType == CelestialType.MOON) {
            paint.color = biome.skyTop
            c.drawRect(celX - 4f, celY - 12f, celX + 10f, celY + 10f, paint)
            c.drawRect(celX - 8f, celY - 8f, celX + 6f, celY + 6f, paint)
        }

        // 4. Exact v3.0.3 3-tier fluffy pixel clouds (4 varied silhouettes, zero per-frame allocs)
        val cloudScroll = engine.scrollX * 0.10f
        val cloudSpan = 480f + 90f
        for (cd in CLOUD_DEFS) {
            val cx = ((((cd[0] - cloudScroll) % cloudSpan) + cloudSpan) % cloudSpan - 60f).roundToInt().toFloat()
            val cy = (band1Y + cd[1]).roundToInt().toFloat()
            val cw = cd[2]
            val ch = cd[3]
            paint.color = biome.cloudShadow
            c.drawRect(cx + 2f, cy + 4f, cx + 2f + cw, cy + 4f + ch - 2f, paint)
            paint.color = biome.cloudMain
            c.drawRect(cx, cy + 2f, cx + cw, cy + 2f + ch - 4f, paint)
            c.drawRect(cx + 6f, cy - 4f, cx + 6f + cw - 14f, cy + 4f, paint)
            c.drawRect(cx + 12f, cy - 8f, cx + 12f + maxOf(10f, cw - 26f), cy - 2f, paint)
        }

        // 5. Exact v3.0.3 Far Parallax Silhouettes (100% stepped pixel art — zero smooth triangles!)
        val mtnScroll = engine.scrollX * 0.20f
        val mtnTile = 120f
        val mtnOffset = -(((mtnScroll % mtnTile) + mtnTile) % mtnTile)
        var baseFar = mtnOffset - mtnTile
        while (baseFar < worldRight + mtnTile) {
            val bx = baseFar.roundToInt().toFloat()
            if (christmasTheme) {
                // North Pole Alpine Peaks + Candy-Striped North Pole Beacon Tower
                for (step in 0 until 15) {
                    val mw = (68 - step * 4).toFloat()
                    paint.color = if (step >= 9) 0xFFF4FAFF.toInt() else biome.farMountain
                    val sx = bx + 4f + step * 2f
                    val sy = groundY - 12f - step * 5f
                    c.drawRect(sx, sy, sx + mw, sy + 6f, paint)
                }
                for (step in 0 until 10) {
                    val mw = (48 - step * 4).toFloat()
                    paint.color = if (step >= 6) 0xFFF4FAFF.toInt() else biome.farMountain
                    val sx = bx + 64f + step * 2f
                    val sy = groundY - 12f - step * 5f
                    c.drawRect(sx, sy, sx + mw, sy + 6f, paint)
                }
                // Candy-striped North Pole beacon pole
                for (seg in 0 until 9) {
                    paint.color = if (seg % 2 == 0) 0xFFE82838.toInt() else 0xFFFFFFFF.toInt()
                    c.drawRect(bx + 104f, groundY - 6f - seg * 5f, bx + 110f, groundY - 1f - seg * 5f, paint)
                }
                val beaconPulse = ((engine.elapsed * 4f).toInt() % 2) == 0
                paint.color = if (beaconPulse) 0xFFFFE858.toInt() else 0xFFFF9838.toInt()
                c.drawRect(bx + 102f, groundY - 56f, bx + 112f, groundY - 48f, paint)
                paint.color = 0xFFFFFFFF.toInt()
                c.drawRect(bx + 105f, groundY - 54f, bx + 109f, groundY - 50f, paint)
            } else when (landscapeIdx) {
                1 -> {
                    // Level 2: Pyramid Canyon — stepped desert mesas & shaded twin pyramids
                    paint.color = biome.farMountain
                    c.drawRect(bx + 6f, groundY - 46f, bx + 54f, groundY, paint)
                    c.drawRect(bx + 12f, groundY - 56f, bx + 48f, groundY - 46f, paint)
                    paint.color = if (winterTheme) 0xFFF4FAFF.toInt() else biome.cloudShadow
                    c.drawRect(bx + 12f, groundY - 56f, bx + 48f, groundY - 52f, paint)
                    for (step in 0 until 13) {
                        val pw = (54 - step * 4).toFloat()
                        val sx = bx + 62f + step * 2f
                        val sy = groundY - 8f - step * 5f
                        paint.color = if (step >= 10 && winterTheme) 0xFFF4FAFF.toInt() else biome.farMountain
                        c.drawRect(sx, sy, sx + pw, sy + 5f, paint)
                        paint.color = biome.cloudShadow
                        c.drawRect(sx, sy, sx + maxOf(2f, floor(pw * 0.35f)), sy + 5f, paint)
                    }
                }
                2 -> {
                    // Level 3: Starlight City — distant retro skyline towers + antennas + windows
                    for (t in CITY_TOWERS) {
                        val tx = bx + t[0]
                        val tw = t[1]
                        val th = t[2]
                        paint.color = biome.farMountain
                        c.drawRect(tx, groundY - th, tx + tw, groundY, paint)
                        if (winterTheme) {
                            paint.color = 0xFFF4FAFF.toInt()
                            c.drawRect(tx, groundY - th - 2f, tx + tw, groundY - th + 1f, paint)
                        }
                        paint.color = biome.ruinHighlight
                        c.drawRect(tx + floor(tw / 2f), groundY - th - 10f, tx + floor(tw / 2f) + 2f, groundY - th, paint)
                        paint.color = if (biome.starAlpha > 0.3f) 0xFFFFE478.toInt() else biome.cloudShadow
                        var wy = groundY - th + 6f
                        while (wy < groundY - 12f) {
                            var wxPos = tx + 4f
                            while (wxPos < tx + tw - 4f) {
                                c.drawRect(wxPos, wy, wxPos + 3f, wy + 4f, paint)
                                wxPos += 6f
                            }
                            wy += 9f
                        }
                    }
                }
                3 -> {
                    // Level 4: Crystal Peaks — stepped twin crystal spires (cyan & magenta tips)
                    for (step in 0 until 16) {
                        val sw = maxOf(4f, (34 - step * 2).toFloat())
                        paint.color = if (step >= 12) 0xFF78E8FF.toInt() else biome.farMountain
                        c.drawRect(bx + 12f + step, groundY - 10f - step * 5f, bx + 12f + step + sw, groundY - 4f - step * 5f, paint)
                    }
                    for (step in 0 until 13) {
                        val sw = maxOf(4f, (28 - step * 2).toFloat())
                        paint.color = if (step >= 9) 0xFFE878FF.toInt() else biome.farMountain
                        c.drawRect(bx + 68f + step, groundY - 10f - step * 5f, bx + 68f + step + sw, groundY - 4f - step * 5f, paint)
                    }
                }
                4 -> {
                    // Level 5: Cyber Neon Skyway — stepped megatowers with cyan/magenta neon strips & holo billboards
                    for (t in MEGA_TOWERS) {
                        val tx = bx + t[0]
                        val tw = t[1]
                        val th = t[2]
                        val isCyan = t[3] > 0.5f
                        paint.color = biome.farMountain
                        c.drawRect(tx, groundY - th, tx + tw, groundY, paint)
                        // Neon trim & vertical laser edge
                        paint.color = if (isCyan) 0xFF58F0FF.toInt() else 0xFFFF48C8.toInt()
                        c.drawRect(tx, groundY - th, tx + tw, groundY - th + 2f, paint)
                        c.drawRect(tx + 2f, groundY - th + 4f, tx + 4f, groundY - 8f, paint)
                        // Glowing holo billboard
                        paint.color = if (isCyan) 0xFFFF48C8.toInt() else 0xFF58F0FF.toInt()
                        c.drawRect(tx + 7f, groundY - th + 12f, tx + tw - 5f, groundY - th + 22f, paint)
                        paint.color = 0xFF121028.toInt()
                        c.drawRect(tx + 9f, groundY - th + 14f, tx + tw - 7f, groundY - th + 20f, paint)
                        paint.color = 0xFFFFE478.toInt()
                        c.drawRect(tx + 11f, groundY - th + 16f, tx + tw - 9f, groundY - th + 18f, paint)
                    }
                }
                else -> {
                    // Level 1: Highland Meadows — stepped 8-bit mountain peaks
                    for (step in 0 until 14) {
                        val mw = (64 - step * 4).toFloat()
                        paint.color = if (step >= (if (winterTheme) 9 else 11)) {
                            if (winterTheme) 0xFFF4FAFF.toInt() else biome.cloudShadow
                        } else {
                            biome.farMountain
                        }
                        val sx = bx + 8f + step * 2f
                        val sy = groundY - 12f - step * 5f
                        c.drawRect(sx, sy, sx + mw, sy + 6f, paint)
                    }
                    for (step in 0 until 10) {
                        val mw = (52 - step * 4).toFloat()
                        paint.color = if (step >= (if (winterTheme) 6 else 8)) {
                            if (winterTheme) 0xFFF4FAFF.toInt() else biome.cloudShadow
                        } else {
                            biome.farMountain
                        }
                        val sx = bx + 62f + step * 2f
                        val sy = groundY - 12f - step * 5f
                        c.drawRect(sx, sy, sx + mw, sy + 6f, paint)
                    }
                }
            }
            baseFar += mtnTile
        }

        // 6. Exact v3.0.3 Midground Pixel Scenery (rolling hills, pines, ruins, cacti, obelisks, neon bridges, crystal arches)
        val hillScroll = engine.scrollX * 0.42f
        val hillTile = 160f
        val hillOffset = -(((hillScroll % hillTile) + hillTile) % hillTile)
        var baseMid = hillOffset - hillTile
        while (baseMid < worldRight + hillTile) {
            val bx = baseMid.roundToInt().toFloat()
            if (christmasTheme) {
                // Santa's Village: snowy rolling hill, twinkling Christmas tree with star topper, Santa-hat snowman, and Santa's Workshop cabin!
                paint.color = biome.nearHill
                c.drawRect(bx, groundY - 22f, bx + 98f, groundY, paint)
                c.drawRect(bx + 14f, groundY - 30f, bx + 84f, groundY - 22f, paint)
                paint.color = 0xFFF4FAFF.toInt()
                c.drawRect(bx + 14f, groundY - 30f, bx + 84f, groundY - 27f, paint)
                c.drawRect(bx, groundY - 22f, bx + 16f, groundY - 20f, paint)

                // Decorated Christmas Tree (golden star topper + blinking multicolor fairy lights)
                paint.color = 0xFF5C3218.toInt()
                c.drawRect(bx + 20f, groundY - 8f, bx + 26f, groundY, paint)
                paint.color = 0xFF1A6E40.toInt()
                c.drawRect(bx + 11f, groundY - 15f, bx + 35f, groundY - 8f, paint)
                c.drawRect(bx + 14f, groundY - 23f, bx + 32f, groundY - 15f, paint)
                c.drawRect(bx + 17f, groundY - 30f, bx + 29f, groundY - 23f, paint)
                c.drawRect(bx + 20f, groundY - 35f, bx + 26f, groundY - 30f, paint)
                // Snow dust on branches
                paint.color = 0xFFF4FAFF.toInt()
                c.drawRect(bx + 17f, groundY - 30f, bx + 22f, groundY - 28f, paint)
                c.drawRect(bx + 26f, groundY - 23f, bx + 32f, groundY - 21f, paint)
                // Golden star topper
                val starTwinkle = ((engine.elapsed * 5f).toInt() % 2) == 0
                paint.color = if (starTwinkle) 0xFFFFF488.toInt() else 0xFFFFB830.toInt()
                c.drawRect(bx + 21f, groundY - 40f, bx + 25f, groundY - 35f, paint)
                c.drawRect(bx + 20f, groundY - 38f, bx + 26f, groundY - 37f, paint)
                // Twinkling fairy light bulbs
                val bulbPhase = (engine.elapsed * 3.5f).toInt()
                val bulbColors = intArrayOf(0xFFFF3848.toInt(), 0xFFFFE858.toInt(), 0xFF58E8FF.toInt(), 0xFFFF68D8.toInt())
                paint.color = bulbColors[bulbPhase % 4]
                c.drawRect(bx + 15f, groundY - 12f, bx + 17f, groundY - 10f, paint)
                paint.color = bulbColors[(bulbPhase + 1) % 4]
                c.drawRect(bx + 29f, groundY - 12f, bx + 31f, groundY - 10f, paint)
                paint.color = bulbColors[(bulbPhase + 2) % 4]
                c.drawRect(bx + 22f, groundY - 19f, bx + 24f, groundY - 17f, paint)
                paint.color = bulbColors[(bulbPhase + 3) % 4]
                c.drawRect(bx + 19f, groundY - 26f, bx + 21f, groundY - 24f, paint)
                paint.color = bulbColors[(bulbPhase + 1) % 4]
                c.drawRect(bx + 25f, groundY - 26f, bx + 27f, groundY - 24f, paint)

                // Santa-hat Snowman
                paint.color = 0xFFF4FAFF.toInt()
                c.drawRect(bx + 54f, groundY - 8f, bx + 62f, groundY, paint)
                c.drawRect(bx + 55f, groundY - 14f, bx + 61f, groundY - 8f, paint)
                paint.color = 0xFFE82838.toInt()
                c.drawRect(bx + 54f, groundY - 9f, bx + 62f, groundY - 7f, paint)
                c.drawRect(bx + 55f, groundY - 18f, bx + 61f, groundY - 15f, paint)
                paint.color = 0xFFFFFFFF.toInt()
                c.drawRect(bx + 54f, groundY - 15f, bx + 62f, groundY - 14f, paint)
                c.drawRect(bx + 61f, groundY - 19f, bx + 63f, groundY - 17f, paint)
                paint.color = 0xFFFF8820.toInt()
                c.drawRect(bx + 60f, groundY - 12f, bx + 63f, groundY - 11f, paint)
                paint.color = 0xFF121324.toInt()
                c.drawRect(bx + 57f, groundY - 13f, bx + 58f, groundY - 12f, paint)
                c.drawRect(bx + 59f, groundY - 13f, bx + 60f, groundY - 12f, paint)

                // Santa's Workshop / Gingerbread Cabin with warm glowing windows, wreath & animated chimney smoke
                val cabX = bx + 94f
                // Chimney + rising smoke puffs
                paint.color = 0xFF9C2C38.toInt()
                c.drawRect(cabX + 36f, groundY - 52f, cabX + 44f, groundY - 34f, paint)
                paint.color = 0xFFF4FAFF.toInt()
                c.drawRect(cabX + 35f, groundY - 53f, cabX + 45f, groundY - 50f, paint)
                for (p in 0 until 3) {
                    val puffLife = (engine.elapsed * 0.9f + p * 0.33f) % 1f
                    val puffX = cabX + 38f + sin(engine.elapsed * 2f + p * 2f) * 3f + puffLife * 6f
                    val puffY = groundY - 56f - puffLife * 18f
                    paint.color = Color.argb(((1f - puffLife) * 165f).toInt().coerceIn(0, 255), 232, 244, 255)
                    c.drawRect(puffX, puffY, puffX + 5f, puffY + 4f, paint)
                }
                // Warm timber walls
                paint.color = 0xFF8C462C.toInt()
                c.drawRect(cabX, groundY - 32f, cabX + 52f, groundY, paint)
                paint.color = 0xFF5A2A1A.toInt()
                c.drawRect(cabX, groundY - 32f, cabX + 4f, groundY, paint)
                c.drawRect(cabX + 48f, groundY - 32f, cabX + 52f, groundY, paint)
                // Stepped snowy pitched roof with red/white candy trim
                paint.color = 0xFF9E2232.toInt()
                c.drawRect(cabX - 4f, groundY - 38f, cabX + 56f, groundY - 32f, paint)
                c.drawRect(cabX + 2f, groundY - 44f, cabX + 50f, groundY - 38f, paint)
                c.drawRect(cabX + 10f, groundY - 49f, cabX + 42f, groundY - 44f, paint)
                paint.color = 0xFFF4FAFF.toInt()
                c.drawRect(cabX - 4f, groundY - 39f, cabX + 56f, groundY - 36f, paint)
                c.drawRect(cabX + 2f, groundY - 45f, cabX + 50f, groundY - 42f, paint)
                c.drawRect(cabX + 10f, groundY - 50f, cabX + 42f, groundY - 47f, paint)
                // Warm glowing golden windows & festive door with holly wreath
                paint.color = 0xFFFFE878.toInt()
                c.drawRect(cabX + 7f, groundY - 24f, cabX + 17f, groundY - 14f, paint)
                c.drawRect(cabX + 35f, groundY - 24f, cabX + 45f, groundY - 14f, paint)
                paint.color = 0xFF5A2A1A.toInt()
                c.drawRect(cabX + 11f, groundY - 24f, cabX + 13f, groundY - 14f, paint)
                c.drawRect(cabX + 7f, groundY - 20f, cabX + 17f, groundY - 18f, paint)
                c.drawRect(cabX + 39f, groundY - 24f, cabX + 41f, groundY - 14f, paint)
                c.drawRect(cabX + 35f, groundY - 20f, cabX + 45f, groundY - 18f, paint)
                // Door + green wreath
                paint.color = 0xFFB82434.toInt()
                c.drawRect(cabX + 21f, groundY - 20f, cabX + 31f, groundY, paint)
                paint.color = 0xFF34B868.toInt()
                c.drawRect(cabX + 24f, groundY - 16f, cabX + 28f, groundY - 12f, paint)
                paint.color = 0xFFFFE058.toInt()
                c.drawRect(cabX + 25f, groundY - 15f, cabX + 27f, groundY - 13f, paint)
            } else when (landscapeIdx) {
                1 -> {
                    // Level 2: Pyramid Canyon — sand dune, pixel cacti & sandstone obelisk
                    paint.color = biome.nearHill
                    c.drawRect(bx, groundY - 20f, bx + 102f, groundY, paint)
                    c.drawRect(bx + 16f, groundY - 28f, bx + 86f, groundY - 20f, paint)
                    paint.color = if (winterTheme) 0xFFF4FAFF.toInt() else biome.grassTrim
                    c.drawRect(bx + 16f, groundY - 28f, bx + 86f, groundY - 26f, paint)
                    // Pixel cactus
                    paint.color = if (winterTheme) 0xFF489890.toInt() else 0xFF2C8848.toInt()
                    c.drawRect(bx + 26f, groundY - 22f, bx + 30f, groundY, paint)
                    c.drawRect(bx + 20f, groundY - 16f, bx + 26f, groundY - 13f, paint)
                    c.drawRect(bx + 20f, groundY - 20f, bx + 23f, groundY - 15f, paint)
                    c.drawRect(bx + 30f, groundY - 14f, bx + 36f, groundY - 11f, paint)
                    c.drawRect(bx + 33f, groundY - 19f, bx + 36f, groundY - 13f, paint)
                    // Sandstone obelisk
                    paint.color = biome.ruinColor
                    c.drawRect(bx + 114f, groundY - 46f, bx + 128f, groundY, paint)
                    c.drawRect(bx + 117f, groundY - 52f, bx + 125f, groundY - 46f, paint)
                    paint.color = biome.ruinHighlight
                    c.drawRect(bx + 116f, groundY - 44f, bx + 119f, groundY - 4f, paint)
                    paint.color = 0xFFFFE05C.toInt()
                    c.drawRect(bx + 120f, groundY - 34f, bx + 123f, groundY - 30f, paint)
                    c.drawRect(bx + 120f, groundY - 24f, bx + 123f, groundY - 20f, paint)
                }
                2 -> {
                    // Level 3: Starlight City — midground buildings + elevated neon sky-bridges
                    paint.color = biome.nearHill
                    c.drawRect(bx + 8f, groundY - 42f, bx + 42f, groundY, paint)
                    c.drawRect(bx + 54f, groundY - 54f, bx + 96f, groundY, paint)
                    c.drawRect(bx + 112f, groundY - 36f, bx + 148f, groundY, paint)
                    paint.color = biome.ruinColor
                    c.drawRect(bx + 42f, groundY - 26f, bx + 54f, groundY - 20f, paint)
                    c.drawRect(bx + 96f, groundY - 24f, bx + 112f, groundY - 18f, paint)
                    paint.color = 0xFF78E8FF.toInt()
                    c.drawRect(bx + 42f, groundY - 26f, bx + 54f, groundY - 24f, paint)
                    c.drawRect(bx + 96f, groundY - 24f, bx + 112f, groundY - 22f, paint)
                    paint.color = if (biome.starAlpha > 0.25f) 0xFF78E8FF.toInt() else biome.ruinHighlight
                    var wy = groundY - 46f
                    while (wy < groundY - 8f) {
                        c.drawRect(bx + 60f, wy, bx + 65f, wy + 4f, paint)
                        c.drawRect(bx + 70f, wy, bx + 75f, wy + 4f, paint)
                        c.drawRect(bx + 82f, wy, bx + 87f, wy + 4f, paint)
                        wy += 9f
                    }
                    paint.color = 0xFFFFE05C.toInt()
                    c.drawRect(bx + 16f, groundY - 34f, bx + 22f, groundY - 30f, paint)
                    c.drawRect(bx + 28f, groundY - 24f, bx + 34f, groundY - 20f, paint)
                    c.drawRect(bx + 122f, groundY - 28f, bx + 128f, groundY - 24f, paint)
                }
                3 -> {
                    // Level 4: Crystal Peaks — crystal outcrops, glowing shards & floating rune monolith arch
                    paint.color = biome.nearHill
                    c.drawRect(bx + 4f, groundY - 24f, bx + 96f, groundY, paint)
                    c.drawRect(bx + 18f, groundY - 34f, bx + 76f, groundY - 24f, paint)
                    paint.color = 0xFF58D8FF.toInt()
                    c.drawRect(bx + 22f, groundY - 22f, bx + 28f, groundY, paint)
                    c.drawRect(bx + 24f, groundY - 28f, bx + 27f, groundY - 22f, paint)
                    paint.color = 0xFFE878FF.toInt()
                    c.drawRect(bx + 68f, groundY - 18f, bx + 74f, groundY, paint)
                    c.drawRect(bx + 70f, groundY - 24f, bx + 73f, groundY - 18f, paint)
                    paint.color = biome.ruinColor
                    c.drawRect(bx + 108f, groundY - 48f, bx + 116f, groundY, paint)
                    c.drawRect(bx + 132f, groundY - 48f, bx + 140f, groundY, paint)
                    c.drawRect(bx + 104f, groundY - 54f, bx + 144f, groundY - 46f, paint)
                    paint.color = 0xFF78F0A8.toInt()
                    c.drawRect(bx + 111f, groundY - 38f, bx + 113f, groundY - 22f, paint)
                    c.drawRect(bx + 135f, groundY - 38f, bx + 137f, groundY - 22f, paint)
                    c.drawRect(bx + 118f, groundY - 51f, bx + 130f, groundY - 49f, paint)
                }
                4 -> {
                    // Level 5: Cyber Neon Skyway — elevated neon monorail deck + glowing data pylons
                    paint.color = biome.nearHill
                    c.drawRect(bx + 6f, groundY - 30f, bx + 16f, groundY, paint)
                    c.drawRect(bx + 74f, groundY - 30f, bx + 84f, groundY, paint)
                    c.drawRect(bx + 136f, groundY - 30f, bx + 146f, groundY, paint)
                    // Elevated skyway rail
                    paint.color = biome.ruinColor
                    c.drawRect(bx, groundY - 36f, bx + 160f, groundY - 28f, paint)
                    paint.color = 0xFF58F0FF.toInt()
                    c.drawRect(bx, groundY - 36f, bx + 160f, groundY - 34f, paint)
                    paint.color = 0xFFFF48C8.toInt()
                    c.drawRect(bx + 24f, groundY - 32f, bx + 56f, groundY - 30f, paint)
                    c.drawRect(bx + 96f, groundY - 32f, bx + 124f, groundY - 30f, paint)
                    // Data pylon
                    paint.color = biome.ruinHighlight
                    c.drawRect(bx + 44f, groundY - 52f, bx + 52f, groundY - 36f, paint)
                    paint.color = 0xFFFFE05C.toInt()
                    c.drawRect(bx + 46f, groundY - 48f, bx + 50f, groundY - 46f, paint)
                    c.drawRect(bx + 46f, groundY - 43f, bx + 50f, groundY - 41f, paint)
                }
                else -> {
                    // Level 1: Highland Meadows — rolling hills, pixel pine trees, winter snowman & ancient aqueduct ruin
                    paint.color = biome.nearHill
                    c.drawRect(bx, groundY - 26f, bx + 98f, groundY, paint)
                    c.drawRect(bx + 12f, groundY - 34f, bx + 86f, groundY - 26f, paint)
                    c.drawRect(bx + 26f, groundY - 40f, bx + 72f, groundY - 34f, paint)
                    paint.color = if (winterTheme) 0xFFF4FAFF.toInt() else biome.grassTrim
                    c.drawRect(bx + 26f, groundY - 40f, bx + 72f, groundY - 38f, paint)
                    c.drawRect(bx + 12f, groundY - 34f, bx + 26f, groundY - 32f, paint)

                    // Classic 8-bit pixel pine trees
                    paint.color = biome.dirtDark
                    c.drawRect(bx + 16f, groundY - 10f, bx + 20f, groundY, paint)
                    c.drawRect(bx + 78f, groundY - 8f, bx + 82f, groundY, paint)
                    paint.color = if (winterTheme) 0xFF2C6A68.toInt() else biome.grassTrim
                    c.drawRect(bx + 10f, groundY - 16f, bx + 26f, groundY - 10f, paint)
                    c.drawRect(bx + 12f, groundY - 22f, bx + 24f, groundY - 16f, paint)
                    c.drawRect(bx + 15f, groundY - 27f, bx + 21f, groundY - 22f, paint)
                    c.drawRect(bx + 73f, groundY - 14f, bx + 87f, groundY - 8f, paint)
                    c.drawRect(bx + 76f, groundY - 19f, bx + 84f, groundY - 14f, paint)

                    if (winterTheme) {
                        paint.color = 0xFFF4FAFF.toInt()
                        c.drawRect(bx + 15f, groundY - 28f, bx + 21f, groundY - 26f, paint)
                        c.drawRect(bx + 12f, groundY - 22f, bx + 24f, groundY - 20f, paint)
                        c.drawRect(bx + 76f, groundY - 20f, bx + 84f, groundY - 18f, paint)
                        // Pixel snowman (body + head + red scarf + carrot nose + eyes)
                        c.drawRect(bx + 44f, groundY - 8f, bx + 52f, groundY, paint)
                        c.drawRect(bx + 45f, groundY - 14f, bx + 51f, groundY - 8f, paint)
                        paint.color = 0xFFE83B48.toInt()
                        c.drawRect(bx + 44f, groundY - 9f, bx + 52f, groundY - 7f, paint)
                        paint.color = 0xFFFF8820.toInt()
                        c.drawRect(bx + 50f, groundY - 12f, bx + 53f, groundY - 11f, paint)
                        paint.color = 0xFF121324.toInt()
                        c.drawRect(bx + 47f, groundY - 13f, bx + 48f, groundY - 12f, paint)
                        c.drawRect(bx + 49f, groundY - 13f, bx + 50f, groundY - 12f, paint)
                    }

                    // Ancient pixel aqueduct / ruin tower
                    paint.color = biome.ruinColor
                    c.drawRect(bx + 106f, groundY - 44f, bx + 134f, groundY, paint)
                    c.drawRect(bx + 102f, groundY - 48f, bx + 110f, groundY - 42f, paint)
                    c.drawRect(bx + 116f, groundY - 48f, bx + 124f, groundY - 42f, paint)
                    c.drawRect(bx + 130f, groundY - 48f, bx + 138f, groundY - 42f, paint)
                    paint.color = biome.ruinHighlight
                    c.drawRect(bx + 108f, groundY - 42f, bx + 112f, groundY - 4f, paint)
                    if (winterTheme) {
                        paint.color = 0xFFF4FAFF.toInt()
                        c.drawRect(bx + 102f, groundY - 49f, bx + 110f, groundY - 47f, paint)
                        c.drawRect(bx + 116f, groundY - 49f, bx + 124f, groundY - 47f, paint)
                        c.drawRect(bx + 130f, groundY - 49f, bx + 138f, groundY - 47f, paint)
                    }
                    paint.color = biome.skyHorizon
                    c.drawRect(bx + 116f, groundY - 26f, bx + 124f, groundY - 14f, paint)
                }
            }
            baseMid += hillTile
        }

        // 7. Exact v3.0.3 16px NES Checkerboard/Brick Ground Masonry + Grass Overhang + Weather-Reactive Puddles/Trickles
        paint.color = biome.dirtMain
        c.drawRect(worldLeft, groundY, worldRight, worldBottom, paint)
        paint.color = 0xFF121526.toInt()
        c.drawRect(worldLeft, groundY - 1f, worldRight, groundY + 1f, paint)
        paint.color = if (isSnow) 0xFFF4FAFF.toInt() else biome.grassTop
        c.drawRect(worldLeft, groundY + 1f, worldRight, groundY + 6f, paint)
        paint.color = if (isSnow) 0xFFA8DCF8.toInt() else biome.grassTrim
        c.drawRect(worldLeft, groundY + 6f, worldRight, groundY + 9f, paint)

        val tileSize = 16f
        val scrollOffset = -floor(((engine.scrollX % tileSize) + tileSize) % tileSize)
        val startTileX = floor(worldLeft / tileSize) * tileSize + scrollOffset
        val baseTileIndex = floor((engine.scrollX + startTileX) / tileSize).toInt()

        // Single BitmapShader drawRect replaces ~880 underground brick JNI drawRect calls/frame!
        val bShader = ensureBrickShader(biome.dirtMain, biome.dirtDark, biome.dirtAccent)
        brickMatrix.setTranslate(startTileX, groundY + 14f)
        bShader.setLocalMatrix(brickMatrix)
        c.drawRect(worldLeft, groundY + 14f, worldRight, worldBottom, brickPaint)

        var tx = startTileX - tileSize
        var tIdx = -1
        while (tx < worldRight + tileSize) {
            val worldTile = baseTileIndex + tIdx
            // Grass / snow overhang notches
            paint.color = if (isSnow) 0xFFC4E8FF.toInt() else biome.grassTrim
            c.drawRect(tx + 4f, groundY + 9f, tx + 8f, groundY + 11f, paint)
            c.drawRect(tx + 12f, groundY + 9f, tx + 14f, groundY + 12f, paint)

            // Rain / Storm: glistening puddles + animated splash crowns + underground water trickles
            if (isWet) {
                val hash = (((worldTile * 37) % 11) + 11) % 11
                if (hash % 2 == 0) {
                    val puddleW = 8f + (hash % 6)
                    paint.color = Color.argb(184, 88, 192, 248)
                    c.drawRect(tx + 2f, groundY + 1f, tx + 2f + puddleW, groundY + 4f, paint)
                    val ripple = ((engine.elapsed * 7f + worldTile).toInt() % 3) == 0
                    paint.color = 0xFFE8FCFF.toInt()
                    val rx = tx + 4f + (if (ripple) 2f else 0f)
                    c.drawRect(rx, groundY + 2f, rx + 3f, groundY + 3f, paint)
                }
                if (hash % 3 == 0) {
                    val splashPhase = (engine.elapsed * 4.5f + hash * 0.7f) % 1f
                    if (splashPhase < 0.35f) {
                        val sx = tx + 6f + (hash % 5)
                        paint.color = 0xFFD8F6FF.toInt()
                        c.drawRect(sx - 2f, groundY - 2f, sx - 1f, groundY - 1f, paint)
                        c.drawRect(sx + 2f, groundY - 2f, sx + 3f, groundY - 1f, paint)
                        c.drawRect(sx, groundY - 3f, sx + 1f, groundY - 2f, paint)
                    }
                    val trickleSpeed = if (wx == WeatherCondition.STORM) 38f else 24f
                    val maxLen = (worldBottom - groundY - 12f).coerceIn(24f, 72f).toInt()
                    val trickleLen = 10f + (((engine.elapsed * trickleSpeed).toInt() + hash * 17) % maxLen).toFloat()
                    val waterX = tx + 3f + (hash % 9)
                    paint.color = Color.argb(140, 72, 178, 242)
                    c.drawRect(waterX, groundY + 5f, waterX + 2f, groundY + 5f + trickleLen, paint)
                    paint.color = Color.argb(216, 210, 244, 255)
                    val tipY = groundY + 5f + maxOf(0f, trickleLen - 4f)
                    c.drawRect(waterX, tipY, waterX + 2f, tipY + 3f, paint)
                }
            }
            tx += tileSize
            tIdx++
        }

        // 7a. Personal Best Distance Flag planted in the world (gold -> emerald when passed!)
        if (engine.phase == GamePhase.PLAYING && engine.runStartBestDistance >= GameEngine.BEST_FLAG_MIN_DISTANCE) {
            val flagX = (engine.playerX + engine.playerWidth * 0.5f +
                (engine.runStartBestDistance - engine.distance) * 14f).roundToInt().toFloat()
            if (flagX > worldLeft - 48f && flagX < worldRight + 48f) {
                val poleTop = groundY - 34f
                val passed = engine.bestDistanceFlagPassed
                val wave = if (sin(engine.elapsed * 8.5f) > 0f) 1f else 0f

                // Stone base + metallic flagpole with 1px dark outline
                paint.color = 0xFF121526.toInt()
                c.drawRect(flagX - 4f, groundY - 3f, flagX + 5f, groundY + 1f, paint)
                c.drawRect(flagX - 1f, poleTop - 2f, flagX + 3f, groundY, paint)
                paint.color = 0xFF7E8BA8.toInt()
                c.drawRect(flagX - 3f, groundY - 2f, flagX + 4f, groundY, paint)
                paint.color = 0xFFD8E4F8.toInt()
                c.drawRect(flagX, poleTop, flagX + 2f, groundY, paint)
                paint.color = if (passed) 0xFF78F0A8.toInt() else 0xFFFFE05C.toInt()
                c.drawRect(flagX - 1f, poleTop - 2f, flagX + 3f, poleTop + 1f, paint)

                // Waving pixel pennant
                paint.color = 0xFF121526.toInt()
                c.drawRect(flagX + 2f, poleTop, flagX + 18f, poleTop + 11f, paint)
                paint.color = if (passed) 0xFF38C878.toInt() else 0xFFE8A828.toInt()
                c.drawRect(flagX + 2f, poleTop + 1f, flagX + 16f, poleTop + 10f, paint)
                paint.color = if (passed) 0xFF78F0A8.toInt() else 0xFFFFE05C.toInt()
                c.drawRect(flagX + 2f, poleTop + 1f, flagX + 14f, poleTop + 7f, paint)
                c.drawRect(flagX + 14f, poleTop + 2f + wave, flagX + 17f, poleTop + 7f + wave, paint)
                paint.color = 0xFFFFFFFF.toInt()
                c.drawRect(flagX + 6f, poleTop + 3f, flagX + 8f, poleTop + 5f, paint)

                // Crisp pill badge above flagpole
                val label = if (passed) "NEW BEST!" else "BEST ${engine.runStartBestDistance}m"
                displayPaint.textAlign = Paint.Align.CENTER
                displayPaint.textSize = 5.5f
                val pillHalfW = (displayPaint.measureText(label) * 0.5f + 4f).coerceAtLeast(20f)
                paint.color = 0xD80E1224.toInt()
                c.drawRect(flagX - pillHalfW, poleTop - 14f, flagX + pillHalfW, poleTop - 4f, paint)
                paint.color = if (passed) 0xFF78F0A8.toInt() else 0xFFFFE05C.toInt()
                c.drawRect(flagX - pillHalfW, poleTop - 14f, flagX + pillHalfW, poleTop - 13f, paint)
                c.drawRect(flagX - pillHalfW, poleTop - 5f, flagX + pillHalfW, poleTop - 4f, paint)
                displayPaint.color = if (passed) 0xFF78F0A8.toInt() else 0xFFFFE05C.toInt()
                c.drawText(label, flagX, poleTop - 7f, displayPaint)
            }
        }

        // 7b. Exact v3.0.3 Floating Platforms + v4.4 Spring Pads & Crumbling Platforms + Christmas Candy-Cane Platforms
        for (i in 0 until engine.platforms.size) {
            val plat = engine.platforms[i]
            val shakeX = if (plat.crumbling && !plat.collapsed) {
                (sin(engine.elapsed * 58f + plat.id) * 1.6f).roundToInt().toFloat()
            } else {
                0f
            }
            val px = plat.x.roundToInt().toFloat() + shakeX
            val py = plat.y.roundToInt().toFloat()

            if (plat.kind == PlatformKind.SPRING) {
                val bounceLift = if (plat.springAnimTimer > 0f) {
                    (sin((plat.springAnimTimer / 0.35f) * Math.PI.toFloat()) * 5f).roundToInt().toFloat()
                } else {
                    0f
                }
                val padY = py - bounceLift

                // Base metal deck
                paint.color = 0xFF121526.toInt()
                c.drawRect(px - 1f, py + 3f, px + plat.width + 1f, py + plat.height + 1f, paint)
                paint.color = 0xFF4A5674.toInt()
                c.drawRect(px, py + 4f, px + plat.width, py + plat.height, paint)
                paint.color = 0xFF7E8EB0.toInt()
                c.drawRect(px + 2f, py + 5f, px + plat.width - 2f, py + 7f, paint)

                // Metallic spring coils
                paint.color = 0xFFD8E4F8.toInt()
                c.drawRect(px + 10f, padY + 4f, px + 13f, py + 5f, paint)
                c.drawRect(px + plat.width - 13f, padY + 4f, px + plat.width - 10f, py + 5f, paint)

                // Crimson + gold chevron bounce bumper
                paint.color = 0xFF121526.toInt()
                c.drawRect(px + 1f, padY - 1f, px + plat.width - 1f, padY + 5f, paint)
                paint.color = 0xFFFF4868.toInt()
                c.drawRect(px + 2f, padY, px + plat.width - 2f, padY + 4f, paint)
                paint.color = 0xFFFFE05C.toInt()
                var sx = px + 6f
                while (sx < px + plat.width - 8f) {
                    c.drawRect(sx, padY, sx + 4f, padY + 4f, paint)
                    sx += 10f
                }
                paint.color = 0xFFFFF6C8.toInt()
                c.drawRect(px + 4f, padY, px + plat.width - 4f, padY + 1f, paint)
                continue
            }

            if (plat.kind == PlatformKind.CRUMBLING) {
                paint.color = 0xFF121526.toInt()
                c.drawRect(px - 1f, py - 1f, px + plat.width + 1f, py + plat.height + 1f, paint)
                paint.color = if (plat.crumbling) 0xFFF0B870.toInt() else 0xFFD8B078.toInt()
                c.drawRect(px, py, px + plat.width, py + 3f, paint)
                paint.color = 0xFF9E7246.toInt()
                c.drawRect(px, py + 3f, px + plat.width, py + plat.height, paint)
                // Jagged dark fissure cracks
                paint.color = 0xFF3E2818.toInt()
                var cx = px + 10f
                while (cx < px + plat.width - 8f) {
                    c.drawRect(cx, py + 1f, cx + 2f, py + 5f, paint)
                    c.drawRect(cx + 2f, py + 4f, cx + 4f, py + 8f, paint)
                    c.drawRect(cx - 1f, py + 7f, cx + 1f, py + 10f, paint)
                    cx += 18f
                }
                paint.color = 0xFFE8C890.toInt()
                var bx = px + 4f
                while (bx < px + plat.width - 6f) {
                    c.drawRect(bx, py + 4f, bx + 3f, py + 6f, paint)
                    bx += 18f
                }
                continue
            }

            paint.color = 0xFF121526.toInt()
            c.drawRect(px - 1f, py - 1f, px + plat.width + 1f, py + plat.height + 1f, paint)
            if (christmasTheme) {
                // Snowy top cap + red/white candy-cane striped deck + twinkling holiday bulbs underneath
                paint.color = 0xFFF4FAFF.toInt()
                c.drawRect(px, py, px + plat.width, py + 3f, paint)
                var sx = px
                var stripeIdx = 0
                while (sx < px + plat.width) {
                    val segW = minOf(6f, px + plat.width - sx)
                    paint.color = if (stripeIdx % 2 == 0) 0xFFE82838.toInt() else 0xFFFFFDF8.toInt()
                    c.drawRect(sx, py + 3f, sx + segW, py + plat.height, paint)
                    sx += 6f
                    stripeIdx++
                }
                val bulbColors = intArrayOf(0xFFFF3848.toInt(), 0xFFFFE858.toInt(), 0xFF48E888.toInt(), 0xFF58E8FF.toInt())
                val phaseShift = (engine.elapsed * 4f).toInt()
                var lx = px + 6f
                var lIdx = 0
                while (lx < px + plat.width - 4f) {
                    paint.color = 0xFF143C28.toInt()
                    c.drawRect(lx, py + plat.height, lx + 2f, py + plat.height + 1f, paint)
                    paint.color = bulbColors[(lIdx + phaseShift) % bulbColors.size]
                    c.drawRect(lx, py + plat.height + 1f, lx + 2f, py + plat.height + 3f, paint)
                    lx += 10f
                    lIdx++
                }
            } else {
                paint.color = if (isSnow) 0xFFF4FAFF.toInt() else biome.grassTop
                c.drawRect(px, py, px + plat.width, py + 3f, paint)
                paint.color = biome.dirtMain
                c.drawRect(px, py + 3f, px + plat.width, py + plat.height, paint)
                paint.color = biome.dirtDark
                var bx = px + 8f
                while (bx < px + plat.width) {
                    c.drawRect(bx, py + 3f, bx + 2f, py + plat.height, paint)
                    bx += 16f
                }
                paint.color = biome.dirtAccent
                bx = px + 2f
                while (bx < px + plat.width - 4f) {
                    c.drawRect(bx, py + 4f, bx + 4f, py + 6f, paint)
                    bx += 16f
                }
                if (isWet) {
                    paint.color = Color.argb(184, 110, 212, 255)
                    c.drawRect(px + 2f, py, px + plat.width - 2f, py + 2f, paint)
                    var dx = px + 8f
                    var dIdx = 0
                    while (dx < px + plat.width - 6f) {
                        val dropY = ((engine.elapsed * 32f + dIdx * 9f + plat.id * 5f).toInt() % 18).toFloat()
                        paint.color = Color.argb(190, 92, 194, 250)
                        c.drawRect(dx, py + plat.height + 1f, dx + 1f, py + plat.height + 1f + minOf(4f, dropY), paint)
                        if (dropY > 4f) {
                            paint.color = 0xFFD8F6FF.toInt()
                            c.drawRect(dx, py + plat.height + dropY, dx + 1f, py + plat.height + dropY + 2f, paint)
                        }
                        dx += 18f
                        dIdx++
                    }
                } else if (isSnow) {
                    paint.color = 0xFFD8F4FF.toInt()
                    var ix = px + 6f
                    while (ix < px + plat.width - 6f) {
                        c.drawRect(ix, py + plat.height + 1f, ix + 2f, py + plat.height + 4f, paint)
                        c.drawRect(ix, py + plat.height + 4f, ix + 1f, py + plat.height + 6f, paint)
                        ix += 14f
                    }
                }
            }
        }

        // 8. Collectibles (exact v3.0.3 pixel sprites + golden shimmer on Holiday Gift Boxes)
        for (i in 0 until engine.collectibles.size) {
            val col = engine.collectibles[i]
            val cy = col.y + sin(col.bobPhase) * 2.5f
            val cx = (col.x - 6f).roundToInt().toFloat()
            val drawY = (cy - 6f).roundToInt().toFloat()
            if (col.type == CollectibleType.GIFT) {
                val glowA = (44f + 30f * sin(engine.elapsed * 6f + col.bobPhase)).toInt().coerceIn(20, 90)
                paint.color = Color.argb(glowA, 255, 224, 92)
                c.drawRect(cx - 2f, drawY - 2f, cx + 17f, drawY + 17f, paint)
            }
            PixelSprites.drawCollectible(c, col.type, cx, drawY, 1.25f, col.bobPhase)
        }

        // 9. Hazards (exact v3.0.3 telegraphs, upside-down KO topple & cycling stone brazier / festive chimney hearth)
        val warningX = w - 18f
        for (i in 0 until engine.hazards.size) {
            val hz = engine.hazards[i]
            val hx = hz.x.roundToInt().toFloat()
            val hy = hz.y.roundToInt().toFloat()
            when (hz.type) {
                HazardType.SPIKE -> PixelSprites.drawSpike(c, hx - 1f, hy - 1f, 1.25f, christmasTheme)
                HazardType.HOPPER -> {
                    c.save()
                    if (hz.stomped) {
                        c.translate(hx + hz.width * 0.5f, hy + hz.height * 0.5f)
                        c.scale(1f, -1f)
                        PixelSprites.drawHopper(c, -hz.width * 0.5f, -hz.height * 0.5f, 1.3f, 0f, christmasTheme)
                    } else {
                        val crouchY = if (hz.telegraphTimer > 0f) hy + 3f else hy + 1f
                        PixelSprites.drawHopper(c, hx - 2f, crouchY, 1.3f, hz.animPhase, christmasTheme)
                    }
                    c.restore()
                }
                HazardType.SWOOPER -> {
                    if (hz.telegraphTimer > 0f && !hz.stomped) {
                        val blinkWarn = ((engine.elapsed * 20f).toInt() % 2) == 0
                        val wy = (hz.baseY + 2f).roundToInt().toFloat()
                        paint.color = if (blinkWarn) 0xFFFFE048.toInt() else 0xFFFF4858.toInt()
                        c.drawRect(warningX, wy, warningX + 12f, wy + 12f, paint)
                        paint.color = 0xFF141224.toInt()
                        c.drawRect(warningX + 5f, wy + 2f, warningX + 7f, wy + 7f, paint)
                        c.drawRect(warningX + 5f, wy + 8f, warningX + 7f, wy + 10f, paint)
                    } else {
                        c.save()
                        if (hz.stomped) {
                            c.translate(hx + hz.width * 0.5f, hy + hz.height * 0.5f)
                            c.scale(1f, -1f)
                            PixelSprites.drawSwooper(c, -hz.width * 0.5f, -hz.height * 0.5f, 1.25f, 0f, christmasTheme)
                        } else {
                            PixelSprites.drawSwooper(c, hx - 3f, hy, 1.25f, hz.animPhase, christmasTheme)
                        }
                        c.restore()
                    }
                }
                HazardType.FLAME -> {
                    // Anchor brazier / chimney hearth to (hy + hz.height) so defeated hazards tumble cleanly!
                    val baseY = hy + hz.height
                    paint.color = 0xFF141628.toInt()
                    c.drawRect(hx, baseY - 12f, hx + 16f, baseY, paint)
                    if (christmasTheme) {
                        // Snowy red-brick holiday chimney hearth
                        paint.color = 0xFFB82C38.toInt()
                        c.drawRect(hx + 2f, baseY - 10f, hx + 14f, baseY, paint)
                        paint.color = 0xFF781C26.toInt()
                        c.drawRect(hx + 2f, baseY - 6f, hx + 14f, baseY - 5f, paint)
                        c.drawRect(hx + 7f, baseY - 10f, hx + 8f, baseY - 6f, paint)
                        c.drawRect(hx + 4f, baseY - 5f, hx + 5f, baseY, paint)
                        c.drawRect(hx + 11f, baseY - 5f, hx + 12f, baseY, paint)
                        paint.color = 0xFFF4FAFF.toInt()
                        c.drawRect(hx + 1f, baseY - 12f, hx + 15f, baseY - 10f, paint)
                    } else {
                        paint.color = 0xFF586484.toInt()
                        c.drawRect(hx + 2f, baseY - 10f, hx + 14f, baseY, paint)
                        paint.color = 0xFF92A2C8.toInt()
                        c.drawRect(hx + 2f, baseY - 10f, hx + 6f, baseY - 2f, paint)
                    }
                    if (!hz.defeated) {
                        if (hz.telegraphTimer > 0f) {
                            val pulse = ((engine.elapsed * 24f).toInt() % 2) == 0
                            paint.color = if (pulse) 0xFFFFF4A8.toInt() else 0xFFFF8828.toInt()
                            c.drawRect(hx + 3f, baseY - 16f, hx + 13f, baseY - 11f, paint)
                            c.drawRect(hx + 5f, baseY - 20f, hx + 11f, baseY - 16f, paint)
                        } else if (hz.isActive) {
                            val flicker = ((engine.elapsed * 18f).toInt() % 2).toFloat()
                            paint.color = 0xFFE83828.toInt()
                            c.drawRect(hx + 2f, baseY - 35f + flicker, hx + 14f, baseY - 11f + flicker, paint)
                            c.drawRect(hx + 4f, baseY - 39f - flicker, hx + 12f, baseY - 33f - flicker, paint)
                            paint.color = 0xFFFF9C28.toInt()
                            c.drawRect(hx + 4f, baseY - 32f, hx + 12f, baseY - 11f, paint)
                            paint.color = 0xFFFFF4A8.toInt()
                            c.drawRect(hx + 6f, baseY - 26f + flicker, hx + 10f, baseY - 11f + flicker, paint)
                        }
                    }
                }
            }
        }

        // 10. Active Mini-Boss (ground shadow + enraged/telegraph aura + flashing "!" badge + 2x pixel sprite)
        engine.activeBoss?.let { boss ->
            val bx = boss.x.roundToInt().toFloat()
            val by = boss.y.roundToInt().toFloat()
            // Ground shadow
            paint.color = Color.argb(115, 12, 14, 30)
            c.drawRect(bx + 4f, groundY - 2f, bx + boss.width - 4f, groundY + 2f, paint)

            if (boss.enraged) {
                val pulse = if (((engine.elapsed * 14f).toInt() % 2) == 0) 115 else 72
                paint.color = if (boss.kind == BossKind.FROST_KRAMPUS) Color.argb(pulse, 120, 232, 255) else Color.argb(pulse, 255, 48, 168)
                c.drawRect(bx - 5f, by - 5f, bx + boss.width + 5f, by + boss.height + 5f, paint)
            }

            if (boss.telegraphing) {
                paint.color = Color.argb(96, 255, 56, 88)
                c.drawRect(bx - 3f, by - 3f, bx + boss.width + 3f, by + boss.height + 3f, paint)
                if (((engine.elapsed * 18f).toInt() % 2) == 0) {
                    val ex = bx + (boss.width / 2f).roundToInt() - 4f
                    val ey = by - 22f
                    paint.color = 0xFF121324.toInt()
                    c.drawRect(ex - 1f, ey - 1f, ex + 9f, ey + 11f, paint)
                    paint.color = 0xFFFF4858.toInt()
                    c.drawRect(ex, ey, ex + 8f, ey + 10f, paint)
                    paint.color = 0xFFFFFFFF.toInt()
                    c.drawRect(ex + 3f, ey + 1f, ex + 5f, ey + 6f, paint)
                    c.drawRect(ex + 3f, ey + 7f, ex + 5f, ey + 9f, paint)
                }
            }

            val flash = boss.hurtFlash > 0f
            val bossDrawY = PixelSprites.bossSpriteY(boss.kind, by, groundY, 2.0f)
            PixelSprites.drawBoss(c, boss.kind, bx - 2f, bossDrawY, 2.0f, flash)

            val barW = boss.width + 8f
            val barX = bx - 4f
            val barY = by - 10f
            paint.color = 0xFF121324.toInt()
            c.drawRect(barX, barY, barX + barW, barY + 5f, paint)
            paint.color = when {
                boss.kind == BossKind.FROST_KRAMPUS -> 0xFF78E8FF.toInt()
                boss.enraged -> 0xFFFF38C8.toInt()
                else -> 0xFFFF4868.toInt()
            }
            val fill = (boss.hp.toFloat() / boss.maxHp.toFloat()).coerceIn(0f, 1f)
            c.drawRect(barX + 1f, barY + 1f, barX + 1f + (barW - 2f) * fill, barY + 4f, paint)
        }

        // 10b. Enraged Boss Energy Orb Projectiles (icy frost ornaments for Frost Krampus!)
        val krampusActive = engine.activeBoss?.kind == BossKind.FROST_KRAMPUS
        for (i in 0 until engine.bossProjectiles.size) {
            val proj = engine.bossProjectiles[i]
            val px = proj.x.roundToInt().toFloat()
            val py = proj.y.roundToInt().toFloat()
            val half = (proj.size * 0.5f).roundToInt().toFloat()
            val blinkOrb = ((engine.elapsed * 20f).toInt() % 2) == 0
            paint.color = 0xFF121324.toInt()
            c.drawRect(px - half - 1f, py - half - 1f, px + half + 1f, py + half + 1f, paint)
            paint.color = if (krampusActive) {
                if (blinkOrb) 0xFF78E8FF.toInt() else 0xFFE82838.toInt()
            } else {
                if (blinkOrb) 0xFFFF38A8.toInt() else 0xFFFF5838.toInt()
            }
            c.drawRect(px - half, py - half, px + half, py + half, paint)
            paint.color = if (krampusActive) 0xFFFFFFFF.toInt() else 0xFFFFF4A8.toInt()
            c.drawRect(px - half + 2f, py - half + 2f, px + half - 2f, py + half - 2f, paint)
        }

        // 11. Equipped Pet Companion (Fox hops on ground with shadow, Owl/Dragon/Rudolph hover overhead + Dragon Zap beam)
        if (engine.pet != PetId.NONE) {
            val petScale = 1.25f
            val petX = (engine.playerX - 18f).roundToInt().toFloat()
            val petY = when (engine.pet) {
                PetId.FOX -> {
                    paint.color = Color.argb(90, 12, 14, 30)
                    c.drawRect(petX + 1f, groundY - 1f, petX + 11f, groundY + 1f, paint)
                    (groundY - 11.5f - abs(sin(engine.elapsed * 11f)) * 4f).roundToInt().toFloat()
                }
                PetId.OWL -> (engine.playerY - 13f + sin(engine.elapsed * 6.5f) * 3.5f).roundToInt().toFloat()
                PetId.DRAGON -> (engine.playerY - 11f + sin(engine.elapsed * 7.5f) * 4f).roundToInt().toFloat()
                PetId.REINDEER -> (engine.playerY - 12f + sin(engine.elapsed * 7.2f) * 3.5f).roundToInt().toFloat()
                PetId.NONE -> groundY
            }
            PixelSprites.drawPet(c, engine.pet, petX, petY, petScale)
            if (engine.pet == PetId.REINDEER) {
                val glowA = (130f + 95f * sin(engine.elapsed * 9f)).toInt().coerceIn(60, 235)
                paint.color = Color.argb(glowA, 255, 48, 64)
                c.drawRect(petX + 13.5f, petY + 6.5f, petX + 17.5f, petY + 10.5f, paint)
            }
            if (engine.pet == PetId.DRAGON && engine.dragonBeamTimer > 0f) {
                strokePaint.color = 0xFFFFE858.toInt()
                strokePaint.strokeWidth = 3f
                c.drawLine(petX + 11f, petY + 5f, engine.dragonBeamTargetX, engine.dragonBeamTargetY, strokePaint)
                strokePaint.color = 0xFFFF5838.toInt()
                strokePaint.strokeWidth = 1.5f
                c.drawLine(petX + 11f, petY + 5f, engine.dragonBeamTargetX, engine.dragonBeamTargetY, strokePaint)
            }
        }

        // 12. Hero + Contact Shadow + Squash & Stretch + Smoke Dash Aura, Turbo Aura, Shield & Magnet Field
        val pH = engine.currentPlayerHeight()
        val shadowY = if (engine.onPlatform) engine.playerY + pH else groundY
        val altitude = maxOf(0f, shadowY - (engine.playerY + pH))
        val shadowW = maxOf(6f, (16f - altitude * 0.08f).roundToInt().toFloat())
        paint.color = Color.argb(115, 12, 14, 30)
        val shadowX = (engine.playerX + (engine.playerWidth - shadowW) * 0.5f).roundToInt().toFloat()
        c.drawRect(shadowX, shadowY - 1f, shadowX + shadowW, shadowY + 2f, paint)

        val pCx = (engine.playerX + engine.playerWidth * 0.5f).roundToInt().toFloat()
        val pCy = (engine.playerY + pH * 0.5f).roundToInt().toFloat()

        // Shadow Ninja Smoke Dash visual aura + trailing shadow streaks (never blinks/hides hero!)
        if (engine.smokeDashTimer > 0f) {
            val alphaFrac = (engine.smokeDashTimer / 0.45f).coerceIn(0f, 1f)
            paint.color = Color.argb((78 * alphaFrac).toInt(), 200, 120, 255)
            c.drawRect(pCx - 13f, pCy - 12f, pCx + 13f, pCy + 12f, paint)
            paint.color = Color.argb((175 * alphaFrac).toInt(), 218, 160, 255)
            c.drawRect(pCx - 20f, pCy - 7f, pCx - 11f, pCy - 5f, paint)
            c.drawRect(pCx - 24f, pCy + 1f, pCx - 12f, pCy + 3f, paint)
            c.drawRect(pCx - 17f, pCy + 7f, pCx - 10f, pCy + 9f, paint)
        }

        val spriteScale = 1.35f
        val isDuck = engine.ducking && engine.onGround
        val spriteY = (if (isDuck) engine.playerY - 1f else engine.playerY - 2f).roundToInt().toFloat()
        val hurtDimFrame = engine.hurtBlinkTimer > 0f && ((engine.elapsed * 16f).toInt() % 2 == 0)
        val hurtLayer = if (hurtDimFrame) {
            @Suppress("DEPRECATION")
            c.saveLayerAlpha(
                engine.playerX - 18f,
                spriteY - 18f,
                engine.playerX + engine.playerWidth + 18f,
                spriteY + pH + 18f,
                110,
            )
        } else {
            -1
        }
        c.save()
        val footX = engine.playerX + engine.playerWidth * 0.5f
        val footY = engine.playerY + pH
        c.translate(footX, footY)
        c.scale(engine.playerScaleX, engine.playerScaleY)
        c.translate(-footX, -footY)
        PixelSprites.drawHero(
            canvas = c,
            hero = engine.hero,
            x = (engine.playerX - 1f).roundToInt().toFloat(),
            y = spriteY,
            scale = spriteScale,
            onGround = engine.onGround,
            ducking = isDuck,
            animTime = engine.elapsed,
            custom = engine.customHero,
            hat = engine.hat,
            cape = engine.cape,
        )
        c.restore()
        if (hurtLayer != -1) {
            c.restoreToCount(hurtLayer)
        }

        // Golden electric aura + speed streaks when Turbo Dash is active
        if (engine.turboTimer > 0f) {
            paint.color = Color.argb(72, 255, 232, 72)
            c.drawRect(pCx - 14f, pCy - 13f, pCx + 14f, pCy + 13f, paint)
            paint.color = 0xFFFFF8C0.toInt()
            c.drawRect(pCx - 18f, pCy - 6f, pCx - 10f, pCy - 4f, paint)
            c.drawRect(pCx - 22f, pCy + 2f, pCx - 12f, pCy + 4f, paint)
        }

        // Orbiting 4-Star Pixel Shield barrier (exact v3.0.3 — no vector circles!)
        if (engine.hasShield) {
            val r = 16f
            paint.color = Color.argb(56, 88, 216, 255)
            c.drawRect(pCx - r + 2f, pCy - r + 2f, pCx + r - 2f, pCy + r - 2f, paint)
            for (i in 0 until 4) {
                val a = engine.elapsed * 5f + (i * PI.toFloat() / 2f)
                val sx = (pCx + cos(a) * r).roundToInt() - 1f
                val sy = (pCy + sin(a) * r).roundToInt() - 1f
                paint.color = if (i % 2 == 0) 0xFFFFFFFF.toInt() else 0xFF58D8FF.toInt()
                c.drawRect(sx, sy, sx + 3f, sy + 3f, paint)
            }
        }

        // Magnet field pulsing pink pixel arcs
        if (engine.magnetTimer > 0f) {
            val pulse = 18f + (sin(engine.elapsed * 12f) * 3f).roundToInt().toFloat()
            paint.color = Color.argb(140, 255, 144, 216)
            c.drawRect(pCx - pulse, pCy - 2f, pCx - pulse + 2f, pCy + 2f, paint)
            c.drawRect(pCx + pulse - 2f, pCy - 2f, pCx + pulse, pCy + 2f, paint)
            c.drawRect(pCx - 2f, pCy - pulse, pCx + 2f, pCy - pulse + 2f, paint)
        }

        // 13. Particles
        for (i in 0 until engine.particles.size) {
            val p = engine.particles[i]
            val px = p.x.roundToInt().toFloat()
            val py = p.y.roundToInt().toFloat()
            paint.color = p.color
            c.drawRect(px, py, px + p.size, py + p.size, paint)
        }

        // 14. Floating score popups (Press Start 2P)
        displayPaint.textAlign = Paint.Align.CENTER
        displayPaint.textSize = 6.5f
        for (i in 0 until engine.floatingTexts.size) {
            val ft = engine.floatingTexts[i]
            val fx = ft.x.coerceIn(36f, w - 36f).roundToInt().toFloat()
            val fy = ft.y.roundToInt().toFloat()
            displayPaint.color = 0xFF121324.toInt()
            c.drawText(ft.text, fx + 1f, fy + 1f, displayPaint)
            displayPaint.color = ft.color
            c.drawText(ft.text, fx, fy, displayPaint)
        }

        // 15. Foreground Atmospheric Weather (Rain/Storm wash + 2-part slanted drops + lightning, Fog bands, Snow, Volcanic Embers)
        val spanY = (groundY - worldTop).coerceAtLeast(60f)
        val spanW = (worldRight - worldLeft).coerceAtLeast(60f)
        when {
            isWet -> {
                val isStorm = wx == WeatherCondition.STORM
                paint.color = if (isStorm) Color.argb(72, 12, 18, 38) else Color.argb(36, 20, 36, 68)
                c.drawRect(worldLeft, worldTop, worldRight, groundY + 12f, paint)
                val dropCount = if (isStorm) 46 else 30
                val speedY = if (isStorm) 230f else 170f
                val speedX = if (isStorm) 95f else 55f
                for (i in 0 until dropCount) {
                    val rx = worldLeft + ((((i * 37f - engine.elapsed * (speedX + (i % 3) * 14f)) % spanW) + spanW) % spanW)
                    val ry = worldTop + ((((i * 29f + engine.elapsed * (speedY + (i % 4) * 22f)) % spanY) + spanY) % spanY)
                    val rxi = rx.roundToInt().toFloat()
                    val ryi = ry.roundToInt().toFloat()
                    paint.color = if (i % 3 == 0) 0xFFD8F4FF.toInt() else 0xFF78C8FF.toInt()
                    c.drawRect(rxi, ryi, rxi + 1f, ryi + (if (isStorm) 7f else 5f), paint)
                    c.drawRect(rxi - 1f, ryi + 2f, rxi, ryi + 5f, paint)
                }
                if (isStorm) {
                    val cycle = engine.elapsed % 5.4f
                    if ((cycle > 4.95f && cycle < 5.05f) || (cycle > 5.12f && cycle < 5.19f)) {
                        paint.color = Color.argb(82, 232, 246, 255)
                        c.drawRect(worldLeft, worldTop, worldRight, groundY + 12f, paint)
                    }
                }
            }
            wx == WeatherCondition.FOG -> {
                for (band in 0 until 4) {
                    val by = groundY - 58f + band * 15f
                    val drift = ((engine.elapsed * (10f + band * 4f)) % 80f).roundToInt().toFloat()
                    paint.color = if (band % 2 == 0) Color.argb(56, 220, 236, 250) else Color.argb(41, 196, 218, 240)
                    c.drawRect(worldLeft, by, worldRight, by + 12f, paint)
                    paint.color = Color.argb(46, 244, 250, 255)
                    var fx = worldLeft - drift
                    while (fx < worldRight + 40f) {
                        c.drawRect(fx, by + 3f, fx + 44f, by + 7f, paint)
                        fx += 80f
                    }
                }
            }
            isSnow -> {
                for (i in 0 until 32) {
                    val sway = sin(engine.elapsed * 2.2f + i * 1.3f) * 6f
                    val fx = worldLeft + ((((i * 47f + sway - engine.elapsed * (22f + (i % 3) * 8f)) % spanW) + spanW) % spanW)
                    val fy = worldTop + ((((i * 31f + engine.elapsed * (30f + (i % 4) * 9f)) % spanY) + spanY) % spanY)
                    paint.color = if (i % 3 == 0) 0xFFFFFFFF.toInt() else 0xFFC8ECFF.toInt()
                    val sz = if (i % 4 == 0) 2f else 1f
                    c.drawRect(fx.roundToInt().toFloat(), fy.roundToInt().toFloat(), fx.roundToInt() + sz, fy.roundToInt() + sz, paint)
                }
            }
            isEmbers -> {
                for (i in 0 until 24) {
                    val ex = worldLeft + ((((i * 53f - engine.elapsed * (18f + (i % 3) * 10f)) % spanW) + spanW) % spanW)
                    val ey = worldTop + ((((i * 37f - engine.elapsed * (28f + (i % 4) * 12f)) % spanY) + spanY) % spanY)
                    paint.color = if (i % 2 == 0) 0xFFFFE05C.toInt() else 0xFFFF6828.toInt()
                    c.drawRect(ex.roundToInt().toFloat(), ey.roundToInt().toFloat(), ex.roundToInt() + 2f, ey.roundToInt() + 2f, paint)
                }
            }
        }
    }

    private fun drawTitleOverlay(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        engine: GameEngine,
        meta: MetaProgressionManager,
        muted: Boolean,
        lang: AppLang,
    ) {
        val barDp = minOf(vw, vh) / 360f
        val safeW = (vw - leftSafe - rightSafe).coerceAtLeast(220f)
        val cx = leftSafe + safeW / 2f

        // Top HUD bar with crisp 8-bit pixel icons: STREAK | COINS SHOP | TROPHY | WEATHER | AUDIO (cutout-safe!)
        val isLandscape = vw > vh
        val h = 34f * barDp
        val gap = 4f * barDp
        val availBarW = safeW
        val muteW = 42f * barDp
        val leftBarW = minOf(availBarW - muteW - gap, 404f * barDp)
        val dailyW = leftBarW * 0.24f
        val shopW = leftBarW * 0.24f
        val trophyW = leftBarW * 0.17f
        val wxW = leftBarW - dailyW - shopW - trophyW - gap * 3f

        var bx = leftSafe
        val dailyRect = RectF(bx, topSafe, bx + dailyW, topSafe + h)
        drawPixelButtonSecondary(
            c,
            dailyRect,
            "D${meta.streakDays} ${meta.completedDailyCount()}/3",
            7.0f * barDp,
            barDp,
            textColor = 0xFFFFE05C.toInt(),
            icon = PixelSprites.UiIcon.STREAK,
        )
        if (meta.hasUnclaimedDaily()) {
            paint.color = 0xFF78F0A8.toInt()
            c.drawRect(dailyRect.right - 8f * barDp, dailyRect.top + 3f * barDp, dailyRect.right - 2f * barDp, dailyRect.top + 9f * barDp, paint)
        }
        buttons.add(HitButton(UiAction.OPEN_DAILY, dailyRect))

        bx += dailyW + gap
        val shopRect = RectF(bx, topSafe, bx + shopW, topSafe + h)
        val shopLabel = if (engine.totalCoins >= 10000) "${engine.totalCoins}" else "${engine.totalCoins}C"
        drawPixelButtonSecondary(
            c,
            shopRect,
            shopLabel,
            7.2f * barDp,
            barDp,
            textColor = 0xFFFFF4A8.toInt(),
            icon = PixelSprites.UiIcon.COIN,
        )
        buttons.add(HitButton(UiAction.OPEN_SHOP, shopRect))

        bx += shopW + gap
        val trophyRect = RectF(bx, topSafe, bx + trophyW, topSafe + h)
        drawPixelButtonSecondary(
            c,
            trophyRect,
            "${meta.unlockedTrophies.size}",
            7.6f * barDp,
            barDp,
            textColor = 0xFFFFE05C.toInt(),
            icon = PixelSprites.UiIcon.TROPHY,
        )
        if (meta.hasUnclaimedTrophy()) {
            paint.color = 0xFF78F0A8.toInt()
            c.drawRect(trophyRect.right - 8f * barDp, trophyRect.top + 3f * barDp, trophyRect.right - 2f * barDp, trophyRect.top + 9f * barDp, paint)
        }
        buttons.add(HitButton(UiAction.OPEN_TROPHY, trophyRect))

        bx += trophyW + gap
        val wxRect = RectF(bx, topSafe, bx + wxW, topSafe + h)
        val wxIcon = if (engine.christmasTheme) {
            PixelSprites.UiIcon.TREE
        } else {
            PixelSprites.weatherUiIcon(engine.effectiveWeather(), engine.nightFactor() >= 0.62f)
        }
        drawPixelButtonSecondary(
            c,
            wxRect,
            if (engine.christmasTheme) "XMAS" else engine.weatherBadgeLabel(),
            6.8f * barDp,
            barDp,
            textColor = if (engine.christmasTheme) 0xFF78F0A8.toInt() else 0xFF78E8FF.toInt(),
            icon = wxIcon,
        )
        buttons.add(HitButton(UiAction.OPEN_WEATHER, wxRect))

        val muteRect = RectF(vw - rightSafe - muteW, topSafe, vw - rightSafe, topSafe + h)
        drawPixelButtonSecondary(
            c,
            muteRect,
            "",
            7.5f * barDp,
            barDp,
            icon = if (muted) PixelSprites.UiIcon.SOUND_OFF else PixelSprites.UiIcon.SOUND_ON,
        )
        buttons.add(HitButton(UiAction.TOGGLE_MUTE, muteRect))

        val perkText = if (engine.hero == HeroId.CUSTOM) {
            Strings.tapCustomEdit(lang, engine.bestScore)
        } else {
            Strings.heroPerkLine(lang, engine.hero, engine.pet, engine.bestScore)
        }

        val bodyTop = topSafe + h + 8f * barDp
        val bodyAvailH = (vh - bodyTop - bottomSafe).coerceAtLeast(140f)
        val startPulseAlpha = (90f + 65f * sin(engine.elapsed * 4.5f)).toInt().coerceIn(30, 170)

        if (isLandscape) {
            // 2-column Landscape Arcade Deck: Left (Logo + Center-Stage START RUN + Perk) | Right (6 Heroes + 4 Modes)
            // Keep left column tucked higher in the sky so the running hero & pet remain visible on the grass below!
            val ldp = minOf(safeW / 560f, bodyAvailH / 186f)
            val colGap = 14f * ldp
            val leftW = (safeW - colGap) * 0.44f
            val rightW = safeW - colGap - leftW
            val leftCx = leftSafe + leftW / 2f
            val rightLeft = leftSafe + leftW + colGap

            val logoW = minOf(leftW, 218f * ldp)
            val logoH = logoW * (116f / 420f)
            val startH = 44f * ldp
            val perkH = 19f * ldp
            val leftTopY = bodyTop + 4f * ldp

            drawTitleLogo(c, leftCx - logoW / 2f, leftTopY, logoW, logoH)

            val startY = leftTopY + logoH + 8f * ldp
            val startRect = RectF(leftSafe, startY, leftSafe + leftW, startY + startH)
            strokePaint.color = Color.argb(startPulseAlpha, 255, 224, 92)
            strokePaint.strokeWidth = 2.5f * ldp
            c.drawRect(startRect.left - 3f * ldp, startRect.top - 3f * ldp, startRect.right + 3f * ldp, startRect.bottom + 3f * ldp, strokePaint)
            drawPixelButtonPrimary(c, startRect, Strings.startRun(lang), 12f * ldp, ldp, icon = PixelSprites.UiIcon.PLAY_DARK)
            buttons.add(HitButton(UiAction.START_RUN, startRect))

            val perkY = startY + startH + 6f * ldp
            paint.color = 0xC0111324.toInt()
            c.drawRect(leftSafe, perkY, leftSafe + leftW, perkY + perkH, paint)
            drawFittedUiText(c, perkText, leftCx, perkY + 13f * ldp, 7.2f * ldp, leftW - 8f * ldp, 0xFF78F0A8.toInt())

            val heroRowH = 34f * ldp
            val heroRowGap = 5f * ldp
            val modeH = 30f * ldp
            val rightStackH = heroRowH * 2f + heroRowGap + 10f * ldp + modeH
            val rightTopY = bodyTop + (bodyAvailH - rightStackH) / 2f

            val heroGap = 4f * ldp
            val heroW = (rightW - heroGap * 2f) / 3f
            for (i in HERO_ACTIONS.indices) {
                val (hId, action) = HERO_ACTIONS[i]
                val col = i % 3
                val row = i / 3
                val rx = rightLeft + col * (heroW + heroGap)
                val ry = rightTopY + row * (heroRowH + heroRowGap)
                val rect = RectF(rx, ry, rx + heroW, ry + heroRowH)
                drawHeroPill(c, rect, hId, engine.hero == hId, engine.elapsed, engine.customHero, ldp)
                buttons.add(HitButton(action, rect))
            }

            val modeY = rightTopY + heroRowH * 2f + heroRowGap + 10f * ldp
            val modeGap = 4f * ldp
            val modeW = (rightW - modeGap * 3f) / 4f
            for (i in MODE_ACTIONS.indices) {
                val (m, action) = MODE_ACTIONS[i]
                val rx = rightLeft + i * (modeW + modeGap)
                val rect = RectF(rx, modeY, rx + modeW, modeY + modeH)
                val modeBest = engine.bestScoreForMode(m)
                val bestSub = if (modeBest > 0) formatCompactBest(modeBest) else null
                drawModePill(c, rect, m.shortLabel, engine.mode == m, ldp, subLabel = bestSub)
                buttons.add(HitButton(action, rect))
            }
        } else {
            // Portrait Arcade Layout:
            // 1) Title Logo in upper sky
            // 2) Unobstructed Live Day/Night/Weather Diorama + Running Hero & Pet in center
            // 3) Prominent golden [▶ START RUN] right beneath the grass line near mid-screen!
            // 4) Mode pills + 6-Hero grid + Perk badge cleanly stacked below with generous bottom margin
            val dp = minOf(safeW / 344f, bodyAvailH / 324f)
            val logoW = minOf(safeW - 12f * dp, 316f * dp)
            val logoH = logoW * (116f / 420f)
            val logoY = bodyTop + 6f * dp
            drawTitleLogo(c, cx - logoW / 2f, logoY, logoW, logoH)

            val stackW = minOf(safeW - 6f * dp, 344f * dp)
            val startW = minOf(stackW, 296f * dp)
            val startH = 52f * dp
            val modeH = 28f * dp
            val heroRowH = 30f * dp
            val heroRowGap = 4f * dp
            val perkH = 20f * dp
            val deckH = startH + 12f * dp + modeH + 9f * dp + (heroRowH * 2f + heroRowGap) + 7f * dp + perkH

            val worldScale = vw / engine.worldWidth
            val worldOffsetY = computeWorldOffsetY(vw, vh, true, engine, worldScale)
            val screenGroundY = worldOffsetY + engine.groundY * worldScale
            val minDeckTop = logoY + logoH + 12f * dp
            val maxDeckTop = (vh - bottomSafe - deckH - 8f * dp).coerceAtLeast(minDeckTop)
            val startY = (screenGroundY + 10f * dp).coerceIn(minDeckTop, maxDeckTop)

            // Center-stage START RUN button with subtle breathing gold rim
            val startRect = RectF(cx - startW / 2f, startY, cx + startW / 2f, startY + startH)
            strokePaint.color = Color.argb(startPulseAlpha, 255, 224, 92)
            strokePaint.strokeWidth = 2.5f * dp
            c.drawRect(startRect.left - 3.5f * dp, startRect.top - 3.5f * dp, startRect.right + 3.5f * dp, startRect.bottom + 3.5f * dp, strokePaint)
            drawPixelButtonPrimary(c, startRect, Strings.startRun(lang), 13.5f * dp, dp, icon = PixelSprites.UiIcon.PLAY_DARK)
            buttons.add(HitButton(UiAction.START_RUN, startRect))

            // 4 Game Mode pills right below START RUN
            val modeY = startY + startH + 12f * dp
            val modeGap = 5f * dp
            val modeW = (stackW - modeGap * 3f) / 4f
            for (i in MODE_ACTIONS.indices) {
                val (m, action) = MODE_ACTIONS[i]
                val rx = cx - stackW / 2f + i * (modeW + modeGap)
                val rect = RectF(rx, modeY, rx + modeW, modeY + modeH)
                val modeBest = engine.bestScoreForMode(m)
                val bestSub = if (modeBest > 0) formatCompactBest(modeBest) else null
                drawModePill(c, rect, m.shortLabel, engine.mode == m, dp, subLabel = bestSub)
                buttons.add(HitButton(action, rect))
            }

            // 6-Hero selector grid (2 rows x 3 cols)
            val heroTopY = modeY + modeH + 9f * dp
            val heroGap = 4f * dp
            val heroW = (stackW - heroGap * 2f) / 3f
            for (i in HERO_ACTIONS.indices) {
                val (hId, action) = HERO_ACTIONS[i]
                val col = i % 3
                val row = i / 3
                val rx = cx - stackW / 2f + col * (heroW + heroGap)
                val ry = heroTopY + row * (heroRowH + heroRowGap)
                val rect = RectF(rx, ry, rx + heroW, ry + heroRowH)
                drawHeroPill(c, rect, hId, engine.hero == hId, engine.elapsed, engine.customHero, dp)
                buttons.add(HitButton(action, rect))
            }

            // Hero Perk & Best Score strip
            val perkY = heroTopY + heroRowH * 2f + heroRowGap + 7f * dp
            val perkW = minOf(stackW, 320f * dp)
            paint.color = 0xC0111324.toInt()
            c.drawRect(cx - perkW / 2f, perkY, cx + perkW / 2f, perkY + perkH, paint)
            drawFittedUiText(c, perkText, cx, perkY + 13.5f * dp, 8f * dp, perkW - 10f * dp, 0xFF78F0A8.toInt())
        }
    }

    private fun expandHitRect(r: RectF, minSize: Float): RectF {
        val padX = ((minSize - r.width()) / 2f).coerceAtLeast(0f)
        val padY = ((minSize - r.height()) / 2f).coerceAtLeast(0f)
        return RectF(r.left - padX, r.top - padY, r.right + padX, r.bottom + padY)
    }

    private fun drawWeatherModal(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        engine: GameEngine,
        lang: AppLang,
    ) {
        paint.color = 0xC80B0D1A.toInt()
        c.drawRect(0f, 0f, vw, vh, paint)
        val availW = (vw - leftSafe - rightSafe - 16f).coerceAtLeast(200f)
        val availH = (vh - topSafe - bottomSafe - 12f).coerceAtLeast(180f)
        val dp = minOf(availW / 336f, availH / 396f)
        val cx = leftSafe + (vw - leftSafe - rightSafe) / 2f
        val panelW = 336f * dp
        val panelH = 396f * dp
        val topY = topSafe + (vh - topSafe - bottomSafe - panelH) / 2f
        val panelRect = RectF(cx - panelW / 2f, topY, cx + panelW / 2f, topY + panelH)
        activeModalPanelRect = panelRect
        drawPixelPanel(c, panelRect, dp)

        // Header + X close (40dp hit target)
        drawShadowDisplayText(
            c,
            Strings.weatherTitle(lang),
            panelRect.left + 16f * dp,
            topY + 32f * dp,
            11f * dp,
            0xFF78E8FF.toInt(),
            dp,
            Paint.Align.LEFT,
            maxW = panelW - 72f * dp,
        )
        val closeRect = RectF(panelRect.right - 46f * dp, topY + 12f * dp, panelRect.right - 14f * dp, topY + 40f * dp)
        drawPixelButtonSecondary(c, closeRect, "X", 10f * dp, dp)
        buttons.add(HitButton(UiAction.CLOSE_WEATHER, expandHitRect(closeRect, 40f * dp)))

        val innerW = panelW - 32f * dp
        val leftX = cx - innerW / 2f

        // Section 0: Seasonal Theme (CLASSIC / WINTER / XMAS)
        var curY = topY + 56f * dp
        displayPaint.textAlign = Paint.Align.LEFT
        displayPaint.textSize = 8.2f * dp
        displayPaint.color = 0xFFFFE05C.toInt()
        c.drawText(if (lang == AppLang.RO) "TEMA SEZONIERA" else "SEASONAL THEME", leftX, curY, displayPaint)
        curY += 7f * dp
        val themeW = (innerW - 12f * dp) / 3f
        val themeOptions = arrayOf(
            Triple(ThemeMode.CLASSIC, "CLASSIC", UiAction.SET_THEME_CLASSIC),
            Triple(ThemeMode.WINTER, "WINTER", UiAction.SET_THEME_WINTER),
            Triple(ThemeMode.CHRISTMAS, "XMAS", UiAction.SET_THEME_CHRISTMAS),
        )
        for (i in themeOptions.indices) {
            val (mode, label, act) = themeOptions[i]
            val r = RectF(leftX + i * (themeW + 6f * dp), curY, leftX + i * (themeW + 6f * dp) + themeW, curY + 30f * dp)
            val icon = when (mode) {
                ThemeMode.CLASSIC -> PixelSprites.UiIcon.SUN
                ThemeMode.WINTER -> PixelSprites.UiIcon.SNOW
                ThemeMode.CHRISTMAS -> PixelSprites.UiIcon.TREE
            }
            val accent = if (mode == ThemeMode.CHRISTMAS) 0xFF78F0A8.toInt() else 0xFFFFE05C.toInt()
            drawModePill(c, r, label, engine.themeMode == mode, dp, icon = icon, accentColor = accent)
            buttons.add(HitButton(act, r))
        }

        // Section 1: Day / Night Cycle
        curY += 44f * dp
        displayPaint.textAlign = Paint.Align.LEFT
        displayPaint.textSize = 8.2f * dp
        displayPaint.color = 0xFFFFE05C.toInt()
        c.drawText("DAY / NIGHT CYCLE", leftX, curY, displayPaint)
        curY += 7f * dp
        val todW = (innerW - 12f * dp) / 3f
        for (i in TOD_OPTIONS.indices) {
            val (tod, act) = TOD_OPTIONS[i]
            val r = RectF(leftX + i * (todW + 6f * dp), curY, leftX + i * (todW + 6f * dp) + todW, curY + 30f * dp)
            drawModePill(c, r, tod.label, engine.timeOfDayMode == tod, dp)
            buttons.add(HitButton(act, r))
        }

        // Section 2: Weather Condition (AUTO + 5 Manual presets)
        curY += 44f * dp
        displayPaint.textAlign = Paint.Align.LEFT
        displayPaint.textSize = 8.2f * dp
        displayPaint.color = 0xFFFFE05C.toInt()
        c.drawText("WEATHER ENGINE", leftX, curY, displayPaint)
        curY += 7f * dp
        val wxColW = (innerW - 10f * dp) / 3f
        for (i in 0 until 6) {
            val col = i % 3
            val row = i / 3
            val rx = leftX + col * (wxColW + 5f * dp)
            val ry = curY + row * 33f * dp
            val r = RectF(rx, ry, rx + wxColW, ry + 28f * dp)
            val label: String
            val active: Boolean
            val act: UiAction
            when (i) {
                0 -> {
                    label = "AUTO"
                    active = engine.weatherSource == WeatherSource.AUTO
                    act = UiAction.SET_WX_AUTO
                }
                1 -> {
                    label = "SUN"
                    active = engine.weatherSource == WeatherSource.MANUAL && engine.manualWeather == WeatherCondition.CLEAR
                    act = UiAction.SET_WX_CLEAR
                }
                2 -> {
                    label = "RAIN"
                    active = engine.weatherSource == WeatherSource.MANUAL && engine.manualWeather == WeatherCondition.RAIN
                    act = UiAction.SET_WX_RAIN
                }
                3 -> {
                    label = "STORM"
                    active = engine.weatherSource == WeatherSource.MANUAL && engine.manualWeather == WeatherCondition.STORM
                    act = UiAction.SET_WX_STORM
                }
                4 -> {
                    label = "SNOW"
                    active = engine.weatherSource == WeatherSource.MANUAL && engine.manualWeather == WeatherCondition.SNOW
                    act = UiAction.SET_WX_SNOW
                }
                else -> {
                    label = "FOG"
                    active = engine.weatherSource == WeatherSource.MANUAL && engine.manualWeather == WeatherCondition.FOG
                    act = UiAction.SET_WX_FOG
                }
            }
            drawModePill(c, r, label, active, dp)
            buttons.add(HitButton(act, r))
        }

        // Section 3: Live Open-Meteo GPS Sync + 6 Preset Cities (clean 3x2 grid!)
        curY += 76f * dp
        displayPaint.textAlign = Paint.Align.LEFT
        displayPaint.textSize = 8.2f * dp
        displayPaint.color = 0xFFFFE05C.toInt()
        c.drawText("LIVE SYNC (OPEN-METEO)", leftX, curY, displayPaint)
        curY += 7f * dp

        val gpsRect = RectF(leftX, curY, leftX + innerW, curY + 36f * dp)
        drawPixelButtonPrimary(c, gpsRect, "DETECT DEVICE GPS", 9.5f * dp, dp)
        buttons.add(HitButton(UiAction.DETECT_GPS_WEATHER, gpsRect))

        // Preset Cities (3x2 full grid)
        curY += 43f * dp
        val cityW = (innerW - 8f * dp) / 3f
        for (i in WeatherService.PRESET_CITIES.indices) {
            if (i >= CITY_ACTIONS.size) break
            val col = i % 3
            val row = i / 3
            val rx = leftX + col * (cityW + 4f * dp)
            val ry = curY + row * 33f * dp
            val r = RectF(rx, ry, rx + cityW, ry + 28f * dp)
            val city = WeatherService.PRESET_CITIES[i]
            val active = engine.weatherSource == WeatherSource.LIVE && engine.liveLocationName == city.label
            drawModePill(c, r, city.name.uppercase(), active, dp)
            buttons.add(HitButton(CITY_ACTIONS[i], r))
        }

        // Status line
        val status = engine.weatherStatusMsg ?: if (engine.weatherSource == WeatherSource.LIVE && engine.liveWeather != null) {
            "${engine.liveLocationName}: ${engine.liveWeather!!.label} ${engine.liveTemperatureC ?: ""}C"
        } else {
            "Tap GPS or pick a city for real-time weather!"
        }
        drawFittedUiText(c, status, cx, panelRect.bottom - 14f * dp, 9.0f * dp, innerW, 0xFF78F0A8.toInt())
    }

    /**
     * Coordinate-for-coordinate native port of PixelStrideTitleLogo (420x116 viewBox) from PixelIcons.tsx.
     */
    private fun drawTitleLogo(c: Canvas, x: Float, y: Float, w: Float, h: Float) {
        val sx = w / 420f
        val sy = h / 116f
        c.save()
        c.translate(x, y)
        c.scale(sx, sy)

        // Stepped 8-bit dark border crest
        paint.color = 0xFF121324.toInt()
        c.drawRect(52f, 10f, 368f, 18f, paint)
        c.drawRect(44f, 18f, 376f, 104f, paint)
        c.drawRect(52f, 104f, 368f, 112f, paint)

        // Inner navy cartridge plaque
        paint.color = 0xFF1A2246.toInt()
        c.drawRect(56f, 16f, 364f, 100f, paint)
        c.drawRect(50f, 22f, 370f, 94f, paint)
        // Bevel top highlight & bottom shade
        paint.color = 0xFF465C9E.toInt()
        c.drawRect(56f, 16f, 364f, 20f, paint)
        paint.color = 0xFF0F142C.toInt()
        c.drawRect(56f, 96f, 364f, 100f, paint)

        // Flowing crimson scarf tails on left & right
        paint.color = 0xFF121324.toInt()
        c.drawRect(18f, 42f, 46f, 52f, paint)
        c.drawRect(8f, 50f, 30f, 60f, paint)
        paint.color = 0xFFE83B48.toInt()
        c.drawRect(20f, 44f, 48f, 50f, paint)
        paint.color = 0xFFC42438.toInt()
        c.drawRect(10f, 52f, 32f, 58f, paint)

        paint.color = 0xFF121324.toInt()
        c.drawRect(374f, 42f, 402f, 52f, paint)
        c.drawRect(390f, 50f, 412f, 60f, paint)
        paint.color = 0xFFE83B48.toInt()
        c.drawRect(372f, 44f, 400f, 50f, paint)
        paint.color = 0xFFC42438.toInt()
        c.drawRect(388f, 52f, 410f, 58f, paint)

        // Golden corner pixel rivets
        paint.color = 0xFFFFD872.toInt()
        c.drawRect(58f, 24f, 63f, 29f, paint)
        c.drawRect(357f, 24f, 362f, 29f, paint)
        c.drawRect(58f, 87f, 63f, 92f, paint)
        c.drawRect(357f, 87f, 362f, 92f, paint)

        // PIXEL (gold) + STRIDE (cream) with hard 4px stepped shadow
        displayPaint.textAlign = Paint.Align.CENTER
        displayPaint.textSize = 30f
        displayPaint.color = 0xFF0B0D1A.toInt()
        c.drawText("PIXEL", 214f, 60f, displayPaint)
        displayPaint.color = 0xFFFFE05C.toInt()
        c.drawText("PIXEL", 210f, 56f, displayPaint)

        displayPaint.textSize = 28f
        displayPaint.color = 0xFF0B0D1A.toInt()
        c.drawText("STRIDE", 214f, 94f, displayPaint)
        displayPaint.color = 0xFFF8F6EE.toInt()
        c.drawText("STRIDE", 210f, 90f, displayPaint)

        c.restore()
    }

    private fun drawHeroPill(
        c: Canvas,
        rect: RectF,
        hero: HeroId,
        selected: Boolean,
        animTime: Float,
        customHero: CustomHeroConfig,
        dp: Float,
    ) {
        paint.color = 0xFF0A0C18.toInt()
        c.drawRect(rect.left, rect.top + 3.5f * dp, rect.right, rect.bottom + 3.5f * dp, paint)
        paint.color = if (selected) 0xFF1F2952.toInt() else 0xE6141830.toInt()
        c.drawRect(rect, paint)
        strokePaint.color = if (selected) 0xFFFFE05C.toInt() else 0xFF6B79A8.toInt()
        strokePaint.strokeWidth = (if (selected) 3f else 2f) * dp
        c.drawRect(rect, strokePaint)

        val spScale = 1.25f * dp
        val spX = rect.left + 5f * dp
        val spY = rect.centerY() - (19f * spScale) / 2f
        PixelSprites.drawHero(c, hero, spX, spY, spScale, onGround = true, ducking = false, animTime = if (selected) animTime else 0f, custom = customHero)

        displayPaint.textAlign = Paint.Align.LEFT
        displayPaint.textSize = 7f * dp
        val availNameW = (rect.right - (spX + 21f * dp) - 4f * dp).coerceAtLeast(14f)
        val nameW = displayPaint.measureText(hero.displayName)
        if (nameW > availNameW && nameW > 0f) {
            displayPaint.textSize *= (availNameW / nameW)
        }
        displayPaint.color = if (selected) 0xFFFFF4A8.toInt() else 0xFFC8D2EE.toInt()
        val baseline = rect.centerY() - (displayPaint.descent() + displayPaint.ascent()) / 2f
        c.drawText(hero.displayName, spX + 21f * dp, baseline, displayPaint)
    }

    private fun formatCompactBest(score: Int): String = when {
        score >= 100_000 -> "${score / 1000}K"
        score >= 10_000 -> "${score / 1000}.${(score % 1000) / 100}K"
        score >= 1_000 -> "${score / 1000}.${(score % 1000) / 100}K"
        else -> "$score"
    }

    private fun drawModePill(
        c: Canvas,
        rect: RectF,
        label: String,
        selected: Boolean,
        dp: Float,
        icon: PixelSprites.UiIcon? = null,
        accentColor: Int = 0xFFFFE05C.toInt(),
        owned: Boolean = false,
        dimmed: Boolean = false,
        subLabel: String? = null,
    ) {
        paint.color = when {
            selected -> 0xFF293568.toInt()
            owned -> 0xFF16203D.toInt()
            dimmed -> 0xFF0E1122.toInt()
            else -> 0xFF12162D.toInt()
        }
        c.drawRect(rect, paint)
        strokePaint.color = when {
            selected -> accentColor
            owned -> 0xFF56C4A4.toInt()
            dimmed -> 0xFF27304F.toInt()
            else -> 0xFF3A467A.toInt()
        }
        strokePaint.strokeWidth = 2f * dp
        c.drawRect(rect, strokePaint)

        val textColor = when {
            selected -> if (accentColor == 0xFFFFE05C.toInt()) 0xFFFFF4A8.toInt() else accentColor
            owned -> 0xFFD8F6EE.toInt()
            dimmed -> 0xFF647096.toInt()
            else -> 0xFFA2B0D8.toInt()
        }

        uiPaint.textSize = if (subLabel != null) 7.2f * dp else 8.5f * dp
        val maxW = (rect.width() - 8f * dp).coerceAtLeast(12f)
        if (icon != null) {
            val iconScale = (8.5f * dp * 1.1f) / icon.rows
            val iconW = icon.cols * iconScale
            val iconGap = 3.5f * dp
            var measured = uiPaint.measureText(label)
            if (iconW + iconGap + measured > maxW && measured > 0f) {
                val availTextW = (maxW - iconW - iconGap).coerceAtLeast(8f)
                uiPaint.textSize *= (availTextW / measured).coerceAtMost(1f)
                measured = uiPaint.measureText(label)
            }
            val startX = rect.centerX() - (iconW + iconGap + measured) / 2f
            val iy = rect.centerY() - (icon.rows * iconScale) / 2f
            PixelSprites.drawUiIcon(c, icon, startX, iy, iconScale)
            uiPaint.textAlign = Paint.Align.LEFT
            uiPaint.color = textColor
            val baseline = rect.centerY() - (uiPaint.descent() + uiPaint.ascent()) / 2f
            c.drawText(label, startX + iconW + iconGap, baseline, uiPaint)
        } else if (subLabel != null) {
            uiPaint.textAlign = Paint.Align.CENTER
            val measured = uiPaint.measureText(label)
            if (measured > maxW && measured > 0f) {
                uiPaint.textSize *= (maxW / measured)
            }
            uiPaint.color = textColor
            val topCenter = rect.top + rect.height() * 0.35f
            val topBaseline = topCenter - (uiPaint.descent() + uiPaint.ascent()) / 2f
            c.drawText(label, rect.centerX(), topBaseline, uiPaint)

            uiPaint.textSize = 6.2f * dp
            val subMeasured = uiPaint.measureText(subLabel)
            if (subMeasured > maxW && subMeasured > 0f) {
                uiPaint.textSize *= (maxW / subMeasured)
            }
            uiPaint.color = 0xFFFFE05C.toInt()
            val botCenter = rect.top + rect.height() * 0.74f
            val botBaseline = botCenter - (uiPaint.descent() + uiPaint.ascent()) / 2f
            c.drawText(subLabel, rect.centerX(), botBaseline, uiPaint)
        } else {
            uiPaint.textAlign = Paint.Align.CENTER
            val measured = uiPaint.measureText(label)
            if (measured > maxW && measured > 0f) {
                uiPaint.textSize *= (maxW / measured)
            }
            uiPaint.color = textColor
            val baseline = rect.centerY() - (uiPaint.descent() + uiPaint.ascent()) / 2f
            c.drawText(label, rect.centerX(), baseline, uiPaint)
        }
    }

    private fun drawPlayingHud(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        engine: GameEngine,
        muted: Boolean,
        lang: AppLang,
        leftHanded: Boolean,
        showTouchButtons: Boolean,
    ) {
        val dp = minOf(vw, vh) / 360f
        val isLandscape = vw > vh
        val hudLeft = leftSafe + 8f * dp
        val hudRight = vw - rightSafe - 4f * dp
        val hudCx = leftSafe + (vw - leftSafe - rightSafe) / 2f

        // Top-left Score + Level + Hearts (zero per-frame String allocations via StringBuilders!)
        hudScoreBuilder.setLength(0)
        hudScoreBuilder.append(engine.score.toInt())
        displayPaint.textAlign = Paint.Align.LEFT
        displayPaint.textSize = 16f * dp
        displayPaint.color = 0xFF0F1120.toInt()
        c.drawText(hudScoreBuilder, 0, hudScoreBuilder.length, hudLeft + 2.5f * dp, topSafe + 24.5f * dp, displayPaint)
        displayPaint.color = 0xFFFFFFFF.toInt()
        c.drawText(hudScoreBuilder, 0, hudScoreBuilder.length, hudLeft, topSafe + 22f * dp, displayPaint)

        hudStatsBuilder.setLength(0)
        hudStatsBuilder.append("LV ").append(engine.level).append(" · ").append(engine.distance.toInt()).append("M · ").append(engine.runCoins).append('C')
        uiPaint.textAlign = Paint.Align.LEFT
        uiPaint.textSize = 11f * dp
        // 1.5dp drop shadow ensures crisp contrast over bright Winter / Sunlit skies!
        uiPaint.color = 0xFF0F1120.toInt()
        c.drawText(hudStatsBuilder, 0, hudStatsBuilder.length, hudLeft + 1.5f * dp, topSafe + 43.5f * dp, uiPaint)
        uiPaint.color = 0xFFFFE05C.toInt()
        c.drawText(hudStatsBuilder, 0, hudStatsBuilder.length, hudLeft, topSafe + 42f * dp, uiPaint)

        // Crisp pixel heart sprites + hollow 8-bit sockets in HUD!
        for (i in 0 until engine.maxHp) {
            val hx = hudLeft + i * 22f * dp
            val hy = topSafe + 50f * dp
            if (i < engine.hp) {
                PixelSprites.drawCollectible(c, CollectibleType.HEART, hx, hy, 1.8f * dp, 0f)
            } else {
                PixelSprites.drawUiIcon(c, PixelSprites.UiIcon.HEART_EMPTY, hx, hy, 1.8f * dp)
            }
        }
        if (engine.hasShield) {
            val sx = hudLeft + engine.maxHp * 22f * dp + 4f * dp
            PixelSprites.drawCollectible(c, CollectibleType.SHIELD, sx, topSafe + 49f * dp, 1.6f * dp, 0f)
        }

        activePillsBuilder.setLength(0)
        if (engine.turboTimer > 0f) activePillsBuilder.append("TURBO")
        if (engine.doubleScoreTimer > 0f) {
            if (activePillsBuilder.isNotEmpty()) activePillsBuilder.append(" · ")
            activePillsBuilder.append("2X")
        }
        if (engine.magnetTimer > 0f) {
            if (activePillsBuilder.isNotEmpty()) activePillsBuilder.append(" · ")
            activePillsBuilder.append("MAGNET")
        }
        if (engine.slowMoTimer > 0f) {
            if (activePillsBuilder.isNotEmpty()) activePillsBuilder.append(" · ")
            activePillsBuilder.append("SLOW")
        }
        if (activePillsBuilder.isNotEmpty()) {
            uiPaint.textSize = 10f * dp
            uiPaint.color = 0xFF0F1120.toInt()
            c.drawText(activePillsBuilder, 0, activePillsBuilder.length, hudLeft + 1.5f * dp, topSafe + 81.5f * dp, uiPaint)
            uiPaint.color = 0xFF78E8FF.toInt()
            c.drawText(activePillsBuilder, 0, activePillsBuilder.length, hudLeft, topSafe + 80f * dp, uiPaint)
        }

        // Combo Multiplier pill + shrinking timer bar (94dp wide so "x8 COMBO" fits with generous padding!)
        if (engine.combo > 1 && engine.comboTimer > 0f) {
            val cbLabel = "x${engine.combo} COMBO"
            val cbW = 94f * dp
            val cbH = 26f * dp
            val cbX = hudRight - cbW
            val cbY = topSafe + 44f * dp
            paint.color = 0xE0141830.toInt()
            c.drawRect(cbX, cbY, cbX + cbW, cbY + cbH, paint)
            strokePaint.color = 0xFFFFE05C.toInt()
            strokePaint.strokeWidth = 2f * dp
            c.drawRect(cbX, cbY, cbX + cbW, cbY + cbH, strokePaint)
            val fillFrac = (engine.comboTimer / 3.2f).coerceIn(0f, 1f)
            paint.color = 0xFF0A0C18.toInt()
            c.drawRect(cbX + 3f * dp, cbY + cbH - 6f * dp, cbX + cbW - 3f * dp, cbY + cbH - 2.5f * dp, paint)
            paint.color = 0xFFFFB838.toInt()
            c.drawRect(cbX + 3f * dp, cbY + cbH - 6f * dp, cbX + 3f * dp + (cbW - 6f * dp) * fillFrac, cbY + cbH - 2.5f * dp, paint)
            displayPaint.textAlign = Paint.Align.CENTER
            displayPaint.textSize = 8.2f * dp
            val cbMaxW = cbW - 10f * dp
            val cbMeasured = displayPaint.measureText(cbLabel)
            if (cbMeasured > cbMaxW && cbMeasured > 0f) {
                displayPaint.textSize *= (cbMaxW / cbMeasured)
            }
            displayPaint.color = 0xFFFFF4A8.toInt()
            val cbTextCenterY = cbY + (cbH - 6f * dp) / 2f
            val cbBaseline = cbTextCenterY - (displayPaint.descent() + displayPaint.ascent()) / 2f
            c.drawText(cbLabel, cbX + cbW / 2f, cbBaseline, displayPaint)
        }

        // Top-center Boss HUD Bar (compact segmented bar, stays clear of top corners!)
        var bannerTopY = topSafe + (if (activePillsBuilder.isNotEmpty()) 92f else 78f) * dp
        engine.activeBoss?.let { boss ->
            val bossW = minOf(vw - leftSafe - rightSafe - 24f * dp, 214f * dp)
            val bossH = 26f * dp
            val bossX = hudCx - bossW / 2f
            val bossY = if (isLandscape) topSafe + 4f * dp else bannerTopY
            paint.color = 0xE6121526.toInt()
            c.drawRect(bossX, bossY, bossX + bossW, bossY + bossH, paint)
            strokePaint.color = if (boss.enraged) 0xFFFF38C8.toInt() else 0xFFFF5068.toInt()
            strokePaint.strokeWidth = 2f * dp
            c.drawRect(bossX, bossY, bossX + bossW, bossY + bossH, strokePaint)

            val bossTitle = if (boss.enraged) "${boss.kind.displayName} (ENRAGED)" else boss.kind.displayName
            displayPaint.textAlign = Paint.Align.CENTER
            displayPaint.textSize = 7.2f * dp
            val maxBossTitleW = bossW - 12f * dp
            val measBossTitle = displayPaint.measureText(bossTitle)
            if (measBossTitle > maxBossTitleW && measBossTitle > 0f) {
                displayPaint.textSize *= (maxBossTitleW / measBossTitle)
            }
            displayPaint.color = if (boss.enraged) 0xFFFF88E8.toInt() else 0xFFFFB0BC.toInt()
            c.drawText(bossTitle, hudCx, bossY + 11.5f * dp, displayPaint)

            // Segmented HP bar
            val segGap = 2.5f * dp
            val segCount = boss.maxHp.coerceAtLeast(1)
            val barLeft = bossX + 6f * dp
            val barTotalW = bossW - 12f * dp
            val segW = (barTotalW - segGap * (segCount - 1)) / segCount
            for (s in 0 until segCount) {
                val sx = barLeft + s * (segW + segGap)
                paint.color = if (s < boss.hp) {
                    if (boss.enraged) 0xFFFF38C8.toInt() else 0xFFFF4868.toInt()
                } else {
                    0xFF222846.toInt()
                }
                c.drawRect(sx, bossY + 16f * dp, sx + segW, bossY + bossH - 4f * dp, paint)
            }
            if (!isLandscape) {
                bannerTopY = bossY + bossH + 6f * dp
            } else {
                bannerTopY = maxOf(bannerTopY, bossY + bossH + 8f * dp)
            }
        }

        // Retro Level-Up / Biome / Boss / Daily Seed Banner (shifts cleanly below activePills & Boss HUD!)
        engine.bannerText?.let { bTxt ->
            if (engine.bannerTimer > 0f) {
                val bW = minOf(vw - leftSafe - rightSafe - 16f * dp, 268f * dp)
                val bH = 28f * dp
                val bX = hudCx - bW / 2f
                val bY = bannerTopY
                paint.color = 0xE6121526.toInt()
                c.drawRect(bX, bY, bX + bW, bY + bH, paint)
                strokePaint.color = engine.bannerColor
                strokePaint.strokeWidth = 2f * dp
                c.drawRect(bX, bY, bX + bW, bY + bH, strokePaint)
                displayPaint.textAlign = Paint.Align.CENTER
                displayPaint.textSize = 9.2f * dp
                val bMaxW = (bW - 12f * dp).coerceAtLeast(24f)
                val bMeas = displayPaint.measureText(bTxt)
                if (bMeas > bMaxW && bMeas > 0f) {
                    displayPaint.textSize *= (bMaxW / bMeas)
                }
                displayPaint.color = engine.bannerColor
                val baseline = bY + bH / 2f - (displayPaint.descent() + displayPaint.ascent()) / 2f
                c.drawText(bTxt, hudCx, baseline, displayPaint)
            }
        }

        // Top-right Pause & Audio buttons with crisp 8-bit pixel icons!
        val pauseRect = RectF(hudRight - 40f * dp, topSafe, hudRight, topSafe + 38f * dp)
        val muteRect = RectF(hudRight - 86f * dp, topSafe, hudRight - 46f * dp, topSafe + 38f * dp)
        drawPixelButtonSecondary(c, pauseRect, "", 11f * dp, dp, icon = PixelSprites.UiIcon.PAUSE)
        drawPixelButtonSecondary(
            c,
            muteRect,
            "",
            9f * dp,
            dp,
            icon = if (muted) PixelSprites.UiIcon.SOUND_OFF else PixelSprites.UiIcon.SOUND_ON,
        )
        buttons.add(HitButton(UiAction.TOGGLE_PAUSE, pauseRect))
        buttons.add(HitButton(UiAction.TOGGLE_MUTE, muteRect))

        // Bottom touch pads (hidden when user toggles BTNS OFF; compact & translucent in Landscape so hero stays clear!)
        if (showTouchButtons) {
            val padW = (if (isLandscape) 88f else 108f) * dp
            val padH = (if (isLandscape) 46f else 56f) * dp
            val padY = vh - bottomSafe - padH
            val leftPadX = leftSafe + 6f * dp
            val rightPadX = vw - rightSafe - 6f * dp - padW
            val leftRect = RectF(leftPadX, padY, leftPadX + padW, padY + padH)
            val rightRect = RectF(rightPadX, padY, rightPadX + padW, padY + padH)
            val duckRect = if (leftHanded) rightRect else leftRect
            val jumpRect = if (leftHanded) leftRect else rightRect

            val padLayer = if (isLandscape) {
                @Suppress("DEPRECATION")
                c.saveLayerAlpha(0f, padY - 6f * dp, vw, vh, 185)
            } else {
                -1
            }
            val btnTextSz = (if (isLandscape) 10f else 11.5f) * dp
            drawPixelButtonSecondary(c, duckRect, Strings.duckBtn(lang), btnTextSz, dp)
            drawPixelButtonPrimary(c, jumpRect, Strings.jumpBtn(lang), btnTextSz + 0.5f * dp, dp)
            if (padLayer != -1) {
                c.restoreToCount(padLayer)
            }
            buttons.add(HitButton(UiAction.DUCK_BTN, duckRect))
            buttons.add(HitButton(UiAction.JUMP_BTN, jumpRect))
        }
    }

    private fun drawPauseOverlay(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        musicMuted: Boolean,
        sfxMuted: Boolean,
        hapticsEnabled: Boolean,
        swipeEnabled: Boolean,
        lang: AppLang,
        leftHanded: Boolean,
        showTouchButtons: Boolean,
    ) {
        paint.color = 0xB80B0D1A.toInt()
        c.drawRect(0f, 0f, vw, vh, paint)
        val availW = (vw - leftSafe - rightSafe - 16f).coerceAtLeast(180f)
        val availH = (vh - topSafe - bottomSafe - 12f).coerceAtLeast(180f)
        val dp = minOf(availW / 308f, availH / 332f)
        val cx = leftSafe + (vw - leftSafe - rightSafe) / 2f
        val panelW = 308f * dp
        val panelH = 332f * dp
        val topY = topSafe + (vh - topSafe - bottomSafe - panelH) / 2f
        val panelRect = RectF(cx - panelW / 2f, topY, cx + panelW / 2f, topY + panelH)
        activeModalPanelRect = panelRect
        drawPixelPanel(c, panelRect, dp)

        drawShadowDisplayText(c, Strings.paused(lang), cx, topY + 34f * dp, 17f * dp, 0xFFFFE05C.toInt(), dp, maxW = panelW - 32f * dp)

        val innerW = panelW - 32f * dp
        val leftX = cx - innerW / 2f
        val btnH = 38f * dp
        val resumeRect = RectF(leftX, topY + 52f * dp, leftX + innerW, topY + 52f * dp + btnH)
        val restartRect = RectF(leftX, topY + 98f * dp, leftX + innerW, topY + 98f * dp + btnH)
        val titleRect = RectF(leftX, topY + 144f * dp, leftX + innerW, topY + 144f * dp + btnH)

        drawPixelButtonPrimary(c, resumeRect, Strings.resume(lang), 11.5f * dp, dp, icon = PixelSprites.UiIcon.PLAY_DARK)
        drawPixelButtonSecondary(c, restartRect, Strings.restart(lang), 10.5f * dp, dp, icon = PixelSprites.UiIcon.RESTART)
        drawPixelButtonSecondary(c, titleRect, Strings.title(lang), 10.5f * dp, dp, icon = PixelSprites.UiIcon.HOME)
        buttons.add(HitButton(UiAction.RESUME, resumeRect))
        buttons.add(HitButton(UiAction.RESTART, restartRect))
        buttons.add(HitButton(UiAction.TITLE, titleRect))

        // Row 1 toggles: MUS, SFX, VIB, SWIPE
        val row1Y = topY + 194f * dp
        val toggleGap = 5f * dp
        val toggle4W = (innerW - toggleGap * 3f) / 4f
        val row1 = listOf(
            Triple(if (musicMuted) "MUS OFF" else "MUS ON", !musicMuted, UiAction.TOGGLE_MUSIC),
            Triple(if (sfxMuted) "SFX OFF" else "SFX ON", !sfxMuted, UiAction.TOGGLE_SFX),
            Triple(if (hapticsEnabled) "VIB ON" else "VIB OFF", hapticsEnabled, UiAction.TOGGLE_HAPTICS),
            Triple(if (swipeEnabled) "SWIPE" else "NO SWP", swipeEnabled, UiAction.TOGGLE_SWIPE),
        )
        for (i in row1.indices) {
            val rx = leftX + i * (toggle4W + toggleGap)
            val r = RectF(rx, row1Y, rx + toggle4W, row1Y + 32f * dp)
            drawModePill(c, r, row1[i].first, row1[i].second, dp)
            buttons.add(HitButton(row1[i].third, r))
        }

        // Row 2 toggles: BTNS ON/OFF (binary on/off), L-HAND/R-HAND & LANG (neutral cyan selector pills!)
        val row2Y = topY + 234f * dp
        val toggle3W = (innerW - toggleGap * 2f) / 3f
        val btnsRect = RectF(leftX, row2Y, leftX + toggle3W, row2Y + 32f * dp)
        drawModePill(c, btnsRect, if (showTouchButtons) "BTNS ON" else "BTNS OFF", showTouchButtons, dp)
        buttons.add(HitButton(UiAction.TOGGLE_TOUCH_BTNS, btnsRect))

        val handRect = RectF(leftX + (toggle3W + toggleGap), row2Y, leftX + (toggle3W + toggleGap) + toggle3W, row2Y + 32f * dp)
        drawModePill(c, handRect, if (leftHanded) "L-HAND" else "R-HAND", true, dp, accentColor = 0xFF78E8FF.toInt())
        buttons.add(HitButton(UiAction.TOGGLE_LEFT_HAND, handRect))

        val langRect = RectF(leftX + 2f * (toggle3W + toggleGap), row2Y, leftX + innerW, row2Y + 32f * dp)
        drawModePill(c, langRect, "LANG: ${lang.code}", true, dp, accentColor = 0xFF78E8FF.toInt())
        buttons.add(HitButton(UiAction.TOGGLE_LANG, langRect))

        // Row 3: Clipboard Save Code Export / Import
        val row3Y = topY + 276f * dp
        val halfW = (innerW - toggleGap) / 2f
        val exportRect = RectF(leftX, row3Y, leftX + halfW, row3Y + 34f * dp)
        val importRect = RectF(leftX + halfW + toggleGap, row3Y, leftX + innerW, row3Y + 34f * dp)
        drawPixelButtonSecondary(c, exportRect, Strings.exportSave(lang), 7.5f * dp, dp, textColor = 0xFF78E8FF.toInt())
        drawPixelButtonSecondary(c, importRect, Strings.importSave(lang), 7.5f * dp, dp, textColor = 0xFF78F0A8.toInt())
        buttons.add(HitButton(UiAction.EXPORT_SAVE, exportRect))
        buttons.add(HitButton(UiAction.IMPORT_SAVE, importRect))
    }

    private fun drawGameOverOverlay(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        engine: GameEngine,
        meta: MetaProgressionManager,
        lang: AppLang,
    ) {
        paint.color = 0xC80B0D1A.toInt()
        c.drawRect(0f, 0f, vw, vh, paint)
        val availW = (vw - leftSafe - rightSafe - 16f).coerceAtLeast(180f)
        val availH = (vh - topSafe - bottomSafe - 12f).coerceAtLeast(180f)
        val snap = engine.lastRun
        val hasTrophy = meta.newlyUnlockedTrophies.isNotEmpty()
        val hasNewBest = snap?.isNewBest == true
        val basePanelH = if (hasTrophy && hasNewBest) 368f else 352f
        val dp = minOf(availW / 330f, availH / basePanelH)
        val cx = leftSafe + (vw - leftSafe - rightSafe) / 2f
        val panelW = 330f * dp
        val panelH = basePanelH * dp
        val topY = topSafe + (vh - topSafe - bottomSafe - panelH) / 2f
        val innerW = panelW - 32f * dp

        val panelRect = RectF(cx - panelW / 2f, topY, cx + panelW / 2f, topY + panelH)
        drawPixelPanel(c, panelRect, dp)

        drawShadowDisplayText(c, Strings.runOver(lang), cx, topY + 40f * dp, 16f * dp, 0xFFFF6878.toInt(), dp, maxW = innerW)

        var badgeY = topY + 60f * dp
        if (hasNewBest) {
            displayPaint.textAlign = Paint.Align.CENTER
            displayPaint.textSize = 8.5f * dp
            val nbText = Strings.newBest(lang)
            val nbMeas = displayPaint.measureText(nbText)
            if (nbMeas > innerW && nbMeas > 0f) {
                displayPaint.textSize *= (innerW / nbMeas)
            }
            displayPaint.color = 0xFF78F0A8.toInt()
            c.drawText(nbText, cx, badgeY, displayPaint)
            badgeY += 16f * dp
        }
        if (hasTrophy) {
            val extra = meta.newlyUnlockedTrophies.size - 1
            val rawT = Strings.trophyUnlocked(lang, meta.newlyUnlockedTrophies.first().title)
            val tText = if (extra > 0) "$rawT (+$extra)" else rawT
            uiPaint.textAlign = Paint.Align.LEFT
            uiPaint.textSize = 9.5f * dp
            uiPaint.color = 0xFFFFE05C.toInt()
            val iconS = 1.15f * dp
            val iconW = 10f * iconS
            val gapW = 5f * dp
            var tw = uiPaint.measureText(tText)
            val maxTextW = (innerW - iconW - gapW).coerceAtLeast(40f)
            if (tw > maxTextW && tw > 0f) {
                uiPaint.textSize *= (maxTextW / tw)
                tw = uiPaint.measureText(tText)
            }
            val startX = cx - (iconW + gapW + tw) / 2f
            PixelSprites.drawUiIcon(c, PixelSprites.UiIcon.TROPHY, startX, badgeY - 10f * dp, iconS)
            c.drawText(tText, startX + iconW + gapW, badgeY, uiPaint)
            badgeY += 14f * dp
        }

        // 3-stat readout row (auto-fitted & comma-formatted so high scores never overlap!)
        val statY = maxOf(topY + 86f * dp, badgeY + 12f * dp)
        paint.color = 0xFF303A68.toInt()
        c.drawRect(panelRect.left + 16f * dp, statY - 12f * dp, panelRect.right - 16f * dp, statY - 10f * dp, paint)
        c.drawRect(panelRect.left + 16f * dp, statY + 42f * dp, panelRect.right - 16f * dp, statY + 44f * dp, paint)

        val colW = innerW / 3f
        val scoreNum = snap?.score ?: engine.score.toInt()
        val bestNum = snap?.bestScore ?: engine.bestScore
        val distNum = snap?.distance ?: 0
        val cols = listOf(
            Triple(Strings.score(lang), String.format(Locale.US, "%,d", scoreNum), 0xFFFFFFFF.toInt()),
            Triple(Strings.best(lang), String.format(Locale.US, "%,d", bestNum), 0xFFFFE05C.toInt()),
            Triple(Strings.dist(lang), "${String.format(Locale.US, "%,d", distNum)}M", 0xFF78E8FF.toInt()),
        )
        for (i in cols.indices) {
            val colCx = panelRect.left + 16f * dp + colW * (i + 0.5f)
            uiPaint.textAlign = Paint.Align.CENTER
            uiPaint.textSize = 9.5f * dp
            uiPaint.color = 0xFFA2B0D8.toInt()
            c.drawText(cols[i].first, colCx, statY + 6f * dp, uiPaint)
            displayPaint.textAlign = Paint.Align.CENTER
            displayPaint.textSize = 13f * dp
            val valMaxW = (colW - 6f * dp).coerceAtLeast(24f)
            val valMeas = displayPaint.measureText(cols[i].second)
            if (valMeas > valMaxW && valMeas > 0f) {
                displayPaint.textSize *= (valMaxW / valMeas)
            }
            displayPaint.color = cols[i].third
            c.drawText(cols[i].second, colCx, statY + 30f * dp, displayPaint)
        }

        drawFittedUiText(
            c,
            Strings.runStatsSummary(lang, snap?.coins ?: 0, snap?.stomps ?: 0, snap?.bossesDefeated ?: 0),
            cx,
            statY + 65f * dp,
            10.8f * dp,
            innerW,
            0xFFE4EAF8.toInt(),
        )

        val cardBtnRect = RectF(cx - innerW / 2f, statY + 80f * dp, cx + innerW / 2f, statY + 124f * dp)
        drawPixelButtonSecondary(c, cardBtnRect, Strings.viewCard(lang), 9f * dp, dp, textColor = 0xFFFFE05C.toInt())
        buttons.add(HitButton(UiAction.VIEW_RUN_CARD, cardBtnRect))

        val retryRect = RectF(cx - innerW / 2f, statY + 136f * dp, cx + innerW / 2f, statY + 184f * dp)
        val titleRect = RectF(cx - innerW / 2f, statY + 196f * dp, cx + innerW / 2f, statY + 236f * dp)
        drawPixelButtonPrimary(c, retryRect, Strings.tryAgain(lang), 12.5f * dp, dp, icon = PixelSprites.UiIcon.PLAY_DARK)
        drawPixelButtonSecondary(c, titleRect, Strings.title(lang), 11f * dp, dp, icon = PixelSprites.UiIcon.HOME)
        buttons.add(HitButton(UiAction.RESTART, retryRect))
        buttons.add(HitButton(UiAction.TITLE, titleRect))
    }

    private fun drawRunCardModal(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        preview: Bitmap?,
        lang: AppLang,
    ) {
        paint.color = 0xDC0B0D1A.toInt()
        c.drawRect(0f, 0f, vw, vh, paint)
        val availW = (vw - leftSafe - rightSafe - 16f).coerceAtLeast(180f)
        val availH = (vh - topSafe - bottomSafe - 12f).coerceAtLeast(180f)
        val cx = leftSafe + (vw - leftSafe - rightSafe) / 2f
        val isLandscape = vw > vh
        val aspect = 640f / 900f

        if (isLandscape) {
            // 2-column side-by-side Landscape layout: Card preview on left | Large action buttons on right!
            val dp = minOf(availW / 480f, availH / 316f)
            val panelW = 480f * dp
            val panelH = 316f * dp
            val topY = topSafe + (vh - topSafe - bottomSafe - panelH) / 2f
            val panelRect = RectF(cx - panelW / 2f, topY, cx + panelW / 2f, topY + panelH)
            activeModalPanelRect = panelRect
            drawPixelPanel(c, panelRect, dp)

            val closeRect = RectF(panelRect.right - 44f * dp, topY + 12f * dp, panelRect.right - 14f * dp, topY + 40f * dp)
            drawPixelButtonSecondary(c, closeRect, "X", 10f * dp, dp)
            buttons.add(HitButton(UiAction.CLOSE_RUN_CARD, expandHitRect(closeRect, 40f * dp)))

            val imgAvailH = panelH - 28f * dp
            val imgAvailW = panelW * 0.48f - 20f * dp
            val drawH = minOf(imgAvailH, imgAvailW / aspect)
            val drawW = drawH * aspect
            val imgLeft = panelRect.left + 16f * dp + (imgAvailW - drawW) / 2f
            val imgTop = topY + (panelH - drawH) / 2f
            val imgRect = RectF(imgLeft, imgTop, imgLeft + drawW, imgTop + drawH)
            if (preview != null && !preview.isRecycled) {
                c.drawBitmap(preview, null, imgRect, bmpPaint)
                strokePaint.color = 0xFF121324.toInt()
                strokePaint.strokeWidth = 2f * dp
                c.drawRect(imgRect, strokePaint)
            }

            val rightX = panelRect.left + panelW * 0.50f
            val rightW = panelRect.right - 16f * dp - rightX
            drawShadowDisplayText(
                c,
                "RUN CARD",
                rightX,
                topY + 34f * dp,
                12.5f * dp,
                0xFFFFE05C.toInt(),
                dp,
                Paint.Align.LEFT,
                maxW = rightW - 42f * dp,
            )

            val btnTop = topY + 70f * dp
            val shareRect = RectF(rightX, btnTop, rightX + rightW, btnTop + 50f * dp)
            val saveRect = RectF(rightX, btnTop + 64f * dp, rightX + rightW, btnTop + 114f * dp)
            val backRect = RectF(rightX, btnTop + 132f * dp, rightX + rightW, btnTop + 178f * dp)
            drawPixelButtonPrimary(c, shareRect, Strings.sharePng(lang), 10.5f * dp, dp)
            drawPixelButtonSecondary(c, saveRect, Strings.savePng(lang), 10.5f * dp, dp, textColor = 0xFFFFE05C.toInt())
            drawPixelButtonSecondary(c, backRect, Strings.backToSummary(lang), 8.5f * dp, dp, textColor = 0xFFD0DCFA.toInt())
            buttons.add(HitButton(UiAction.SHARE_CARD, shareRect))
            buttons.add(HitButton(UiAction.SAVE_CARD, saveRect))
            buttons.add(HitButton(UiAction.CLOSE_RUN_CARD, backRect))
        } else {
            val dp = minOf(availW / 330f, availH / 512f)
            val panelW = 330f * dp
            val panelH = 512f * dp
            val topY = topSafe + (vh - topSafe - bottomSafe - panelH) / 2f

            val panelRect = RectF(cx - panelW / 2f, topY, cx + panelW / 2f, topY + panelH)
            activeModalPanelRect = panelRect
            drawPixelPanel(c, panelRect, dp)

            val closeRect = RectF(panelRect.right - 44f * dp, topY + 12f * dp, panelRect.right - 14f * dp, topY + 40f * dp)
            drawPixelButtonSecondary(c, closeRect, "X", 10f * dp, dp)
            buttons.add(HitButton(UiAction.CLOSE_RUN_CARD, expandHitRect(closeRect, 40f * dp)))

            // Preview bitmap inside modal (preserving 640:900 aspect ratio)
            val imgAvailH = panelH - 150f * dp
            val imgAvailW = panelW - 28f * dp
            val drawH = minOf(imgAvailH, imgAvailW / aspect)
            val drawW = drawH * aspect
            val imgRect = RectF(cx - drawW / 2f, topY + 46f * dp, cx + drawW / 2f, topY + 46f * dp + drawH)
            if (preview != null && !preview.isRecycled) {
                c.drawBitmap(preview, null, imgRect, bmpPaint)
                strokePaint.color = 0xFF121324.toInt()
                strokePaint.strokeWidth = 2f * dp
                c.drawRect(imgRect, strokePaint)
            }

            // SHARE PNG + SAVE PNG row
            val btnRowY = imgRect.bottom + 12f * dp
            val innerW = panelW - 28f * dp
            val halfW = (innerW - 10f * dp) / 2f
            val shareRect = RectF(cx - innerW / 2f, btnRowY, cx - innerW / 2f + halfW, btnRowY + 42f * dp)
            val saveRect = RectF(cx + 5f * dp, btnRowY, cx + innerW / 2f, btnRowY + 42f * dp)
            drawPixelButtonPrimary(c, shareRect, Strings.sharePng(lang), 9.5f * dp, dp)
            drawPixelButtonSecondary(c, saveRect, Strings.savePng(lang), 9.5f * dp, dp, textColor = 0xFFFFE05C.toInt())
            buttons.add(HitButton(UiAction.SHARE_CARD, shareRect))
            buttons.add(HitButton(UiAction.SAVE_CARD, saveRect))

            // Back button rendered with Press Start 2P (where '←' is natively supported!)
            val backRect = RectF(cx - innerW / 2f, btnRowY + 50f * dp, cx + innerW / 2f, btnRowY + 84f * dp)
            drawPixelButtonSecondary(c, backRect, Strings.backToSummary(lang), 8f * dp, dp, textColor = 0xFFD0DCFA.toInt())
            buttons.add(HitButton(UiAction.CLOSE_RUN_CARD, backRect))
        }
    }

    private fun drawPixelPanel(c: Canvas, rect: RectF, dp: Float) {
        val b = 3f * dp
        paint.color = 0xFF0A0C18.toInt()
        c.drawRect(rect.left, rect.top + 6f * dp, rect.right, rect.bottom + 6f * dp, paint)
        paint.color = 0xFFF4EFE0.toInt()
        c.drawRect(rect, paint)
        paint.color = 0xFF2B3361.toInt()
        c.drawRect(rect.left + b, rect.top + b, rect.right - b, rect.bottom - b, paint)
        paint.color = 0xFF0D1022.toInt()
        c.drawRect(rect.left + b * 2f, rect.top + b * 2f, rect.right - b, rect.bottom - b, paint)
        paint.color = 0xFF181C36.toInt()
        c.drawRect(rect.left + b * 2f, rect.top + b * 2f, rect.right - b * 2f, rect.bottom - b * 2f, paint)
    }

    private fun drawPixelButtonPrimary(
        c: Canvas,
        rect: RectF,
        label: String,
        textSize: Float,
        dp: Float,
        icon: PixelSprites.UiIcon? = null,
        dimmed: Boolean = false,
    ) {
        val b = 2.5f * dp
        paint.color = 0xFF0D0F1D.toInt()
        c.drawRect(rect.left, rect.top + 4f * dp, rect.right, rect.bottom + 4f * dp, paint)
        if (dimmed) {
            paint.color = 0xFF5A6584.toInt()
            c.drawRect(rect, paint)
            paint.color = 0xFF39425E.toInt()
            c.drawRect(rect.left + b, rect.top + b, rect.right - b, rect.bottom - b, paint)
            paint.color = 0xFF1A2034.toInt()
            c.drawRect(rect.left + b * 2f, rect.top + b * 2f, rect.right - b, rect.bottom - b, paint)
            paint.color = 0xFF262D46.toInt()
            c.drawRect(rect.left + b * 2f, rect.top + b * 2f, rect.right - b * 2f, rect.bottom - b * 2f, paint)
            drawButtonLabelAndIcon(c, rect, label, textSize, dp, 0xFF8C98BC.toInt(), icon)
            return
        }
        paint.color = 0xFFFFF5D6.toInt()
        c.drawRect(rect, paint)
        paint.color = 0xFFFFD872.toInt()
        c.drawRect(rect.left + b, rect.top + b, rect.right - b, rect.bottom - b, paint)
        paint.color = 0xFFB86C14.toInt()
        c.drawRect(rect.left + b * 2f, rect.top + b * 2f, rect.right - b, rect.bottom - b, paint)
        paint.color = 0xFFF0A828.toInt()
        c.drawRect(rect.left + b * 2f, rect.top + b * 2f, rect.right - b * 2f, rect.bottom - b * 2f, paint)

        drawButtonLabelAndIcon(c, rect, label, textSize, dp, 0xFF141220.toInt(), icon)
    }

    private fun drawPixelButtonSecondary(
        c: Canvas,
        rect: RectF,
        label: String,
        textSize: Float,
        dp: Float,
        textColor: Int = 0xFFF8F6EE.toInt(),
        icon: PixelSprites.UiIcon? = null,
    ) {
        val b = 2.5f * dp
        paint.color = 0xFF0D0F1D.toInt()
        c.drawRect(rect.left, rect.top + 4f * dp, rect.right, rect.bottom + 4f * dp, paint)
        paint.color = 0xFF96A4D4.toInt()
        c.drawRect(rect, paint)
        paint.color = 0xFF3C4780.toInt()
        c.drawRect(rect.left + b, rect.top + b, rect.right - b, rect.bottom - b, paint)
        paint.color = 0xFF151933.toInt()
        c.drawRect(rect.left + b * 2f, rect.top + b * 2f, rect.right - b, rect.bottom - b, paint)
        paint.color = 0xFF252C52.toInt()
        c.drawRect(rect.left + b * 2f, rect.top + b * 2f, rect.right - b * 2f, rect.bottom - b * 2f, paint)

        drawButtonLabelAndIcon(c, rect, label, textSize, dp, textColor, icon)
    }

    private fun drawButtonLabelAndIcon(
        c: Canvas,
        rect: RectF,
        label: String,
        textSize: Float,
        dp: Float,
        textColor: Int,
        icon: PixelSprites.UiIcon?,
    ) {
        if (label.isEmpty()) {
            if (icon != null) {
                val iconScale = (minOf(rect.width(), rect.height()) * 0.46f) / maxOf(icon.cols, icon.rows)
                val ix = rect.centerX() - (icon.cols * iconScale) / 2f
                val iy = rect.centerY() - (icon.rows * iconScale) / 2f
                PixelSprites.drawUiIcon(c, icon, ix, iy, iconScale)
            }
            return
        }
        if (icon != null) {
            val iconScale = (textSize * 1.18f) / icon.rows
            val iconW = icon.cols * iconScale
            val iconGap = 4.5f * dp
            displayPaint.textSize = textSize
            val maxContentW = (rect.width() - 10f * dp).coerceAtLeast(16f)
            var textW = displayPaint.measureText(label)
            if (iconW + iconGap + textW > maxContentW && textW > 0f) {
                val availTextW = (maxContentW - iconW - iconGap).coerceAtLeast(10f)
                displayPaint.textSize *= (availTextW / textW).coerceAtMost(1f)
                textW = displayPaint.measureText(label)
            }
            val totalW = iconW + iconGap + textW
            val startX = rect.centerX() - totalW / 2f
            val iy = rect.centerY() - (icon.rows * iconScale) / 2f
            PixelSprites.drawUiIcon(c, icon, startX, iy, iconScale)
            displayPaint.textAlign = Paint.Align.LEFT
            displayPaint.color = textColor
            val baseline = rect.centerY() - (displayPaint.descent() + displayPaint.ascent()) / 2f
            c.drawText(label, startX + iconW + iconGap, baseline, displayPaint)
        } else {
            displayPaint.textAlign = Paint.Align.CENTER
            displayPaint.textSize = textSize
            val maxTextW = (rect.width() - 10f * dp).coerceAtLeast(12f)
            val measured = displayPaint.measureText(label)
            if (measured > maxTextW && measured > 0f) {
                displayPaint.textSize *= (maxTextW / measured)
            }
            displayPaint.color = textColor
            val baseline = rect.centerY() - (displayPaint.descent() + displayPaint.ascent()) / 2f
            c.drawText(label, rect.centerX(), baseline, displayPaint)
        }
    }

    private fun drawShadowDisplayText(
        c: Canvas,
        text: String,
        x: Float,
        y: Float,
        size: Float,
        color: Int,
        dp: Float,
        align: Paint.Align = Paint.Align.CENTER,
        maxW: Float = 0f,
    ) {
        displayPaint.textAlign = align
        displayPaint.textSize = size
        if (maxW > 0f) {
            val meas = displayPaint.measureText(text)
            if (meas > maxW && meas > 0f) {
                displayPaint.textSize *= (maxW / meas)
            }
        }
        displayPaint.color = 0xFF0F1120.toInt()
        c.drawText(text, x + 2.5f * dp, y + 2.5f * dp, displayPaint)
        displayPaint.color = color
        c.drawText(text, x, y, displayPaint)
    }

    private fun drawFittedUiText(
        c: Canvas,
        text: String,
        cx: Float,
        y: Float,
        baseSize: Float,
        maxW: Float,
        color: Int,
    ) {
        uiPaint.textAlign = Paint.Align.CENTER
        uiPaint.textSize = baseSize
        val safeW = maxW.coerceAtLeast(24f)
        val measured = uiPaint.measureText(text)
        if (measured > safeW && measured > 0f) {
            uiPaint.textSize *= (safeW / measured)
        }
        uiPaint.color = color
        c.drawText(text, cx, y, uiPaint)
    }

    private fun drawToast(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        msg: String,
    ) {
        val dp = (minOf(vw, vh) / 360f).coerceIn(0.75f, 1.8f)
        val safeW = (vw - leftSafe - rightSafe).coerceAtLeast(180f)
        val cx = leftSafe + safeW / 2f
        val w = minOf(safeW - 24f * dp, 324f * dp)
        val h = 30f * dp
        val y = (vh - bottomSafe - 24f * dp).coerceAtLeast(topSafe + 36f * dp)
        val rect = RectF(cx - w / 2f, y - h / 2f, cx + w / 2f, y + h / 2f)
        paint.color = 0xEE142A26.toInt()
        c.drawRect(rect, paint)
        strokePaint.color = 0xFF78F0A8.toInt()
        strokePaint.strokeWidth = 2f * dp
        c.drawRect(rect, strokePaint)
        uiPaint.textAlign = Paint.Align.CENTER
        uiPaint.textSize = 10f * dp
        val maxTextW = (w - 14f * dp).coerceAtLeast(24f)
        val measured = uiPaint.measureText(msg)
        if (measured > maxTextW && measured > 0f) {
            uiPaint.textSize *= (maxTextW / measured)
        }
        uiPaint.color = 0xFF78F0A8.toInt()
        val baseline = rect.centerY() - (uiPaint.descent() + uiPaint.ascent()) / 2f
        c.drawText(msg, rect.centerX(), baseline, uiPaint)
    }

    private fun ensureBrickShader(dirtMain: Int, dirtDark: Int, dirtAccent: Int): BitmapShader {
        val existing = brickShader
        if (existing != null && cachedBrickMain == dirtMain && cachedBrickDark == dirtDark && cachedBrickAccent == dirtAccent) {
            return existing
        }
        val bmp = Bitmap.createBitmap(16, 26, Bitmap.Config.ARGB_8888)
        bmp.eraseColor(dirtMain)
        for (rowIdx in 0 until 2) {
            val baseY = rowIdx * 13
            val stagger = if (rowIdx == 0) 8 else 0
            // Horizontal mortar line (15px wide)
            for (x in 0 until 15) bmp.setPixel(x, baseY, dirtDark)
            // Vertical mortar line (13px tall)
            for (y in baseY until baseY + 13) bmp.setPixel(stagger, y, dirtDark)
            // 4x2 stone highlight
            val ax = (stagger + 2) % 16
            for (dx in 0 until 4) {
                val px = (ax + dx) % 16
                bmp.setPixel(px, baseY + 2, dirtAccent)
                bmp.setPixel(px, baseY + 3, dirtAccent)
            }
        }
        val shader = BitmapShader(bmp, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT)
        cachedBrickMain = dirtMain
        cachedBrickDark = dirtDark
        cachedBrickAccent = dirtAccent
        brickShader = shader
        brickPaint.shader = shader
        return shader
    }

    private fun ensureDitherShader(slot: Int, color: Int): BitmapShader {
        if (slot == 1 && ditherShader1 != null && cachedDither1 == color) return ditherShader1!!
        if (slot == 2 && ditherShader2 != null && cachedDither2 == color) return ditherShader2!!
        val bmp = Bitmap.createBitmap(4, 2, Bitmap.Config.ARGB_8888)
        bmp.setPixel(0, 0, color)
        bmp.setPixel(1, 0, color)
        bmp.setPixel(0, 1, color)
        bmp.setPixel(1, 1, color)
        val shader = BitmapShader(bmp, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT)
        if (slot == 1) {
            cachedDither1 = color
            ditherShader1 = shader
            ditherPaint1.shader = shader
        } else {
            cachedDither2 = color
            ditherShader2 = shader
            ditherPaint2.shader = shader
        }
        return shader
    }

    private fun blendColor(c1: Int, c2: Int, factor: Float): Int {
        val f = factor.coerceIn(0f, 1f)
        val a = (Color.alpha(c1) + (Color.alpha(c2) - Color.alpha(c1)) * f).toInt()
        val r = (Color.red(c1) + (Color.red(c2) - Color.red(c1)) * f).toInt()
        val g = (Color.green(c1) + (Color.green(c2) - Color.green(c1)) * f).toInt()
        val b = (Color.blue(c1) + (Color.blue(c2) - Color.blue(c1)) * f).toInt()
        return Color.argb(a, r, g, b)
    }
}
