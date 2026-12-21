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

    fun drawSurfacePatchesAndWetReflection(
        c: Canvas,
        engine: GameEngine,
        worldLeft: Float,
        worldRight: Float,
    ) {
        val w = engine.weatherEngine
        val groundY = engine.groundY

        // 1. Crisp wet ground top-lip reflection sheen
        if (w.wetness > 0.12f) {
            smoothPaint.shader = LinearGradient(
                0f, groundY, 0f, groundY + 7f,
                Color.argb((64 * w.wetness).toInt().coerceIn(0, 255), 140, 220, 255),
                Color.TRANSPARENT,
                Shader.TileMode.CLAMP,
            )
            c.drawRect(worldLeft, groundY, worldRight, groundY + 7f, smoothPaint)
            smoothPaint.shader = null
        }

        // 2. Puddles, Ice Patches, and Snowdrifts
        for (patch in w.patches) {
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
        val curPlayerH = if (engine.ducking) engine.playerDuckHeight else engine.playerStandHeight
        val feetY = engine.playerY + curPlayerH
        val pCenterX = engine.playerX + engine.playerWidth * 0.5f
        val altitude = max(0f, groundY - feetY)
        val factor = max(0.22f, 1f - altitude / 140f)

        // Soft elliptical contact shadow under hero
        smoothPaint.color = Color.argb((108 * factor).toInt().coerceIn(0, 255), 6, 10, 24)
        rect.set(
            pCenterX - engine.playerWidth * 0.68f * factor,
            groundY - 1.5f * factor,
            pCenterX + engine.playerWidth * 0.68f * factor,
            groundY + 3.5f * factor,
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
        val isCyber = engine.themeMode == ThemeMode.NEON || z == 6
        val isCold = engine.winterTheme || engine.christmasTheme || z == 4 || engine.effectiveWeather() == WeatherCondition.SNOW
        val isAtlantis = !isCyber && !isCold && z == 7
        val isStarlight = !isCyber && !isCold && (z == 2 || z == 3 || z == 9)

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

        // 1. Rigid-body rotating debris particles
        for (d in engine.physicsEngine.debris) {
            if (!d.active) continue
            val alpha = ((d.life / d.maxLife).coerceIn(0f, 1f) * 255f).toInt()
            smoothPaint.color = Color.argb(alpha, Color.red(d.color), Color.green(d.color), Color.blue(d.color))
            c.save()
            c.translate(d.x, d.y)
            c.rotate(Math.toDegrees(d.rotation.toDouble()).toFloat())
            c.drawRect(-d.size * 0.5f, -d.size * 0.5f, d.size * 0.5f, d.size * 0.5f, smoothPaint)
            c.restore()
        }

        // 2. Heat Thermal Updrafts
        for (t in w.thermals) {
            smoothPaint.shader = LinearGradient(
                0f, groundY, 0f, groundY - t.height,
                Color.argb(82, 255, 132, 48),
                Color.TRANSPARENT,
                Shader.TileMode.CLAMP,
            )
            c.drawRect(t.x, groundY - t.height, t.x + t.width, groundY, smoothPaint)
            smoothPaint.shader = null
        }

        // 3. Storm Telegraphed Lightning Strikes
        for (bolt in w.lightningStrikes) {
            if (!bolt.active) {
                val urgency = 1f - (bolt.telegraphTimer / WeatherEngine.LIGHTNING_TELEGRAPH).coerceIn(0f, 1f)
                strokePaint.color = Color.argb((130 + 125 * urgency).toInt(), 255, 232, 92)
                strokePaint.strokeWidth = 2f
                val rx = 18f * (1f - urgency * 0.35f)
                rect.set(bolt.x - rx, groundY - 4f, bolt.x + rx, groundY + 4f)
                c.drawOval(rect, strokePaint)
            } else {
                val fade = (bolt.strikeTimer / WeatherEngine.LIGHTNING_STRIKE_DURATION).coerceIn(0f, 1f)
                drawJaggedBolt(c, bolt.x, worldTop, groundY, bolt.seed, 6f, Color.argb((150 * fade).toInt(), 96, 208, 255))
                drawJaggedBolt(c, bolt.x, worldTop, groundY, bolt.seed, 2.2f, Color.argb((245 * fade).toInt(), 255, 255, 240))
            }
        }

        // 4. Screen-wide Lightning Illumination Flash (zero floating radial circle over hero!)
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
}
