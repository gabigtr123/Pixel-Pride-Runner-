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
}

/**
 * Renders biome & day-night palette blending, HD-2D mirrored WebP backdrops (when available),
 * and procedural 3-band 8-bit sky with static ALPHA_8 dither seams, twinkling stars, celestial
 * bodies, Christmas aurora/sleigh, clouds, and far/mid parallax layers as fallback.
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

    // Pre-allocated HD-2D backdrop paint, destination rect, and horizon contrast scrim
    private val backdropPaint = Paint().apply {
        isAntiAlias = true
        isFilterBitmap = true
    }
    private val backdropDst = RectF()
    private val scrimPaint = Paint().apply {
        isAntiAlias = false
    }
    private var lastScrimGroundY: Float = Float.NaN

    private val scratchBiome = MutableBiomePalette()

    companion object {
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
        if (!engine.christmasTheme) {
            applyDayNightCycleInPlace(biome, engine.nightFactor())
        }
        return biome
    }

    private fun tileHash(index: Int, salt: Int): Float {
        var n = (index xor (salt * 374761393)) * 668265263
        n = n xor (n ushr 13)
        n *= 1274126177
        n = n xor (n ushr 16)
        return (n ushr 1).toFloat() / 2147483648f
    }

    private fun drawTracksideParallaxProps(
        c: Canvas,
        engine: GameEngine,
        backdropKey: String,
        worldLeft: Float,
        worldRight: Float,
        groundY: Float,
    ) {
        val nearScroll = engine.scrollX * 0.52f
        val cellW = 84f
        val first = floor((worldLeft + nearScroll) / cellW).toInt() - 1
        val last = ceil((worldRight + nearScroll) / cellW).toInt() + 1
        val christmas = engine.christmasTheme

        for (i in first..last) {
            val r1 = tileHash(i, 701)
            val r2 = tileHash(i, 709)
            val x = (i * cellW - nearScroll).roundToInt().toFloat()
            when {
                backdropKey == "highlands" || backdropKey == "dawn" -> {
                    if (r1 < 0.38f) {
                        paint.color = 0xFF241816.toInt()
                        c.drawRect(x + 10f, groundY - 10f, x + 12f, groundY, paint)
                        c.drawRect(x + 28f, groundY - 10f, x + 30f, groundY, paint)
                        c.drawRect(x + 46f, groundY - 10f, x + 48f, groundY, paint)
                        paint.color = 0xFF4E3226.toInt()
                        c.drawRect(x + 8f, groundY - 8f, x + 50f, groundY - 6f, paint)
                        c.drawRect(x + 8f, groundY - 4f, x + 50f, groundY - 2f, paint)
                    } else if (r1 < 0.75f) {
                        val bw = 18f + (r2 * 14f).roundToInt()
                        paint.color = 0xFF1A3C2C.toInt()
                        c.drawRect(x + 16f, groundY - 7f, x + 16f + bw, groundY, paint)
                        c.drawRect(x + 19f, groundY - 10f, x + 13f + bw, groundY - 6f, paint)
                        paint.color = 0xFF2E6844.toInt()
                        c.drawRect(x + 19f, groundY - 9f, x + 11f + bw, groundY - 7f, paint)
                        paint.color = if (backdropKey == "dawn") 0xFFFFB8D8.toInt() else 0xFFFFE868.toInt()
                        c.drawRect(x + 22f, groundY - 6f, x + 24f, groundY - 5f, paint)
                        c.drawRect(x + 22f + (bw * 0.42f).roundToInt(), groundY - 8f, x + 24f + (bw * 0.42f).roundToInt(), groundY - 7f, paint)
                    } else {
                        paint.color = 0xFF241818.toInt()
                        c.drawRect(x + 34f, groundY - 18f, x + 36f, groundY, paint)
                        c.drawRect(x + 34f, groundY - 18f, x + 40f, groundY - 16f, paint)
                        paint.color = if (engine.nightFactor() > 0.25f) 0xFFFFE478.toInt() else 0xFFD8B464.toInt()
                        c.drawRect(x + 38f, groundY - 16f, x + 41f, groundY - 13f, paint)
                    }
                }
                backdropKey == "canyon" -> {
                    paint.color = 0xFF4C221E.toInt()
                    if (r1 < 0.48f) {
                        val cx = x + 32f
                        val ch = 14f + (r2 * 7f).roundToInt()
                        c.drawRect(cx, groundY - ch, cx + 4f, groundY, paint)
                        c.drawRect(cx - 4f, groundY - ch + 5f, cx, groundY - ch + 7f, paint)
                        c.drawRect(cx - 4f, groundY - ch + 2f, cx - 2f, groundY - ch + 6f, paint)
                        c.drawRect(cx + 4f, groundY - ch + 6f, cx + 8f, groundY - ch + 8f, paint)
                        c.drawRect(cx + 6f, groundY - ch + 3f, cx + 8f, groundY - ch + 7f, paint)
                    } else {
                        c.drawRect(x + 18f, groundY - 7f, x + 38f, groundY, paint)
                        c.drawRect(x + 22f, groundY - 10f, x + 33f, groundY - 7f, paint)
                    }
                }
                backdropKey == "starlight" -> {
                    paint.color = 0xFF121830.toInt()
                    for (p in 0 until 4) {
                        c.drawRect(x + 10f + p * 10f, groundY - 9f, x + 12f + p * 10f, groundY, paint)
                    }
                    c.drawRect(x + 8f, groundY - 7f, x + 44f, groundY - 5f, paint)
                    if (r1 > 0.48f) {
                        c.drawRect(x + 56f, groundY - 20f, x + 58f, groundY, paint)
                        c.drawRect(x + 53f, groundY - 21f, x + 61f, groundY - 19f, paint)
                        paint.color = 0xFFFFE484.toInt()
                        c.drawRect(x + 55f, groundY - 19f, x + 59f, groundY - 16f, paint)
                    }
                }
                backdropKey == "winter" || christmas -> {
                    paint.color = 0xFF8EB8DC.toInt()
                    c.drawRect(x + 12f, groundY - 5f, x + 38f, groundY, paint)
                    paint.color = 0xFFE8F6FF.toInt()
                    c.drawRect(x + 15f, groundY - 7f, x + 35f, groundY - 4f, paint)
                    if (r1 > 0.5f) {
                        paint.color = if (christmas) 0xFFD83044.toInt() else 0xFF3C5472.toInt()
                        c.drawRect(x + 52f, groundY - 16f, x + 54f, groundY, paint)
                        paint.color = 0xFFFFE878.toInt()
                        c.drawRect(x + 51f, groundY - 18f, x + 55f, groundY - 15f, paint)
                    }
                }
                backdropKey == "volcanic" -> {
                    paint.color = 0xFF1E0A12.toInt()
                    c.drawRect(x + 16f, groundY - 9f, x + 34f, groundY, paint)
                    c.drawRect(x + 21f, groundY - 13f, x + 30f, groundY - 9f, paint)
                    if (r1 > 0.52f) {
                        paint.color = 0xFFFF7828.toInt()
                        c.drawRect(x + 24f, groundY - 7f, x + 26f, groundY - 2f, paint)
                    }
                }
                backdropKey == "neon" -> {
                    paint.color = 0xFF180936.toInt()
                    c.drawRect(x + 8f, groundY - 9f, x + 11f, groundY, paint)
                    c.drawRect(x + 52f, groundY - 9f, x + 55f, groundY, paint)
                    c.drawRect(x + 6f, groundY - 7f, x + 58f, groundY - 5f, paint)
                    val on = ((engine.elapsed * 5f).toInt() + i) % 2 == 0
                    paint.color = if (on) 0xFF00F5FF.toInt() else 0xFFFF2E97.toInt()
                    c.drawRect(x + 8f, groundY - 10f, x + 11f, groundY - 8f, paint)
                    c.drawRect(x + 52f, groundY - 10f, x + 55f, groundY - 8f, paint)
                }
                backdropKey == "atlantis" -> {
                    val sway = (sin((engine.elapsed * 2.4f + i).toDouble()) * 2.0).roundToInt().toFloat()
                    paint.color = 0xFF0F4A5C.toInt()
                    c.drawRect(x + 22f, groundY - 7f, x + 25f, groundY, paint)
                    c.drawRect(x + 22f + sway, groundY - 15f, x + 25f + sway, groundY - 7f, paint)
                    c.drawRect(x + 22f + sway * 2f, groundY - 21f, x + 24f + sway * 2f, groundY - 15f, paint)
                    if (r1 > 0.5f) {
                        paint.color = 0xFF58F8E8.toInt()
                        c.drawRect(x + 48f, groundY - 4f, x + 54f, groundY - 2f, paint)
                    }
                }
                backdropKey == "clockwork" -> {
                    paint.color = 0xFF3E2416.toInt()
                    c.drawRect(x + 10f, groundY - 8f, x + 54f, groundY - 5f, paint)
                    c.drawRect(x + 14f, groundY - 8f, x + 17f, groundY, paint)
                    c.drawRect(x + 44f, groundY - 8f, x + 47f, groundY, paint)
                    paint.color = 0xFFC89242.toInt()
                    c.drawRect(x + 10f, groundY - 8f, x + 54f, groundY - 7f, paint)
                }
                else -> {
                    val bob = (sin((engine.elapsed * 2.8f + i).toDouble()) * 2.0).roundToInt().toFloat()
                    paint.color = 0xFF4C2888.toInt()
                    c.drawRect(x + 26f, groundY - 13f + bob, x + 32f, groundY - 4f + bob, paint)
                    paint.color = 0xFF78F0FF.toInt()
                    c.drawRect(x + 28f, groundY - 15f + bob, x + 30f, groundY - 4f + bob, paint)
                }
            }
        }
    }

    private fun drawSeamlessArtBackdrop(
        c: Canvas,
        engine: GameEngine,
        biome: MutableBiomePalette,
        backdropKey: String,
        bmp: Bitmap,
        worldLeft: Float,
        worldTop: Float,
        worldRight: Float,
        groundY: Float,
    ) {
        val left = worldLeft - 8f
        val top = worldTop - 8f
        val right = worldRight + 8f
        val spanH = (groundY - top).coerceAtLeast(1f)

        // Fill sky behind/above image for ultra-tall portrait aspect ratios
        paint.color = biome.skyTop
        c.drawRect(left, top, right, groundY, paint)

        val aspect = bmp.width.toFloat() / bmp.height.toFloat()
        val drawH = max(spanH, 232f)
        val drawW = (drawH * aspect).roundToInt().toFloat().coerceAtLeast(1f)
        val drawY = groundY - drawH
        // True non-mirrored seamless panorama scrolling at 0.10x (zero Rorschach mirror seams!)
        val scroll = engine.scrollX * 0.10f
        val firstTile = floor((left + scroll) / drawW).toInt() - 1
        val lastTile = ceil((right + scroll) / drawW).toInt() + 1

        c.save()
        c.clipRect(left, top, right, groundY)

        for (t in firstTile..lastTile) {
            val x = (t * drawW - scroll).roundToInt().toFloat()
            backdropDst.set(x, drawY, x + drawW + 1f, drawY + drawH)
            c.drawBitmap(bmp, null, backdropDst, backdropPaint)
        }

        // Smooth Day/Night atmospheric tinting (skip for vivid Christmas theme)
        val nightFactor = engine.nightFactor()
        if (!engine.christmasTheme && nightFactor > 0.04f) {
            val alpha = (nightFactor * 0.44f * 255f).roundToInt().coerceIn(0, 255)
            paint.color = Color.argb(alpha, 8, 10, 32)
            c.drawRect(left, top, right, groundY, paint)
        }

        // Fast 0.52x trackside silhouette props right behind groundY for true multi-plane parallax depth
        drawTracksideParallaxProps(c, engine, backdropKey, left, right, groundY)

        // Subtle horizon contrast scrim right above groundY so sprites & hazards stay razor-sharp
        if (lastScrimGroundY != groundY) {
            lastScrimGroundY = groundY
            scrimPaint.shader = LinearGradient(
                0f,
                groundY - 40f,
                0f,
                groundY,
                0x00080C1C,
                0x4A080C1C,
                Shader.TileMode.CLAMP,
            )
        }
        c.drawRect(left, groundY - 40f, right, groundY, scrimPaint)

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
        )
        val backdropBmp = artAssets?.getBackdrop(backdropKey)
        if (backdropBmp != null && !backdropBmp.isRecycled && backdropBmp.width > 0 && backdropBmp.height > 0) {
            drawSeamlessArtBackdrop(c, engine, biome, backdropKey, backdropBmp, worldLeft, worldTop, worldRight, groundY)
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
        if (engine.christmasTheme) {
            out.copyFrom(CHRISTMAS_BIOME_PALETTE)
            return
        }
        if (engine.winterTheme) {
            out.copyFrom(WINTER_BIOME_PALETTE)
            return
        }
        val currIdx = engine.zoneIndex % BIOMES.size
        val nextIdx = (currIdx + 1) % BIOMES.size
        val curr = BIOMES[currIdx]
        val next = BIOMES[nextIdx]
        val zoneProgress = (engine.distance % 400f) / 400f
        if (zoneProgress < 0.85f || engine.phase == GamePhase.TITLE || engine.odysseyStage > 0) {
            out.copyFrom(curr)
            return
        }
        val t = ((zoneProgress - 0.85f) / 0.15f).coerceIn(0f, 1f)
        // Quantize underground masonry blend into 8 discrete steps to avoid per-frame brick shader churn
        val brickT = (t * 8f).roundToInt() / 8f
        out.skyTop = blendColor(curr.skyTop, next.skyTop, t)
        out.skyMid = blendColor(curr.skyMid, next.skyMid, t)
        out.skyHorizon = blendColor(curr.skyHorizon, next.skyHorizon, t)
        out.celestialType = curr.celestialType
        out.celestialColor = blendColor(curr.celestialColor, next.celestialColor, t)
        out.starAlpha = curr.starAlpha + (next.starAlpha - curr.starAlpha) * t
        out.cloudMain = blendColor(curr.cloudMain, next.cloudMain, t)
        out.cloudShadow = blendColor(curr.cloudShadow, next.cloudShadow, t)
        out.farMountain = blendColor(curr.farMountain, next.farMountain, t)
        out.nearHill = blendColor(curr.nearHill, next.nearHill, t)
        out.ruinColor = blendColor(curr.ruinColor, next.ruinColor, t)
        out.ruinHighlight = blendColor(curr.ruinHighlight, next.ruinHighlight, t)
        out.grassTop = blendColor(curr.grassTop, next.grassTop, t)
        out.grassTrim = blendColor(curr.grassTrim, next.grassTrim, t)
        out.dirtMain = blendColor(curr.dirtMain, next.dirtMain, brickT)
        out.dirtDark = blendColor(curr.dirtDark, next.dirtDark, brickT)
        out.dirtAccent = blendColor(curr.dirtAccent, next.dirtAccent, brickT)
        out.weather = curr.weather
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
        val a = (Color.alpha(c1) + (Color.alpha(c2) - Color.alpha(c1)) * f).toInt()
        val r = (Color.red(c1) + (Color.red(c2) - Color.red(c1)) * f).toInt()
        val g = (Color.green(c1) + (Color.green(c2) - Color.green(c1)) * f).toInt()
        val b = (Color.blue(c1) + (Color.blue(c2) - Color.blue(c1)) * f).toInt()
        return Color.argb(a, r, g, b)
    }
}
