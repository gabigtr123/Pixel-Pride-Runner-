package com.gabigtr123.pixelstride.nativealpha

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Pixel Stride v7.0 "Horizons Overhaul" — High-Res Illustrated 2D & Modern Lighting Renderer (Android).
 * Uses anti-aliased vector paths, radial/linear lighting gradients, Verlet cloth ribbons,
 * wet-ground reflections, soft contact shadows, jagged lightning bolts, puddles/ice/snowdrifts,
 * and bouncing rigid-body debris particles.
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

        // 1. Wet ground reflection glaze
        if (w.wetness > 0.12f) {
            smoothPaint.shader = LinearGradient(
                0f, groundY, 0f, groundY + 18f,
                Color.argb((88 * w.wetness).toInt().coerceIn(0, 255), 140, 220, 255),
                Color.TRANSPARENT,
                Shader.TileMode.CLAMP,
            )
            c.drawRect(worldLeft, groundY, worldRight, groundY + 18f, smoothPaint)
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

        // 4. Hero Lantern / Visor Radial Halo (centered on hero torso)
        val curPlayerH = if (engine.ducking) engine.playerDuckHeight else engine.playerStandHeight
        val px = engine.playerX + engine.playerWidth * 0.5f
        val py = engine.playerY + curPlayerH * 0.5f
        val haloStrength = max(0.18f, w.fogDensity * 0.55f)
        val haloR = 38f + w.fogDensity * 34f
        smoothPaint.shader = RadialGradient(
            px, py, haloR,
            Color.argb((haloStrength * 140).toInt().coerceIn(0, 255), 255, 240, 196),
            Color.TRANSPARENT,
            Shader.TileMode.CLAMP,
        )
        c.drawCircle(px, py, haloR, smoothPaint)
        smoothPaint.shader = null

        // 5. Screen-wide Lightning Illumination Flash
        if (w.lightningFlash > 0.02f) {
            smoothPaint.color = Color.argb((w.lightningFlash * 115f).toInt().coerceIn(0, 255), 232, 246, 255)
            c.drawRect(worldLeft, worldTop, worldRight, worldBottom, smoothPaint)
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
