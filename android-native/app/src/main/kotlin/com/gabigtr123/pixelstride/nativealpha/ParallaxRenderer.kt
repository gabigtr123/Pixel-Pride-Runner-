package com.gabigtr123.pixelstride.nativealpha

import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import java.nio.ByteBuffer
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sin

internal class MutableBiomePalette {
    var skyTop: Int = 0
    var skyMid: Int = 0
    var skyHorizon: Int = 0
    var celestialType: CelestialType = CelestialType.SUN
    var celestialColor: Int = 0
    var starAlpha: Float = 0f
    var cloudMain: Int = 0
    var cloudShadow: Int = 0
    var farMountain: Int = 0
    var nearHill: Int = 0
    var ruinColor: Int = 0
    var ruinHighlight: Int = 0
    var grassTop: Int = 0
    var grassTrim: Int = 0
    var dirtMain: Int = 0
    var dirtDark: Int = 0
    var dirtAccent: Int = 0
    var weather: String? = null

    fun copyFrom(src: BiomePalette) {
        skyTop = src.skyTop
        skyMid = src.skyMid
        skyHorizon = src.skyHorizon
        celestialType = src.celestialType
        celestialColor = src.celestialColor
        starAlpha = src.starAlpha
        cloudMain = src.cloudMain
        cloudShadow = src.cloudShadow
        farMountain = src.farMountain
        nearHill = src.nearHill
        ruinColor = src.ruinColor
        ruinHighlight = src.ruinHighlight
        grassTop = src.grassTop
        grassTrim = src.grassTrim
        dirtMain = src.dirtMain
        dirtDark = src.dirtDark
        dirtAccent = src.dirtAccent
        weather = src.weather
    }

    fun copyFrom(src: MutableBiomePalette) {
        skyTop = src.skyTop
        skyMid = src.skyMid
        skyHorizon = src.skyHorizon
        celestialType = src.celestialType
        celestialColor = src.celestialColor
        starAlpha = src.starAlpha
        cloudMain = src.cloudMain
        cloudShadow = src.cloudShadow
        farMountain = src.farMountain
        nearHill = src.nearHill
        ruinColor = src.ruinColor
        ruinHighlight = src.ruinHighlight
        grassTop = src.grassTop
        grassTrim = src.grassTrim
        dirtMain = src.dirtMain
        dirtDark = src.dirtDark
        dirtAccent = src.dirtAccent
        weather = src.weather
    }
}

/**
 * Renders biome & day-night palette blending, ultra-smooth staggered 4-plane cross-fading HD-2D
 * WebP backdrops, procedural LEGO-like Plastic Brick Mode diorama, and 8-bit fallback scenery.
 */
internal class ParallaxRenderer(
    private val paint: Paint,
    private val artAssets: ArtAssetStore? = null,
) {
    // Static 4x2 ALPHA_8 dither mask tinted via paint.color (zero per-frame Bitmap/Shader allocations!)
    private val ditherMaskBitmap: Bitmap by lazy {
        Bitmap.createBitmap(4, 2, Bitmap.Config.ALPHA_8).apply {
            val mask = byteArrayOf(
                0xFF.toByte(), 0xFF.toByte(), 0x00, 0x00,
                0xFF.toByte(), 0xFF.toByte(), 0x00, 0x00,
            )
            copyPixelsFromBuffer(ByteBuffer.wrap(mask))
        }
    }
    private val ditherShader1: BitmapShader by lazy {
        BitmapShader(ditherMaskBitmap, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT)
    }
    private val ditherShader2: BitmapShader by lazy {
        BitmapShader(ditherMaskBitmap, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT)
    }
    private val ditherPaint1 = Paint().apply {
        isAntiAlias = false
        isFilterBitmap = false
    }
    private val ditherPaint2 = Paint().apply {
        isAntiAlias = false
        isFilterBitmap = false
    }
    private val ditherMatrix = Matrix()

    // Pre-allocated v8.2.1 Sharp-Bilinear 3x 16-bit parallax paints & cached shaders (120Hz zero-churn)
    private class SmoothLayerEntry(
        val upscaled: Bitmap,
        val shader: BitmapShader,
        val natW: Int,
        val natH: Int,
    )

    private val smoothLayerCache = LinkedHashMap<Bitmap, SmoothLayerEntry>(12, 0.75f, true)
    private val smoothLayerPaint = Paint().apply {
        isAntiAlias = true
        isFilterBitmap = true
    }
    private val smoothLayerMatrix = Matrix()
    private val skyGradPaint = Paint().apply { isAntiAlias = false }
    private val horizGlowPaint = Paint().apply { isAntiAlias = false }
    private val mistPaint = Paint().apply { isAntiAlias = false }
    private val nightWashPaint = Paint().apply { isAntiAlias = false }
    private val scrimPaint = Paint().apply { isAntiAlias = false }
    private val celestialPaint = Paint().apply { isAntiAlias = true }
    private val ringPaint = Paint().apply {
        isAntiAlias = true
        style = Paint.Style.STROKE
        strokeWidth = 2.2f
    }
    private val ringRect = RectF()

    private var lastSkyTopColor = 0
    private var lastSkyMidColor = 0
    private var lastSkyHorColor = 0
    private var lastSkyTopY = Float.NaN
    private var lastSkyGroundY = Float.NaN
    private var lastMistColor = 0
    private var lastMistGroundY = Float.NaN
    private var lastHorizColor = 0
    private var lastHorizGroundY = Float.NaN
    private var lastNightWashAlpha = -1
    private var lastNightWashTopY = Float.NaN
    private var lastNightWashGroundY = Float.NaN
    private var lastScrimGroundY = Float.NaN
    private var lastScrimBottomColor = 0

    // Ultra-smooth staggered 4-plane biome transition state (zero per-frame heap allocations!)
    private var activeBackdropKey: String? = null
    private var prevBackdropKey: String? = null
    private var paletteTransitionActive: Boolean = false
    private var activeZoneSnapshot: Int = -1
    private var transitionStartElapsed: Float = 0f
    private var transitionDuration: Float = 3.2f
    private var lastObservedElapsed: Float = 0f
    private var hasLastRenderedBiome: Boolean = false
    private val fromBiome = MutableBiomePalette()
    private val targetBiomeScratch = MutableBiomePalette()
    private val lastRenderedBiome = MutableBiomePalette()
    private val scratchBiome = MutableBiomePalette()

    companion object {
        private const val PARALLAX_UPSCALE = 3
        private const val MAX_CACHED_SHADERS = 14
        private const val CROSSFADE_SECONDS = 3.2f
        private const val TITLE_CROSSFADE_SECONDS = 0.65f

        private fun smootherstep(t: Float): Float {
            val x = t.coerceIn(0f, 1f)
            return x * x * x * (x * (x * 6f - 15f) + 10f)
        }

        // Hoisted constant parallax geometry (zero per-frame array allocations at 120Hz)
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
        private val TREE_BULB_COLORS = intArrayOf(
            0xFFFF3848.toInt(),
            0xFFFFE858.toInt(),
            0xFF58E8FF.toInt(),
            0xFFFF68D8.toInt(),
        )
    }

    fun resolveBiome(engine: GameEngine): MutableBiomePalette {
        val biome = scratchBiome
        populateBlendedBiome(engine, biome)
        if (!engine.christmasTheme && !engine.neonTheme) {
            applyDayNightCycleInPlace(biome, engine.nightFactor())
        }
        return biome
    }

    /**
     * Android 18 Memory Budget & soft-limit compliance:
     * Releases 3x upscaled Sharp-Bilinear parallax bitmaps & underlying decoded WebP assets
     * when the UI is hidden (`onStop`) or under low-memory pressure (`onTrimMemory`).
     */
    fun releaseTransientCaches() {
        smoothLayerPaint.shader = null
        // On API 35+ hardware canvases (lockHardwareCanvas), RenderThread may still rasterize
        // the prior DisplayList asynchronously; dropping references lets ART reclaim bitmaps safely.
        smoothLayerCache.clear()
        artAssets?.clearCache()
    }

    private fun getSmoothLayerEntry(bmp: Bitmap): SmoothLayerEntry? {
        smoothLayerCache[bmp]?.let { existing ->
            if (!existing.upscaled.isRecycled) return existing
            smoothLayerCache.remove(bmp)
        }
        val natW = bmp.width
        val natH = bmp.height
        if (natW <= 0 || natH <= 0) return null
        val upscaled = try {
            // Upscale ONCE with nearest-neighbor (filter=false) so every 16-bit texel is a crisp 3x3 block,
            // then hardware bilinear BitmapShader(REPEAT, CLAMP) delivers razor-sharp sub-pixel silk!
            Bitmap.createScaledBitmap(bmp, natW * PARALLAX_UPSCALE, natH * PARALLAX_UPSCALE, false)
        } catch (_: Throwable) {
            return null
        }
        val shader = BitmapShader(upscaled, Shader.TileMode.REPEAT, Shader.TileMode.CLAMP)
        val entry = SmoothLayerEntry(upscaled, shader, natW, natH)
        smoothLayerCache[bmp] = entry
        if (smoothLayerCache.size > MAX_CACHED_SHADERS) {
            val eldest = smoothLayerCache.entries.iterator().next()
            if (eldest.key !== bmp) {
                smoothLayerCache.remove(eldest.key)
            }
        }
        return entry
    }

    private fun drawSmoothPixelLayer(
        c: Canvas,
        bmp: Bitmap?,
        scrollPx: Float,
        left: Float,
        right: Float,
        bottomY: Float,
        alpha: Float,
        scale: Float = 1f,
    ) {
        if (bmp == null || bmp.isRecycled || alpha <= 0.005f || bmp.width <= 0 || bmp.height <= 0) return
        val entry = getSmoothLayerEntry(bmp) ?: return
        val drawW = entry.natW * scale
        val drawH = entry.natH * scale
        val drawY = bottomY - drawH
        val wrapped = ((scrollPx % drawW) + drawW) % drawW
        val patScale = scale / PARALLAX_UPSCALE.toFloat()

        smoothLayerMatrix.setScale(patScale, patScale)
        smoothLayerMatrix.postTranslate(-wrapped, drawY)
        entry.shader.setLocalMatrix(smoothLayerMatrix)
        smoothLayerPaint.shader = entry.shader
        smoothLayerPaint.alpha = (alpha * 255f).roundToInt().coerceIn(0, 255)
        c.drawRect(left, drawY, right, drawY + drawH, smoothLayerPaint)
        smoothLayerPaint.alpha = 255
    }

    private fun drawCelestialBodyV8(
        c: Canvas,
        biome: MutableBiomePalette,
        backdropKey: String,
        isPortrait: Boolean,
        worldLeft: Float,
        worldRight: Float,
        top: Float,
        groundY: Float,
        effectiveNight: Float,
    ) {
        if (backdropKey == "atlantis") return
        val spanW = (worldRight - worldLeft).coerceAtLeast(120f)
        val cx = worldLeft + spanW * (if (isPortrait) 0.78f else 0.72f)
        val cy = when (backdropKey) {
            "canyon", "volcanic" -> max(top + 66f, groundY - 126f)
            "neon" -> max(top + 64f, groundY - 134f)
            else -> max(top + 62f, groundY - 146f)
        }

        when {
            backdropKey == "neon" -> {
                val r = 24f
                celestialPaint.color = Color.argb(36, 136, 42, 255)
                c.drawCircle(cx, cy, r * 2.1f, celestialPaint)
                celestialPaint.color = Color.argb(64, 255, 72, 168)
                c.drawCircle(cx, cy, r * 1.4f, celestialPaint)

                celestialPaint.color = 0xFFFF6878.toInt()
                c.drawCircle(cx, cy, r, celestialPaint)
                celestialPaint.color = 0xFFFFE67A.toInt()
                c.save()
                c.clipRect(cx - r, cy - r, cx + r, cy + 2f)
                c.drawCircle(cx, cy, r, celestialPaint)
                c.restore()

                paint.color = 0xFF14082E.toInt()
                for (s in 0 until 5) {
                    val sy = (cy + 2f + s * 4.5f).roundToInt().toFloat()
                    val sh = 1f + (s * 0.5f).toInt()
                    c.drawRect(cx - r, sy, cx + r, sy + sh, paint)
                }
            }
            backdropKey == "astral" -> {
                val r = 16f
                celestialPaint.color = Color.argb(42, 216, 152, 255)
                c.drawCircle(cx, cy, 34f, celestialPaint)
                celestialPaint.color = 0xFFB468F0.toInt()
                c.drawCircle(cx, cy, r, celestialPaint)
                celestialPaint.color = 0xFFFFE4B8.toInt()
                c.drawCircle(cx - 4f, cy - 4f, r * 0.56f, celestialPaint)

                c.save()
                c.translate(cx, cy)
                c.rotate(-15f)
                ringPaint.color = Color.argb(200, 255, 226, 156)
                ringRect.set(-r * 1.9f, -r * 0.4f, r * 1.9f, r * 0.4f)
                c.drawOval(ringRect, ringPaint)
                c.restore()
            }
            effectiveNight > 0.52f || backdropKey == "starlight" || backdropKey == "winter" -> {
                val r = 13f
                celestialPaint.color = Color.argb(30, 220, 238, 255)
                c.drawCircle(cx, cy, r * 2.4f, celestialPaint)
                celestialPaint.color = Color.argb(52, 220, 238, 255)
                c.drawCircle(cx, cy, r * 1.55f, celestialPaint)
                celestialPaint.color = 0xFFF2F7FF.toInt()
                c.drawCircle(cx, cy, r, celestialPaint)
                celestialPaint.color = Color.argb(102, 148, 172, 212)
                c.drawCircle(cx - 3.5f, cy - 2.5f, 2.8f, celestialPaint)
                c.drawCircle(cx + 3.5f, cy + 3.5f, 2.2f, celestialPaint)
            }
            else -> {
                val r = if (backdropKey == "canyon" || backdropKey == "volcanic") 18f else 13f
                val haloRgb = when (backdropKey) {
                    "volcanic" -> Color.argb(40, 255, 128, 56)
                    "canyon" -> Color.argb(42, 255, 206, 108)
                    else -> Color.argb(42, 255, 246, 192)
                }
                celestialPaint.color = haloRgb
                c.drawCircle(cx, cy, r * 2.7f, celestialPaint)
                celestialPaint.color = Color.argb(74, Color.red(haloRgb), Color.green(haloRgb), Color.blue(haloRgb))
                c.drawCircle(cx, cy, r * 1.65f, celestialPaint)
                celestialPaint.color = biome.celestialColor
                c.drawCircle(cx, cy, r, celestialPaint)
                celestialPaint.color = Color.argb(184, 255, 255, 248)
                c.drawCircle(cx - r * 0.18f, cy - r * 0.18f, r * 0.54f, celestialPaint)
            }
        }
    }

    private fun drawDistantBirdFlock(
        c: Canvas,
        engine: GameEngine,
        left: Float,
        top: Float,
        width: Float,
        groundY: Float,
        backdropKey: String,
    ) {
        val span = width + 80f
        val raw = (engine.elapsed * 15f + engine.scrollX * 0.05f) % span
        val flockBaseX = left + (((span - raw) % span) + span) % span - 40f
        val flockBaseY = max(top + 48f, groundY - 122f + sin(engine.elapsed * 0.55f) * 8f)
        paint.color = if (backdropKey == "canyon" || backdropKey == "dawn") {
            Color.argb(128, 64, 28, 48)
        } else {
            Color.argb(115, 28, 46, 74)
        }
        for (b in 0 until 4) {
            val bx = flockBaseX + b * 11f + (b % 2) * 3f
            val by = flockBaseY + abs(b - 1.5f) * 4.5f + sin(engine.elapsed * 2.4f + b) * 2f
            val wingUp = sin(engine.elapsed * 7.5f + b * 1.4f) > 0f
            val wy = if (wingUp) by - 1f else by + 1f
            c.drawRect(bx, by, bx + 1.2f, by + 1.2f, paint)
            c.drawRect(bx - 2f, wy, bx, wy + 1f, paint)
            c.drawRect(bx + 1f, wy, bx + 3f, wy + 1f, paint)
        }
    }

    private fun drawPlasticBrickRect(
        c: Canvas,
        x: Float,
        y: Float,
        w: Float,
        h: Float,
        body: Int,
        hi: Int,
        sh: Int,
        withStuds: Boolean = true,
        studStep: Float = 8f,
        alpha: Float = 1f,
    ) {
        if (w <= 0f || h <= 0f || alpha <= 0.01f) return
        val a = (alpha * 255f).roundToInt().coerceIn(0, 255)
        fun tint(col: Int): Int = Color.argb((Color.alpha(col) * a) / 255, Color.red(col), Color.green(col), Color.blue(col))

        if (withStuds) {
            var sx = x + 1.5f
            while (sx + 5f <= x + w - 1f) {
                paint.color = tint(sh)
                c.drawRect(sx - 1f, y - 2f, sx + 6f, y + 1f, paint)
                paint.color = tint(body)
                c.drawRect(sx, y - 2f, sx + 5f, y, paint)
                paint.color = tint(hi)
                c.drawRect(sx, y - 2f, sx + 2.5f, y - 1f, paint)
                sx += studStep
            }
        }
        paint.color = tint(sh)
        c.drawRect(x, y, x + w, y + h, paint)
        paint.color = tint(body)
        c.drawRect(x + 1f, y + 1f, x + w - 1f, y + h - 1f, paint)
        if (w > 4f && h > 3f) {
            paint.color = tint(hi)
            c.drawRect(x + 1f, y + 1f, x + w - 2f, y + 2f, paint)
            c.drawRect(x + 1f, y + 1f, x + 2f, y + minOf(5f, h - 2f), paint)
        }
    }

    private fun drawPlasticBackdropPlane(
        c: Canvas,
        engine: GameEngine,
        plane: String,
        left: Float,
        right: Float,
        groundY: Float,
        effectiveNight: Float,
        alpha: Float,
    ) {
        if (alpha <= 0.005f) return
        when (plane) {
            "far" -> {
                val scroll = engine.scrollX * 0.08f
                val span = 220f
                val first = floor((left + scroll) / span).toInt() - 1
                val last = ceil((right + scroll) / span).toInt() + 1
                val baseY = groundY - 10f
                for (i in first..last) {
                    val bx = (i * span - scroll).roundToInt().toFloat()
                    drawPlasticBrickRect(c, bx + 8f, baseY - 14f, 108f, 14f, 0xFF2C6CC4.toInt(), 0xFF6CA6F4.toInt(), 0xFF1A4484.toInt(), true, 8f, alpha)
                    drawPlasticBrickRect(c, bx + 20f, baseY - 28f, 84f, 14f, 0xFF367AD4.toInt(), 0xFF78B4FF.toInt(), 0xFF1E4E94.toInt(), true, 8f, alpha)
                    drawPlasticBrickRect(c, bx + 32f, baseY - 42f, 60f, 14f, 0xFF448AE4.toInt(), 0xFF8AC2FF.toInt(), 0xFF245AA6.toInt(), true, 8f, alpha)
                    drawPlasticBrickRect(c, bx + 42f, baseY - 54f, 40f, 12f, 0xFF62A4F0.toInt(), 0xFFB0D8FF.toInt(), 0xFF306CB8.toInt(), true, 8f, alpha)
                    drawPlasticBrickRect(c, bx + 50f, baseY - 64f, 24f, 10f, 0xFFF4F8FF.toInt(), 0xFFFFFFFF.toInt(), 0xFF98B4D8.toInt(), true, 8f, alpha)

                    val cX = bx + 130f
                    drawPlasticBrickRect(c, cX + 10f, baseY - 38f, 48f, 38f, 0xFFE6D4A8.toInt(), 0xFFFFF4D8.toInt(), 0xFF968258.toInt(), false, 8f, alpha)
                    drawPlasticBrickRect(c, cX, baseY - 54f, 18f, 54f, 0xFF2468D4.toInt(), 0xFF6CA8FF.toInt(), 0xFF143C84.toInt(), true, 6f, alpha)
                    drawPlasticBrickRect(c, cX + 2f, baseY - 64f, 14f, 10f, 0xFFE02828.toInt(), 0xFFFF7870.toInt(), 0xFF8C1414.toInt(), true, 6f, alpha)
                    drawPlasticBrickRect(c, cX + 50f, baseY - 50f, 18f, 50f, 0xFF2468D4.toInt(), 0xFF6CA8FF.toInt(), 0xFF143C84.toInt(), true, 6f, alpha)
                    drawPlasticBrickRect(c, cX + 52f, baseY - 60f, 14f, 10f, 0xFFE02828.toInt(), 0xFFFF7870.toInt(), 0xFF8C1414.toInt(), true, 6f, alpha)
                }
            }
            "mid" -> {
                val scroll = engine.scrollX * 0.24f
                val span = 210f
                val first = floor((left + scroll) / span).toInt() - 1
                val last = ceil((right + scroll) / span).toInt() + 1
                val baseY = groundY + 2f
                for (i in first..last) {
                    val bx = (i * span - scroll).roundToInt().toFloat()
                    val alt = abs(i) % 2 == 0
                    drawPlasticBrickRect(c, bx + 4f, baseY - 22f, 72f, 22f, 0xFF22A844.toInt(), 0xFF6CE684.toInt(), 0xFF126428.toInt(), true, 8f, alpha)
                    drawPlasticBrickRect(c, bx + 16f, baseY - 32f, 48f, 10f, 0xFF2CC050.toInt(), 0xFF84F498.toInt(), 0xFF16742E.toInt(), true, 8f, alpha)

                    val tx = bx + 28f
                    drawPlasticBrickRect(c, tx + 8f, baseY - 40f, 8f, 12f, 0xFF8C4C20.toInt(), 0xFFC47C44.toInt(), 0xFF4E2810.toInt(), false, 6f, alpha)
                    drawPlasticBrickRect(c, tx, baseY - 48f, 24f, 8f, 0xFF1A983C.toInt(), 0xFF5CE07C.toInt(), 0xFF0E5822.toInt(), true, 6f, alpha)
                    drawPlasticBrickRect(c, tx + 3f, baseY - 56f, 18f, 8f, 0xFF22B248.toInt(), 0xFF74F090.toInt(), 0xFF126828.toInt(), true, 6f, alpha)
                    drawPlasticBrickRect(c, tx + 6f, baseY - 63f, 12f, 7f, 0xFF34CA58.toInt(), 0xFF90FFA8.toInt(), 0xFF187830.toInt(), true, 6f, alpha)

                    val hx = bx + 86f
                    val wallCol = if (alt) 0xFFFFD418.toInt() else 0xFFF4F6FA.toInt()
                    val wallHi = if (alt) 0xFFFFF8B0.toInt() else 0xFFFFFFFF.toInt()
                    val wallSh = if (alt) 0xFFB07C08.toInt() else 0xFFA4B4CC.toInt()
                    val roofCol = if (alt) 0xFFE02828.toInt() else 0xFF1E70E0.toInt()
                    val roofHi = if (alt) 0xFFFF7870.toInt() else 0xFF70B4FF.toInt()
                    val roofSh = if (alt) 0xFF8C1414.toInt() else 0xFF104290.toInt()
                    drawPlasticBrickRect(c, hx, baseY - 28f, 48f, 28f, wallCol, wallHi, wallSh, false, 8f, alpha)
                    drawPlasticBrickRect(c, hx - 4f, baseY - 36f, 56f, 8f, roofCol, roofHi, roofSh, true, 8f, alpha)
                    drawPlasticBrickRect(c, hx + 4f, baseY - 44f, 40f, 8f, roofCol, roofHi, roofSh, true, 8f, alpha)
                    drawPlasticBrickRect(c, hx + 12f, baseY - 51f, 24f, 7f, roofCol, roofHi, roofSh, true, 8f, alpha)
                    drawPlasticBrickRect(c, hx + 8f, baseY - 18f, 12f, 18f, 0xFF1E6CE0.toInt(), 0xFF70B0FF.toInt(), 0xFF103C84.toInt(), false, 6f, alpha)
                    drawPlasticBrickRect(c, hx + 26f, baseY - 20f, 14f, 11f, 0xFF58DCFF.toInt(), 0xFFE4FFFF.toInt(), 0xFF186898.toInt(), false, 6f, alpha)

                    val vx = bx + 148f
                    drawPlasticBrickRect(c, vx, baseY - 30f, 14f, 30f, 0xFFE87818.toInt(), 0xFFFFB868.toInt(), 0xFF984408.toInt(), false, 8f, alpha)
                    drawPlasticBrickRect(c, vx + 38f, baseY - 30f, 14f, 30f, 0xFFE87818.toInt(), 0xFFFFB868.toInt(), 0xFF984408.toInt(), false, 8f, alpha)
                    drawPlasticBrickRect(c, vx - 2f, baseY - 38f, 56f, 8f, 0xFFFFD618.toInt(), 0xFFFFF6A8.toInt(), 0xFFA47208.toInt(), true, 8f, alpha)
                }
            }
            "near" -> {
                val scroll = engine.scrollX * 0.52f
                val span = 160f
                val first = floor((left + scroll) / span).toInt() - 1
                val last = ceil((right + scroll) / span).toInt() + 1
                val baseY = groundY + 2f
                for (i in first..last) {
                    val bx = (i * span - scroll).roundToInt().toFloat()
                    drawPlasticBrickRect(c, bx + 8f, baseY - 11f, 32f, 11f, 0xFF24B444.toInt(), 0xFF74F48C.toInt(), 0xFF126824.toInt(), true, 8f, alpha)
                    drawPlasticBrickRect(c, bx + 14f, baseY - 18f, 20f, 7f, 0xFF38D058.toInt(), 0xFF94FFA8.toInt(), 0xFF1A7C2E.toInt(), true, 8f, alpha)
                    drawPlasticBrickRect(c, bx + 64f, baseY - 14f, 6f, 14f, 0xFFFFFFFF.toInt(), 0xFFFFFFFF.toInt(), 0xFF9CB0C8.toInt(), true, 6f, alpha)
                    drawPlasticBrickRect(c, bx + 92f, baseY - 14f, 6f, 14f, 0xFFFFFFFF.toInt(), 0xFFFFFFFF.toInt(), 0xFF9CB0C8.toInt(), true, 6f, alpha)
                    drawPlasticBrickRect(c, bx + 66f, baseY - 11f, 30f, 4f, 0xFFE02828.toInt(), 0xFFFF8078.toInt(), 0xFF8C1414.toInt(), false, 6f, alpha)
                    val lx = bx + 124f
                    drawPlasticBrickRect(c, lx - 3f, baseY - 7f, 10f, 7f, 0xFF343C54.toInt(), 0xFF6C7898.toInt(), 0xFF141828.toInt(), false, 6f, alpha)
                    drawPlasticBrickRect(c, lx, baseY - 34f, 4f, 27f, 0xFF2A3248.toInt(), 0xFF647090.toInt(), 0xFF121624.toInt(), false, 6f, alpha)
                    val lampCol = if (effectiveNight > 0.35f) 0xFFFFF488.toInt() else 0xFFFFE448.toInt()
                    drawPlasticBrickRect(c, lx - 3f, baseY - 41f, 10f, 7f, lampCol, 0xFFFFFFFF.toInt(), 0xFFB07808.toInt(), true, 6f, alpha)
                }
            }
        }
    }

    private fun drawSinglePlaneForKey(
        c: Canvas,
        engine: GameEngine,
        key: String,
        plane: String,
        left: Float,
        right: Float,
        groundY: Float,
        effectiveNight: Float,
        alpha: Float,
    ) {
        if (alpha <= 0.005f) return
        if (key == "plastic") {
            drawPlasticBackdropPlane(c, engine, plane, left, right, groundY, effectiveNight, alpha)
            return
        }
        val bmp = artAssets?.getParallaxLayer(key, plane)
        val scrollMult = when (plane) {
            "far" -> 0.08f
            "mid" -> 0.24f
            else -> 0.52f
        }
        val bottomY = if (plane == "far") groundY - 12f else groundY + 2f
        if (plane == "mid" && key == "clockwork" && alpha > 0.08f) {
            val gearScroll = engine.scrollX * 0.15f
            val gearSpan = 180f
            val firstG = floor((left + gearScroll) / gearSpan).toInt() - 1
            val lastG = ceil((right + gearScroll) / gearSpan).toInt() + 1
            val ga = (alpha * 184f).roundToInt().coerceIn(0, 255)
            for (gi in firstG..lastG) {
                val gx = gi * gearSpan - gearScroll + 80f
                val gy = groundY - 82f - (abs(gi * 19) % 24)
                val gr = 20f + (abs(gi * 7) % 10)
                val dir = if (gi % 2 == 0) 1f else -1f
                drawSteppedGear(
                    c = c,
                    cx = gx,
                    cy = gy,
                    outerR = gr,
                    angleDeg = (engine.elapsed * 26f * dir) + gi * 35f,
                    bodyColor = Color.argb(ga, 94, 59, 32),
                    highlightColor = Color.argb(ga, 200, 146, 66),
                    holeColor = Color.argb(ga, 42, 22, 12),
                )
            }
        }
        drawSmoothPixelLayer(c, bmp, engine.scrollX * scrollMult, left, right, bottomY, alpha, 1f)
    }

    private fun drawMultiPlanePixelBackdrop(
        c: Canvas,
        engine: GameEngine,
        biome: MutableBiomePalette,
        backdropKey: String,
        prevKey: String?,
        rawT: Float,
        isPortrait: Boolean,
        cloudsBmp: Bitmap?,
        worldLeft: Float,
        worldTop: Float,
        worldRight: Float,
        groundY: Float,
    ) {
        val left = worldLeft - 8f
        val top = worldTop - 8f
        val right = worldRight + 8f
        val width = (right - left).coerceAtLeast(1f)
        val spanH = (groundY - top).coerceAtLeast(1f)
        val effectiveNight = if (engine.christmasTheme || backdropKey == "neon") 0f else engine.nightFactor().coerceIn(0f, 1f)
        val fogDensity = engine.weatherEngine.fogDensity

        val isTransitioning = prevKey != null && rawT < 0.999f
        val skyT = if (isTransitioning) smootherstep(rawT / 0.82f) else 1f
        val farT = if (isTransitioning) smootherstep(rawT / 0.62f) else 1f
        val midT = if (isTransitioning) smootherstep((rawT - 0.16f) / 0.66f) else 1f
        val nearT = if (isTransitioning) smootherstep((rawT - 0.32f) / 0.68f) else 1f
        val bridgeMistAlpha = if (isTransitioning) sin(rawT * Math.PI).toFloat() * 0.22f else 0f

        c.save()
        c.clipRect(left, top, right, groundY + 4f)

        // PLANE 0: Smooth atmospheric sky gradient (cached until colors/bounds change)
        val skyBottomCol = blendColor(
            biome.skyHorizon,
            0xFFFFF4DC.toInt(),
            if (effectiveNight > 0.45f) 0.04f else 0.16f,
        )
        if (
            lastSkyTopColor != biome.skyTop ||
            lastSkyMidColor != biome.skyMid ||
            lastSkyHorColor != biome.skyHorizon ||
            lastSkyTopY != top ||
            lastSkyGroundY != groundY
        ) {
            lastSkyTopColor = biome.skyTop
            lastSkyMidColor = biome.skyMid
            lastSkyHorColor = biome.skyHorizon
            lastSkyTopY = top
            lastSkyGroundY = groundY
            skyGradPaint.shader = LinearGradient(
                0f,
                top,
                0f,
                groundY,
                intArrayOf(biome.skyTop, biome.skyMid, biome.skyHorizon, skyBottomCol),
                floatArrayOf(0f, 0.52f, 0.88f, 1f),
                Shader.TileMode.CLAMP,
            )
        }
        c.drawRect(left, top, right, groundY, skyGradPaint)

        // Soft natural horizon light glow
        if (backdropKey != "atlantis" && backdropKey != "starlight" && effectiveNight < 0.7f) {
            val glowMid = when (backdropKey) {
                "neon" -> Color.argb(56, 255, 52, 152)
                "volcanic" -> Color.argb(56, 255, 112, 42)
                "canyon" -> Color.argb(56, 255, 196, 112)
                "astral" -> Color.argb(56, 184, 112, 255)
                "plastic" -> Color.argb(52, 255, 248, 200)
                else -> Color.argb(56, 255, 246, 212)
            }
            if (lastHorizColor != glowMid || lastHorizGroundY != groundY) {
                lastHorizColor = glowMid
                lastHorizGroundY = groundY
                horizGlowPaint.shader = LinearGradient(
                    0f,
                    groundY - 118f,
                    0f,
                    groundY,
                    intArrayOf(0x00000000, glowMid, 0x00000000),
                    floatArrayOf(0f, 0.68f, 1f),
                    Shader.TileMode.CLAMP,
                )
            }
            c.drawRect(left, groundY - 118f, right, groundY, horizGlowPaint)
        }

        // Crisp twinkling pixel stars (sub-pixel smooth!)
        val starVis = maxOf(
            if (effectiveNight > 0.22f) (effectiveNight - 0.22f) / 0.78f else 0f,
            when {
                backdropKey == "starlight" || backdropKey == "astral" -> 0.92f
                backdropKey == "neon" -> 0.78f
                engine.christmasTheme || backdropKey == "winter" -> 0.62f
                else -> biome.starAlpha * 0.75f
            },
        )
        if (starVis > 0.06f && fogDensity < 0.7f) {
            val starSpanY = max(24f, minOf(134f, spanH * 0.56f)).toInt()
            for (i in 0 until 32) {
                val sx = left + ((((i * 73f + (i * 19) - engine.scrollX * 0.015f) % width) + width) % width)
                val sy = top + 10f + ((i * 37 + (i % 5) * 11) % starSpanY).toFloat()
                val twinkle = 0.35f + 0.65f * (0.5f + 0.5f * sin(engine.elapsed * (2.0f + (i % 4) * 0.85f) + i * 2.1f))
                val a = (starVis * twinkle * (1f - fogDensity * 0.65f) * 255f).toInt().coerceIn(0, 255)
                if (a <= 20) continue
                paint.color = when {
                    i % 6 == 0 -> Color.argb(a, 176, 232, 255)
                    i % 9 == 0 -> Color.argb(a, 255, 234, 172)
                    else -> Color.argb(a, 255, 255, 255)
                }
                val sz = if (i % 7 == 0) 1.8f else 1.1f
                c.drawRect(sx, sy, sx + sz, sy + sz, paint)
            }
        }

        // Biome upper-sky phenomena: Aurora Borealis, Astral Nebula, Atlantis Surface Caustics
        val band1Y = groundY - 140f
        val band2Y = groundY - 74f
        when {
            engine.christmasTheme || engine.winterTheme || backdropKey == "winter" -> {
                drawChristmasSky(c, engine.elapsed, band1Y, left, right, showSleigh = engine.christmasTheme)
            }
            backdropKey == "astral" -> {
                drawAstralNebula(c, engine.elapsed, band1Y, band2Y, left, top, right)
            }
            backdropKey == "atlantis" -> {
                drawAtlantisCaustics(c, engine.elapsed, left, top, right, groundY)
            }
        }

        // Single crisp celestial body (brick-built Sun/Moon in Plastic Mode!)
        if (backdropKey == "plastic") {
            val spanW = (right - left).coerceAtLeast(120f)
            val cx = (left + spanW * (if (isPortrait) 0.78f else 0.72f)).roundToInt().toFloat()
            val cy = max(top + 62f, groundY - 144f).roundToInt().toFloat()
            if (effectiveNight > 0.52f) {
                drawPlasticBrickRect(c, cx - 10f, cy - 12f, 20f, 8f, 0xFFEEF6FF.toInt(), 0xFFFFFFFF.toInt(), 0xFF5A76A8.toInt(), true, 6f, skyT)
                drawPlasticBrickRect(c, cx - 14f, cy - 4f, 28f, 8f, 0xFFE4F0FF.toInt(), 0xFFFFFFFF.toInt(), 0xFF5A76A8.toInt(), false, 6f, skyT)
                drawPlasticBrickRect(c, cx - 10f, cy + 4f, 20f, 8f, 0xFFD0E2F8.toInt(), 0xFFFFFFFF.toInt(), 0xFF5A76A8.toInt(), false, 6f, skyT)
            } else {
                drawPlasticBrickRect(c, cx - 8f, cy - 14f, 16f, 7f, 0xFFFFD618.toInt(), 0xFFFFF8B8.toInt(), 0xFFB87608.toInt(), true, 7f, skyT)
                drawPlasticBrickRect(c, cx - 14f, cy - 7f, 28f, 8f, 0xFFFFD618.toInt(), 0xFFFFF8B8.toInt(), 0xFFB87608.toInt(), false, 7f, skyT)
                drawPlasticBrickRect(c, cx - 14f, cy + 1f, 28f, 8f, 0xFFF6BE10.toInt(), 0xFFFFF098.toInt(), 0xFFB87608.toInt(), false, 7f, skyT)
                drawPlasticBrickRect(c, cx - 8f, cy + 9f, 16f, 6f, 0xFFEEAA0C.toInt(), 0xFFFFE678.toInt(), 0xFF9E6206.toInt(), false, 7f, skyT)
            }
        } else {
            drawCelestialBodyV8(c, biome, backdropKey, isPortrait, left, right, top, groundY, effectiveNight)
        }

        // Drifting clouds (16-bit pixel clouds OR stacked white brick-built clouds in Plastic Mode!)
        val cloudScroll = engine.scrollX * 0.03f + engine.elapsed * 3.6f
        if (backdropKey == "plastic") {
            val cSpan = 168f
            val firstC = floor((left + cloudScroll) / cSpan).toInt() - 1
            val lastC = ceil((right + cloudScroll) / cSpan).toInt() + 1
            val cBody = if (effectiveNight > 0.5f) 0xFFA8BCE0.toInt() else 0xFFFFFFFF.toInt()
            val cSh = if (effectiveNight > 0.5f) 0xFF5E72A0.toInt() else 0xFFB4CCE8.toInt()
            val cAlpha = (if (effectiveNight > 0.5f) 0.55f else 0.94f) * skyT
            for (ci in firstC..lastC) {
                val cx = (ci * cSpan - cloudScroll + 20f).roundToInt().toFloat()
                val cy = max(top + 38f, groundY - 154f + ((abs(ci * 37) % 3) * 14f)).roundToInt().toFloat()
                drawPlasticBrickRect(c, cx + 10f, cy - 8f, 24f, 8f, cBody, 0xFFFFFFFF.toInt(), cSh, true, 8f, cAlpha)
                drawPlasticBrickRect(c, cx, cy, 48f, 9f, cBody, 0xFFFFFFFF.toInt(), cSh, true, 8f, cAlpha)
            }
        } else if (backdropKey != "atlantis" && backdropKey != "neon" && backdropKey != "astral" && backdropKey != "volcanic") {
            val cloudAlpha = when {
                backdropKey == "starlight" -> 0.22f
                effectiveNight > 0.45f -> 0.34f
                backdropKey == "winter" || engine.christmasTheme -> 0.48f
                else -> 0.88f
            }
            val cloudBottom = max(top + 82f, groundY - 118f)
            drawSmoothPixelLayer(c, cloudsBmp, cloudScroll, left, right, cloudBottom, cloudAlpha, 0.82f)
        }

        // Distant pixel bird flock in clear sunlit/dawn vistas
        if (
            (backdropKey == "highlands" || backdropKey == "dawn" || backdropKey == "canyon") &&
            effectiveNight < 0.35f &&
            engine.weatherEngine.current != WeatherCondition.STORM &&
            engine.weatherEngine.current != WeatherCondition.SNOW &&
            fogDensity < 0.45f
        ) {
            drawDistantBirdFlock(c, engine, left, top, width, groundY, backdropKey)
        }

        // PLANE 1 (0.08x): Far Horizon — transitions FIRST in our staggered depth wave!
        if (isTransitioning && prevKey != null) {
            drawSinglePlaneForKey(c, engine, prevKey, "far", left, right, groundY, effectiveNight, 1f - farT)
            drawSinglePlaneForKey(c, engine, backdropKey, "far", left, right, groundY, effectiveNight, farT)
        } else {
            drawSinglePlaneForKey(c, engine, backdropKey, "far", left, right, groundY, effectiveNight, 1f)
        }

        // Atmospheric perspective mist veil + gentle transition bridge mist cushioning silhouette crossfades!
        val baseMist = if (backdropKey == "neon" || backdropKey == "volcanic") 0.14f else if (backdropKey == "plastic") 0.12f else 0.24f
        val mistAlpha = ((baseMist + bridgeMistAlpha).coerceAtMost(0.46f) * 255f).roundToInt().coerceIn(0, 255)
        val mistMidColor = Color.argb(mistAlpha, Color.red(biome.skyHorizon), Color.green(biome.skyHorizon), Color.blue(biome.skyHorizon))
        if (lastMistColor != mistMidColor || lastMistGroundY != groundY) {
            lastMistColor = mistMidColor
            lastMistGroundY = groundY
            mistPaint.shader = LinearGradient(
                0f,
                groundY - 114f,
                0f,
                groundY - 14f,
                intArrayOf(0x00000000, mistMidColor, 0x00000000),
                floatArrayOf(0f, 0.58f, 1f),
                Shader.TileMode.CLAMP,
            )
        }
        c.drawRect(left, groundY - 114f, right, groundY - 14f, mistPaint)

        // PLANE 2 (0.24x): Midground Landmarks — transitions SECOND!
        if (isTransitioning && prevKey != null) {
            drawSinglePlaneForKey(c, engine, prevKey, "mid", left, right, groundY, effectiveNight, 1f - midT)
            drawSinglePlaneForKey(c, engine, backdropKey, "mid", left, right, groundY, effectiveNight, midT)
        } else {
            drawSinglePlaneForKey(c, engine, backdropKey, "mid", left, right, groundY, effectiveNight, 1f)
        }

        // PLANE 3 (0.52x): Near Trackside Foreground — transitions LAST!
        if (isTransitioning && prevKey != null) {
            drawSinglePlaneForKey(c, engine, prevKey, "near", left, right, groundY, effectiveNight, 1f - nearT)
            drawSinglePlaneForKey(c, engine, backdropKey, "near", left, right, groundY, effectiveNight, nearT)
        } else {
            drawSinglePlaneForKey(c, engine, backdropKey, "near", left, right, groundY, effectiveNight, 1f)
        }

        // Smooth Day/Night atmospheric wash feathered cleanly from upper sky down over the layers
        if (!engine.christmasTheme && backdropKey != "neon" && effectiveNight > 0.04f) {
            val washTop = minOf(top, groundY - 190f)
            val quantizedAlpha = (effectiveNight * 0.44f * 255f).roundToInt().coerceIn(0, 255)
            val midAlpha = (effectiveNight * 0.36f * 255f).roundToInt().coerceIn(0, 255)
            if (
                lastNightWashAlpha != quantizedAlpha ||
                lastNightWashTopY != washTop ||
                lastNightWashGroundY != groundY
            ) {
                lastNightWashAlpha = quantizedAlpha
                lastNightWashTopY = washTop
                lastNightWashGroundY = groundY
                nightWashPaint.shader = LinearGradient(
                    0f,
                    washTop,
                    0f,
                    groundY,
                    intArrayOf(
                        0x00080E26,
                        Color.argb(midAlpha, 8, 14, 38),
                        Color.argb(quantizedAlpha, 8, 14, 38),
                    ),
                    floatArrayOf(0f, 0.45f, 1f),
                    Shader.TileMode.CLAMP,
                )
            }
            c.drawRect(left, washTop, right, groundY, nightWashPaint)
        }

        // Subtle footing contrast scrim right above groundY so sprites & hazards pop cleanly
        val scrimBottom = when {
            backdropKey == "neon" -> Color.argb(92, 18, 6, 44)
            backdropKey == "plastic" -> Color.argb(36, 12, 34, 62)
            fogDensity > 0.25f -> Color.argb(((0.18f + fogDensity * 0.22f) * 255f).roundToInt().coerceIn(0, 255), 205, 224, 240)
            else -> Color.argb(61, 8, 12, 26)
        }
        if (lastScrimGroundY != groundY || lastScrimBottomColor != scrimBottom) {
            lastScrimGroundY = groundY
            lastScrimBottomColor = scrimBottom
            scrimPaint.shader = LinearGradient(
                0f,
                groundY - 26f,
                0f,
                groundY,
                0x00080C1A,
                scrimBottom,
                Shader.TileMode.CLAMP,
            )
        }
        c.drawRect(left, groundY - 26f, right, groundY, scrimPaint)

        c.restore()
    }

    fun drawSkyAndParallax(
        c: Canvas,
        engine: GameEngine,
        biome: MutableBiomePalette,
        isPortrait: Boolean,
        worldLeft: Float,
        worldTop: Float,
        worldRight: Float,
    ) {
        val w = engine.worldWidth
        val groundY = engine.groundY
        val christmasTheme = engine.christmasTheme
        val winterTheme = engine.winterTheme

        val backdropKey = ArtAssetStore.resolveBackdropId(
            level = engine.level,
            zoneIndex = engine.zoneIndex,
            winterTheme = winterTheme,
            christmasTheme = christmasTheme,
            odysseyStage = engine.odysseyStage,
            neonTheme = engine.neonTheme,
            plasticTheme = engine.plasticTheme,
        )
        val rawT = if (prevBackdropKey != null) {
            ((engine.elapsed - transitionStartElapsed) / transitionDuration.coerceAtLeast(0.05f)).coerceIn(0f, 1f)
        } else {
            1f
        }
        val farBmp = if (backdropKey == "plastic") null else artAssets?.getParallaxLayer(backdropKey, "far")
        val midBmp = if (backdropKey == "plastic") null else artAssets?.getParallaxLayer(backdropKey, "mid")
        val hasMultiPlaneArt = backdropKey == "plastic" || (farBmp != null && !farBmp.isRecycled) || (midBmp != null && !midBmp.isRecycled)
        if (hasMultiPlaneArt) {
            val cloudsBmp = artAssets?.getCloudsLayer()
            drawMultiPlanePixelBackdrop(
                c = c,
                engine = engine,
                biome = biome,
                backdropKey = backdropKey,
                prevKey = prevBackdropKey,
                rawT = rawT,
                isPortrait = isPortrait,
                cloudsBmp = cloudsBmp,
                worldLeft = worldLeft,
                worldTop = worldTop,
                worldRight = worldRight,
                groundY = groundY,
            )
            return
        }

        val landscapeIdx = when {
            engine.odysseyStage in 1..8 -> engine.odysseyStage - 1
            engine.zoneIndex == 7 -> 5
            engine.zoneIndex == 8 -> 6
            engine.zoneIndex == 9 -> 7
            engine.zoneIndex == 6 -> 4
            else -> (engine.level - 1).coerceAtLeast(0) % 8
        }
        val band1Y = groundY - 150f
        val band2Y = groundY - 74f

        // 1. Exact v3.0.3 stepped 3-band 8-bit sky + 2px pixel dither seams
        paint.color = biome.skyTop
        c.drawRect(worldLeft, worldTop, worldRight, band1Y, paint)
        paint.color = biome.skyMid
        c.drawRect(worldLeft, band1Y, worldRight, band2Y, paint)
        paint.color = biome.skyHorizon
        c.drawRect(worldLeft, band2Y, worldRight, groundY, paint)

        // Static 4x2 ALPHA_8 sky dither mask tinted via paint.color (zero per-frame Bitmap/Shader allocs!)
        if (ditherPaint1.shader == null) {
            ditherPaint1.shader = ditherShader1
            ditherPaint2.shader = ditherShader2
        }
        ditherMatrix.setTranslate(0f, band1Y - 2f)
        ditherShader1.setLocalMatrix(ditherMatrix)
        ditherPaint1.color = biome.skyMid
        c.drawRect(worldLeft, band1Y - 2f, worldRight, band1Y, ditherPaint1)

        ditherMatrix.setTranslate(2f, band2Y - 2f)
        ditherShader2.setLocalMatrix(ditherMatrix)
        ditherPaint2.color = biome.skyHorizon
        c.drawRect(worldLeft, band2Y - 2f, worldRight, band2Y, ditherPaint2)

        // 2. Deterministic twinkling starfield spanning full visible width (including 21:9 ultra-wide!)
        if (biome.starAlpha > 0.02f) {
            val starSpanX = (worldRight - worldLeft).coerceAtLeast(60f)
            val starSpanY = (band2Y - worldTop - 16f).coerceAtLeast(40f).toInt()
            val starCount = ((starSpanX / 480f) * 42f).roundToInt().coerceIn(32, 72)
            for (i in 0 until starCount) {
                val fracX = (i * 0.61803399f + 0.13f) % 1f
                val sx = worldLeft + (fracX * starSpanX).roundToInt().toFloat()
                val sy = worldTop + 10f + ((i * 41 + 11) % starSpanY).toFloat()
                val twinkle = 0.45f + 0.55f * sin(engine.elapsed * 3.2f + i * 0.9f)
                paint.color = Color.argb((biome.starAlpha * twinkle * 255f).toInt().coerceIn(0, 255), 255, 249, 224)
                val sz = if (i % 5 == 0) 2f else 1f
                c.drawRect(sx, sy, sx + sz, sy + sz, paint)
            }
        }

        // 2b. Christmas Theme: Animated Aurora Borealis curtains + Santa's Sleigh & 2 Reindeer in the sky!
        if (christmasTheme) {
            drawChristmasSky(c, engine.elapsed, band1Y, worldLeft, worldRight)
        } else {
            when (landscapeIdx) {
                5 -> drawAtlantisCaustics(c, engine.elapsed, worldLeft, worldTop, worldRight, groundY)
                6 -> drawClockworkAirships(c, engine.elapsed, engine.scrollX, band1Y, worldLeft, worldRight)
                7 -> drawAstralNebula(c, engine.elapsed, band1Y, band2Y, worldLeft, worldTop, worldRight)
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

        // 4. Exact v3.0.3 3-tier fluffy pixel clouds wrapped seamlessly across full visible width
        drawClouds(c, engine.scrollX, biome, band1Y, worldLeft, worldRight)

        // 5. Exact v3.0.3 Far Parallax Silhouettes (100% stepped pixel art — zero smooth triangles!)
        drawFarParallax(c, engine, biome, landscapeIdx, christmasTheme, winterTheme, groundY, worldLeft, worldRight)

        // 6. Exact v3.0.3 Midground Pixel Scenery (rolling hills, pines, ruins, cacti, obelisks, neon bridges, crystal arches, Worlds 6-8)
        drawMidgroundScenery(c, engine, biome, landscapeIdx, christmasTheme, winterTheme, groundY, worldLeft, worldRight)
    }

    private fun drawAtlantisCaustics(
        c: Canvas,
        elapsed: Float,
        worldLeft: Float,
        worldTop: Float,
        worldRight: Float,
        groundY: Float,
    ) {
        val shaftSpan = 64f
        var sx = floor(worldLeft / shaftSpan) * shaftSpan
        var idx = 0
        while (sx < worldRight + shaftSpan) {
            val sway = sin(elapsed * 1.4f + idx * 1.1f) * 8f
            val alpha = (24f + 16f * sin(elapsed * 2.1f + idx * 0.8f)).toInt().coerceIn(12, 48)
            paint.color = Color.argb(alpha, 128, 255, 240)
            // Stepped diagonal underwater caustic light shaft (zero rotated polygons)
            val steps = 8
            val stepH = ((groundY - worldTop) / steps).coerceAtLeast(16f)
            for (s in 0 until steps) {
                val x0 = (sx + sway + s * 4f).roundToInt().toFloat()
                val y0 = worldTop + s * stepH
                val wShaft = (14f + s * 1.6f)
                c.drawRect(x0, y0, x0 + wShaft, y0 + stepH + 1f, paint)
            }
            sx += shaftSpan
            idx++
        }
    }

    private fun drawClockworkAirships(
        c: Canvas,
        elapsed: Float,
        scrollX: Float,
        band1Y: Float,
        worldLeft: Float,
        worldRight: Float,
    ) {
        val span = maxOf(520f, (worldRight - worldLeft) + 180f)
        val origin = worldLeft - 90f
        for (i in 0 until 2) {
            val baseX = i * 260f + 40f
            val speed = if (i == 0) 0.08f else 0.05f
            val ax = (origin + ((((baseX - scrollX * speed - elapsed * (4f + i * 3f)) % span) + span) % span)).roundToInt().toFloat()
            val ay = (band1Y - 34f + i * 24f + sin(elapsed * 1.5f + i * 2.1f) * 3f).roundToInt().toFloat()
            // Stepped brass/brown zeppelin hull silhouette
            paint.color = 0xFF4C2C1E.toInt()
            c.drawRect(ax + 6f, ay, ax + 46f, ay + 14f, paint)
            c.drawRect(ax + 2f, ay + 3f, ax + 50f, ay + 11f, paint)
            c.drawRect(ax, ay + 5f, ax + 52f, ay + 9f, paint)
            // Tail fins & brass rib stripe
            c.drawRect(ax + 44f, ay - 3f, ax + 52f, ay + 2f, paint)
            c.drawRect(ax + 44f, ay + 12f, ax + 52f, ay + 17f, paint)
            paint.color = 0xFFC88C38.toInt()
            c.drawRect(ax + 4f, ay + 6f, ax + 48f, ay + 8f, paint)
            // Suspended gondola + glowing cabin portholes
            paint.color = 0xFF361E14.toInt()
            c.drawRect(ax + 16f, ay + 14f, ax + 18f, ay + 18f, paint)
            c.drawRect(ax + 34f, ay + 14f, ax + 36f, ay + 18f, paint)
            c.drawRect(ax + 14f, ay + 18f, ax + 38f, ay + 23f, paint)
            paint.color = 0xFFFFE878.toInt()
            c.drawRect(ax + 18f, ay + 19f, ax + 21f, ay + 21f, paint)
            c.drawRect(ax + 25f, ay + 19f, ax + 28f, ay + 21f, paint)
            c.drawRect(ax + 32f, ay + 19f, ax + 35f, ay + 21f, paint)
        }
    }

    private fun drawAstralNebula(
        c: Canvas,
        elapsed: Float,
        band1Y: Float,
        band2Y: Float,
        worldLeft: Float,
        worldTop: Float,
        worldRight: Float,
    ) {
        // Cosmic nebula bands using the static ALPHA_8 dither shader (zero allocations!)
        if (ditherPaint1.shader == null) ditherPaint1.shader = ditherShader1
        if (ditherPaint2.shader == null) ditherPaint2.shader = ditherShader2
        val driftX = (elapsed * 3f) % 4f
        ditherMatrix.setTranslate(driftX, worldTop)
        ditherShader1.setLocalMatrix(ditherMatrix)
        ditherPaint1.color = Color.argb(46, 216, 88, 240)
        c.drawRect(worldLeft, band1Y - 42f, worldRight, band1Y + 14f, ditherPaint1)

        ditherMatrix.setTranslate(2f - driftX, band1Y)
        ditherShader2.setLocalMatrix(ditherMatrix)
        ditherPaint2.color = Color.argb(38, 104, 216, 255)
        c.drawRect(worldLeft, band1Y + 8f, worldRight, band2Y - 8f, ditherPaint2)
    }

    private fun drawSteppedGear(
        c: Canvas,
        cx: Float,
        cy: Float,
        outerR: Float,
        angleDeg: Float,
        bodyColor: Int,
        highlightColor: Int,
        holeColor: Int,
    ) {
        c.save()
        c.translate(cx, cy)
        c.rotate(angleDeg)
        val innerR = outerR * 0.72f
        val hubR = outerR * 0.28f
        val toothW = (outerR * 0.24f).coerceAtLeast(3f)
        // 8 stepped teeth along cardinal & 45-deg axes
        paint.color = bodyColor
        c.drawRect(-toothW, -outerR - 3f, toothW, outerR + 3f, paint)
        c.drawRect(-outerR - 3f, -toothW, outerR + 3f, toothW, paint)
        c.save()
        c.rotate(45f)
        c.drawRect(-toothW, -outerR - 2f, toothW, outerR + 2f, paint)
        c.drawRect(-outerR - 2f, -toothW, outerR + 2f, toothW, paint)
        c.restore()
        // Stepped octagon gear body
        c.drawRect(-innerR, -innerR * 0.85f, innerR, innerR * 0.85f, paint)
        c.drawRect(-innerR * 0.85f, -innerR, innerR * 0.85f, innerR, paint)
        // Brass inner rim highlight
        paint.color = highlightColor
        val rimR = innerR * 0.68f
        c.drawRect(-rimR, -rimR, rimR, -rimR + 2f, paint)
        c.drawRect(-rimR, rimR - 2f, rimR, rimR, paint)
        c.drawRect(-rimR, -rimR, -rimR + 2f, rimR, paint)
        c.drawRect(rimR - 2f, -rimR, rimR, rimR, paint)
        // Center axle hole
        paint.color = holeColor
        c.drawRect(-hubR, -hubR, hubR, hubR, paint)
        c.restore()
    }

    private fun drawChristmasSky(
        c: Canvas,
        elapsed: Float,
        band1Y: Float,
        worldLeft: Float,
        worldRight: Float,
        showSleigh: Boolean = true,
    ) {
        val auroraBaseY = band1Y - 36f
        var ax = floor(worldLeft / 12f) * 12f
        var colIdx = 0
        while (ax < worldRight + 12f) {
            val wave = sin(elapsed * 1.5f + ax * 0.035f) * 10f
            val h1 = 22f + sin(elapsed * 2.1f + ax * 0.05f) * 8f
            paint.color = if (colIdx % 3 == 0) Color.argb(66, 68, 242, 176) else Color.argb(50, 88, 212, 255)
            c.drawRect(ax, auroraBaseY + wave, ax + 10f, auroraBaseY + wave + h1, paint)
            paint.color = Color.argb(38, 178, 108, 255)
            c.drawRect(ax + 2f, auroraBaseY + wave - 8f, ax + 10f, auroraBaseY + wave + 8f, paint)
            ax += 12f
            colIdx++
        }

        if (!showSleigh) return

        // Santa's Sleigh + 2 Reindeer (lead Rudolph with blinking red nose!) flying left-to-right across upper sky
        val sleighSpan = (worldRight - worldLeft) + 140f
        val sleighX = (worldLeft - 70f + ((elapsed * 22f) % sleighSpan)).roundToInt().toFloat()
        val sleighY = (band1Y - 22f + sin(elapsed * 2.4f) * 5f).roundToInt().toFloat()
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
        val legBob = ((elapsed * 8f).toInt() % 2).toFloat()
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
                val blinkNose = ((elapsed * 7f).toInt() % 2) == 0
                paint.color = if (blinkNose) 0xFFFF2838.toInt() else 0xFFFF98A0.toInt()
                c.drawRect(rx + 10f, ry - 1f, rx + 12f, ry + 1f, paint)
            }
        }
    }

    private fun drawClouds(
        c: Canvas,
        scrollX: Float,
        biome: MutableBiomePalette,
        band1Y: Float,
        worldLeft: Float,
        worldRight: Float,
    ) {
        val cloudScroll = scrollX * 0.10f
        val cloudMargin = 60f
        val cloudSpan = maxOf(480f + 90f, (worldRight - worldLeft) + cloudMargin * 2f)
        val cloudOriginX = worldLeft - cloudMargin
        val cloudSpanRatio = cloudSpan / 570f
        for (cd in CLOUD_DEFS) {
            val basePos = cd[0] * cloudSpanRatio
            val cx = (cloudOriginX + ((((basePos - cloudScroll) % cloudSpan) + cloudSpan) % cloudSpan)).roundToInt().toFloat()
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
    }

    private fun drawFarParallax(
        c: Canvas,
        engine: GameEngine,
        biome: MutableBiomePalette,
        landscapeIdx: Int,
        christmasTheme: Boolean,
        winterTheme: Boolean,
        groundY: Float,
        worldLeft: Float,
        worldRight: Float,
    ) {
        val mtnScroll = engine.scrollX * 0.20f
        val mtnTile = 120f
        val mtnOffset = -(((mtnScroll % mtnTile) + mtnTile) % mtnTile)
        val mtnStartTile = floor((worldLeft - mtnOffset) / mtnTile) - 1f
        var baseFar = mtnStartTile * mtnTile + mtnOffset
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
                5 -> {
                    // World 6: Sunken Atlantis — distant marble temple domes & coral arches
                    paint.color = biome.farMountain
                    c.drawRect(bx + 8f, groundY - 54f, bx + 18f, groundY, paint)
                    c.drawRect(bx + 46f, groundY - 54f, bx + 56f, groundY, paint)
                    c.drawRect(bx + 4f, groundY - 62f, bx + 60f, groundY - 52f, paint)
                    c.drawRect(bx + 14f, groundY - 72f, bx + 50f, groundY - 62f, paint)
                    c.drawRect(bx + 24f, groundY - 78f, bx + 40f, groundY - 72f, paint)
                    // Glowing teal Atlantis temple glyphs
                    paint.color = 0xFF58F8E8.toInt()
                    c.drawRect(bx + 28f, groundY - 68f, bx + 36f, groundY - 65f, paint)
                    c.drawRect(bx + 12f, groundY - 40f, bx + 14f, groundY - 18f, paint)
                    c.drawRect(bx + 50f, groundY - 40f, bx + 52f, groundY - 18f, paint)
                    // Far stepped coral arch on right half of tile
                    paint.color = 0xFF14566E.toInt()
                    c.drawRect(bx + 72f, groundY - 38f, bx + 80f, groundY, paint)
                    c.drawRect(bx + 104f, groundY - 38f, bx + 112f, groundY, paint)
                    c.drawRect(bx + 76f, groundY - 46f, bx + 108f, groundY - 36f, paint)
                    c.drawRect(bx + 82f, groundY - 52f, bx + 102f, groundY - 46f, paint)
                    paint.color = 0xFF38D8C8.toInt()
                    c.drawRect(bx + 84f, groundY - 52f, bx + 100f, groundY - 50f, paint)
                }
                6 -> {
                    // World 7: Clockwork Skyship — rotating stepped brass gears & industrial tower frame
                    paint.color = biome.farMountain
                    c.drawRect(bx + 8f, groundY - 62f, bx + 20f, groundY, paint)
                    c.drawRect(bx + 94f, groundY - 48f, bx + 106f, groundY, paint)
                    c.drawRect(bx + 4f, groundY - 30f, bx + 112f, groundY - 24f, paint)
                    val gearAngle = (engine.elapsed * 28f) % 360f
                    drawSteppedGear(
                        c, bx + 44f, groundY - 46f, 22f, gearAngle,
                        bodyColor = 0xFF8C5424.toInt(),
                        highlightColor = 0xFFE8B44C.toInt(),
                        holeColor = biome.skyHorizon,
                    )
                    drawSteppedGear(
                        c, bx + 80f, groundY - 26f, 15f, -gearAngle * 1.45f,
                        bodyColor = 0xFF6E3E1C.toInt(),
                        highlightColor = 0xFFD8983C.toInt(),
                        holeColor = biome.skyHorizon,
                    )
                }
                7 -> {
                    // World 8: Astral Citadel — floating obsidian monoliths with glowing magenta/cyan runes
                    val bob1 = (sin(engine.elapsed * 1.9f + bx * 0.03f) * 5f).roundToInt().toFloat()
                    val bob2 = (sin(engine.elapsed * 2.3f + bx * 0.05f + 1.8f) * 6f).roundToInt().toFloat()
                    // Left tall floating monolith
                    val m1Top = groundY - 84f + bob1
                    paint.color = biome.farMountain
                    c.drawRect(bx + 18f, m1Top, bx + 44f, m1Top + 56f, paint)
                    c.drawRect(bx + 24f, m1Top - 8f, bx + 38f, m1Top, paint)
                    c.drawRect(bx + 24f, m1Top + 56f, bx + 38f, m1Top + 64f, paint)
                    paint.color = 0xFFFF68E8.toInt()
                    c.drawRect(bx + 29f, m1Top + 8f, bx + 33f, m1Top + 44f, paint)
                    paint.color = 0xFF78F4FF.toInt()
                    c.drawRect(bx + 23f, m1Top + 22f, bx + 39f, m1Top + 24f, paint)
                    // Right twin floating crystal obelisk
                    val m2Top = groundY - 68f + bob2
                    paint.color = biome.farMountain
                    c.drawRect(bx + 76f, m2Top, bx + 98f, m2Top + 44f, paint)
                    c.drawRect(bx + 82f, m2Top - 6f, bx + 92f, m2Top, paint)
                    c.drawRect(bx + 82f, m2Top + 44f, bx + 92f, m2Top + 50f, paint)
                    paint.color = 0xFF78F4FF.toInt()
                    c.drawRect(bx + 85f, m2Top + 10f, bx + 89f, m2Top + 34f, paint)
                    paint.color = 0xFFFFE068.toInt()
                    c.drawRect(bx + 86f, m2Top - 12f, bx + 88f, m2Top - 8f, paint)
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
    }

    private fun drawMidgroundScenery(
        c: Canvas,
        engine: GameEngine,
        biome: MutableBiomePalette,
        landscapeIdx: Int,
        christmasTheme: Boolean,
        winterTheme: Boolean,
        groundY: Float,
        worldLeft: Float,
        worldRight: Float,
    ) {
        val hillScroll = engine.scrollX * 0.42f
        val hillTile = 160f
        val hillOffset = -(((hillScroll % hillTile) + hillTile) % hillTile)
        val hillStartTile = floor((worldLeft - hillOffset) / hillTile) - 1f
        var baseMid = hillStartTile * hillTile + hillOffset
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
                paint.color = TREE_BULB_COLORS[bulbPhase % 4]
                c.drawRect(bx + 15f, groundY - 12f, bx + 17f, groundY - 10f, paint)
                paint.color = TREE_BULB_COLORS[(bulbPhase + 1) % 4]
                c.drawRect(bx + 29f, groundY - 12f, bx + 31f, groundY - 10f, paint)
                paint.color = TREE_BULB_COLORS[(bulbPhase + 2) % 4]
                c.drawRect(bx + 22f, groundY - 19f, bx + 24f, groundY - 17f, paint)
                paint.color = TREE_BULB_COLORS[(bulbPhase + 3) % 4]
                c.drawRect(bx + 19f, groundY - 26f, bx + 21f, groundY - 24f, paint)
                paint.color = TREE_BULB_COLORS[(bulbPhase + 1) % 4]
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
                paint.color = 0xFF8C462C.toInt()
                c.drawRect(cabX, groundY - 32f, cabX + 52f, groundY, paint)
                paint.color = 0xFF5A2A1A.toInt()
                c.drawRect(cabX, groundY - 32f, cabX + 4f, groundY, paint)
                c.drawRect(cabX + 48f, groundY - 32f, cabX + 52f, groundY, paint)
                paint.color = 0xFF9E2232.toInt()
                c.drawRect(cabX - 4f, groundY - 38f, cabX + 56f, groundY - 32f, paint)
                c.drawRect(cabX + 2f, groundY - 44f, cabX + 50f, groundY - 38f, paint)
                c.drawRect(cabX + 10f, groundY - 49f, cabX + 42f, groundY - 44f, paint)
                paint.color = 0xFFF4FAFF.toInt()
                c.drawRect(cabX - 4f, groundY - 39f, cabX + 56f, groundY - 36f, paint)
                c.drawRect(cabX + 2f, groundY - 45f, cabX + 50f, groundY - 42f, paint)
                c.drawRect(cabX + 10f, groundY - 50f, cabX + 42f, groundY - 47f, paint)
                paint.color = 0xFFFFE878.toInt()
                c.drawRect(cabX + 7f, groundY - 24f, cabX + 17f, groundY - 14f, paint)
                c.drawRect(cabX + 35f, groundY - 24f, cabX + 45f, groundY - 14f, paint)
                paint.color = 0xFF5A2A1A.toInt()
                c.drawRect(cabX + 11f, groundY - 24f, cabX + 13f, groundY - 14f, paint)
                c.drawRect(cabX + 7f, groundY - 20f, cabX + 17f, groundY - 18f, paint)
                c.drawRect(cabX + 39f, groundY - 24f, cabX + 41f, groundY - 14f, paint)
                c.drawRect(cabX + 35f, groundY - 20f, cabX + 45f, groundY - 18f, paint)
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
                    paint.color = if (winterTheme) 0xFF489890.toInt() else 0xFF2C8848.toInt()
                    c.drawRect(bx + 26f, groundY - 22f, bx + 30f, groundY, paint)
                    c.drawRect(bx + 20f, groundY - 16f, bx + 26f, groundY - 13f, paint)
                    c.drawRect(bx + 20f, groundY - 20f, bx + 23f, groundY - 15f, paint)
                    c.drawRect(bx + 30f, groundY - 14f, bx + 36f, groundY - 11f, paint)
                    c.drawRect(bx + 33f, groundY - 19f, bx + 36f, groundY - 13f, paint)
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
                    paint.color = biome.ruinColor
                    c.drawRect(bx, groundY - 36f, bx + 160f, groundY - 28f, paint)
                    paint.color = 0xFF58F0FF.toInt()
                    c.drawRect(bx, groundY - 36f, bx + 160f, groundY - 34f, paint)
                    paint.color = 0xFFFF48C8.toInt()
                    c.drawRect(bx + 24f, groundY - 32f, bx + 56f, groundY - 30f, paint)
                    c.drawRect(bx + 96f, groundY - 32f, bx + 124f, groundY - 30f, paint)
                    paint.color = biome.ruinHighlight
                    c.drawRect(bx + 44f, groundY - 52f, bx + 52f, groundY - 36f, paint)
                    paint.color = 0xFFFFE05C.toInt()
                    c.drawRect(bx + 46f, groundY - 48f, bx + 50f, groundY - 46f, paint)
                    c.drawRect(bx + 46f, groundY - 43f, bx + 50f, groundY - 41f, paint)
                }
                5 -> {
                    // World 6: Sunken Atlantis — coral arches, swaying kelp fronds, and rising pearl bubbles
                    paint.color = biome.nearHill
                    c.drawRect(bx + 4f, groundY - 18f, bx + 92f, groundY, paint)
                    c.drawRect(bx + 16f, groundY - 26f, bx + 78f, groundY - 18f, paint)
                    // Bright pink/amber pixel coral branches
                    paint.color = 0xFFFF6898.toInt()
                    c.drawRect(bx + 20f, groundY - 30f, bx + 25f, groundY - 14f, paint)
                    c.drawRect(bx + 15f, groundY - 26f, bx + 20f, groundY - 22f, paint)
                    c.drawRect(bx + 25f, groundY - 28f, bx + 30f, groundY - 24f, paint)
                    // Swaying emerald kelp stalks
                    val sway = (sin(engine.elapsed * 3.1f + bx * 0.05f) * 2f).roundToInt().toFloat()
                    paint.color = 0xFF22B888.toInt()
                    c.drawRect(bx + 54f, groundY - 14f, bx + 57f, groundY, paint)
                    c.drawRect(bx + 54f + sway, groundY - 28f, bx + 57f + sway, groundY - 14f, paint)
                    c.drawRect(bx + 62f - sway, groundY - 22f, bx + 65f - sway, groundY, paint)
                    // Sunken Atlantis coral-encrusted archway
                    paint.color = biome.ruinColor
                    c.drawRect(bx + 102f, groundY - 46f, bx + 112f, groundY, paint)
                    c.drawRect(bx + 138f, groundY - 46f, bx + 148f, groundY, paint)
                    c.drawRect(bx + 98f, groundY - 54f, bx + 152f, groundY - 44f, paint)
                    paint.color = biome.ruinHighlight
                    c.drawRect(bx + 105f, groundY - 40f, bx + 108f, groundY - 10f, paint)
                    c.drawRect(bx + 141f, groundY - 40f, bx + 144f, groundY - 10f, paint)
                    c.drawRect(bx + 112f, groundY - 51f, bx + 138f, groundY - 48f, paint)
                }
                6 -> {
                    // World 7: Clockwork Skyship — riveted brass airship walkway, counter-rotating gears & steam vents
                    paint.color = biome.nearHill
                    c.drawRect(bx, groundY - 24f, bx + 160f, groundY, paint)
                    paint.color = biome.ruinColor
                    c.drawRect(bx, groundY - 30f, bx + 160f, groundY - 22f, paint)
                    paint.color = 0xFFF4C860.toInt()
                    c.drawRect(bx, groundY - 30f, bx + 160f, groundY - 28f, paint)
                    // Brass rivets along deck rail
                    var rx = bx + 8f
                    while (rx < bx + 156f) {
                        c.drawRect(rx, groundY - 26f, rx + 3f, groundY - 24f, paint)
                        rx += 18f
                    }
                    val midAngle = -(engine.elapsed * 42f) % 360f
                    drawSteppedGear(
                        c, bx + 42f, groundY - 14f, 12f, midAngle,
                        bodyColor = 0xFFB8782C.toInt(),
                        highlightColor = 0xFFFFE878.toInt(),
                        holeColor = 0xFF361E14.toInt(),
                    )
                    // Steam vent pipe + rhythmic steam puff
                    paint.color = 0xFF4C2C1C.toInt()
                    c.drawRect(bx + 114f, groundY - 46f, bx + 124f, groundY - 28f, paint)
                    paint.color = 0xFFE8B44C.toInt()
                    c.drawRect(bx + 112f, groundY - 48f, bx + 126f, groundY - 44f, paint)
                    val steamCycle = (engine.elapsed * 1.3f + bx * 0.01f) % 1f
                    val puffY = groundY - 52f - steamCycle * 22f
                    val puffA = ((1f - steamCycle) * 145f).toInt().coerceIn(0, 255)
                    paint.color = Color.argb(puffA, 255, 244, 224)
                    c.drawRect(bx + 115f, puffY, bx + 123f, puffY + 6f, paint)
                }
                7 -> {
                    // World 8: Astral Citadel — luminous starlight bridges & arched plasma pylons
                    paint.color = biome.nearHill
                    c.drawRect(bx + 10f, groundY - 38f, bx + 20f, groundY, paint)
                    c.drawRect(bx + 132f, groundY - 38f, bx + 142f, groundY, paint)
                    // Starlight bridge deck spanning across tile
                    paint.color = 0xFF5828A8.toInt()
                    c.drawRect(bx, groundY - 34f, bx + 160f, groundY - 28f, paint)
                    paint.color = 0xFFFF78E8.toInt()
                    c.drawRect(bx, groundY - 35f, bx + 160f, groundY - 33f, paint)
                    // Shimmering starlight bridge nodes
                    val pulse = ((engine.elapsed * 6f).toInt() % 2) == 0
                    paint.color = if (pulse) 0xFF78F4FF.toInt() else 0xFFFFE878.toInt()
                    var nx = bx + 14f
                    while (nx < bx + 150f) {
                        c.drawRect(nx, groundY - 32f, nx + 5f, groundY - 30f, paint)
                        nx += 24f
                    }
                    // Center hovering astral diamond shrine
                    val hover = (sin(engine.elapsed * 3.4f + bx * 0.04f) * 3f).roundToInt().toFloat()
                    val cy = groundY - 52f + hover
                    paint.color = 0xFF442078.toInt()
                    c.drawRect(bx + 70f, cy - 8f, bx + 84f, cy + 8f, paint)
                    paint.color = 0xFFFF78E8.toInt()
                    c.drawRect(bx + 74f, cy - 12f, bx + 80f, cy + 12f, paint)
                    paint.color = 0xFFFFFFFF.toInt()
                    c.drawRect(bx + 76f, cy - 4f, bx + 78f, cy + 4f, paint)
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
    }

    private fun populateBlendedBiome(engine: GameEngine, out: MutableBiomePalette) {
        val targetKey = ArtAssetStore.resolveBackdropId(
            level = engine.level,
            zoneIndex = engine.zoneIndex,
            winterTheme = engine.winterTheme,
            christmasTheme = engine.christmasTheme,
            odysseyStage = engine.odysseyStage,
            neonTheme = engine.neonTheme,
            plasticTheme = engine.plasticTheme,
        )
        val baseTarget: BiomePalette = when {
            engine.christmasTheme -> CHRISTMAS_BIOME_PALETTE
            engine.winterTheme -> WINTER_BIOME_PALETTE
            engine.neonTheme -> BIOMES[6]
            engine.plasticTheme -> PLASTIC_BIOME_PALETTE
            else -> BIOMES[((engine.zoneIndex % BIOMES.size) + BIOMES.size) % BIOMES.size]
        }

        // Reset cleanly if simulation clock rewound (new run)
        if (engine.elapsed < lastObservedElapsed - 1e-4f) {
            activeBackdropKey = targetKey
            prevBackdropKey = null
            paletteTransitionActive = false
            activeZoneSnapshot = engine.zoneIndex
            transitionStartElapsed = engine.elapsed
            fromBiome.copyFrom(baseTarget)
            lastRenderedBiome.copyFrom(baseTarget)
            hasLastRenderedBiome = true
        }
        lastObservedElapsed = engine.elapsed

        // Gentle pre-arrival anticipation over last 22% of a classic distance zone
        targetBiomeScratch.copyFrom(baseTarget)
        val isFixedTheme = engine.christmasTheme || engine.winterTheme || engine.neonTheme || engine.plasticTheme
        val allowAnticipation = !isFixedTheme &&
            engine.phase != GamePhase.TITLE &&
            engine.odysseyStage <= 0
        if (allowAnticipation) {
            val zoneProgress = (engine.distance % 400f) / 400f
            if (zoneProgress > 0.78f) {
                val preT = smootherstep((zoneProgress - 0.78f) / 0.22f) * 0.36f
                val currIdx = ((engine.zoneIndex % BIOMES.size) + BIOMES.size) % BIOMES.size
                val next = BIOMES[(currIdx + 1) % BIOMES.size]
                blendInto(targetBiomeScratch, baseTarget, next, preT)
            }
        }

        val zoneChanged = !isFixedTheme && activeZoneSnapshot != engine.zoneIndex
        if (activeBackdropKey == null) {
            activeBackdropKey = targetKey
            activeZoneSnapshot = engine.zoneIndex
            fromBiome.copyFrom(targetBiomeScratch)
            lastRenderedBiome.copyFrom(targetBiomeScratch)
            hasLastRenderedBiome = true
        } else if (activeBackdropKey != targetKey || zoneChanged) {
            prevBackdropKey = if (activeBackdropKey != targetKey) activeBackdropKey else null
            paletteTransitionActive = true
            if (hasLastRenderedBiome) {
                fromBiome.copyFrom(lastRenderedBiome)
            } else {
                fromBiome.copyFrom(targetBiomeScratch)
            }
            activeBackdropKey = targetKey
            activeZoneSnapshot = engine.zoneIndex
            transitionStartElapsed = engine.elapsed
            transitionDuration = if (engine.phase != GamePhase.PLAYING) TITLE_CROSSFADE_SECONDS else CROSSFADE_SECONDS
        }

        var rawT = 1f
        if (paletteTransitionActive || prevBackdropKey != null) {
            val dt = (engine.elapsed - transitionStartElapsed).coerceAtLeast(0f)
            rawT = (dt / transitionDuration.coerceAtLeast(0.05f)).coerceIn(0f, 1f)
            if (rawT >= 1f) {
                prevBackdropKey = null
                paletteTransitionActive = false
                fromBiome.copyFrom(targetBiomeScratch)
            }
        }

        if ((paletteTransitionActive || prevBackdropKey != null) && rawT < 1f) {
            val paletteT = smootherstep(rawT)
            blendMutableInto(out, fromBiome, targetBiomeScratch, paletteT)
        } else {
            out.copyFrom(targetBiomeScratch)
        }
        lastRenderedBiome.copyFrom(out)
        hasLastRenderedBiome = true
    }

    private fun blendInto(out: MutableBiomePalette, a: BiomePalette, b: BiomePalette, t: Float) {
        val brickT = (t * 8f).roundToInt() / 8f
        out.skyTop = blendColor(a.skyTop, b.skyTop, t)
        out.skyMid = blendColor(a.skyMid, b.skyMid, t)
        out.skyHorizon = blendColor(a.skyHorizon, b.skyHorizon, t)
        out.celestialType = if (t < 0.5f) a.celestialType else b.celestialType
        out.celestialColor = blendColor(a.celestialColor, b.celestialColor, t)
        out.starAlpha = a.starAlpha + (b.starAlpha - a.starAlpha) * t
        out.cloudMain = blendColor(a.cloudMain, b.cloudMain, t)
        out.cloudShadow = blendColor(a.cloudShadow, b.cloudShadow, t)
        out.farMountain = blendColor(a.farMountain, b.farMountain, t)
        out.nearHill = blendColor(a.nearHill, b.nearHill, t)
        out.ruinColor = blendColor(a.ruinColor, b.ruinColor, t)
        out.ruinHighlight = blendColor(a.ruinHighlight, b.ruinHighlight, t)
        out.grassTop = blendColor(a.grassTop, b.grassTop, t)
        out.grassTrim = blendColor(a.grassTrim, b.grassTrim, t)
        out.dirtMain = blendColor(a.dirtMain, b.dirtMain, brickT)
        out.dirtDark = blendColor(a.dirtDark, b.dirtDark, brickT)
        out.dirtAccent = blendColor(a.dirtAccent, b.dirtAccent, brickT)
        out.weather = if (t < 0.5f) a.weather else b.weather
    }

    private fun blendMutableInto(out: MutableBiomePalette, a: MutableBiomePalette, b: MutableBiomePalette, t: Float) {
        val brickT = (t * 8f).roundToInt() / 8f
        out.skyTop = blendColor(a.skyTop, b.skyTop, t)
        out.skyMid = blendColor(a.skyMid, b.skyMid, t)
        out.skyHorizon = blendColor(a.skyHorizon, b.skyHorizon, t)
        out.celestialType = if (t < 0.5f) a.celestialType else b.celestialType
        out.celestialColor = blendColor(a.celestialColor, b.celestialColor, t)
        out.starAlpha = a.starAlpha + (b.starAlpha - a.starAlpha) * t
        out.cloudMain = blendColor(a.cloudMain, b.cloudMain, t)
        out.cloudShadow = blendColor(a.cloudShadow, b.cloudShadow, t)
        out.farMountain = blendColor(a.farMountain, b.farMountain, t)
        out.nearHill = blendColor(a.nearHill, b.nearHill, t)
        out.ruinColor = blendColor(a.ruinColor, b.ruinColor, t)
        out.ruinHighlight = blendColor(a.ruinHighlight, b.ruinHighlight, t)
        out.grassTop = blendColor(a.grassTop, b.grassTop, t)
        out.grassTrim = blendColor(a.grassTrim, b.grassTrim, t)
        out.dirtMain = blendColor(a.dirtMain, b.dirtMain, brickT)
        out.dirtDark = blendColor(a.dirtDark, b.dirtDark, brickT)
        out.dirtAccent = blendColor(a.dirtAccent, b.dirtAccent, brickT)
        out.weather = if (t < 0.5f) a.weather else b.weather
    }

    private fun applyDayNightCycleInPlace(biome: MutableBiomePalette, nightFactor: Float) {
        val nf = nightFactor.coerceIn(0f, 1f)
        if (nf <= 0.01f) return
        val duskGlow = (1f - abs(nf - 0.5f) * 2.6f).coerceIn(0f, 1f)
        val baseSkyMid = blendColor(biome.skyMid, 0xFF16224A.toInt(), nf * 0.88f)
        val baseSkyHor = blendColor(biome.skyHorizon, 0xFF283A6E.toInt(), nf * 0.85f)
        biome.celestialType = when {
            nf >= 0.62f -> CelestialType.MOON
            nf >= 0.34f -> CelestialType.SUNSET
            else -> CelestialType.SUN
        }
        biome.celestialColor = when {
            nf >= 0.62f -> 0xFFF2F6FF.toInt()
            nf >= 0.34f -> blendColor(0xFFFFE478.toInt(), 0xFFFF9858.toInt(), duskGlow)
            else -> biome.celestialColor
        }
        biome.starAlpha = maxOf(biome.starAlpha, ((nf - 0.35f) / 0.65f).coerceIn(0f, 1f) * 0.92f)
        biome.skyTop = blendColor(biome.skyTop, 0xFF0B1028.toInt(), nf * 0.90f)
        biome.skyMid = if (duskGlow > 0.05f) blendColor(baseSkyMid, 0xFFC86068.toInt(), duskGlow * 0.42f) else baseSkyMid
        biome.skyHorizon = if (duskGlow > 0.05f) blendColor(baseSkyHor, 0xFFF4A262.toInt(), duskGlow * 0.55f) else baseSkyHor
        biome.cloudMain = blendColor(biome.cloudMain, 0xFF485888.toInt(), nf * 0.68f)
        biome.cloudShadow = blendColor(biome.cloudShadow, 0xFF263056.toInt(), nf * 0.72f)
        biome.farMountain = blendColor(biome.farMountain, 0xFF1A2446.toInt(), nf * 0.58f)
        biome.nearHill = blendColor(biome.nearHill, 0xFF1F2C4C.toInt(), nf * 0.52f)
        biome.ruinColor = blendColor(biome.ruinColor, 0xFF2A3458.toInt(), nf * 0.52f)
        biome.ruinHighlight = blendColor(biome.ruinHighlight, 0xFF586A9C.toInt(), nf * 0.45f)
    }

    private fun blendColor(c1: Int, c2: Int, factor: Float): Int {
        val f = factor.coerceIn(0f, 1f)
        if (f <= 0.001f) return c1
        if (f >= 0.999f) return c2
        val inv = 1f - f
        val a = (Color.alpha(c1) * inv + Color.alpha(c2) * f).roundToInt().coerceIn(0, 255)
        // Perceptual gamma-2.0 linear-light RGB blend prevents muddy midpoints across contrasting skies
        val r1 = Color.red(c1).toFloat()
        val g1 = Color.green(c1).toFloat()
        val b1 = Color.blue(c1).toFloat()
        val r2 = Color.red(c2).toFloat()
        val g2 = Color.green(c2).toFloat()
        val b2 = Color.blue(c2).toFloat()
        val r = kotlin.math.sqrt(r1 * r1 * inv + r2 * r2 * f).roundToInt().coerceIn(0, 255)
        val g = kotlin.math.sqrt(g1 * g1 * inv + g2 * g2 * f).roundToInt().coerceIn(0, 255)
        val b = kotlin.math.sqrt(b1 * b1 * inv + b2 * b2 * f).roundToInt().coerceIn(0, 255)
        return Color.argb(a, r, g, b)
    }
}
