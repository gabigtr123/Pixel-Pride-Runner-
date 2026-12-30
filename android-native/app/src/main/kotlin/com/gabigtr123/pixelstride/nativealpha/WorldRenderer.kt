package com.gabigtr123.pixelstride.nativealpha

import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Shader
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Renders the canonical gameplay world: viewport transform, 16-slot quantized brick shader ring cache,
 * ground, personal-best flag, platforms, collectibles, hazards, boss, pet, hero, particles,
 * floating score popups, foreground weather precipitation, and screen-edge status borders.
 */
internal class WorldRenderer(
    private val ui: PixelUiToolkit,
    private val parallax: ParallaxRenderer,
) {
    private val illustratedEffects = IllustratedEffectsRenderer()
    private val world3D = World3DRenderer(ui, parallax)

    fun releaseTransientCaches() {
        world3D.releaseTransientCaches()
    }
    // Bounded brick BitmapShader ring cache (quantized biome blends + static biomes -> zero steady-state churn)
    private val brickPaint = Paint().apply {
        isAntiAlias = false
        isFilterBitmap = false
    }
    private val brickMatrix = Matrix()
    private var cachedBrickMain = 0
    private var cachedBrickDark = 0
    private var cachedBrickAccent = 0
    private var brickShader: BitmapShader? = null
    private val brickCacheMain = IntArray(BRICK_CACHE_SIZE)
    private val brickCacheDark = IntArray(BRICK_CACHE_SIZE)
    private val brickCacheAccent = IntArray(BRICK_CACHE_SIZE)
    private val brickCacheShaders = arrayOfNulls<BitmapShader>(BRICK_CACHE_SIZE)
    private var brickCacheCount = 0
    private var brickCacheNextEvict = 0
    private val brickScratchPixels = IntArray(32 * 32)

    private var plasticBrickShader: BitmapShader? = null
    private val plasticBrickPaint = Paint().apply {
        isAntiAlias = false
        isFilterBitmap = false
    }

    companion object {
        private const val BRICK_CACHE_SIZE = 16
        private val PLATFORM_BULB_COLORS = intArrayOf(
            0xFFFF3848.toInt(),
            0xFFFFE858.toInt(),
            0xFF48E888.toInt(),
            0xFF58E8FF.toInt(),
        )
        private val PLASTIC_BODIES = intArrayOf(
            0xFFE02828.toInt(),
            0xFF1E6CE0.toInt(),
            0xFFF8C818.toInt(),
            0xFF24B444.toInt(),
            0xFFF47818.toInt(),
            0xFFF2F5FA.toInt(),
        )
        private val PLASTIC_HIGHLIGHTS = intArrayOf(
            0xFFFF847C.toInt(),
            0xFF74B8FF.toInt(),
            0xFFFFF6A8.toInt(),
            0xFF7CF494.toInt(),
            0xFFFFC078.toInt(),
            0xFFFFFFFF.toInt(),
        )
        private val PLASTIC_SHADOWS = intArrayOf(
            0xFF8C1414.toInt(),
            0xFF103C88.toInt(),
            0xFFA87408.toInt(),
            0xFF126824.toInt(),
            0xFF9C4208.toInt(),
            0xFF9CB0C8.toInt(),
        )

        fun computeWorldOffsetY(
            vw: Float,
            vh: Float,
            isPortrait: Boolean,
            engine: GameEngine,
            scale: Float,
        ): Float {
            val base = (vh - engine.worldHeight * scale) / 2f
            // On shorter portrait screens (16:9 / 4:3 tablets / square foldables), nudge the Title diorama up so
            // the running hero stands cleanly above the START RUN arcade deck instead of getting occluded behind it.
            if (isPortrait && engine.phase == GamePhase.TITLE) {
                val aspect = vh / vw
                if (aspect < 1.95f) {
                    val lift = ((1.95f - aspect) * 0.24f * vh).coerceIn(0f, 0.14f * vh)
                    return base - lift
                }
            }
            return base
        }
    }

    fun renderWorldAndEdgeBorders(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
    ) {
        val isPortrait = vh >= vw
        val scale = minOf(vw / engine.worldWidth, vh / engine.worldHeight)

        if (engine.render3D) {
            world3D.renderWorld3D(c, vw, vh, engine)
        } else {
            val visibleWorldW = vw / scale
            val visibleWorldH = vh / scale
            val offsetX = (vw - engine.worldWidth * scale) / 2f
            val offsetY = computeWorldOffsetY(vw, vh, isPortrait, engine, scale)

            c.save()
            c.translate(offsetX, offsetY)
            c.scale(scale, scale)

            // v8.0 Dynamic Camera: subtle Title diorama zoom -> Playing sweep + look-ahead + altitude + micro-zoom punch
            val cam = engine.cameraController
            val titleBlend = 1f - cam.launchProgress.coerceIn(0f, 1f)
            val dioramaZoom = 1f + titleBlend * 0.032f
            val effectiveZoom = (cam.zoom * dioramaZoom).coerceIn(0.95f, 1.07f)
            if (abs(effectiveZoom - 1f) > 0.001f) {
                val pivotX = engine.worldWidth * 0.36f
                val pivotY = engine.worldHeight * 0.56f
                c.translate(pivotX, pivotY)
                c.scale(effectiveZoom, effectiveZoom)
                c.translate(-pivotX, -pivotY)
            }
            c.translate(-cam.lookAheadX, cam.offsetY - titleBlend * 3f)

            if ((engine.phase == GamePhase.PLAYING || engine.phase == GamePhase.GAME_OVER) && engine.screenShake > 0.2f) {
                val sx = ((engine.shakePhase * 90f).toInt() % 3 - 1) * engine.screenShake * 0.5f
                val sy = ((engine.shakePhase * 70f).toInt() % 3 - 1) * engine.screenShake * 0.4f
                c.translate(sx, sy)
            }

            val worldLeft = -offsetX / scale - 56f
            val worldTop = -offsetY / scale - 44f
            val worldRight = worldLeft + visibleWorldW + 112f
            val worldBottom = worldTop + visibleWorldH + 88f
            drawWorld(c, engine, isPortrait, worldLeft, worldTop, worldRight, worldBottom)
            c.restore()
        }

        // Screen-space v8 Speed Lines, Apex Flow Overdrive rim & impact edge pulse
        illustratedEffects.drawScreenSpeedLinesAndFlowRim(c, vw, vh, engine)

        // Exact v3.0.3 screen-edge status borders (Slow-Mo cyan + Low-HP crimson pulse)
        if (engine.phase == GamePhase.PLAYING) {
            val paint = ui.paint
            val borderPx = (3f * scale).coerceAtLeast(4f)
            if (engine.slowMoTimer > 0f) {
                paint.color = Color.argb(56, 104, 224, 255)
                c.drawRect(0f, 0f, vw, borderPx, paint)
                c.drawRect(0f, vh - borderPx, vw, vh, paint)
            }
            if (engine.hp == 1) {
                val pulse = 0.14f + 0.10f * sin(engine.elapsed * 7f)
                paint.color = Color.argb((pulse * 255f).toInt().coerceIn(0, 255), 232, 48, 72)
                val warnPx = (4f * scale).coerceAtLeast(6f)
                c.drawRect(0f, 0f, vw, warnPx, paint)
                c.drawRect(0f, vh - warnPx, vw, vh, paint)
                c.drawRect(0f, 0f, warnPx, vh, paint)
                c.drawRect(vw - warnPx, 0f, vw, vh, paint)
            }
        }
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
        val biome = parallax.resolveBiome(engine)
        val christmasTheme = engine.christmasTheme
        val winterTheme = engine.winterTheme
        val wx = engine.effectiveWeather()
        val isWet = wx == WeatherCondition.RAIN || wx == WeatherCondition.STORM
        val isSnow = winterTheme || christmasTheme || wx == WeatherCondition.SNOW
        val isEmbers = !isWet && !isSnow && wx != WeatherCondition.FOG && biome.weather == "embers"
        val isBubbles = !isWet && !isSnow && wx != WeatherCondition.FOG && biome.weather == "bubbles"

        parallax.drawSkyAndParallax(c, engine, biome, isPortrait, worldLeft, worldTop, worldRight)
        drawGround(c, engine, biome, wx, isWet, isSnow, worldLeft, worldRight, worldBottom)
        illustratedEffects.drawSurfacePatchesAndWetReflection(c, engine, worldLeft, worldRight)
        drawBestDistanceFlag(c, engine, worldLeft, worldRight)
        drawGeysers(c, engine)
        drawPlatforms(c, engine, biome, christmasTheme, isWet, isSnow)
        drawCollectibles(c, engine)
        drawHazards(c, engine, christmasTheme, worldLeft, worldRight)
        drawBossAndProjectiles(c, engine)
        drawPet(c, engine)
        drawGhostRunner(c, engine)
        illustratedEffects.drawContactShadowsAndVerletCloth(c, engine)
        drawHero(c, engine)
        drawParticlesAndPopups(c, engine)
        illustratedEffects.drawAmbientMotesAndImpactRings(c, engine, worldLeft, worldTop, worldRight)
        drawWindGusts(c, engine, worldLeft, worldTop, worldRight)
        drawForegroundWeather(c, engine, wx, isWet, isSnow, isEmbers, isBubbles, worldLeft, worldTop, worldRight)
        illustratedEffects.drawDebrisWeatherAndLighting(c, engine, worldLeft, worldTop, worldRight, worldBottom)
    }

    private fun drawPlasticStudPlate(
        c: Canvas,
        x: Float,
        y: Float,
        w: Float,
        h: Float,
        body: Int,
        hi: Int,
        sh: Int,
    ) {
        val paint = ui.paint
        var sx = x + 2f
        while (sx + 5f <= x + w - 1f) {
            paint.color = sh
            c.drawRect(sx - 1f, y - 3f, sx + 5f, y, paint)
            paint.color = body
            c.drawRect(sx, y - 2f, sx + 4f, y, paint)
            paint.color = hi
            c.drawRect(sx, y - 2f, sx + 2f, y - 1f, paint)
            sx += 8f
        }
        paint.color = sh
        c.drawRect(x - 1f, y - 1f, x + w + 1f, y + h + 1f, paint)
        paint.color = body
        c.drawRect(x, y, x + w, y + h, paint)
        paint.color = hi
        c.drawRect(x, y, x + w - 1f, y + 2f, paint)
        c.drawRect(x, y, x + 1f, y + h - 1f, paint)
        paint.color = Color.argb(64, 0, 0, 0)
        c.drawRect(x, y + h - 2f, x + w, y + h, paint)
    }

    private fun drawGround(
        c: Canvas,
        engine: GameEngine,
        biome: MutableBiomePalette,
        wx: WeatherCondition,
        isWet: Boolean,
        isSnow: Boolean,
        worldLeft: Float,
        worldRight: Float,
        worldBottom: Float,
    ) {
        val paint = ui.paint
        val groundY = engine.groundY

        if (engine.plasticTheme) {
            val pShader = ensurePlasticBrickShader()
            val patternScroll = -(((engine.scrollX % 64f) + 64f) % 64f)
            val startPatX = floor(worldLeft / 64f) * 64f + patternScroll
            brickMatrix.setTranslate(startPatX, groundY + 10f)
            pShader.setLocalMatrix(brickMatrix)
            c.drawRect(worldLeft, groundY + 10f, worldRight, worldBottom, plasticBrickPaint)

            val plateMain = if (isSnow) 0xFFF4FAFF.toInt() else 0xFF24B844.toInt()
            val plateHi = if (isSnow) 0xFFFFFFFF.toInt() else 0xFF7CF898.toInt()
            val plateTrim = if (isSnow) 0xFFA4D8F8.toInt() else 0xFF147A2C.toInt()
            val plateDark = if (isSnow) 0xFF5684B0.toInt() else 0xFF0B461A.toInt()

            val studStep = 8f
            val studOff = -(((engine.scrollX % studStep) + studStep) % studStep)
            var sx = floor(worldLeft / studStep) * studStep + studOff - studStep * 2f
            while (sx < worldRight + studStep) {
                val rx = sx.roundToInt().toFloat()
                paint.color = plateDark
                c.drawRect(rx + 1f, groundY - 3f, rx + 7f, groundY, paint)
                paint.color = plateMain
                c.drawRect(rx + 2f, groundY - 2f, rx + 6f, groundY, paint)
                paint.color = plateHi
                c.drawRect(rx + 2f, groundY - 2f, rx + 4f, groundY - 1f, paint)
                sx += studStep
            }

            paint.color = plateDark
            c.drawRect(worldLeft, groundY, worldRight, groundY + 10f, paint)
            paint.color = plateMain
            c.drawRect(worldLeft, groundY + 1f, worldRight, groundY + 7f, paint)
            paint.color = plateHi
            c.drawRect(worldLeft, groundY + 1f, worldRight, groundY + 2f, paint)
            paint.color = plateTrim
            c.drawRect(worldLeft, groundY + 7f, worldRight, groundY + 9f, paint)
            paint.color = Color.argb(92, 0, 0, 0)
            c.drawRect(worldLeft, groundY + 10f, worldRight, groundY + 12f, paint)
            return
        }

        val neonTheme = engine.neonTheme
        // 7. Rich 32x32 Shaded Stratified Masonry Ground + Swaying Grass Blades + Under-Lip AO Shadow
        paint.color = if (neonTheme) 0xFF090418.toInt() else 0xFF101424.toInt()
        c.drawRect(worldLeft, groundY - 1f, worldRight, groundY + 1f, paint)
        paint.color = if (isSnow) 0xFFF4FAFF.toInt() else biome.grassTop
        c.drawRect(worldLeft, groundY + 1f, worldRight, groundY + 6f, paint)
        // Sunlit specular top rim (electric cyan in Neon mode)
        paint.color = when {
            neonTheme -> 0xFFC8FFFF.toInt()
            isSnow -> 0xFFFFFFFF.toInt()
            else -> Color.argb(86, 255, 255, 225)
        }
        c.drawRect(worldLeft, groundY + 1f, worldRight, groundY + 2f, paint)
        paint.color = if (isSnow) 0xFF9AD4F6.toInt() else biome.grassTrim
        c.drawRect(worldLeft, groundY + 6f, worldRight, groundY + 9f, paint)
        paint.color = biome.dirtMain
        c.drawRect(worldLeft, groundY + 9f, worldRight, groundY + 13f, paint)

        val tileSize = 16f
        val patternTile = 32f
        val scrollOffset = -(((engine.scrollX % tileSize) + tileSize) % tileSize)
        val patternScrollOffset = -(((engine.scrollX % patternTile) + patternTile) % patternTile)
        val startTileX = floor(worldLeft / tileSize) * tileSize + scrollOffset
        val startPatternX = floor(worldLeft / patternTile) * patternTile + patternScrollOffset
        val baseTileIndex = floor((engine.scrollX + startTileX) / tileSize).toInt()

        // Single 32x32 shaded stratified masonry BitmapShader drawRect!
        val bShader = ensureBrickShader(biome.dirtMain, biome.dirtDark, biome.dirtAccent)
        brickMatrix.setTranslate(startPatternX, groundY + 12f)
        bShader.setLocalMatrix(brickMatrix)
        c.drawRect(worldLeft, groundY + 12f, worldRight, worldBottom, brickPaint)

        // Under-lip ambient occlusion shadow grounding the turf rim
        paint.color = Color.argb(122, 8, 10, 22)
        c.drawRect(worldLeft, groundY + 9f, worldRight, groundY + 12f, paint)

        val windLean = when {
            engine.windActiveTimer > 0f -> if (engine.windDirection > 0) 1f else -1f
            sin(engine.elapsed * 3.2f) > 0.2f -> 1f
            else -> 0f
        }
        var tx = startTileX - tileSize
        var tIdx = -1
        while (tx < worldRight + tileSize) {
            val worldTile = baseTileIndex + tIdx
            val hTile = (((worldTile * 37) % 13) + 13) % 13
            // Animated swaying grass blades / snow tufts
            if (hTile % 2 == 0) {
                paint.color = if (isSnow) 0xFFFFFFFF.toInt() else biome.grassTop
                val bx = tx + 3f + (hTile % 9)
                c.drawRect(bx, groundY - 2f, bx + 1f, groundY, paint)
                c.drawRect(bx + windLean, groundY - 3f, bx + windLean + 1f, groundY - 2f, paint)
                if (hTile % 4 == 0) {
                    c.drawRect(bx + 3f, groundY - 2f, bx + 4f, groundY, paint)
                }
            }
            // Organic turf overhang notches + shadow
            paint.color = Color.argb(105, 8, 10, 22)
            c.drawRect(tx + 3f, groundY + 11f, tx + 8f, groundY + 13f, paint)
            paint.color = if (isSnow) 0xFFC4E8FF.toInt() else biome.grassTrim
            c.drawRect(tx + 3f, groundY + 9f, tx + 8f, groundY + 11f, paint)
            c.drawRect(tx + 11f, groundY + 9f, tx + 14f, groundY + (if (hTile % 3 == 0) 13f else 11f), paint)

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
    }

    private fun drawBestDistanceFlag(
        c: Canvas,
        engine: GameEngine,
        worldLeft: Float,
        worldRight: Float,
    ) {
        if (engine.phase != GamePhase.PLAYING || engine.runStartBestDistance < GameEngine.BEST_FLAG_MIN_DISTANCE) return
        val flagX = (engine.playerX + engine.playerWidth * 0.5f +
            (engine.runStartBestDistance - engine.distance) * 14f).roundToInt().toFloat()
        if (flagX <= worldLeft - 48f || flagX >= worldRight + 48f) return

        val paint = ui.paint
        val displayPaint = ui.displayPaint
        val groundY = engine.groundY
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

    private fun drawGeysers(c: Canvas, engine: GameEngine) {
        if (engine.geysers.isEmpty()) return
        val paint = ui.paint
        val groundY = engine.groundY
        for (i in 0 until engine.geysers.size) {
            val g = engine.geysers[i]
            val gx = g.x.roundToInt().toFloat()
            val gw = g.width
            // Seafloor vent nozzle embedded at ground line
            paint.color = 0xFF0A1628.toInt()
            c.drawRect(gx - 2f, groundY - 4f, gx + gw + 2f, groundY + 3f, paint)
            paint.color = 0xFF286884.toInt()
            c.drawRect(gx, groundY - 3f, gx + gw, groundY + 2f, paint)
            paint.color = if (g.active) 0xFF78FFF4.toInt() else 0xFF48B8C8.toInt()
            c.drawRect(gx + 3f, groundY - 4f, gx + gw - 3f, groundY - 1f, paint)

            if (g.active) {
                // Rising cyan bubble updraft column
                val colH = 116f
                val colTop = groundY - colH
                paint.color = Color.argb(56, 72, 240, 232)
                c.drawRect(gx + 2f, colTop, gx + gw - 2f, groundY - 3f, paint)
                paint.color = Color.argb(92, 168, 255, 250)
                c.drawRect(gx + 6f, colTop + 6f, gx + gw - 6f, groundY - 3f, paint)
                // Animated rising pixel bubble rings & upward draft streaks
                for (b in 0 until 7) {
                    val prog = (engine.elapsed * 2.6f + b * 0.145f + i * 0.23f) % 1f
                    val by = (groundY - 6f - prog * (colH - 8f)).roundToInt().toFloat()
                    val sway = (sin(engine.elapsed * 8f + b * 1.7f) * 3f).roundToInt().toFloat()
                    val bx = (gx + 4f + ((b * 7) % (gw.toInt() - 8).coerceAtLeast(4)) + sway).roundToInt().toFloat()
                    val sz = if (b % 2 == 0) 4f else 3f
                    paint.color = Color.argb(210, 136, 252, 248)
                    c.drawRect(bx, by, bx + sz, by + sz, paint)
                    paint.color = 0xFFFFFFFF.toInt()
                    c.drawRect(bx + 1f, by + 1f, bx + 2f, by + 2f, paint)
                }
            } else {
                // Subtle vent ripples while recharging
                for (r in 0 until 3) {
                    val prog = (engine.elapsed * 1.4f + r * 0.33f) % 1f
                    val ry = (groundY - 5f - prog * 18f).roundToInt().toFloat()
                    val rx = (gx + 5f + r * ((gw - 12f) * 0.5f)).roundToInt().toFloat()
                    val a = ((1f - prog) * 145f).toInt().coerceIn(0, 255)
                    paint.color = Color.argb(a, 120, 248, 240)
                    c.drawRect(rx, ry, rx + 2f, ry + 2f, paint)
                }
            }
        }
    }

    private fun drawPlatforms(
        c: Canvas,
        engine: GameEngine,
        biome: MutableBiomePalette,
        christmasTheme: Boolean,
        isWet: Boolean,
        isSnow: Boolean,
    ) {
        val paint = ui.paint
        for (i in 0 until engine.platforms.size) {
            val plat = engine.platforms[i]
            val shakeX = if (plat.crumbling && !plat.collapsed) {
                (sin(engine.elapsed * 58f + plat.id) * 1.6f).roundToInt().toFloat()
            } else {
                0f
            }
            val px = plat.x.roundToInt().toFloat() + shakeX
            val py = plat.y.roundToInt().toFloat()

            if (plat.kind == PlatformKind.MOVING) {
                val pulse = ((engine.elapsed * 8f).toInt() % 2) == 0
                val glowCol = if (pulse) 0xFF78F4FF.toInt() else 0xFF38C8E8.toInt()
                // Subtle underside thruster glow
                paint.color = Color.argb(95, 88, 232, 255)
                c.drawRect(px + 6f, py + plat.height, px + plat.width - 6f, py + plat.height + 3f, paint)
                // Dark outline + metallic body
                paint.color = 0xFF101428.toInt()
                c.drawRect(px - 1f, py - 1f, px + plat.width + 1f, py + plat.height + 1f, paint)
                paint.color = 0xFF283864.toInt()
                c.drawRect(px, py, px + plat.width, py + plat.height, paint)
                paint.color = glowCol
                c.drawRect(px, py, px + plat.width, py + 2.5f, paint)
                // Glowing chevron end-caps indicating moving platform
                val chevCol = if (pulse) 0xFFFFE868.toInt() else 0xFF78F4FF.toInt()
                paint.color = chevCol
                // Left chevron "<"
                c.drawRect(px + 2f, py + 4f, px + 4f, py + 6f, paint)
                c.drawRect(px + 4f, py + 3f, px + 6f, py + 4f, paint)
                c.drawRect(px + 4f, py + 6f, px + 6f, py + 7f, paint)
                // Right chevron ">"
                val rxEnd = px + plat.width - 2f
                c.drawRect(rxEnd - 2f, py + 4f, rxEnd, py + 6f, paint)
                c.drawRect(rxEnd - 4f, py + 3f, rxEnd - 2f, py + 4f, paint)
                c.drawRect(rxEnd - 4f, py + 6f, rxEnd - 2f, py + 7f, paint)
                // Center glowing energy core dots
                val midX = px + plat.width * 0.5f
                paint.color = 0xFFFFFFFF.toInt()
                c.drawRect(midX - 5f, py + 4f, midX - 2f, py + 6f, paint)
                c.drawRect(midX + 2f, py + 4f, midX + 5f, py + 6f, paint)
                continue
            }

            if (plat.kind == PlatformKind.ZIP_RAIL) {
                val activeGrind = engine.grinding && engine.activeRailId == plat.id
                // Overhead brass/neon grind rail + end pylons
                paint.color = 0xFF121020.toInt()
                c.drawRect(px - 2f, py - 2f, px + plat.width + 2f, py + plat.height + 2f, paint)
                // Brass rail bar
                paint.color = if (activeGrind) 0xFFFFF498.toInt() else 0xFFE8B444.toInt()
                c.drawRect(px, py, px + plat.width, py + 2.5f, paint)
                // Neon cyan grind conduit underneath
                paint.color = if (activeGrind) 0xFF78FFF8.toInt() else 0xFF38C8E8.toInt()
                c.drawRect(px + 2f, py + 2.5f, px + plat.width - 2f, py + plat.height - 1f, paint)
                // End-cap brass brackets
                paint.color = 0xFF9C5C24.toInt()
                c.drawRect(px - 1f, py - 2f, px + 4f, py + plat.height + 2f, paint)
                c.drawRect(px + plat.width - 4f, py - 2f, px + plat.width + 1f, py + plat.height + 2f, paint)
                // Scrolling energy pulse nodes along the rail
                val pulseShift = ((engine.elapsed * 42f).toInt() % 18).toFloat()
                paint.color = 0xFFFFFFFF.toInt()
                var nx = px + 4f + pulseShift
                while (nx < px + plat.width - 6f) {
                    c.drawRect(nx, py + 1f, nx + 4f, py + 2.5f, paint)
                    nx += 18f
                }
                continue
            }

            if (plat.kind == PlatformKind.SPRING) {
                val bounceLift = if (plat.springAnimTimer > 0f) {
                    (sin((plat.springAnimTimer / 0.35f) * PI.toFloat()) * 5f).roundToInt().toFloat()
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

            if (engine.plasticTheme) {
                val cIdx = abs(plat.id) % 4
                drawPlasticStudPlate(c, px, py, plat.width, plat.height, PLASTIC_BODIES[cIdx], PLASTIC_HIGHLIGHTS[cIdx], PLASTIC_SHADOWS[cIdx])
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
                val phaseShift = (engine.elapsed * 4f).toInt()
                var lx = px + 6f
                var lIdx = 0
                while (lx < px + plat.width - 4f) {
                    paint.color = 0xFF143C28.toInt()
                    c.drawRect(lx, py + plat.height, lx + 2f, py + plat.height + 1f, paint)
                    paint.color = PLATFORM_BULB_COLORS[(lIdx + phaseShift) % PLATFORM_BULB_COLORS.size]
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
    }

    private fun drawCollectibles(c: Canvas, engine: GameEngine) {
        val paint = ui.paint
        for (i in 0 until engine.collectibles.size) {
            val col = engine.collectibles[i]
            val cy = col.y + sin(col.bobPhase) * 2.5f
            val cx = (col.x - 6f).roundToInt().toFloat()
            val drawY = (cy - 6f).roundToInt().toFloat()
            if (engine.plasticTheme && col.type == CollectibleType.COIN) {
                // Iconic shiny 1x1 gold LEGO stud!
                paint.color = 0xFF8C5808.toInt()
                c.drawRect(cx + 1f, drawY + 2f, cx + 11f, drawY + 10f, paint)
                c.drawRect(cx + 2f, drawY + 1f, cx + 10f, drawY + 11f, paint)
                paint.color = 0xFFFFD618.toInt()
                c.drawRect(cx + 2f, drawY + 2f, cx + 10f, drawY + 10f, paint)
                paint.color = 0xFFE8A410.toInt()
                c.drawRect(cx + 3f, drawY + 3f, cx + 9f, drawY + 9f, paint)
                paint.color = 0xFFFFD618.toInt()
                c.drawRect(cx + 4f, drawY + 4f, cx + 8f, drawY + 8f, paint)
                paint.color = 0xFFFFFFFF.toInt()
                c.drawRect(cx + 3f, drawY + 2f, cx + 5f, drawY + 4f, paint)
                continue
            }
            if (col.type == CollectibleType.GIFT) {
                val glowA = (44f + 30f * sin(engine.elapsed * 6f + col.bobPhase)).toInt().coerceIn(20, 90)
                paint.color = Color.argb(glowA, 255, 224, 92)
                c.drawRect(cx - 2f, drawY - 2f, cx + 17f, drawY + 17f, paint)
            } else if (col.type == CollectibleType.STAR_COIN) {
                val glowA = (62f + 42f * sin(engine.elapsed * 8f + col.bobPhase)).toInt().coerceIn(28, 120)
                paint.color = Color.argb(glowA, 255, 232, 92)
                c.drawRect(cx - 3f, drawY - 3f, cx + 19f, drawY + 18f, paint)
                if (((engine.elapsed * 10f + i).toInt() % 2) == 0) {
                    paint.color = 0xFFFFFFFF.toInt()
                    c.drawRect(cx - 2f, drawY - 2f, cx + 1f, drawY, paint)
                    c.drawRect(cx + 15f, drawY + 14f, cx + 18f, drawY + 16f, paint)
                }
                PixelSprites.drawCollectible(c, col.type, cx - 1f, drawY - 1f, 1.35f, col.bobPhase)
                continue
            } else if (col.type == CollectibleType.BOOST_RING) {
                val rCx = col.x.roundToInt().toFloat()
                val rCy = cy.roundToInt().toFloat()
                val pulse = 0.72f + 0.28f * sin(engine.elapsed * 9f + col.bobPhase)
                val sp = ui.strokePaint
                sp.color = Color.argb((110f * pulse).toInt().coerceIn(30, 140), 88, 240, 255)
                sp.strokeWidth = 3.8f
                c.drawOval(rCx - 8.5f, rCy - 13.5f, rCx + 8.5f, rCy + 13.5f, sp)
                sp.color = 0xFFFFE05C.toInt()
                sp.strokeWidth = 2.2f
                c.drawOval(rCx - 7f, rCy - 12f, rCx + 7f, rCy + 12f, sp)
                sp.color = 0xFFFFFFFF.toInt()
                sp.strokeWidth = 1.0f
                c.drawOval(rCx - 5.2f, rCy - 10f, rCx + 5.2f, rCy + 10f, sp)
                val shift = sin(engine.elapsed * 12f + col.bobPhase) * 1.5f
                paint.color = 0xFF78F8FF.toInt()
                c.drawRect(rCx - 2f + shift, rCy - 3f, rCx + shift, rCy - 1f, paint)
                c.drawRect(rCx + shift, rCy - 1f, rCx + 2f + shift, rCy + 1f, paint)
                c.drawRect(rCx - 2f + shift, rCy + 1f, rCx + shift, rCy + 3f, paint)
                continue
            }
            PixelSprites.drawCollectible(c, col.type, cx, drawY, 1.25f, col.bobPhase)
        }
    }

    private fun drawHazards(
        c: Canvas,
        engine: GameEngine,
        christmasTheme: Boolean,
        worldLeft: Float,
        worldRight: Float,
    ) {
        val paint = ui.paint
        val warningX = minOf(engine.worldWidth - 18f, worldRight - 22f).coerceAtLeast(worldLeft + 10f)
        for (i in 0 until engine.hazards.size) {
            val hz = engine.hazards[i]
            val hx = hz.x.roundToInt().toFloat()
            val hy = hz.y.roundToInt().toFloat()
            when (hz.type) {
                HazardType.SPIKE -> {
                    if (engine.plasticTheme) {
                        // Translucent red/orange LEGO 1x1 plastic cone piece!
                        paint.color = 0xFF181C2E.toInt()
                        c.drawRect(hx, hy + 11f, hx + 14f, hy + 15f, paint)
                        paint.color = 0xFF8C1014.toInt()
                        c.drawRect(hx + 1f, hy + 7f, hx + 13f, hy + 12f, paint)
                        c.drawRect(hx + 3f, hy + 3f, hx + 11f, hy + 7f, paint)
                        c.drawRect(hx + 5f, hy, hx + 9f, hy + 3f, paint)
                        paint.color = 0xFFF02828.toInt()
                        c.drawRect(hx + 2f, hy + 8f, hx + 12f, hy + 11f, paint)
                        c.drawRect(hx + 4f, hy + 4f, hx + 10f, hy + 8f, paint)
                        paint.color = 0xFFFF6C24.toInt()
                        c.drawRect(hx + 5f, hy + 1f, hx + 9f, hy + 4f, paint)
                        paint.color = 0xFFFFF4C8.toInt()
                        c.drawRect(hx + 3f, hy + 8f, hx + 5f, hy + 11f, paint)
                        c.drawRect(hx + 4f, hy + 4f, hx + 6f, hy + 7f, paint)
                    } else {
                        PixelSprites.drawSpike(c, hx - 1f, hy - 1f, 1.25f, christmasTheme)
                    }
                }
                HazardType.HOPPER -> {
                    if (hz.stomped) {
                        c.save()
                        c.translate(hx + hz.width * 0.5f, hy + hz.height * 0.5f)
                        c.scale(1f, -1f)
                        PixelSprites.drawHopper(c, -hz.width * 0.5f, -hz.height * 0.5f, 1.3f, 0f, christmasTheme)
                        c.restore()
                    } else {
                        val crouchY = if (hz.telegraphTimer > 0f) hy + 3f else hy + 1f
                        PixelSprites.drawHopper(c, hx - 2f, crouchY, 1.3f, hz.animPhase, christmasTheme)
                    }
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
                    } else if (hz.stomped) {
                        c.save()
                        c.translate(hx + hz.width * 0.5f, hy + hz.height * 0.5f)
                        c.scale(1f, -1f)
                        PixelSprites.drawSwooper(c, -hz.width * 0.5f, -hz.height * 0.5f, 1.25f, 0f, christmasTheme)
                        c.restore()
                    } else {
                        PixelSprites.drawSwooper(c, hx - 3f, hy, 1.25f, hz.animPhase, christmasTheme)
                    }
                }
                HazardType.FLAME -> {
                    // Anchor brazier / chimney hearth to (hy + hz.height) so defeated hazards tumble cleanly!
                    val baseY = hy + hz.height
                    paint.color = 0xFF141628.toInt()
                    c.drawRect(hx, baseY - 12f, hx + 16f, baseY, paint)
                    if (christmasTheme) {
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
    }

    private fun drawBossAndProjectiles(c: Canvas, engine: GameEngine) {
        val paint = ui.paint
        val groundY = engine.groundY

        // 10. Active Mini-Boss (ground shadow + Omega 3-phase aura + enraged/telegraph aura + flashing "!" badge + 2x pixel sprite)
        engine.activeBoss?.let { boss ->
            val bx = boss.x.roundToInt().toFloat()
            val by = boss.y.roundToInt().toFloat()
            paint.color = Color.argb(115, 12, 14, 30)
            c.drawRect(bx + 4f, groundY - 2f, bx + boss.width - 4f, groundY + 2f, paint)

            // OMEGA ECLIPSE 3-phase escalating cosmic aura & orbiting shards
            if (boss.kind == BossKind.OMEGA_ECLIPSE) {
                val bCx = bx + boss.width * 0.5f
                val bCy = by + boss.height * 0.5f
                val phase = boss.omegaPhase.coerceIn(1, 3)
                val auraR = 20f + phase * 4f + sin(engine.elapsed * (5f + phase * 2.5f)) * 2.5f
                val auraCol = when (phase) {
                    3 -> Color.argb(92, 255, 224, 104)
                    2 -> Color.argb(78, 255, 88, 216)
                    else -> Color.argb(66, 136, 72, 232)
                }
                paint.color = auraCol
                c.drawRect(bCx - auraR, bCy - auraR, bCx + auraR, bCy + auraR, paint)
                if (phase >= 2) {
                    val innerR = auraR * 0.72f
                    paint.color = if (phase == 3) Color.argb(120, 255, 92, 216) else Color.argb(85, 120, 244, 255)
                    c.drawRect(bCx - innerR, bCy - innerR, bCx + innerR, bCy + innerR, paint)
                }
                val moteCount = phase * 2
                val spinSpeed = 3.2f + phase * 1.6f
                for (m in 0 until moteCount) {
                    val a = engine.elapsed * spinSpeed + m * (2f * PI.toFloat() / moteCount)
                    val mx = (bCx + cos(a) * (auraR + 2f)).roundToInt().toFloat()
                    val my = (bCy + sin(a) * (auraR * 0.85f)).roundToInt().toFloat()
                    paint.color = when {
                        phase == 3 && m % 2 == 0 -> 0xFFFFFFFF.toInt()
                        m % 2 == 0 -> 0xFFFFE868.toInt()
                        else -> 0xFF78F4FF.toInt()
                    }
                    c.drawRect(mx - 2f, my - 2f, mx + 2f, my + 2f, paint)
                }
            }

            if (boss.enraged) {
                val pulse = if (((engine.elapsed * 14f).toInt() % 2) == 0) 115 else 72
                paint.color = if (boss.kind == BossKind.FROST_KRAMPUS) {
                    Color.argb(pulse, 120, 232, 255)
                } else {
                    Color.argb(pulse, 255, 48, 168)
                }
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
                boss.kind == BossKind.ABYSS_KRAKEN -> 0xFF58F8E8.toInt()
                boss.kind == BossKind.CHRONO_AUTOMATON -> 0xFFFFE05C.toInt()
                boss.kind == BossKind.OMEGA_ECLIPSE -> if (boss.omegaPhase >= 3) 0xFFFFE868.toInt() else 0xFFFF58D8.toInt()
                boss.enraged -> 0xFFFF38C8.toInt()
                else -> 0xFFFF4868.toInt()
            }
            val fill = (boss.hp.toFloat() / boss.maxHp.toFloat()).coerceIn(0f, 1f)
            c.drawRect(barX + 1f, barY + 1f, barX + 1f + (barW - 2f) * fill, barY + 4f, paint)
        }

        // 10b. Boss Projectiles (spinning brass gear-saws when returning, icy frost ornaments for Krampus, plasma orbs otherwise)
        val krampusActive = engine.activeBoss?.kind == BossKind.FROST_KRAMPUS
        for (i in 0 until engine.bossProjectiles.size) {
            val proj = engine.bossProjectiles[i]
            val px = proj.x.roundToInt().toFloat()
            val py = proj.y.roundToInt().toFloat()
            val half = (proj.size * 0.5f).roundToInt().toFloat()
            if (proj.returning) {
                val spinAngle = ((engine.elapsed * 420f) + i * 45f) % 360f
                c.save()
                c.translate(px, py)
                c.rotate(spinAngle)
                val toothR = half + 2.5f
                paint.color = 0xFF14101C.toInt()
                c.drawRect(-toothR - 1f, -2.5f, toothR + 1f, 2.5f, paint)
                c.drawRect(-2.5f, -toothR - 1f, 2.5f, toothR + 1f, paint)
                c.drawRect(-half - 1f, -half - 1f, half + 1f, half + 1f, paint)
                paint.color = if (proj.reversed) 0xFFFF7838.toInt() else 0xFFE8B444.toInt()
                c.drawRect(-toothR, -1.5f, toothR, 1.5f, paint)
                c.drawRect(-1.5f, -toothR, 1.5f, toothR, paint)
                c.drawRect(-half, -half, half, half, paint)
                paint.color = if (proj.reversed) 0xFFFFF4A8.toInt() else 0xFF58F0FF.toInt()
                c.drawRect(-2f, -2f, 2f, 2f, paint)
                c.restore()
                continue
            }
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
    }

    private fun drawPet(c: Canvas, engine: GameEngine) {
        if (engine.pet == PetId.NONE) return
        val paint = ui.paint
        val strokePaint = ui.strokePaint
        val groundY = engine.groundY

        val petScale = 1.25f
        val petX = (engine.playerX - 18f).roundToInt().toFloat()
        val petY = when (engine.pet) {
            PetId.FOX -> {
                paint.color = Color.argb(90, 12, 14, 30)
                c.drawRect(petX + 1f, groundY - 1f, petX + 11f, groundY + 1f, paint)
                (groundY - 11.5f - abs(sin(engine.elapsed * 11f)) * 4f).roundToInt().toFloat()
            }
            PetId.CYBER_CAT -> {
                paint.color = Color.argb(80, 16, 40, 56)
                c.drawRect(petX + 1f, groundY - 1f, petX + 12f, groundY + 1f, paint)
                (engine.playerY + 4f + sin(engine.elapsed * 9.5f) * 2.5f).roundToInt().toFloat()
                    .coerceAtMost(groundY - 12f)
            }
            PetId.OWL -> (engine.playerY - 13f + sin(engine.elapsed * 6.5f) * 3.5f).roundToInt().toFloat()
            PetId.DRAGON -> (engine.playerY - 11f + sin(engine.elapsed * 7.5f) * 4f).roundToInt().toFloat()
            PetId.REINDEER -> (engine.playerY - 12f + sin(engine.elapsed * 7.2f) * 3.5f).roundToInt().toFloat()
            PetId.PHOENIX -> (engine.playerY - 14f + sin(engine.elapsed * 8.2f) * 3.5f).roundToInt().toFloat()
            PetId.NONE -> groundY
        }

        // Phoenix solar orb aura pulsing behind/around pet when triggered
        if (engine.pet == PetId.PHOENIX && engine.phoenixOrbFxTimer > 0f) {
            val frac = (engine.phoenixOrbFxTimer / 0.65f).coerceIn(0f, 1f)
            val rad = 8f + (1f - frac) * 10f
            val cx = petX + 6f
            val cy = petY + 5f
            paint.color = Color.argb((110 * frac).toInt().coerceIn(0, 255), 255, 136, 40)
            c.drawRect(cx - rad, cy - rad, cx + rad, cy + rad, paint)
            val inner = (rad * 0.6f).coerceAtLeast(3f)
            paint.color = Color.argb((185 * frac).toInt().coerceIn(0, 255), 255, 232, 92)
            c.drawRect(cx - inner, cy - inner, cx + inner, cy + inner, paint)
            // Golden orbiting spark pixels
            for (k in 0 until 4) {
                val a = engine.elapsed * 10f + k * (PI.toFloat() * 0.5f)
                val sx = (cx + cos(a) * (rad + 2f)).roundToInt().toFloat()
                val sy = (cy + sin(a) * (rad + 2f)).roundToInt().toFloat()
                paint.color = Color.argb((220 * frac).toInt().coerceIn(0, 255), 255, 248, 192)
                c.drawRect(sx - 1f, sy - 1f, sx + 2f, sy + 2f, paint)
            }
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
        if (engine.pet == PetId.CYBER_CAT && engine.cyberCatParryFxTimer > 0f) {
            val fxFrac = (engine.cyberCatParryFxTimer / 0.35f).coerceIn(0f, 1f)
            val tx = engine.cyberCatParryTargetX
            val ty = engine.cyberCatParryTargetY
            strokePaint.color = Color.argb((235 * fxFrac).toInt().coerceIn(0, 255), 104, 240, 216)
            strokePaint.strokeWidth = 3.2f
            c.drawLine(petX + 10f, petY + 5f, tx, ty, strokePaint)
            strokePaint.color = Color.argb((255 * fxFrac).toInt().coerceIn(0, 255), 255, 255, 255)
            strokePaint.strokeWidth = 1.3f
            c.drawLine(petX + 10f, petY + 5f, tx, ty, strokePaint)
            // Pixel parry impact cross
            paint.color = Color.argb((220 * fxFrac).toInt().coerceIn(0, 255), 104, 240, 216)
            c.drawRect(tx - 5f, ty - 1.5f, tx + 5f, ty + 1.5f, paint)
            c.drawRect(tx - 1.5f, ty - 5f, tx + 1.5f, ty + 5f, paint)
        }
    }

    private fun drawGhostRunner(c: Canvas, engine: GameEngine) {
        if (!engine.ghostVisible || engine.phase != GamePhase.PLAYING) return
        val paint = ui.paint
        val displayPaint = ui.displayPaint
        val spriteScale = 1.35f
        val onGround = engine.ghostFeetY >= engine.groundY - 2f
        val ghostHero = engine.ghostPlayback?.ghost?.hero ?: engine.hero
        val frame = PixelSprites.heroFrame(
            hero = ghostHero,
            onGround = onGround,
            ducking = engine.ghostDucking,
            animTime = engine.elapsed,
            custom = engine.customHero,
        )
        val spriteW = frame[0].length * spriteScale
        val spriteH = frame.size * spriteScale
        val gx = (engine.ghostScreenX - 1f).roundToInt().toFloat()
        val gy = (engine.ghostFeetY - spriteH).roundToInt().toFloat()
        val gCx = gx + spriteW * 0.5f

        // Translucent cyan shadow on ground
        paint.color = Color.argb(65, 88, 240, 255)
        c.drawRect(gCx - 7f, engine.groundY - 1f, gCx + 7f, engine.groundY + 1f, paint)

        // Subtle cyan dash/grind streaks when ghost is in a special state
        if (engine.ghostSpecial) {
            paint.color = Color.argb(105, 88, 240, 255)
            c.drawRect(gx - 14f, gy + spriteH * 0.35f, gx - 2f, gy + spriteH * 0.35f + 2f, paint)
            c.drawRect(gx - 10f, gy + spriteH * 0.65f, gx - 1f, gy + spriteH * 0.65f + 2f, paint)
        }

        // Translucent cyan ghost silhouette (direct bitmap alpha = 115, zero saveLayerAlpha!)
        PixelSprites.drawGhostHero(
            canvas = c,
            hero = ghostHero,
            x = gx,
            y = gy,
            scale = spriteScale,
            onGround = onGround,
            ducking = engine.ghostDucking,
            animTime = engine.elapsed,
            custom = engine.customHero,
            alpha = 115,
        )

        // Tiny crisp "GHOST" pixel tag above silhouette
        val tagY = gy - 4f
        paint.color = Color.argb(150, 10, 18, 36)
        c.drawRect(gCx - 12f, tagY - 6f, gCx + 12f, tagY + 1f, paint)
        displayPaint.textAlign = Paint.Align.CENTER
        displayPaint.textSize = 4.5f
        displayPaint.color = 0xFF78F4FF.toInt()
        c.drawText("GHOST", gCx, tagY - 1f, displayPaint)
    }

    private fun drawHero(c: Canvas, engine: GameEngine) {
        val paint = ui.paint
        val strokePaint = ui.strokePaint
        val pH = engine.currentPlayerHeight()

        val pCx = (engine.playerX + engine.playerWidth * 0.5f).roundToInt().toFloat()
        val pCy = (engine.playerY + pH * 0.5f).roundToInt().toFloat()

        // Expanding Ground Slam pixel shockwave ring at impact point
        if (engine.slamShockwaveTimer > 0f) {
            val prog = (1f - engine.slamShockwaveTimer / GameEngine.GROUND_SLAM_SHOCKWAVE_DURATION).coerceIn(0f, 1f)
            val curR = 8f + engine.slamShockwaveRadius * prog
            val waveAlpha = ((1f - prog) * 235f).toInt().coerceIn(0, 255)
            val sx = engine.slamShockwaveX.roundToInt().toFloat()
            val sy = engine.slamShockwaveY.roundToInt().toFloat()
            val accentCol = if (engine.effectiveHeroPerk() == HeroId.GOLEM) 0xFFE89848.toInt() else 0xFFFFB848.toInt()
            // Horizontal ground shock band
            paint.color = ui.withAlpha(accentCol, (waveAlpha * 0.65f).toInt())
            c.drawRect(sx - curR, sy - 4f, sx + curR, sy + 2f, paint)
            // Expanding stepped pixel ring brackets (left & right shock crests)
            val crestH = (7f + (1f - prog) * 6f).roundToInt().toFloat()
            paint.color = ui.withAlpha(accentCol, waveAlpha)
            c.drawRect(sx - curR - 2f, sy - crestH, sx - curR + 2f, sy + 1f, paint)
            c.drawRect(sx + curR - 2f, sy - crestH, sx + curR + 2f, sy + 1f, paint)
            // Crisp white inner energy rim
            paint.color = Color.argb(waveAlpha, 255, 248, 208)
            c.drawRect(sx - curR + 2f, sy - 3f, sx - curR + 5f, sy - 1f, paint)
            c.drawRect(sx + curR - 5f, sy - 3f, sx + curR - 2f, sy - 1f, paint)
            // Upper stepped arc pixels to suggest 8-bit shockwave ring
            val arcR = curR * 0.72f
            val arcH = (curR * 0.24f).coerceAtMost(14f)
            paint.color = ui.withAlpha(accentCol, (waveAlpha * 0.75f).toInt())
            c.drawRect(sx - arcR, sy - arcH - 2f, sx + arcR, sy - arcH, paint)
        }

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
        val heroAlpha = if (hurtDimFrame) 110 else 255
        val heroX = (engine.playerX - 1f).roundToInt().toFloat()

        // Pooled kinetic Hero Afterimage Speed Echoes (Dash, Boost Ring, Vault, Slam, Flow)
        for (ai in engine.afterimages.indices) {
            val ghost = engine.afterimages[ai]
            if (!ghost.active || ghost.maxLife <= 0f) continue
            val t = (ghost.life / ghost.maxLife).coerceIn(0f, 1f)
            val gx = (ghost.x - 1f).roundToInt().toFloat()
            val gy = (ghost.y - engine.currentPlayerHeight() - 2f).roundToInt().toFloat()
            PixelSprites.drawHero(
                canvas = c,
                hero = engine.hero,
                x = gx,
                y = gy,
                scale = spriteScale,
                onGround = engine.onGround,
                ducking = ghost.ducking,
                animTime = engine.elapsed,
                custom = engine.customHero,
                hat = engine.hat,
                cape = engine.cape,
                alpha = (t * 96f).toInt().coerceIn(12, 110),
            )
            paint.color = ui.withAlpha(ghost.color, (t * 140f).toInt().coerceIn(16, 160))
            c.drawRect(gx - 5f, gy + 8f, gx + 1f, gy + 10f, paint)
        }

        // Air Dash cyan/accent speed-streak afterimages
        if (engine.dashTimer > 0f) {
            val dashFrac = (engine.dashTimer / GameEngine.AIR_DASH_DURATION).coerceIn(0f, 1f)
            val dashColor = if (engine.hero == HeroId.VOLT) 0xFF58E8FF.toInt() else engine.hero.accentColor
            // Two crisp trailing pixel hero afterimages (direct bitmap alpha, zero saveLayerAlpha!)
            PixelSprites.drawHero(
                canvas = c,
                hero = engine.hero,
                x = heroX - 16f,
                y = spriteY,
                scale = spriteScale,
                onGround = engine.onGround,
                ducking = isDuck,
                animTime = engine.elapsed,
                custom = engine.customHero,
                hat = engine.hat,
                cape = engine.cape,
                alpha = (74 * dashFrac).toInt().coerceIn(20, 90),
            )
            PixelSprites.drawHero(
                canvas = c,
                hero = engine.hero,
                x = heroX - 8f,
                y = spriteY,
                scale = spriteScale,
                onGround = engine.onGround,
                ducking = isDuck,
                animTime = engine.elapsed,
                custom = engine.customHero,
                hat = engine.hat,
                cape = engine.cape,
                alpha = (135 * dashFrac).toInt().coerceIn(35, 150),
            )
            // Horizontal cyan + accent pixel speed streaks
            paint.color = ui.withAlpha(0xFF58E8FF.toInt(), (220 * dashFrac).toInt().coerceIn(0, 255))
            c.drawRect(pCx - 30f, pCy - 8f, pCx - 8f, pCy - 6f, paint)
            c.drawRect(pCx - 24f, pCy + 6f, pCx - 6f, pCy + 8f, paint)
            paint.color = ui.withAlpha(dashColor, (200 * dashFrac).toInt().coerceIn(0, 255))
            c.drawRect(pCx - 34f, pCy - 1f, pCx - 10f, pCy + 1.5f, paint)
            paint.color = Color.argb((235 * dashFrac).toInt().coerceIn(0, 255), 255, 255, 255)
            c.drawRect(pCx - 20f, pCy - 1f, pCx - 8f, pCy + 1f, paint)
        }

        // Ground Slam falling dive streaks while slam is armed mid-air
        if (engine.slamArmed && !engine.onGround) {
            paint.color = Color.argb(190, 255, 184, 72)
            c.drawRect(pCx - 7f, spriteY - 11f, pCx - 5f, spriteY - 1f, paint)
            c.drawRect(pCx + 5f, spriteY - 11f, pCx + 7f, spriteY - 1f, paint)
            paint.color = Color.argb(220, 255, 248, 200)
            c.drawRect(pCx - 1f, spriteY - 15f, pCx + 1f, spriteY - 2f, paint)
        }

        // Combine analytical oscillator spring scale & pitch tilt with legacy squash/backflip
        val emoteActive = engine.emoteTimer > 0f && engine.activeEmote != null
        val emoteProg = if (emoteActive) {
            (1f - engine.emoteTimer / GameEngine.EMOTE_DURATION).coerceIn(0f, 1f)
        } else {
            0f
        }
        val isBackflip = emoteActive && engine.activeEmote == EmoteId.BACKFLIP
        val physScaleX = engine.physicsEngine.scaleX.coerceIn(0.68f, 1.42f)
        val physScaleY = engine.physicsEngine.scaleY.coerceIn(0.64f, 1.44f)
        val tiltDeg = Math.toDegrees(engine.physicsEngine.tiltAngle.coerceIn(-0.28f, 0.36f).toDouble()).toFloat()
        val needsTransform =
            kotlin.math.abs(physScaleX - 1f) > 0.005f ||
                kotlin.math.abs(physScaleY - 1f) > 0.005f ||
                kotlin.math.abs(tiltDeg) > 0.35f ||
                isBackflip

        if (needsTransform) {
            c.save()
            val footX = engine.playerX + engine.playerWidth * 0.5f
            val footY = engine.playerY + pH
            if (isBackflip) {
                val hopY = -sin(emoteProg * PI.toFloat()) * 9f
                c.translate(pCx, pCy + hopY)
                c.rotate(-360f * emoteProg)
                c.translate(-pCx, -pCy)
            }
            c.translate(footX, footY)
            if (kotlin.math.abs(tiltDeg) > 0.35f) {
                c.rotate(tiltDeg)
            }
            c.scale(physScaleX, physScaleY)
            c.translate(-footX, -footY)
        }

        PixelSprites.drawHero(
            canvas = c,
            hero = engine.hero,
            x = heroX,
            y = spriteY,
            scale = spriteScale,
            onGround = engine.onGround,
            ducking = isDuck,
            animTime = engine.elapsed,
            custom = engine.customHero,
            hat = engine.hat,
            cape = engine.cape,
            alpha = heroAlpha,
        )

        // Plastic Mode: iconic LEGO minifigure yellow cylindrical head stud (inside hero transform + heroAlpha!)
        if (engine.plasticTheme && (engine.hat == HatId.NONE || engine.hat == HatId.VISOR || engine.hat == HatId.HALO)) {
            paint.color = Color.argb(heroAlpha, 18, 19, 36)
            c.drawRect(pCx - 3.5f, spriteY - 3.5f, pCx + 3.5f, spriteY + 0.5f, paint)
            paint.color = Color.argb(heroAlpha, 255, 214, 24)
            c.drawRect(pCx - 2.5f, spriteY - 2.5f, pCx + 2.5f, spriteY, paint)
            paint.color = Color.argb(heroAlpha, 255, 248, 192)
            c.drawRect(pCx - 2.5f, spriteY - 2.5f, pCx, spriteY - 1.5f, paint)
        }

        if (needsTransform) {
            c.restore()
        }

        // Volt Spark / Chain Lightning electric arc from hero to target
        if (engine.voltArcTimer > 0f) {
            val arcFrac = (engine.voltArcTimer / GameEngine.VOLT_ARC_DURATION).coerceIn(0f, 1f)
            val startX = pCx + 4f
            val startY = pCy - 2f
            val endX = engine.voltArcTargetX
            val endY = engine.voltArcTargetY
            val dx = endX - startX
            val dy = endY - startY
            val segs = 5
            val jitterFlip = if (((engine.elapsed * 45f).toInt() % 2) == 0) 1f else -1f
            var prevX = startX
            var prevY = startY
            for (s in 1..segs) {
                val t = s.toFloat() / segs.toFloat()
                val jitter = if (s == segs) 0f else (if (s % 2 == 0) 4.5f else -4.5f) * jitterFlip
                val nx = startX + dx * t
                val ny = startY + dy * t + jitter
                strokePaint.color = Color.argb((235 * arcFrac).toInt().coerceIn(0, 255), 88, 232, 255)
                strokePaint.strokeWidth = 3f
                c.drawLine(prevX, prevY, nx, ny, strokePaint)
                strokePaint.color = Color.argb((255 * arcFrac).toInt().coerceIn(0, 255), 255, 255, 208)
                strokePaint.strokeWidth = 1.2f
                c.drawLine(prevX, prevY, nx, ny, strokePaint)
                prevX = nx
                prevY = ny
            }
            paint.color = Color.argb((230 * arcFrac).toInt().coerceIn(0, 255), 88, 232, 255)
            c.drawRect(endX - 4f, endY - 4f, endX + 4f, endY + 4f, paint)
            paint.color = Color.argb((255 * arcFrac).toInt().coerceIn(0, 255), 255, 255, 255)
            c.drawRect(endX - 2f, endY - 2f, endX + 2f, endY + 2f, paint)
        }

        // Hero Emote flair above/around hero (SALUTE, SPARKLE, CROWN_FLASH; BACKFLIP handled via transform above)
        if (emoteActive) {
            val eAlpha = (sin(emoteProg * PI.toFloat()).coerceIn(0.25f, 1f) * 255f).toInt().coerceIn(0, 255)
            when (engine.activeEmote) {
                EmoteId.SALUTE -> {
                    val sy = (spriteY - 12f - emoteProg * 4f).roundToInt().toFloat()
                    paint.color = Color.argb(eAlpha, 18, 20, 38)
                    c.drawRect(pCx - 7f, sy - 1f, pCx + 7f, sy + 9f, paint)
                    paint.color = Color.argb(eAlpha, 255, 224, 92)
                    c.drawRect(pCx - 6f, sy, pCx + 6f, sy + 8f, paint)
                    paint.color = Color.argb(eAlpha, 20, 24, 48)
                    c.drawRect(pCx - 4f, sy + 2f, pCx - 1f, sy + 6f, paint)
                    c.drawRect(pCx + 1f, sy + 1f, pCx + 4f, sy + 3f, paint)
                    c.drawRect(pCx + 2f, sy + 3f, pCx + 4f, sy + 7f, paint)
                }
                EmoteId.SPARKLE -> {
                    for (k in 0 until 4) {
                        val a = engine.elapsed * 7f + k * (PI.toFloat() * 0.5f)
                        val r = 13f + sin(engine.elapsed * 12f + k) * 3f
                        val sx = (pCx + cos(a) * r).roundToInt().toFloat()
                        val sy = (pCy - 3f + sin(a) * r * 0.8f).roundToInt().toFloat()
                        val col = when (k) {
                            0 -> 0xFFFFE05C.toInt()
                            1 -> 0xFF58E8FF.toInt()
                            2 -> 0xFFFF78D8.toInt()
                            else -> 0xFF78F0A8.toInt()
                        }
                        paint.color = ui.withAlpha(col, eAlpha)
                        c.drawRect(sx - 3f, sy, sx + 4f, sy + 1.5f, paint)
                        c.drawRect(sx, sy - 3f, sx + 1.5f, sy + 4f, paint)
                        paint.color = Color.argb(eAlpha, 255, 255, 255)
                        c.drawRect(sx, sy, sx + 1.5f, sy + 1.5f, paint)
                    }
                }
                EmoteId.CROWN_FLASH -> {
                    val cy = (spriteY - 12f - sin(emoteProg * PI.toFloat()) * 4f).roundToInt().toFloat()
                    paint.color = Color.argb(eAlpha, 18, 20, 38)
                    c.drawRect(pCx - 7f, cy - 1f, pCx + 7f, cy + 8f, paint)
                    paint.color = Color.argb(eAlpha, 255, 224, 72)
                    c.drawRect(pCx - 6f, cy + 1f, pCx - 4f, cy + 7f, paint)
                    c.drawRect(pCx - 1f, cy, pCx + 1f, cy + 7f, paint)
                    c.drawRect(pCx + 4f, cy + 1f, pCx + 6f, cy + 7f, paint)
                    c.drawRect(pCx - 6f, cy + 4f, pCx + 6f, cy + 7f, paint)
                    paint.color = Color.argb(eAlpha, 255, 255, 255)
                    c.drawRect(pCx - 1f, cy + 1f, pCx + 1f, cy + 3f, paint)
                    // Flash rays
                    if (((engine.elapsed * 18f).toInt() % 2) == 0) {
                        c.drawRect(pCx - 10f, cy + 2f, pCx - 8f, cy + 4f, paint)
                        c.drawRect(pCx + 8f, cy + 2f, pCx + 10f, cy + 4f, paint)
                        c.drawRect(pCx - 1f, cy - 4f, pCx + 1f, cy - 2f, paint)
                    }
                }
                EmoteId.BACKFLIP, null -> Unit
            }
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

        // Zip-Rail bright golden/cyan grind sparks streaming from hero feet
        if (engine.grinding) {
            val feetY = (engine.playerY + pH).roundToInt().toFloat()
            val feetX = (engine.playerX + 6f).roundToInt().toFloat()
            paint.color = 0xFFFFFFFF.toInt()
            c.drawRect(feetX - 2f, feetY - 2f, feetX + 4f, feetY + 1f, paint)
            for (s in 0 until 5) {
                val spProg = (engine.elapsed * 14f + s * 0.21f) % 1f
                val sx = (feetX - spProg * (14f + s * 3f)).roundToInt().toFloat()
                val sy = (feetY - 1f - sin(spProg * PI.toFloat()) * (4f + (s % 3) * 2.5f)).roundToInt().toFloat()
                paint.color = when (s % 3) {
                    0 -> 0xFFFFF498.toInt()
                    1 -> 0xFF78FFF8.toInt()
                    else -> 0xFFFFB838.toInt()
                }
                c.drawRect(sx, sy, sx + 2f, sy + 2f, paint)
            }
        }
    }

    private fun drawParticlesAndPopups(c: Canvas, engine: GameEngine) {
        val paint = ui.paint
        for (i in 0 until engine.particles.size) {
            val p = engine.particles[i]
            val px = p.x.roundToInt().toFloat()
            val py = p.y.roundToInt().toFloat()
            paint.color = p.color
            c.drawRect(px, py, px + p.size, py + p.size, paint)
        }

        val displayPaint = ui.displayPaint
        val w = engine.worldWidth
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
    }

    private fun drawWindGusts(
        c: Canvas,
        engine: GameEngine,
        worldLeft: Float,
        worldTop: Float,
        worldRight: Float,
    ) {
        val dir = engine.windDirection
        if (dir == 0 || (engine.windActiveTimer <= 0f && engine.windTelegraphTimer <= 0f)) return
        val paint = ui.paint
        val groundY = engine.groundY
        val spanW = (worldRight - worldLeft).coerceAtLeast(80f)
        val spanY = (groundY - worldTop - 16f).coerceAtLeast(60f)
        val strength = if (engine.windActiveTimer > 0f) 1f else 0.45f
        for (i in 0 until 6) {
            val cycleSpeed = 0.85f + (i % 3) * 0.25f
            val phase = (engine.elapsed * cycleSpeed + i * 0.29f) % 1f
            val env = sin(phase * PI.toFloat())
            val alpha = (env * 64f * strength).toInt().coerceIn(0, 255)
            if (alpha <= 6) continue

            val wx = if (dir > 0) {
                worldLeft - 20f + phase * (spanW + 40f)
            } else {
                worldRight + 20f - phase * (spanW + 40f)
            }
            val wy = (worldTop + 26f + ((i * 31f) % spanY)).roundToInt().toFloat()
            val len = 18f + (i % 3) * 10f
            val x0 = minOf(wx, wx - dir * len).roundToInt().toFloat()
            val x1 = maxOf(wx, wx - dir * len).roundToInt().toFloat()
            paint.color = Color.argb(alpha, 232, 246, 255)
            c.drawRect(x0, wy, x1, wy + 1f, paint)
            paint.color = Color.argb((alpha * 1.35f).toInt().coerceIn(0, 255), 244, 248, 255)
            val sx = wx.roundToInt().toFloat()
            c.drawRect(sx, wy - 1f, sx + 2f, wy, paint)
        }
    }

    private fun drawForegroundWeather(
        c: Canvas,
        engine: GameEngine,
        wx: WeatherCondition,
        isWet: Boolean,
        isSnow: Boolean,
        isEmbers: Boolean,
        isBubbles: Boolean,
        worldLeft: Float,
        worldTop: Float,
        worldRight: Float,
    ) {
        val paint = ui.paint
        val groundY = engine.groundY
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

                // 2D ground & platform raindrop splash crowns (ripple + ballistic popping micro-droplets)
                val splashCount = if (isStorm) 18 else 11
                val splashRate = if (isStorm) 4.4f else 3.5f
                for (i in 0 until splashCount) {
                    val rawCycle = engine.elapsed * splashRate + i * 0.37f
                    val bucket = floor(rawCycle).toInt()
                    val cycle = rawCycle - bucket
                    val sx = worldLeft + ((((i * 67f + bucket * 97f) % spanW) + spanW) % spanW)
                    val fade = 1f - cycle
                    val rx = 1.6f + cycle * (if (isStorm) 7.6f else 5.8f)
                    paint.color = Color.argb((fade * 165f).toInt().coerceIn(0, 255), 204, 240, 255)
                    c.drawRect(sx - rx, groundY, sx + rx, groundY + 1.2f, paint)
                    if (cycle < 0.68f) {
                        val p = cycle / 0.68f
                        val arcH = (if (isStorm) 6.5f else 4.6f) * p * (1f - p) * 4f
                        val spread = 1.2f + p * (if (isStorm) 5.2f else 3.8f)
                        paint.color = Color.argb(((1f - p) * 215f).toInt().coerceIn(0, 255), 228, 248, 255)
                        c.drawRect(sx - spread, groundY - arcH, sx - spread + 1.3f, groundY - arcH + 1.3f, paint)
                        c.drawRect(sx + spread, groundY - arcH * 0.92f, sx + spread + 1.3f, groundY - arcH * 0.92f + 1.3f, paint)
                        val midOff = if (i % 2 == 0) spread * 0.35f else -spread * 0.35f
                        c.drawRect(sx + midOff, groundY - arcH * 1.18f, sx + midOff + 1.1f, groundY - arcH * 1.18f + 1.1f, paint)
                    }
                }
                for (pi in 0 until engine.platforms.size) {
                    val pl = engine.platforms[pi]
                    if (pl.collapsed || pl.x + pl.width < worldLeft || pl.x > worldRight) continue
                    val pCount = (pl.width / 34f).toInt().coerceIn(2, 4)
                    for (j in 0 until pCount) {
                        val rawCycle = engine.elapsed * (splashRate + 0.4f) + pi * 0.71f + j * 0.43f
                        val bucket = floor(rawCycle).toInt()
                        val cycle = rawCycle - bucket
                        val frac = ((((pi * 31 + j * 53 + bucket * 29) % 100) + 100) % 100) / 100f
                        val sx = pl.x + 3f + frac * (pl.width - 6f).coerceAtLeast(4f)
                        val fade = 1f - cycle
                        val rx = 1.2f + cycle * 4.4f
                        paint.color = Color.argb((fade * 165f).toInt().coerceIn(0, 255), 210, 244, 255)
                        c.drawRect(sx - rx, pl.y, sx + rx, pl.y + 1.1f, paint)
                        if (cycle < 0.62f) {
                            val p = cycle / 0.62f
                            val arcH = 4.0f * p * (1f - p) * 4f
                            val spread = 0.8f + p * 3.2f
                            paint.color = Color.argb(((1f - p) * 205f).toInt().coerceIn(0, 255), 232, 250, 255)
                            c.drawRect(sx - spread, pl.y - arcH, sx - spread + 1.1f, pl.y - arcH + 1.1f, paint)
                            c.drawRect(sx + spread, pl.y - arcH * 0.9f, sx + spread + 1.1f, pl.y - arcH * 0.9f + 1.1f, paint)
                        }
                    }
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
            isBubbles -> {
                for (i in 0 until 26) {
                    val sway = sin(engine.elapsed * 2.4f + i * 1.1f) * 5f
                    val bx = worldLeft + ((((i * 49f + sway - engine.elapsed * (14f + (i % 3) * 6f)) % spanW) + spanW) % spanW)
                    val by = worldTop + ((((i * 33f - engine.elapsed * (22f + (i % 4) * 9f)) % spanY) + spanY) % spanY)
                    val bxi = bx.roundToInt().toFloat()
                    val byi = by.roundToInt().toFloat()
                    val sz = if (i % 3 == 0) 4f else 3f
                    paint.color = Color.argb(128, 120, 248, 240)
                    c.drawRect(bxi, byi, bxi + sz, byi + sz, paint)
                    paint.color = Color.argb(215, 232, 255, 255)
                    c.drawRect(bxi + 1f, byi + 1f, bxi + 2f, byi + 2f, paint)
                }
            }
        }
    }

    private fun ensureBrickShader(dirtMain: Int, dirtDark: Int, dirtAccent: Int): BitmapShader {
        val existing = brickShader
        if (existing != null && cachedBrickMain == dirtMain && cachedBrickDark == dirtDark && cachedBrickAccent == dirtAccent) {
            return existing
        }
        for (i in 0 until brickCacheCount) {
            if (brickCacheMain[i] == dirtMain && brickCacheDark[i] == dirtDark && brickCacheAccent[i] == dirtAccent) {
                val cached = brickCacheShaders[i]
                if (cached != null) {
                    cachedBrickMain = dirtMain
                    cachedBrickDark = dirtDark
                    cachedBrickAccent = dirtAccent
                    brickShader = cached
                    brickPaint.shader = cached
                    return cached
                }
            }
        }
        val pixels = brickScratchPixels
        pixels.fill(dirtMain)
        fun blendDark(col: Int, factor: Float): Int {
            val r = (Color.red(col) * factor).toInt().coerceIn(0, 255)
            val g = (Color.green(col) * factor).toInt().coerceIn(0, 255)
            val b = (Color.blue(col) * factor).toInt().coerceIn(0, 255)
            return Color.argb(255, r, g, b)
        }
        fun fillBlock(x0: Int, y0: Int, w: Int, h: Int, col: Int) {
            for (y in y0 until (y0 + h).coerceAtMost(32)) {
                val rowOff = y * 32
                for (x in x0 until (x0 + w).coerceAtMost(32)) {
                    pixels[rowOff + x] = col
                }
            }
        }
        val shadedMain = blendDark(dirtMain, 0.88f)
        val underShadow = blendDark(dirtMain, 0.74f)
        // Checkerboard subtle tone variation between alternating blocks
        fillBlock(0, 16, 16, 16, shadedMain)
        fillBlock(16, 0, 16, 16, shadedMain)

        // Row 0 mortar & bevel highlights (y=0..15)
        fillBlock(0, 0, 32, 1, dirtDark)
        fillBlock(15, 0, 1, 16, dirtDark)
        fillBlock(31, 0, 1, 16, dirtDark)
        fillBlock(2, 2, 10, 2, dirtAccent)
        fillBlock(2, 4, 2, 4, dirtAccent)
        fillBlock(18, 2, 9, 2, dirtAccent)
        fillBlock(22, 9, 3, 2, dirtAccent)
        fillBlock(1, 14, 14, 2, underShadow)
        fillBlock(17, 14, 14, 2, underShadow)

        // Row 1 mortar & bevel highlights (staggered, y=16..31)
        fillBlock(0, 16, 32, 1, dirtDark)
        fillBlock(7, 16, 1, 16, dirtDark)
        fillBlock(23, 16, 1, 16, dirtDark)
        fillBlock(10, 18, 10, 2, dirtAccent)
        fillBlock(10, 20, 2, 4, dirtAccent)
        fillBlock(26, 18, 5, 2, dirtAccent)
        fillBlock(1, 18, 4, 2, dirtAccent)
        fillBlock(14, 25, 3, 2, dirtAccent)
        fillBlock(0, 30, 7, 2, underShadow)
        fillBlock(9, 30, 14, 2, underShadow)
        fillBlock(25, 30, 7, 2, underShadow)

        val bmp = Bitmap.createBitmap(32, 32, Bitmap.Config.ARGB_8888)
        bmp.setPixels(pixels, 0, 32, 0, 0, 32, 32)
        val shader = BitmapShader(bmp, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT)
        val slot = if (brickCacheCount < BRICK_CACHE_SIZE) {
            brickCacheCount++
        } else {
            val evict = brickCacheNextEvict
            brickCacheNextEvict = (brickCacheNextEvict + 1) % BRICK_CACHE_SIZE
            evict
        }
        brickCacheMain[slot] = dirtMain
        brickCacheDark[slot] = dirtDark
        brickCacheAccent[slot] = dirtAccent
        brickCacheShaders[slot] = shader
        cachedBrickMain = dirtMain
        cachedBrickDark = dirtDark
        cachedBrickAccent = dirtAccent
        brickShader = shader
        brickPaint.shader = shader
        return shader
    }

    private fun ensurePlasticBrickShader(): BitmapShader {
        plasticBrickShader?.let { return it }
        val w = 64
        val h = 32
        val px = IntArray(w * h)
        fun fillRect(x0: Int, y0: Int, rw: Int, rh: Int, col: Int) {
            for (y in y0 until (y0 + rh).coerceAtMost(h)) {
                val off = y * w
                for (x in x0 until (x0 + rw).coerceAtMost(w)) {
                    px[off + x] = col
                }
            }
        }
        fun paintBrick(x: Int, y: Int, bw: Int, bh: Int, idx: Int) {
            val ci = idx % PLASTIC_BODIES.size
            fillRect(x, y, bw, bh, PLASTIC_SHADOWS[ci])
            fillRect(x + 1, y + 1, bw - 2, bh - 2, PLASTIC_BODIES[ci])
            fillRect(x + 1, y + 1, bw - 3, 1, PLASTIC_HIGHLIGHTS[ci])
            fillRect(x + 1, y + 1, 1, minOf(3, bh - 2), PLASTIC_HIGHLIGHTS[ci])
        }
        // Row 0
        paintBrick(0, 0, 24, 8, 0)
        paintBrick(24, 0, 16, 8, 1)
        paintBrick(40, 0, 24, 8, 2)
        // Row 1
        paintBrick(0, 8, 16, 8, 4)
        paintBrick(16, 8, 24, 8, 5)
        paintBrick(40, 8, 24, 8, 0)
        // Row 2
        paintBrick(0, 16, 24, 8, 1)
        paintBrick(24, 16, 24, 8, 2)
        paintBrick(48, 16, 16, 8, 3)
        // Row 3
        paintBrick(0, 24, 16, 8, 2)
        paintBrick(16, 24, 24, 8, 0)
        paintBrick(40, 24, 24, 8, 1)

        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        bmp.setPixels(px, 0, w, 0, 0, w, h)
        val shader = BitmapShader(bmp, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT)
        plasticBrickShader = shader
        plasticBrickPaint.shader = shader
        return shader
    }
}
