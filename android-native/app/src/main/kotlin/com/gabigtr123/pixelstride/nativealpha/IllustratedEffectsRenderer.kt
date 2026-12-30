package com.gabigtr123.pixelstride.nativealpha

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Pixel Stride v8.1 "Worldcraft" — HD-2D Visual Juice & Atmospheric Renderer (Android).
 * Renders weather patches, crisp wet-lip reflections, soft contact shadows, 5-node Verlet cloth,
 * biome ambient motes, expanding shockwave rings, clean right-to-left slipstream streaks,
 * linear Flow Overdrive rim, jagged lightning bolts, and bouncing debris — zero hero light circles.
 */
internal class IllustratedEffectsRenderer {
    private val smoothPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        isFilterBitmap = true
    }
    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val path = Path()
    private val rect = RectF()
    private var cachedWetShader: LinearGradient? = null
    private var cachedWetGroundY = Float.NaN
    private var cachedWetAlpha = -1
    private var cachedThermalShader: LinearGradient? = null
    private var cachedThermalGroundY = Float.NaN
    private var cachedThermalHeight = Float.NaN

    fun drawSurfacePatchesAndWetReflection(
        c: Canvas,
        engine: GameEngine,
        worldLeft: Float,
        worldRight: Float,
    ) {
        val w = engine.weatherEngine
        val groundY = engine.groundY

        // 1. Crisp wet ground top-lip reflection sheen (cached shader — 0 per-frame allocations)
        if (w.wetness > 0.12f && !engine.plasticTheme) {
            val wetAlpha = ((64f * w.wetness).toInt().coerceIn(0, 255) / 4) * 4
            if (cachedWetShader == null || cachedWetGroundY != groundY || cachedWetAlpha != wetAlpha) {
                cachedWetGroundY = groundY
                cachedWetAlpha = wetAlpha
                cachedWetShader = LinearGradient(
                    0f, groundY, 0f, groundY + 7f,
                    Color.argb(wetAlpha, 140, 220, 255),
                    Color.TRANSPARENT,
                    Shader.TileMode.CLAMP,
                )
            }
            smoothPaint.color = Color.WHITE
            smoothPaint.alpha = 255
            smoothPaint.shader = cachedWetShader
            c.drawRect(worldLeft, groundY, worldRight, groundY + 7f, smoothPaint)
            smoothPaint.shader = null

            // Shimmering world-locked specular caustic ticks along slick wet ground
            val step = 28f
            val scrollOffset = engine.scrollX % step
            var gx = worldLeft - scrollOffset
            while (gx < worldRight) {
                val wxPos = gx + engine.scrollX
                val wave = sin((wxPos * 0.13f + engine.elapsed * 4.4f).toDouble()).toFloat() *
                    cos((wxPos * 0.07f - engine.elapsed * 2.6f).toDouble()).toFloat()
                if (wave > 0.28f) {
                    val alpha = (w.wetness * ((wave - 0.28f) * 1.25f).coerceIn(0f, 1f) * 115f).toInt().coerceIn(0, 140)
                    smoothPaint.color = Color.argb(alpha, 210, 242, 255)
                    val len = 4f + wave * 6f
                    c.drawRect(gx, groundY + 1f, gx + len, groundY + 2f, smoothPaint)
                }
                gx += step
            }
        }

        // 2. Puddles, Ice Patches, and Snowdrifts (translucent studded LEGO plates in Plastic Mode!)
        for (patch in w.patches) {
            if (engine.plasticTheme) {
                val rim = when (patch.kind) {
                    "puddle" -> 0xFF1058A8.toInt()
                    "ice" -> 0xFF2C88CC.toInt()
                    else -> 0xFF8CC4E8.toInt()
                }
                val fill = when (patch.kind) {
                    "puddle" -> 0xFF2CA4F8.toInt()
                    "ice" -> 0xFF88E8FF.toInt()
                    else -> 0xFFF0F8FF.toInt()
                }
                smoothPaint.color = rim
                c.drawRect(patch.x, groundY - 1f, patch.x + patch.width, groundY + 4f, smoothPaint)
                smoothPaint.color = fill
                c.drawRect(patch.x + 1f, groundY, patch.x + patch.width - 1f, groundY + 3f, smoothPaint)
                smoothPaint.color = Color.WHITE
                c.drawRect(patch.x + 2f, groundY, patch.x + patch.width - 2f, groundY + 1f, smoothPaint)
                var sx = patch.x + 3f
                while (sx < patch.x + patch.width - 5f) {
                    smoothPaint.color = rim
                    c.drawRect(sx, groundY - 3f, sx + 5f, groundY - 1f, smoothPaint)
                    smoothPaint.color = fill
                    c.drawRect(sx + 1f, groundY - 3f, sx + 4f, groundY - 2f, smoothPaint)
                    sx += 8f
                }
                continue
            }
            when (patch.kind) {
                "puddle" -> {
                    smoothPaint.color = Color.argb(215, 110, 214, 255)
                    rect.set(patch.x, groundY - 1f, patch.x + patch.width, groundY + 3.6f)
                    c.drawRoundRect(rect, 2f, 2f, smoothPaint)
                }
                "ice" -> {
                    smoothPaint.color = Color.argb(235, 168, 240, 255)
                    rect.set(patch.x, groundY - 1f, patch.x + patch.width, groundY + 5f)
                    c.drawRoundRect(rect, 2.5f, 2.5f, smoothPaint)
                }
                else -> {
                    smoothPaint.color = Color.argb(240, 240, 250, 255)
                    path.reset()
                    path.moveTo(patch.x, groundY + 2f)
                    path.quadTo(patch.x + patch.width * 0.5f, groundY - 7f, patch.x + patch.width, groundY + 2f)
                    path.close()
                    c.drawPath(path, smoothPaint)
                }
            }
        }
    }

    fun drawContactShadowsAndVerletCloth(c: Canvas, engine: GameEngine) {
        val groundY = engine.groundY
        val curPlayerH = engine.currentPlayerHeight()
        val feetY = engine.playerY + curPlayerH
        val pCenterX = engine.playerX + engine.playerWidth * 0.5f
        val shadowY = if (engine.onPlatform) feetY else groundY
        val altitude = max(0f, shadowY - feetY)
        val factor = max(0.22f, 1f - altitude / 140f)

        // Single platform-aware elliptical contact shadow under hero
        smoothPaint.color = Color.argb((112 * factor).toInt().coerceIn(0, 255), 6, 10, 24)
        rect.set(
            pCenterX - engine.playerWidth * 0.68f * factor,
            shadowY - 1.5f * factor,
            pCenterX + engine.playerWidth * 0.68f * factor,
            shadowY + 3.2f * factor,
        )
        c.drawOval(rect, smoothPaint)

        // Flowing 5-node Verlet cloth scarf/cape ribbon anchored cleanly behind hero's shoulders
        val cloth = engine.physicsEngine.cloth
        strokePaint.color = engine.hero.accentColor
        for (i in 1 until cloth.size) {
            val a = cloth[i - 1]
            val b = cloth[i]
            strokePaint.strokeWidth = max(1.6f, 4.4f - i * 0.65f)
            c.drawLine(a.x, a.y, b.x, b.y, strokePaint)
        }
    }

    fun drawAmbientMotesAndImpactRings(
        c: Canvas,
        engine: GameEngine,
        worldLeft: Float,
        worldTop: Float,
        worldRight: Float,
    ) {
        val spanW = (worldRight - worldLeft).coerceAtLeast(100f)
        val groundY = engine.groundY
        val spanY = (groundY - worldTop).coerceAtLeast(80f)
        val z = engine.zoneIndex % BIOMES.size
        val isPlastic = engine.plasticTheme
        val isCyber = !isPlastic && (engine.themeMode == ThemeMode.NEON || z == 6)
        val isCold = !isPlastic && (engine.winterTheme || engine.christmasTheme || z == 4 || engine.effectiveWeather() == WeatherCondition.SNOW)
        val isAtlantis = !isPlastic && !isCyber && !isCold && z == 7
        val isStarlight = !isPlastic && !isCyber && !isCold && (z == 2 || z == 3 || z == 9)

        // 1. Biome-tailored ambient life motes (zero allocation deterministic loop)
        for (i in 0 until 14) {
            val rawX = i * 67f - engine.scrollX * 0.22f + sin((engine.elapsed * 1.6f + i * 1.3f).toDouble()).toFloat() * 9f
            val x = worldLeft + (((rawX % spanW) + spanW) % spanW)
            val y = when {
                isCyber -> worldTop + ((((i * 39f + engine.elapsed * (42f + (i % 4) * 16f)) % spanY) + spanY) % spanY)
                isAtlantis -> worldTop + ((((i * 43f - engine.elapsed * (22f + (i % 4) * 8f)) % spanY) + spanY) % spanY)
                else -> groundY - 10f - ((i * 27) % 110) + cos((engine.elapsed * 2.1f + i).toDouble()).toFloat() * 6f
            }
            val pulse = 0.35f + 0.65f * (0.5f + 0.5f * sin((engine.elapsed * 3.8f + i * 2.1f).toDouble()).toFloat())
            when {
                isPlastic -> {
                    val alpha = (pulse * 195).toInt().coerceIn(0, 255)
                    val studCol = when (i % 4) {
                        0 -> Color.argb(alpha, 232, 34, 48)
                        1 -> Color.argb(alpha, 255, 214, 24)
                        2 -> Color.argb(alpha, 24, 114, 232)
                        else -> Color.argb(alpha, 34, 184, 72)
                    }
                    smoothPaint.color = studCol
                    c.drawRect(x - 1.5f, y - 1.5f, x + 1.5f, y + 1.5f, smoothPaint)
                    smoothPaint.color = Color.argb(alpha, 255, 255, 255)
                    c.drawRect(x - 1.5f, y - 1.5f, x + 0.5f, y - 0.5f, smoothPaint)
                }
                isCyber -> {
                    smoothPaint.color = if (i % 3 == 0) {
                        Color.argb((pulse * 125).toInt(), 255, 46, 151)
                    } else {
                        Color.argb((pulse * 135).toInt(), 0, 245, 255)
                    }
                    c.drawRect(x, y, x + 1.5f, y + 4.5f, smoothPaint)
                }
                isAtlantis -> {
                    strokePaint.color = Color.argb(120, 152, 255, 244)
                    strokePaint.strokeWidth = 0.9f
                    c.drawCircle(x, y, 1.3f + (i % 3) * 0.65f, strokePaint)
                }
                isCold -> {
                    smoothPaint.color = Color.argb((pulse * 150).toInt(), 204, 244, 255)
                    c.drawCircle(x, y, 1.1f + (i % 2) * 0.5f, smoothPaint)
                }
                isStarlight -> {
                    smoothPaint.color = if (i % 3 == 0) {
                        Color.argb((pulse * 185).toInt(), 120, 240, 255)
                    } else {
                        Color.argb((pulse * 185).toInt(), 255, 228, 112)
                    }
                    c.drawCircle(x, y, 1.6f, smoothPaint)
                }
                else -> {
                    smoothPaint.color = if (i % 4 == 0) {
                        Color.argb((pulse * 150).toInt(), 176, 255, 168)
                    } else {
                        Color.argb((pulse * 165).toInt(), 255, 240, 160)
                    }
                    c.drawCircle(x, y, 1.2f + (i % 2) * 0.4f, smoothPaint)
                }
            }
        }

        // 2. Pooled Expanding Radial Impact Shockwave Rings
        for (ring in engine.cameraController.impactRings) {
            if (!ring.active || ring.maxLife <= 0f) continue
            val t = (ring.life / ring.maxLife).coerceIn(0f, 1f)
            val r = Color.red(ring.color)
            val g = Color.green(ring.color)
            val b = Color.blue(ring.color)
            strokePaint.color = Color.argb((t * 115f).toInt().coerceIn(0, 255), r, g, b)
            strokePaint.strokeWidth = ring.lineWidth * (1.8f + (1f - t) * 1.1f)
            c.drawCircle(ring.x, ring.y, ring.radius, strokePaint)

            strokePaint.color = Color.argb((t * 230f).toInt().coerceIn(0, 255), 255, 255, 255)
            strokePaint.strokeWidth = max(0.8f, ring.lineWidth * 0.55f * t)
            c.drawCircle(ring.x, ring.y, ring.radius, strokePaint)
        }
    }

    fun drawDebrisWeatherAndLighting(
        c: Canvas,
        engine: GameEngine,
        worldLeft: Float,
        worldTop: Float,
        worldRight: Float,
        worldBottom: Float,
    ) {
        val w = engine.weatherEngine
        val groundY = engine.groundY

        // 1. Rigid-body rotating debris particles (or tumbling studded LEGO bricks in Plastic Mode!)
        val debrisArr = engine.physicsEngine.debris
        for (idx in debrisArr.indices) {
            val d = debrisArr[idx]
            if (!d.active) continue
            val alpha = ((d.life / d.maxLife).coerceIn(0f, 1f) * 255f).toInt()
            c.save()
            c.translate(d.x, d.y)
            c.rotate(Math.toDegrees(d.rotation.toDouble()).toFloat())
            if (engine.plasticTheme) {
                val bodyCol = when (idx % 4) {
                    0 -> Color.argb(alpha, 232, 34, 48)
                    1 -> Color.argb(alpha, 255, 214, 24)
                    2 -> Color.argb(alpha, 24, 114, 232)
                    else -> Color.argb(alpha, 34, 184, 72)
                }
                val shCol = Color.argb(alpha, 18, 22, 38)
                val hiCol = Color.argb(alpha, 255, 255, 255)
                // Tiny top stud + outlined glossy ABS brick
                smoothPaint.color = shCol
                c.drawRect(-2f, -4f, 2f, -2f, smoothPaint)
                c.drawRect(-4f, -3f, 4f, 3f, smoothPaint)
                smoothPaint.color = bodyCol
                c.drawRect(-3f, -2f, 3f, 2f, smoothPaint)
                smoothPaint.color = hiCol
                c.drawRect(-3f, -2f, 2f, -1f, smoothPaint)
            } else {
                smoothPaint.color = Color.argb(alpha, Color.red(d.color), Color.green(d.color), Color.blue(d.color))
                c.drawRect(-d.size * 0.5f, -d.size * 0.5f, d.size * 0.5f, d.size * 0.5f, smoothPaint)
            }
            c.restore()
        }

        // 2. Heat Thermal Updrafts (cached shader — 0 per-frame allocations, reset alpha before shader!)
        for (t in w.thermals) {
            if (cachedThermalShader == null || cachedThermalGroundY != groundY || cachedThermalHeight != t.height) {
                cachedThermalGroundY = groundY
                cachedThermalHeight = t.height
                cachedThermalShader = LinearGradient(
                    0f, groundY, 0f, groundY - t.height,
                    Color.argb(82, 255, 132, 48),
                    Color.TRANSPARENT,
                    Shader.TileMode.CLAMP,
                )
            }
            smoothPaint.color = Color.WHITE
            smoothPaint.alpha = 255
            smoothPaint.shader = cachedThermalShader
            c.drawRect(t.x, groundY - t.height, t.x + t.width, groundY, smoothPaint)
            smoothPaint.shader = null
        }

        // 3. Storm Telegraphed Lightning Strikes (crisp pixel static + ⚡ badge + forked bolt — zero drawOval!)
        for (bolt in w.lightningStrikes) {
            val bx = bolt.x.toInt().toFloat()
            if (!bolt.active) {
                val urgency = 1f - (bolt.telegraphTimer / WeatherEngine.LIGHTNING_TELEGRAPH).coerceIn(0f, 1f)
                val blink = ((engine.elapsed * (12f + urgency * 20f)).toInt() % 2) == 0

                // Ground electric scorch strip & closing corner brackets along groundY
                val span = max(8f, 18f * (1f - urgency * 0.42f))
                smoothPaint.color = 0xFF0D1226.toInt()
                c.drawRect(bx - span - 1f, groundY - 2f, bx + span + 1f, groundY + 2f, smoothPaint)
                smoothPaint.color = if (blink) 0xFFFFF4A8.toInt() else 0xFF58E8FF.toInt()
                c.drawRect(bx - span, groundY - 1f, bx + span, groundY + 1f, smoothPaint)
                smoothPaint.color = 0xFFFFFFFF.toInt()
                c.drawRect(bx - span, groundY - 4f, bx - span + 2f, groundY, smoothPaint)
                c.drawRect(bx + span - 2f, groundY - 4f, bx + span, groundY, smoothPaint)

                // Crackling rising pixel static sparks snapping upward from target
                val sparkCount = 3 + (urgency * 3f).toInt()
                for (s in 0 until sparkCount) {
                    val spPhase = (engine.elapsed * (5.5f + urgency * 4f) + s * 0.37f + bolt.seed) % 1f
                    val jitter = sin((bolt.seed * 7 + s * 3.1 + (engine.elapsed * 16f).toInt()).toDouble()).toFloat()
                    val sx = bx + jitter * (span - 2f)
                    val sy = groundY - 3f - spPhase * (14f + urgency * 18f)
                    smoothPaint.color = if (s % 2 == 0) 0xFFFFE858.toInt() else 0xFF78F4FF.toInt()
                    c.drawRect(sx, sy, sx + 2f, sy + 2f, smoothPaint)
                }

                // Flickering dashed stepped-leader preview line right before impact
                if (urgency > 0.5f && blink) {
                    smoothPaint.color = Color.argb(148, 184, 242, 255)
                    var ly = worldTop + 12f
                    while (ly < groundY - 16f) {
                        val jx = sin((bolt.seed * 5.3 + ly * 0.14).toDouble()).toFloat() * 5f
                        c.drawRect(bx + jx, ly, bx + jx + 1.5f, ly + 5f, smoothPaint)
                        ly += 12f
                    }
                }

                // Crisp 16-bit floating ⚡ warning badge hovering cleanly above strike zone
                val badgeY = groundY - 26f - sin((engine.elapsed * 10f).toDouble()).toFloat() * 1.5f
                smoothPaint.color = 0xFF0E1226.toInt()
                c.drawRect(bx - 6f, badgeY - 7f, bx + 6f, badgeY + 6f, smoothPaint)
                smoothPaint.color = if (blink) 0xFFFFE048.toInt() else 0xFFFF5848.toInt()
                c.drawRect(bx - 5f, badgeY - 6f, bx + 5f, badgeY + 5f, smoothPaint)
                smoothPaint.color = 0xFF121528.toInt()
                c.drawRect(bx - 4f, badgeY - 5f, bx + 4f, badgeY + 4f, smoothPaint)
                smoothPaint.color = if (blink) 0xFFFFFFFF.toInt() else 0xFFFFE858.toInt()
                c.drawRect(bx, badgeY - 4f, bx + 2f, badgeY - 1f, smoothPaint)
                c.drawRect(bx - 2f, badgeY - 1f, bx + 2f, badgeY + 1f, smoothPaint)
                c.drawRect(bx - 1f, badgeY + 1f, bx + 1f, badgeY + 4f, smoothPaint)
            } else {
                val fade = (bolt.strikeTimer / WeatherEngine.LIGHTNING_STRIKE_DURATION).coerceIn(0f, 1f)
                drawJaggedBolt(c, bolt.x, worldTop, groundY, bolt.seed, 5.5f, Color.argb((150 * fade).toInt(), 96, 208, 255))
                drawJaggedBolt(c, bolt.x, worldTop, groundY, bolt.seed, 2.0f, Color.argb((245 * fade).toInt(), 255, 255, 240))
                val midY = worldTop + (groundY - worldTop) * 0.42f
                drawForkBranch(c, bolt.x + sin(bolt.seed * 13.7 + 19.6).toFloat() * 12f, midY, -1f, 34f, bolt.seed + 3, fade)
                drawForkBranch(c, bolt.x + sin(bolt.seed * 13.7 + 29.4).toFloat() * 12f, midY + 22f, 1f, 28f, bolt.seed + 7, fade)

                // Crisp pixel ground plasma burst (zero blurry circle!)
                val burstW = 18f + (1f - fade) * 16f
                smoothPaint.color = Color.argb((190 * fade).toInt().coerceIn(0, 255), 96, 224, 255)
                c.drawRect(bx - burstW, groundY - 4f, bx + burstW, groundY + 1f, smoothPaint)
                smoothPaint.color = Color.argb((242 * fade).toInt().coerceIn(0, 255), 255, 255, 232)
                c.drawRect(bx - burstW * 0.6f, groundY - 6f, bx + burstW * 0.6f, groundY, smoothPaint)
                for (k in -2..2) {
                    if (k == 0) continue
                    val sx = bx + k * (4f + (1f - fade) * 7f)
                    val sy = groundY - (6f + kotlin.math.abs(k) * 4f + (1f - fade) * 10f)
                    smoothPaint.color = if (k % 2 == 0) 0xFFFFE858.toInt() else 0xFF78F8FF.toInt()
                    c.drawRect(sx, sy, sx + 2f, sy + 3f, smoothPaint)
                }
            }
        }

        // 4. Subtle HD-2D Atmospheric Split-Tone Sun Shafts (clear day) or Cool Night Depth Wash (zero allocations)
        val nf = engine.nightFactor().coerceIn(0f, 1f)
        val clearSky = ((1f - nf * 0.88f) *
            (1f - w.fogDensity * 0.85f) *
            (1f - w.wetness * 0.72f) *
            (1f - w.snowAccumulation * 0.82f)).coerceIn(0f, 1f)
        if (!engine.neonTheme && !engine.christmasTheme && clearSky > 0.10f) {
            val viewSpan = (worldRight - worldLeft).coerceAtLeast(120f)
            val beamSpan = (groundY - worldTop).coerceAtLeast(80f)
            val drift = sin((engine.elapsed * 0.35f).toDouble()).toFloat() * 14f
            for (i in 0 until 3) {
                val baseX = worldLeft + viewSpan * (0.48f + i * 0.20f) + drift * (0.6f + i * 0.25f)
                val beamW = 28f + i * 11f
                val skewX = -beamSpan * 0.34f
                val pulse = 0.72f + 0.28f * sin((engine.elapsed * (0.55f + i * 0.19f) + i * 2.1f).toDouble()).toFloat()
                for (layer in 0 until 2) {
                    val halfW = if (layer == 0) beamW else beamW * 0.45f
                    val alpha = (clearSky * pulse * (if (layer == 0) 11f else 15f)).toInt().coerceIn(0, 26)
                    if (alpha <= 1) continue
                    smoothPaint.color = Color.argb(alpha, 255, 236, 178)
                    path.reset()
                    path.moveTo(baseX - halfW, worldTop)
                    path.lineTo(baseX + halfW, worldTop)
                    path.lineTo(baseX + skewX + halfW * 1.35f, groundY)
                    path.lineTo(baseX + skewX - halfW * 1.35f, groundY)
                    path.close()
                    c.drawPath(path, smoothPaint)
                }
            }
        } else if (nf > 0.30f) {
            val nAlpha = ((nf - 0.30f) * 34f).toInt().coerceIn(0, 26)
            smoothPaint.color = Color.argb(nAlpha, 16, 26, 68)
            c.drawRect(worldLeft, worldTop, worldRight, groundY, smoothPaint)
        }

        // 5. Screen-wide Lightning Illumination Flash (zero floating radial circle over hero!)
        if (w.lightningFlash > 0.02f) {
            smoothPaint.color = Color.argb((w.lightningFlash * 95f).toInt().coerceIn(0, 255), 232, 246, 255)
            c.drawRect(worldLeft, worldTop, worldRight, worldBottom, smoothPaint)
        }
    }

    private val slipstreamLanes = floatArrayOf(0.09f, 0.16f, 0.24f, 0.72f, 0.79f, 0.86f)

    /**
     * Screen-space Directional RIGHT-TO-LEFT Slipstream Streaks + Linear Apex Flow Hairline.
     * Locked to rock-steady outer sky lanes (zero left-to-right jitter or random Y teleporting!).
     */
    fun drawScreenSpeedLinesAndFlowRim(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
    ) {
        if (engine.phase != GamePhase.PLAYING) return

        val flowBoost = if (engine.flowOverdriveTimer > 0f) 0.48f else 0f
        val turboBoost = if (engine.turboTimer > 0f) 0.78f else 0f
        val dashBoost = if (engine.dashTimer > 0f) 0.85f else 0f
        val vaultBoost = if (engine.vaultBoostTimer > 0f) 0.52f else 0f
        val hydroBoost = if (engine.weatherEngine.hydroplaneTimer > 0f) 0.52f else 0f
        val speedIntensity = max(flowBoost, max(turboBoost, max(dashBoost, max(vaultBoost, hydroBoost))))

        if (speedIntensity > 0.08f) {
            val isGold = flowBoost >= dashBoost && (flowBoost > 0f || turboBoost > 0f)
            val lr = if (isGold) 255 else 188
            val lg = if (isGold) 232 else 246
            val lb = if (isGold) 132 else 255
            for (i in slipstreamLanes.indices) {
                val bandY = vh * slipstreamLanes[i]
                val speed = 2.6f + (i % 3) * 0.9f
                val phase = (engine.elapsed * speed + i * 0.31f) % 1f
                val env = sin(phase * Math.PI.toFloat())
                val alpha = (env * 72f * speedIntensity).toInt().coerceIn(0, 255)
                if (alpha <= 5) continue

                val len = (vw * 0.055f + (i % 3) * vw * 0.025f) * (0.7f + speedIntensity * 0.5f)
                val xHead = vw + len - phase * (vw + len * 2f)
                val xTail = xHead + len
                strokePaint.color = Color.argb(alpha, lr, lg, lb)
                strokePaint.strokeWidth = max(1.5f, min(vw, vh) * 0.0022f)
                c.drawLine(xHead, bandY, xTail, bandY, strokePaint)
            }
        }

        // Clean Linear Golden Apex Flow Overdrive Top/Bottom Edge Hairline
        if (engine.flowOverdriveTimer > 0f) {
            val pulse = 0.22f + 0.12f * sin(engine.elapsed * 8.5f)
            val rimPx = max(5f, min(vw, vh) * 0.01f)
            smoothPaint.color = Color.argb((pulse * 220f).toInt().coerceIn(0, 255), 255, 218, 88)
            c.drawRect(0f, 0f, vw, rimPx, smoothPaint)
            c.drawRect(0f, vh - rimPx, vw, vh, smoothPaint)
        }

        // Brief crisp edge impact accent
        val cf = engine.cameraController.chromaticFlash
        if (cf > 0.06f) {
            val barW = max(3f, min(vw, vh) * 0.006f)
            smoothPaint.color = Color.argb((cf * 64f).toInt().coerceIn(0, 255), 120, 240, 255)
            c.drawRect(0f, 0f, barW, vh, smoothPaint)
            smoothPaint.color = Color.argb((cf * 64f).toInt().coerceIn(0, 255), 255, 88, 168)
            c.drawRect(vw - barW, 0f, vw, vh, smoothPaint)
        }
    }

    private fun drawJaggedBolt(
        c: Canvas,
        x: Float,
        topY: Float,
        bottomY: Float,
        seed: Int,
        width: Float,
        color: Int,
    ) {
        strokePaint.color = color
        strokePaint.strokeWidth = width
        path.reset()
        path.moveTo(x, topY)
        val segments = 10
        for (s in 1 until segments) {
            val t = s.toFloat() / segments
            val jitter = sin(seed * 13.7 + s * 4.9).toFloat() * 14f
            path.lineTo(x + jitter, topY + (bottomY - topY) * t)
        }
        path.lineTo(x, bottomY)
        c.drawPath(path, strokePaint)
    }

    private fun drawForkBranch(
        c: Canvas,
        startX: Float,
        startY: Float,
        dir: Float,
        length: Float,
        seed: Int,
        fade: Float,
    ) {
        strokePaint.color = Color.argb((184 * fade).toInt().coerceIn(0, 255), 128, 226, 255)
        strokePaint.strokeWidth = 1.6f
        path.reset()
        path.moveTo(startX, startY)
        var cx = startX
        var cy = startY
        for (s in 1..4) {
            cx += dir * (length * 0.22f + kotlin.math.abs(sin(seed * 9.3 + s * 2.7).toFloat()) * 4f)
            cy += length * 0.24f
            path.lineTo(cx, cy)
        }
        c.drawPath(path, strokePaint)
    }
}
