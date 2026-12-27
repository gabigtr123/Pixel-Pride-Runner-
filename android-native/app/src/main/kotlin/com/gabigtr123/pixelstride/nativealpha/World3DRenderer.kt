package com.gabigtr123.pixelstride.nativealpha

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Shader
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.tan

/**
 * Pure-Kotlin, zero-allocation Hardware-Canvas 3D Perspective Voxel & Diorama Renderer for Android.
 * Mirrors Web 3D Mode (Beta): true 4x4 perspective camera (Diorama 3/4 oblique & Chase corridor),
 * directional N·L face shading, real-time ground contact shadows, 3D elevated highway & biome landmarks,
 * 3D pyramid spikes, 3D spinning coins, 3D platforms, and depth-extruded stacked-voxel sprites.
 */
internal class World3DRenderer(
    private val ui: PixelUiToolkit,
) {
    private val viewMat = FloatArray(16)
    private val projMat = FloatArray(16)
    private val viewProj = FloatArray(16)

    // Pre-allocated scratch arrays for zero per-frame GC churn
    private val polyPath = Path()
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val skyPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val linePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val pxOut = FloatArray(8)
    private val pyOut = FloatArray(8)
    private val pwOut = FloatArray(8)
    private val projPt = FloatArray(4) // x, y, depth, scale

    private var cachedSkyW = -1f
    private var cachedSkyH = -1f
    private var cachedSkyTop = 0
    private var cachedSkyMid = 0
    private var cachedSkyHor = 0
    private var cachedSkyShader: LinearGradient? = null

    private var camEyeX = 0f
    private var camEyeY = 0f
    private var camEyeZ = 0f
    private var sunDirX = 0.42f
    private var sunDirY = 0.78f
    private var sunDirZ = 0.52f
    private var nightFactor = 0f

    companion object {
        private val PLASTIC_COLORS = intArrayOf(
            0xFFE42A2A.toInt(),
            0xFF1E6CE0.toInt(),
            0xFFF8C818.toInt(),
            0xFF24B444.toInt(),
            0xFFF47818.toInt(),
            0xFFF2F5FA.toInt(),
        )

        fun hashUnit(n: Int): Float {
            var x = n xor 0x9E3779B9.toInt()
            x = (x xor (x ushr 16)) * 0x85EBCA6B.toInt()
            x = (x xor (x ushr 13)) * 0xC2B2AE35.toInt()
            x = x xor (x ushr 16)
            return ((x and 0x7FFFFFFF).toFloat() / 2147483647f)
        }

        fun lerpColor(a: Int, b: Int, tRaw: Float): Int {
            val t = tRaw.coerceIn(0f, 1f)
            val ar = Color.red(a)
            val ag = Color.green(a)
            val ab = Color.blue(a)
            val br = Color.red(b)
            val bg = Color.green(b)
            val bb = Color.blue(b)
            return Color.rgb(
                (ar + (br - ar) * t).toInt().coerceIn(0, 255),
                (ag + (bg - ag) * t).toInt().coerceIn(0, 255),
                (ab + (bb - ab) * t).toInt().coerceIn(0, 255),
            )
        }

        fun shadeColor(color: Int, factor: Float, alpha: Int = 255): Int {
            val r = (Color.red(color) * factor).toInt().coerceIn(0, 255)
            val g = (Color.green(color) * factor).toInt().coerceIn(0, 255)
            val b = (Color.blue(color) * factor).toInt().coerceIn(0, 255)
            return Color.argb(alpha.coerceIn(0, 255), r, g, b)
        }
    }

    fun renderWorld3D(c: Canvas, vw: Float, vh: Float, engine: GameEngine) {
        val biome = resolveActiveBiome(engine)
        nightFactor = engine.nightFactor().coerceIn(0f, 1f)
        val isPortrait = vh >= vw
        val isNeon = engine.neonTheme || (!engine.christmasTheme && !engine.winterTheme && !engine.plasticTheme && (engine.zoneIndex % BIOMES.size) == 6)
        val isPlastic = engine.plasticTheme

        // Compute directional sun arc synchronized with 30s day/night cycle
        val sunsetBell = sin(nightFactor * PI.toFloat())
        sunDirX = 0.42f - sunsetBell * 0.18f
        sunDirY = if (isNeon) 0.62f else 0.78f - sunsetBell * 0.24f
        sunDirZ = 0.52f
        val sLen = hypot(hypot(sunDirX, sunDirY), sunDirZ).coerceAtLeast(0.001f)
        sunDirX /= sLen
        sunDirY /= sLen
        sunDirZ /= sLen

        setupCamera(engine, vw, vh, isPortrait)

        // 1. Procedural 3D Sky Dome + Stars + Sun/Moon/Synth-Sun + Aurora
        drawSkyDome(c, vw, vh, engine, biome, isNeon)

        // 2. Distant 3D Mountains & Volumetric Voxel Clouds
        val smoothScroll = engine.scrollX
        drawDistantMountainsAndClouds(c, vw, vh, engine, biome, smoothScroll, isNeon, isPlastic)

        // 3. Background Valley / Synthwave Grid + Mid-ground Biome Landmarks
        drawBackgroundPlaneAndLandmarks(c, vw, vh, engine, biome, smoothScroll, isNeon, isPlastic)

        // 4. Elevated 3D Causeway Track, Stratified Cliff Face & Surface Patches
        drawTrackAndPatches(c, vw, vh, engine, biome, smoothScroll, isNeon, isPlastic)

        // 5. 3D Geysers, Best Distance Flag & Platforms
        drawGeysersFlagAndPlatforms(c, vw, vh, engine, biome, isNeon, isPlastic)

        // 6. Real-Time Ground Contact Drop Shadows
        drawGroundShadows(c, vw, vh, engine)

        // 7. 3D Pickups, Hazards, Ghost, Pet, Boss & Sculpted 3D Hero
        drawCollectibles3D(c, vw, vh, engine, isPlastic)
        drawHazards3D(c, vw, vh, engine, isNeon, isPlastic)
        drawGhostPetBossAndHero3D(c, vw, vh, engine, isPlastic)

        // 8. Near Foreground Low Accent Props (exciting 3D foreground parallax!)
        drawForegroundProps(c, vw, vh, engine, biome, smoothScroll, isNeon, isPlastic)

        // 9. 3D Particles, Weather Precipitation, Storm Lightning & Floating Popups
        drawParticlesWeatherAndPopups3D(c, vw, vh, engine)
    }

    private fun resolveActiveBiome(engine: GameEngine): BiomePalette = when {
        engine.christmasTheme -> CHRISTMAS_BIOME_PALETTE
        engine.winterTheme -> WINTER_BIOME_PALETTE
        engine.neonTheme -> BIOMES[6]
        engine.plasticTheme -> PLASTIC_BIOME_PALETTE
        else -> BIOMES[((engine.zoneIndex % BIOMES.size) + BIOMES.size) % BIOMES.size]
    }

    private fun setupCamera(engine: GameEngine, vw: Float, vh: Float, isPortrait: Boolean) {
        val cam = engine.cameraController
        val titleBlend = (1f - cam.launchProgress.coerceIn(0f, 1f))
        val speedRatio = ((engine.effectiveScrollSpeed - 140f) / 170f).coerceIn(0f, 1f)
        val dashBoost = if (engine.dashTimer > 0f) 1f else 0f
        val flowBoost = if (engine.flowOverdriveTimer > 0f) 1f else 0f
        val playerFeetY = engine.playerY + (if (engine.ducking) engine.playerDuckHeight else engine.playerStandHeight)
        val playerAlt = max(0f, engine.groundY - playerFeetY)

        val shakeMag = if (engine.screenShake > 0.2f) engine.screenShake * 0.55f else 0f
        val shakeX = if (shakeMag > 0f) sin(engine.shakePhase * 68f) * shakeMag else 0f
        val shakeY = if (shakeMag > 0f) cos(engine.shakePhase * 84f) * shakeMag else 0f

        val targetX: Float
        val targetY: Float
        val targetZ: Float
        val fovDeg: Float

        if (engine.camera3D == Camera3DMode.CHASE) {
            val orbit = titleBlend * sin(engine.elapsed * 0.45f) * 12f
            val baseDist = if (isPortrait) 184f else 156f
            val dist = baseDist / cam.zoom.coerceIn(0.92f, 1.12f)
            targetX = engine.playerX + 124f + cam.lookAheadX * 0.85f + speedRatio * 16f + shakeX * 0.5f
            targetY = 26f + playerAlt * 0.26f + titleBlend * 6f + shakeY * 0.45f
            targetZ = -4f
            camEyeX = engine.playerX - (if (isPortrait) 48f else 64f) + orbit * 0.5f + shakeX
            camEyeY = (if (isPortrait) 86f else 74f) + playerAlt * 0.34f + titleBlend * 10f + shakeY
            camEyeZ = dist + orbit * 0.35f
            fovDeg = (if (isPortrait) 52f else 48f) + speedRatio * 3.5f + dashBoost * 4.5f + flowBoost * 2.4f - titleBlend * 3f
        } else {
            val sweepX = titleBlend * sin(engine.elapsed * 0.38f) * 16f
            val zoomScale = 1f / (cam.zoom * (1f + titleBlend * 0.03f)).coerceIn(0.94f, 1.08f)
            val camZ = (if (isPortrait) 308f else 244f) * zoomScale
            val centerX = (if (isPortrait) 132f else 206f) + cam.lookAheadX * 0.7f
            val centerY = (if (isPortrait) 44f else 40f) + playerAlt * 0.24f - cam.offsetY * 0.25f
            targetX = centerX + shakeX * 0.4f
            targetY = centerY + shakeY * 0.4f
            targetZ = -2f
            camEyeX = centerX - (if (isPortrait) 44f else 62f) + sweepX + shakeX
            camEyeY = centerY + (if (isPortrait) 62f else 54f) + titleBlend * 10f + shakeY
            camEyeZ = camZ
            fovDeg = (if (isPortrait) 48f else 41f) + speedRatio * 2.4f + dashBoost * 3.2f + flowBoost * 1.8f - titleBlend * 2f
        }

        val aspect = (vw / vh.coerceAtLeast(1f)).coerceAtLeast(0.25f)
        setLookAt(viewMat, camEyeX, camEyeY, camEyeZ, targetX, targetY, targetZ)
        setPerspective(projMat, fovDeg * (PI.toFloat() / 180f), aspect, 12f, 920f)
        mulMat4(viewProj, projMat, viewMat)
    }

    private fun setLookAt(out: FloatArray, ex: Float, ey: Float, ez: Float, tx: Float, ty: Float, tz: Float) {
        var zx = ex - tx
        var zy = ey - ty
        var zz = ez - tz
        val zLen = hypot(hypot(zx, zy), zz).coerceAtLeast(1e-5f)
        zx /= zLen; zy /= zLen; zz /= zLen

        // up = (0, 1, 0)
        var xx = zz
        var xy = 0f
        var xz = -zx
        val xLen = hypot(xx, xz).coerceAtLeast(1e-5f)
        xx /= xLen; xz /= xLen

        val yx = zy * xz - zz * xy
        val yy = zz * xx - zx * xz
        val yz = zx * xy - zy * xx

        out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0f
        out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0f
        out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0f
        out[12] = -(xx * ex + xy * ey + xz * ez)
        out[13] = -(yx * ex + yy * ey + yz * ez)
        out[14] = -(zx * ex + zy * ey + zz * ez)
        out[15] = 1f
    }

    private fun setPerspective(out: FloatArray, fovYRad: Float, aspect: Float, near: Float, far: Float) {
        val f = 1f / tan(fovYRad * 0.5f)
        val nf = 1f / (near - far)
        out.fill(0f)
        out[0] = f / aspect
        out[5] = f
        out[10] = (far + near) * nf
        out[11] = -1f
        out[14] = 2f * far * near * nf
    }

    private fun mulMat4(out: FloatArray, a: FloatArray, b: FloatArray) {
        for (col in 0 until 4) {
            val o = col * 4
            val b0 = b[o]; val b1 = b[o + 1]; val b2 = b[o + 2]; val b3 = b[o + 3]
            out[o] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3
            out[o + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3
            out[o + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3
            out[o + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3
        }
    }

    private fun project(wx: Float, wy: Float, wz: Float, vw: Float, vh: Float): Boolean {
        val cx = viewProj[0] * wx + viewProj[4] * wy + viewProj[8] * wz + viewProj[12]
        val cy = viewProj[1] * wx + viewProj[5] * wy + viewProj[9] * wz + viewProj[13]
        val cw = viewProj[3] * wx + viewProj[7] * wy + viewProj[11] * wz + viewProj[15]
        if (cw <= 2f) return false
        val invW = 1f / cw
        projPt[0] = (cx * invW * 0.5f + 0.5f) * vw
        projPt[1] = (0.5f - cy * invW * 0.5f) * vh
        projPt[2] = cw
        projPt[3] = (vh * 0.5f * viewProj[5]) * invW
        return true
    }

    private fun drawQuad(c: Canvas, x0: Float, y0: Float, x1: Float, y1: Float, x2: Float, y2: Float, x3: Float, y3: Float, color: Int) {
        polyPath.rewind()
        polyPath.moveTo(x0, y0)
        polyPath.lineTo(x1, y1)
        polyPath.lineTo(x2, y2)
        polyPath.lineTo(x3, y3)
        polyPath.close()
        fillPaint.color = color
        c.drawPath(polyPath, fillPaint)
    }

    private fun drawTri(c: Canvas, x0: Float, y0: Float, x1: Float, y1: Float, x2: Float, y2: Float, color: Int) {
        polyPath.rewind()
        polyPath.moveTo(x0, y0)
        polyPath.lineTo(x1, y1)
        polyPath.lineTo(x2, y2)
        polyPath.close()
        fillPaint.color = color
        c.drawPath(polyPath, fillPaint)
    }

    /**
     * Draws a true perspective-projected 3D axis-aligned shaded box with directional sun lighting
     * on top (+Y), front (+Z), and visible side (+X or -X) faces.
     */
    private fun drawBox3D(
        c: Canvas,
        vw: Float,
        vh: Float,
        cx: Float,
        cy: Float,
        cz: Float,
        sx: Float,
        sy: Float,
        sz: Float,
        baseColor: Int,
        emissive: Float = 0f,
    ) {
        val hx = sx * 0.5f
        val hy = sy * 0.5f
        val hz = sz * 0.5f
        val x0 = cx - hx; val x1 = cx + hx
        val y0 = cy - hy; val y1 = cy + hy
        val z0 = cz - hz; val z1 = cz + hz

        // Project 8 corners: 0..3 bottom (z1,z1,z0,z0), 4..7 top (z1,z1,z0,z0)
        val cornersX = floatArrayOf(x0, x1, x1, x0, x0, x1, x1, x0)
        val cornersY = floatArrayOf(y0, y0, y0, y0, y1, y1, y1, y1)
        val cornersZ = floatArrayOf(z1, z1, z0, z0, z1, z1, z0, z0)
        for (i in 0 until 8) {
            val wx = cornersX[i]; val wy = cornersY[i]; val wz = cornersZ[i]
            val cw = viewProj[3] * wx + viewProj[7] * wy + viewProj[11] * wz + viewProj[15]
            if (cw <= 2f) return
            val invW = 1f / cw
            val pcx = viewProj[0] * wx + viewProj[4] * wy + viewProj[8] * wz + viewProj[12]
            val pcy = viewProj[1] * wx + viewProj[5] * wy + viewProj[9] * wz + viewProj[13]
            pxOut[i] = (pcx * invW * 0.5f + 0.5f) * vw
            pyOut[i] = (0.5f - pcy * invW * 0.5f) * vh
            pwOut[i] = cw
        }

        // Quick frustum cull
        var minX = pxOut[0]; var maxX = pxOut[0]
        var minY = pyOut[0]; var maxY = pyOut[0]
        for (i in 1 until 8) {
            if (pxOut[i] < minX) minX = pxOut[i]
            if (pxOut[i] > maxX) maxX = pxOut[i]
            if (pyOut[i] < minY) minY = pyOut[i]
            if (pyOut[i] > maxY) maxY = pyOut[i]
        }
        if (maxX < -40f || minX > vw + 40f || maxY < -40f || minY > vh + 40f) return

        val nightDim = if (emissive > 0.4f) 1.06f else (1f - nightFactor * 0.28f)
        val topLit = ((0.64f + sunDirY * 0.48f) * nightDim).coerceAtLeast(0.45f)
        val frontLit = ((0.52f + sunDirZ * 0.44f) * nightDim).coerceAtLeast(0.36f)
        val sideLit = ((0.42f + abs(sunDirX) * 0.34f) * nightDim).coerceAtLeast(0.30f)

        // Visible side face (-X if camera is left of box, +X if camera is right of box)
        if (camEyeX < x0) {
            drawQuad(c, pxOut[3], pyOut[3], pxOut[0], pyOut[0], pxOut[4], pyOut[4], pxOut[7], pyOut[7], shadeColor(baseColor, sideLit))
        } else if (camEyeX > x1) {
            drawQuad(c, pxOut[1], pyOut[1], pxOut[2], pyOut[2], pxOut[6], pyOut[6], pxOut[5], pyOut[5], shadeColor(baseColor, sideLit * 0.92f))
        }

        // Front face (+Z)
        if (camEyeZ > z1) {
            drawQuad(c, pxOut[0], pyOut[0], pxOut[1], pyOut[1], pxOut[5], pyOut[5], pxOut[4], pyOut[4], shadeColor(baseColor, frontLit))
        }

        // Top face (+Y)
        if (camEyeY > y1) {
            drawQuad(c, pxOut[4], pyOut[4], pxOut[5], pyOut[5], pxOut[6], pyOut[6], pxOut[7], pyOut[7], shadeColor(baseColor, topLit))
        }
    }

    /**
     * Draws a true perspective-projected 4-sided 3D Pyramid (used for spikes, pines, crystals, mountains!).
     */
    private fun drawPyramid3D(
        c: Canvas,
        vw: Float,
        vh: Float,
        cx: Float,
        baseY: Float,
        cz: Float,
        sx: Float,
        sy: Float,
        sz: Float,
        baseColor: Int,
        emissive: Float = 0f,
    ) {
        val hx = sx * 0.5f
        val hz = sz * 0.5f
        val xs = floatArrayOf(cx - hx, cx + hx, cx + hx, cx - hx, cx)
        val ys = floatArrayOf(baseY, baseY, baseY, baseY, baseY + sy)
        val zs = floatArrayOf(cz + hz, cz + hz, cz - hz, cz - hz, cz)

        for (i in 0 until 5) {
            val cw = viewProj[3] * xs[i] + viewProj[7] * ys[i] + viewProj[11] * zs[i] + viewProj[15]
            if (cw <= 2f) return
            val invW = 1f / cw
            val pcx = viewProj[0] * xs[i] + viewProj[4] * ys[i] + viewProj[8] * zs[i] + viewProj[12]
            val pcy = viewProj[1] * xs[i] + viewProj[5] * ys[i] + viewProj[9] * zs[i] + viewProj[13]
            pxOut[i] = (pcx * invW * 0.5f + 0.5f) * vw
            pyOut[i] = (0.5f - pcy * invW * 0.5f) * vh
        }

        val nightDim = if (emissive > 0.4f) 1.08f else (1f - nightFactor * 0.26f)
        // Left/right visible side slope
        if (camEyeX < cx) {
            drawTri(c, pxOut[3], pyOut[3], pxOut[0], pyOut[0], pxOut[4], pyOut[4], shadeColor(baseColor, 0.72f * nightDim))
        } else {
            drawTri(c, pxOut[1], pyOut[1], pxOut[2], pyOut[2], pxOut[4], pyOut[4], shadeColor(baseColor, 0.66f * nightDim))
        }
        // Front lit slope (+Z)
        drawTri(c, pxOut[0], pyOut[0], pxOut[1], pyOut[1], pxOut[4], pyOut[4], shadeColor(baseColor, 1.02f * nightDim))
    }

    private fun drawSkyDome(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: BiomePalette,
        isNeon: Boolean,
    ) {
        val nf = nightFactor
        val sunsetBell = sin(nightFactor * PI.toFloat())
        var topCol = if (isNeon) 0xFF050214.toInt() else lerpColor(biome.skyTop, 0xFF06091A.toInt(), nf * 0.82f)
        var midCol = if (isNeon) 0xFF150738.toInt() else lerpColor(biome.skyMid, 0xFF10193C.toInt(), nf * 0.78f)
        var horCol = if (isNeon) 0xFF3E0D66.toInt() else lerpColor(biome.skyHorizon, 0xFF1D2D5E.toInt(), nf * 0.68f)

        if (!isNeon && !engine.christmasTheme && sunsetBell > 0.1f) {
            horCol = lerpColor(horCol, 0xFFFF8C54.toInt(), sunsetBell * 0.34f)
            midCol = lerpColor(midCol, 0xFF9C446C.toInt(), sunsetBell * 0.18f)
        }

        if (cachedSkyShader == null || cachedSkyW != vw || cachedSkyH != vh ||
            cachedSkyTop != topCol || cachedSkyMid != midCol || cachedSkyHor != horCol
        ) {
            cachedSkyW = vw; cachedSkyH = vh
            cachedSkyTop = topCol; cachedSkyMid = midCol; cachedSkyHor = horCol
            cachedSkyShader = LinearGradient(
                0f, 0f, 0f, vh,
                intArrayOf(topCol, midCol, horCol),
                floatArrayOf(0f, 0.46f, 1f),
                Shader.TileMode.CLAMP,
            )
            skyPaint.shader = cachedSkyShader
        }
        c.drawRect(0f, 0f, vw, vh, skyPaint)

        // Twinkling night stars
        val starAlpha = max(biome.starAlpha, if (isNeon) 0.88f else nightFactor * 0.92f)
        if (starAlpha > 0.06f) {
            for (i in 0 until 36) {
                val sx = hashUnit(i * 31 + 7) * vw
                val sy = hashUnit(i * 47 + 13) * vh * 0.48f
                val twinkle = 0.55f + 0.45f * sin(engine.elapsed * (2.5f + (i % 5)) + i)
                fillPaint.color = Color.argb((starAlpha * twinkle * 230f).toInt().coerceIn(0, 255), 240, 248, 255)
                val sz = if (i % 4 == 0) 3.2f else 2f
                c.drawRect(sx, sy, sx + sz, sy + sz, fillPaint)
            }
        }

        // Aurora Borealis ribbons in Winter / Christmas / Peaks / Astral
        val biomeIdx = engine.zoneIndex % BIOMES.size
        if (engine.winterTheme || engine.christmasTheme || biomeIdx == 3 || biomeIdx == 9) {
            val auroraAlpha = if (engine.winterTheme || engine.christmasTheme) 0.45f else nightFactor * 0.55f
            if (auroraAlpha > 0.08f) {
                val segs = 12
                val segW = vw / segs
                for (s in 0 until segs) {
                    val x0 = s * segW
                    val wave = sin(s * 0.65f + engine.elapsed * 0.8f) * vh * 0.04f
                    val ay = vh * 0.18f + wave
                    fillPaint.color = Color.argb((auroraAlpha * 95f).toInt().coerceIn(0, 140), 56, 240, 180)
                    c.drawRect(x0, ay, x0 + segW + 2f, ay + vh * 0.07f, fillPaint)
                }
            }
        }

        // Celestial Sun / Sunset / Moon / Synthwave Striped Sun
        val celX = vw * 0.74f
        val celY = vh * (0.20f + sunsetBell * 0.08f)
        val celR = min(vw, vh) * 0.075f
        fillPaint.color = shadeColor(biome.celestialColor, 1.0f, alpha = 64)
        c.drawCircle(celX, celY, celR * 1.9f, fillPaint)
        fillPaint.color = biome.celestialColor
        c.drawCircle(celX, celY, celR, fillPaint)
        if (isNeon) {
            // Retro synthwave horizontal scanlines across sun disc
            fillPaint.color = midCol
            for (k in 0 until 4) {
                val sy = celY + celR * (0.1f + k * 0.22f)
                c.drawRect(celX - celR, sy, celX + celR, sy + celR * 0.09f, fillPaint)
            }
        }
    }

    private fun drawDistantMountainsAndClouds(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: BiomePalette,
        smoothScroll: Float,
        isNeon: Boolean,
        isPlastic: Boolean,
    ) {
        // Distant 3D mountain peaks / neon megatowers (0.16x parallax)
        val mtnSpan = 106f
        val mtnScroll = smoothScroll * 0.16f
        val baseMtn = floor(mtnScroll / mtnSpan).toInt()
        val mtnOff = -(mtnScroll - baseMtn * mtnSpan)
        for (i in -3..9) {
            val id = baseMtn + i
            val mx = i * mtnSpan + mtnOff
            val h = 60f + hashUnit(id * 41 + 3) * 56f
            val w = 66f + hashUnit(id * 17 + 9) * 38f
            val mz = -114f - hashUnit(id * 53 + 11) * 32f
            when {
                isNeon -> {
                    drawBox3D(c, vw, vh, mx, h * 0.45f - 20f, mz, w * 0.46f, h, w * 0.4f, biome.farMountain)
                    drawBox3D(c, vw, vh, mx, h * 0.9f - 20f, mz + w * 0.21f, w * 0.46f, 2.5f, 2f, 0xFFFF2E97.toInt(), emissive = 0.85f)
                }
                isPlastic -> {
                    val col = PLASTIC_COLORS[((id % 6) + 6) % 6]
                    drawBox3D(c, vw, vh, mx, h * 0.36f - 20f, mz, w * 0.54f, h * 0.72f, w * 0.44f, col)
                }
                else -> {
                    drawPyramid3D(c, vw, vh, mx, -24f, mz, w, h, w * 0.85f, biome.farMountain)
                    if (engine.winterTheme || engine.christmasTheme || (engine.zoneIndex % BIOMES.size) == 0 || (engine.zoneIndex % BIOMES.size) == 3) {
                        drawPyramid3D(c, vw, vh, mx, -24f + h * 0.68f, mz, w * 0.34f, h * 0.34f, w * 0.30f, 0xFFF2F8FF.toInt())
                    }
                }
            }
        }

        // Volumetric 3D Voxel Clouds
        val cloudSpan = 140f
        val cloudScroll = smoothScroll * 0.09f + engine.elapsed * 7f
        val baseCloud = floor(cloudScroll / cloudSpan).toInt()
        val cloudOff = -(cloudScroll - baseCloud * cloudSpan)
        val cloudCol = lerpColor(biome.cloudMain, 0xFF34446E.toInt(), nightFactor * 0.55f)
        for (i in -2..6) {
            val id = baseCloud + i
            val cx = i * cloudSpan + cloudOff
            val cy = 112f + hashUnit(id * 31 + 5) * 32f
            val cz = -52f - hashUnit(id * 19 + 13) * 46f
            val cw = 28f + hashUnit(id * 11 + 2) * 20f
            drawBox3D(c, vw, vh, cx, cy, cz, cw, 7f, 15f, cloudCol)
            drawBox3D(c, vw, vh, cx - cw * 0.16f, cy + 5f, cz, cw * 0.54f, 5.5f, 12f, cloudCol)
        }
    }

    private fun drawBackgroundPlaneAndLandmarks(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: BiomePalette,
        smoothScroll: Float,
        isNeon: Boolean,
        isPlastic: Boolean,
    ) {
        // Receding background ground/sea/synthwave grid plane
        val bgCol = when {
            isNeon -> 0xFF060318.toInt()
            isPlastic -> 0xFF1A5CC4.toInt()
            (engine.zoneIndex % BIOMES.size) == 7 -> 0xFF0E5E7C.toInt()
            (engine.zoneIndex % BIOMES.size) == 4 -> 0xFFD84818.toInt()
            else -> shadeColor(biome.nearHill, 0.74f)
        }
        drawBox3D(c, vw, vh, 240f, -22f, -92f, 960f, 4f, 150f, bgCol)
        val fgFloorCol = when {
            isNeon -> 0xFF060318.toInt()
            isPlastic -> 0xFF1856B8.toInt()
            engine.winterTheme || engine.christmasTheme -> 0xFF8CC8E8.toInt()
            else -> 0xFF2C84B8.toInt()
        }
        drawBox3D(c, vw, vh, 240f, -28f, 82f, 960f, 3f, 120f, fgFloorCol)

        if (isNeon) {
            // Glowing perspective synthwave horizon grid lines!
            linePaint.strokeWidth = 2f
            linePaint.color = 0xCC00F5FF.toInt()
            for (z in -34 downTo -142 step 26) {
                if (project(-80f, -19.5f, z.toFloat(), vw, vh)) {
                    val x0 = projPt[0]; val y0 = projPt[1]
                    if (project(520f, -19.5f, z.toFloat(), vw, vh)) {
                        c.drawLine(x0, y0, projPt[0], projPt[1], linePaint)
                    }
                }
            }
            linePaint.color = 0xAA9C38FF.toInt()
            val gSpacing = 38f
            val gOff = -(smoothScroll % gSpacing)
            for (g in -3..16) {
                val gx = g * gSpacing + gOff
                if (project(gx, -19.5f, -24f, vw, vh)) {
                    val x0 = projPt[0]; val y0 = projPt[1]
                    if (project(gx, -19.5f, -148f, vw, vh)) {
                        c.drawLine(x0, y0, projPt[0], projPt[1], linePaint)
                    }
                }
            }
        }

        // Mid-ground 3D biome landmarks along z in [-52, -24]
        val propSpan = 60f
        val baseTile = floor(smoothScroll / propSpan).toInt()
        val propOff = -(smoothScroll - baseTile * propSpan)
        val biomeIdx = engine.zoneIndex % BIOMES.size

        for (i in -3..12) {
            val id = baseTile + i
            val px = i * propSpan + propOff
            val r1 = hashUnit(id * 13 + 7)
            val r2 = hashUnit(id * 29 + 17)
            val pz = -28f - r1 * 22f

            when {
                isPlastic -> {
                    val c1 = PLASTIC_COLORS[(r1 * 6f).toInt().coerceIn(0, 5)]
                    val c2 = PLASTIC_COLORS[(r2 * 6f).toInt().coerceIn(0, 5)]
                    val h = 18f + r2 * 24f
                    drawBox3D(c, vw, vh, px, h * 0.5f - 12f, pz, 15f, h, 13f, c1)
                    drawBox3D(c, vw, vh, px, h - 7f, pz, 11f, 9f, 11f, c2)
                }
                isNeon -> {
                    val h = 34f + r2 * 52f
                    val w = 16f + r1 * 10f
                    drawBox3D(c, vw, vh, px, h * 0.5f - 18f, pz - 8f, w, h, w * 0.85f, 0xFF160C36.toInt())
                    val neon = if (r2 > 0.5f) 0xFF00F5FF.toInt() else 0xFFFF2E97.toInt()
                    drawBox3D(c, vw, vh, px, h * 0.5f - 16f, pz - 8f + w * 0.45f, 2.2f, h * 0.8f, 1.2f, neon, emissive = 0.9f)
                }
                engine.christmasTheme || engine.winterTheme -> {
                    if (engine.christmasTheme && r2 > 0.62f) {
                        drawBox3D(c, vw, vh, px, 4f, pz, 17f, 15f, 13f, 0xFFA42834.toInt())
                        drawPyramid3D(c, vw, vh, px, 11.5f, pz, 21f, 12f, 17f, 0xFFF4FAFF.toInt())
                        drawBox3D(c, vw, vh, px, 4f, pz + 6.8f, 5f, 5f, 1f, 0xFFFFE66C.toInt(), emissive = 0.9f)
                    } else {
                        drawBox3D(c, vw, vh, px, -2f, pz, 4f, 12f, 4f, 0xFF6C3E24.toInt())
                        drawPyramid3D(c, vw, vh, px, 2f, pz, 15f, 15f, 15f, 0xFF1E7848.toInt())
                        drawPyramid3D(c, vw, vh, px, 12f, pz, 11f, 13f, 11f, 0xFFF2FAFF.toInt())
                    }
                }
                biomeIdx == 1 -> {
                    // Pyramid Canyon
                    if (r2 > 0.45f) {
                        drawPyramid3D(c, vw, vh, px, -16f, pz - 8f, 24f + r1 * 12f, 22f + r2 * 20f, 24f + r1 * 12f, biome.ruinColor)
                    } else {
                        drawBox3D(c, vw, vh, px, 6f, pz + 4f, 4.5f, 20f, 4.5f, 0xFF2E9848.toInt())
                        drawBox3D(c, vw, vh, px - 5.5f, 9f, pz + 4f, 6f, 3.5f, 3.5f, 0xFF2E9848.toInt())
                        drawBox3D(c, vw, vh, px + 5.5f, 7f, pz + 4f, 6f, 3.5f, 3.5f, 0xFF2E9848.toInt())
                    }
                }
                biomeIdx == 3 -> {
                    // Crystal Peaks
                    val cCol = if (r2 > 0.5f) 0xFF48E8FF.toInt() else 0xFFC878FF.toInt()
                    drawPyramid3D(c, vw, vh, px, -12f, pz, 11f, 24f + r2 * 28f, 11f, cCol, emissive = 0.35f)
                }
                biomeIdx == 9 -> {
                    // Astral Citadel floating obelisks
                    val bob = sin(engine.elapsed * 1.6f + id) * 4f
                    drawBox3D(c, vw, vh, px, 16f + bob, pz - 4f, 11f, 22f, 11f, 0xFF221646.toInt())
                    drawPyramid3D(c, vw, vh, px, 27f + bob, pz - 4f, 9f, 10f, 9f, 0xFFC868FF.toInt(), emissive = 0.75f)
                }
                else -> {
                    // Highland Meadows / Starlight / Atlantis / Clockwork
                    if (r2 > 0.68f) {
                        drawBox3D(c, vw, vh, px - 6.5f, 4f, pz, 5f, 20f, 6f, biome.ruinColor)
                        drawBox3D(c, vw, vh, px + 6.5f, 4f, pz, 5f, 20f, 6f, biome.ruinColor)
                        drawBox3D(c, vw, vh, px, 15f, pz, 19f, 4.5f, 7f, biome.ruinHighlight)
                    } else {
                        drawBox3D(c, vw, vh, px, -3f, pz, 4.2f, 13f, 4.2f, 0xFF6E3E22.toInt())
                        drawPyramid3D(c, vw, vh, px, 2f, pz, 14f, 15f, 14f, biome.nearHill)
                        drawPyramid3D(c, vw, vh, px, 12f, pz, 10f, 12f, 10f, biome.grassTop)
                    }
                }
            }
        }
    }

    private fun drawTrackAndPatches(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: BiomePalette,
        smoothScroll: Float,
        isNeon: Boolean,
        isPlastic: Boolean,
    ) {
        val tileW = 30f
        val baseTile = floor(smoothScroll / tileW).toInt()
        val tileOff = -(smoothScroll - baseTile * tileW)

        // Draw tiles back-to-front relative to camera X so side faces overlap cleanly
        for (i in 22 downTo -4) {
            val worldTile = baseTile + i
            val cx = i * tileW + tileOff + tileW * 0.5f
            val alt = (worldTile and 1) == 0
            if (isPlastic) {
                val brickCol = PLASTIC_COLORS[((worldTile % 6) + 6) % 6]
                val topCol = if (alt) 0xFF28B848.toInt() else 0xFF22A640.toInt()
                drawBox3D(c, vw, vh, cx, -13f, 0f, tileW - 0.5f, 21f, 30f, brickCol)
                drawBox3D(c, vw, vh, cx, -1.5f, 0f, tileW - 0.3f, 3.2f, 31f, topCol)
                // Glossy LEGO studs along the front/back top track border
                drawBox3D(c, vw, vh, cx - 7f, 0.7f, 11.5f, 4.5f, 1.4f, 4.5f, 0xFF56E276.toInt())
                drawBox3D(c, vw, vh, cx + 7f, 0.7f, 11.5f, 4.5f, 1.4f, 4.5f, 0xFF56E276.toInt())
            } else {
                val dirtCol = if (alt) biome.dirtMain else shadeColor(biome.dirtMain, 0.92f)
                val grassCol = if (alt) biome.grassTop else shadeColor(biome.grassTop, 0.94f)
                drawBox3D(c, vw, vh, cx, -15f, 0f, tileW + 0.3f, 26f, 30f, dirtCol)
                drawBox3D(c, vw, vh, cx, -1.6f, 0f, tileW + 0.3f, 3.2f, 31.4f, grassCol, emissive = if (isNeon) 0.1f else 0f)
                val curbCol = if (isNeon) 0xFF00F5FF.toInt() else biome.grassTrim
                drawBox3D(c, vw, vh, cx, -2.2f, 16.0f, tileW + 0.3f, 3.4f, 1.8f, curbCol, emissive = if (isNeon) 0.85f else 0f)
                if (isNeon) {
                    drawBox3D(c, vw, vh, cx, 0.25f, 0f, 13f, 0.5f, 1.6f, 0xFFFF2E97.toInt(), emissive = 0.9f)
                }
            }
        }

        // Weather surface patches
        val patches = engine.weatherEngine.patches
        for (i in 0 until patches.size) {
            val p = patches[i]
            val cx = p.x + p.width * 0.5f
            val col = when (p.kind) {
                "puddle" -> 0xFF54C8FF.toInt()
                "ice" -> 0xFFB8F0FF.toInt()
                else -> 0xFFF4FAFF.toInt()
            }
            val h = if (p.kind == "snowdrift") 2.0f else 0.6f
            drawBox3D(c, vw, vh, cx, h * 0.5f, 0f, p.width, h, 22f, col, emissive = 0.12f)
        }
    }

    private fun drawGeysersFlagAndPlatforms(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: BiomePalette,
        isNeon: Boolean,
        isPlastic: Boolean,
    ) {
        // Bubble Geysers
        for (i in 0 until engine.geysers.size) {
            val g = engine.geysers[i]
            val cx = g.x + g.width * 0.5f
            drawBox3D(c, vw, vh, cx, 1.0f, 0f, g.width * 0.85f, 2.0f, 14f, 0xFF2A8EA8.toInt())
            if (g.active) {
                for (s in 0 until 5) {
                    val frac = ((engine.elapsed * 2.2f + s * 0.2f) % 1f)
                    val by = frac * 96f
                    val sz = 4f + (1f - frac) * 3f
                    drawBox3D(c, vw, vh, cx + sin(engine.elapsed * 7f + s) * 3f, by, 0f, sz, sz, sz, 0xFF78F8FF.toInt(), emissive = 0.7f)
                }
            }
        }

        // Best Distance Flag
        if (engine.runStartBestDistance >= 25) {
            val flagX = engine.playerX + (engine.runStartBestDistance - engine.distance) * 10f
            if (flagX > -40f && flagX < 520f) {
                drawBox3D(c, vw, vh, flagX, 16f, -11f, 2f, 32f, 2f, 0xFFF4D858.toInt())
                drawBox3D(c, vw, vh, flagX + 7.5f, 28f, -11f, 14f, 8f, 1.4f, 0xFFFFD038.toInt(), emissive = 0.45f)
            }
        }

        // 3D Platforms
        for (i in 0 until engine.platforms.size) {
            val plat = engine.platforms[i]
            if (plat.collapsed && plat.y > engine.groundY + 60f) continue
            val topY = engine.groundY - plat.y
            val cx = plat.x + plat.width * 0.5f
            val jitter = if (plat.crumbling) sin(engine.elapsed * 54f + plat.id) * 1.4f else 0f

            when (plat.kind) {
                PlatformKind.ZIP_RAIL -> {
                    val col = if (isNeon) 0xFF00F5FF.toInt() else 0xFF78F0FF.toInt()
                    drawBox3D(c, vw, vh, cx, topY - 1.4f, 0f, plat.width, 3.2f, 4.5f, col, emissive = 0.75f)
                    drawBox3D(c, vw, vh, cx - plat.width * 0.4f, topY * 0.5f, -5f, 3f, max(4f, topY), 3f, 0xFF4A5878.toInt())
                    drawBox3D(c, vw, vh, cx + plat.width * 0.4f, topY * 0.5f, -5f, 3f, max(4f, topY), 3f, 0xFF4A5878.toInt())
                }
                PlatformKind.SPRING -> {
                    val bounce = if (plat.springAnimTimer > 0f) sin(plat.springAnimTimer * 28f) * 3.5f else 0f
                    drawBox3D(c, vw, vh, cx, topY - 4f, 0f, plat.width, 6f, 18f, 0xFF44506C.toInt())
                    drawBox3D(c, vw, vh, cx, topY + 1f + bounce, 0f, plat.width * 0.92f, 3.2f, 15f, 0xFFFF3848.toInt(), emissive = 0.4f)
                }
                PlatformKind.CRUMBLING -> {
                    drawBox3D(c, vw, vh, cx + jitter, topY - 5f, 0f, plat.width, 9f, 18f, 0xFF885240.toInt())
                    drawBox3D(c, vw, vh, cx + jitter, topY - 1f, 0f, plat.width * 0.85f, 2f, 17f, 0xFFFF8838.toInt(), emissive = if (plat.crumbling) 0.7f else 0.15f)
                }
                PlatformKind.MOVING -> {
                    drawBox3D(c, vw, vh, cx, topY - 5f, 0f, plat.width, 9f, 18f, 0xFF344C78.toInt())
                    drawBox3D(c, vw, vh, cx, topY - 1f, 0f, plat.width + 0.6f, 2.4f, 18.8f, 0xFF58E8FF.toInt(), emissive = 0.6f)
                }
                PlatformKind.SOLID -> {
                    if (isPlastic) {
                        val bCol = PLASTIC_COLORS[plat.id % PLASTIC_COLORS.size]
                        drawBox3D(c, vw, vh, cx, topY - 5f, 0f, plat.width, 9f, 19f, bCol)
                    } else {
                        drawBox3D(c, vw, vh, cx, topY - 5.5f, 0f, plat.width, 7.5f, 18.5f, biome.dirtMain)
                        drawBox3D(c, vw, vh, cx, topY - 1.3f, 0f, plat.width + 0.6f, 2.8f, 19.2f, biome.grassTop, emissive = if (isNeon) 0.45f else 0f)
                    }
                }
            }
        }
    }

    private fun drawGroundShadows(c: Canvas, vw: Float, vh: Float, engine: GameEngine) {
        val pHeight = if (engine.ducking) engine.playerDuckHeight else engine.playerStandHeight
        val pFeetY = engine.playerY + pHeight
        val pAlt = max(0f, engine.groundY - pFeetY)
        drawContactShadow(c, vw, vh, engine.playerX + engine.playerWidth * 0.5f, 0f, 10f, pAlt)

        val boss = engine.activeBoss
        if (boss != null) {
            val bAlt = max(0f, engine.groundY - (boss.y + boss.height))
            drawContactShadow(c, vw, vh, boss.x + boss.width * 0.5f, 0f, boss.width * 0.48f, bAlt)
        }
        for (i in 0 until engine.hazards.size) {
            val h = engine.hazards[i]
            if (h.defeated) continue
            val alt = max(0f, engine.groundY - (h.y + h.height))
            drawContactShadow(c, vw, vh, h.x + h.width * 0.5f, 0f, h.width * 0.42f, alt)
        }
    }

    private fun drawContactShadow(c: Canvas, vw: Float, vh: Float, wx: Float, wz: Float, radius: Float, alt: Float) {
        if (!project(wx, 0.35f, wz, vw, vh)) return
        val shrink = (1f - alt / 160f).coerceIn(0.28f, 1f)
        val rx = radius * projPt[3] * shrink
        val ry = rx * 0.34f
        fillPaint.color = Color.argb((120f * shrink).toInt().coerceIn(24, 130), 8, 12, 26)
        c.drawOval(projPt[0] - rx, projPt[1] - ry, projPt[0] + rx, projPt[1] + ry, fillPaint)
    }

    private fun drawCollectibles3D(c: Canvas, vw: Float, vh: Float, engine: GameEngine, isPlastic: Boolean) {
        for (i in 0 until engine.collectibles.size) {
            val col = engine.collectibles[i]
            val bob = sin(engine.elapsed * 4.8f + col.bobPhase) * 2.8f
            val wx = col.x + 6f
            val wy = (engine.groundY - col.y - 6f) + bob
            if (col.type == CollectibleType.COIN || col.type == CollectibleType.STAR_COIN) {
                val spin = cos(engine.elapsed * 4.2f + col.bobPhase)
                val thick = if (col.type == CollectibleType.STAR_COIN) 12f else 8f
                val wSpin = max(2.2f, abs(spin) * thick)
                val gold = if (col.type == CollectibleType.STAR_COIN) 0xFFFFEE48.toInt() else 0xFFFFD428.toInt()
                drawBox3D(c, vw, vh, wx, wy, 0f, wSpin, thick, 3.4f, gold, emissive = 0.48f)
                if (isPlastic) {
                    drawBox3D(c, vw, vh, wx, wy, 1.8f, wSpin * 0.55f, thick * 0.55f, 1.6f, 0xFFFFF498.toInt(), emissive = 0.55f)
                }
            } else {
                drawExtrudedSprite3D(c, vw, vh, wx, wy - 6f, 0f, 1.0f, layers = 3) { x, y, sc, _ ->
                    PixelSprites.drawCollectible(c, col.type, x, y, sc, col.bobPhase)
                }
            }
        }
    }

    private fun drawHazards3D(c: Canvas, vw: Float, vh: Float, engine: GameEngine, isNeon: Boolean, isPlastic: Boolean) {
        for (i in 0 until engine.hazards.size) {
            val h = engine.hazards[i]
            val cx = h.x + h.width * 0.5f
            val baseY = engine.groundY - (h.y + h.height)
            when (h.type) {
                HazardType.SPIKE -> {
                    val baseCol = if (isNeon) 0xFF220C48.toInt() else 0xFF323C56.toInt()
                    val tipCol = when {
                        isNeon -> 0xFFFF2E97.toInt()
                        engine.christmasTheme -> 0xFFFF3848.toInt()
                        isPlastic -> 0xFFFF5218.toInt()
                        else -> 0xFFE0ECFA.toInt()
                    }
                    drawBox3D(c, vw, vh, cx, baseY + 1.4f, 0f, h.width, 2.8f, 11f, baseCol)
                    val step = h.width / 3f
                    for (s in 0 until 3) {
                        val sx = h.x + (s + 0.5f) * step
                        val sh = if (s == 1) h.height - 1.5f else h.height - 4f
                        drawPyramid3D(c, vw, vh, sx, baseY + 2.5f, 0f, step * 0.95f, sh, 9f, tipCol, emissive = if (isNeon) 0.78f else 0.1f)
                    }
                }
                HazardType.FLAME -> {
                    drawBox3D(c, vw, vh, cx, baseY + 1.8f, 0f, h.width * 0.9f, 3.6f, 11f, 0xFF3C2E42.toInt())
                    val fh = h.height * if (h.isActive) 1f else 0.35f
                    drawPyramid3D(c, vw, vh, cx, baseY + 3.2f, 0f, h.width * 0.85f, fh, h.width * 0.85f, 0xFFFF4C18.toInt(), emissive = 0.85f)
                    drawPyramid3D(c, vw, vh, cx, baseY + 3.2f, 0f, h.width * 0.45f, fh * 0.72f, h.width * 0.45f, 0xFFFFEC58.toInt(), emissive = 0.95f)
                }
                HazardType.HOPPER -> {
                    drawExtrudedSprite3D(c, vw, vh, cx, baseY, 0f, 1.0f, layers = 4) { x, y, sc, _ ->
                        PixelSprites.drawHopper(c, x, y, sc, h.animPhase, engine.christmasTheme)
                    }
                }
                HazardType.SWOOPER -> {
                    drawExtrudedSprite3D(c, vw, vh, cx, baseY, 0f, 1.0f, layers = 4) { x, y, sc, _ ->
                        PixelSprites.drawSwooper(c, x, y, sc, h.animPhase, engine.christmasTheme)
                    }
                }
            }
        }
    }

    private fun drawGhostPetBossAndHero3D(c: Canvas, vw: Float, vh: Float, engine: GameEngine, isPlastic: Boolean) {
        // 1. 3D Holographic Ghost Runner (z = -9)
        if (engine.ghostVisible) {
            val gy = engine.groundY - engine.ghostFeetY
            drawExtrudedSprite3D(c, vw, vh, engine.ghostScreenX, gy, -9f, 1.0f, layers = 2) { x, y, sc, _ ->
                PixelSprites.drawGhostHero(c, engine.hero, x, y, sc, true, engine.ghostDucking, engine.elapsed, engine.customHero, alpha = 135)
            }
        }

        // 2. 3D Pet Companion (z = -7)
        if (engine.pet != PetId.NONE) {
            val pHeight = if (engine.ducking) engine.playerDuckHeight else engine.playerStandHeight
            val py = (engine.groundY - (engine.playerY + pHeight)) + 18f + sin(engine.elapsed * 5.2f) * 3.4f
            drawExtrudedSprite3D(c, vw, vh, engine.playerX - 18f, py, -7f, 1.0f, layers = 3) { x, y, sc, _ ->
                PixelSprites.drawPet(c, engine.pet, x, y, sc)
            }
        }

        // 3. Towering 3D Voxel Boss & 3D Spinning Projectiles
        val boss = engine.activeBoss
        if (boss != null) {
            val bx = boss.x + boss.width * 0.5f
            val by = engine.groundY - (boss.y + boss.height)
            val bossScale = if (boss.kind == BossKind.OMEGA_ECLIPSE) 1.65f else 1.45f
            drawExtrudedSprite3D(c, vw, vh, bx, by, 0f, bossScale, layers = 6) { x, y, sc, isBack ->
                PixelSprites.drawBoss(c, boss.kind, x, y, sc, boss.hurtFlash > 0f && !isBack)
            }
        }
        for (i in 0 until engine.bossProjectiles.size) {
            val pr = engine.bossProjectiles[i]
            val col = if (pr.returning) 0xFFFFE05C.toInt() else 0xFFFF4098.toInt()
            drawBox3D(c, vw, vh, pr.x, engine.groundY - pr.y, 0f, pr.size * 1.15f, pr.size * 1.15f, pr.size * 1.15f, col, emissive = 0.92f)
        }

        // 4. Sculpted 3D Hero with Depth-Extruded Layers, Shield Ring & Plastic Head Stud!
        val blinkHide = engine.invulnTimer > 0f && ((engine.elapsed * 18f).toInt() % 2 == 1)
        if (!blinkHide) {
            val pHeight = if (engine.ducking) engine.playerDuckHeight else engine.playerStandHeight
            val px = engine.playerX + engine.playerWidth * 0.5f
            val py = engine.groundY - (engine.playerY + pHeight)

            // Air Dash 3D afterimage cubes
            if (engine.dashTimer > 0f || engine.smokeDashTimer > 0f) {
                val trailCol = if (engine.smokeDashTimer > 0f) 0xFFC878FF.toInt() else 0xFF58F0FF.toInt()
                for (t in 1..3) {
                    drawBox3D(c, vw, vh, px - t * 10f, py + pHeight * 0.5f, 0f, 8f - t, pHeight * 0.78f, 6f, trailCol, emissive = 0.75f)
                }
            }

            drawExtrudedSprite3D(c, vw, vh, px, py, 0f, 1.12f, layers = 5) { x, y, sc, isBack ->
                PixelSprites.drawHero(
                    canvas = c,
                    hero = engine.hero,
                    x = x,
                    y = y,
                    scale = sc,
                    onGround = engine.onGround,
                    ducking = engine.ducking,
                    animTime = engine.elapsed,
                    whiteFlash = engine.hurtBlinkTimer > 0f && !isBack,
                    custom = engine.customHero,
                    hat = if (isBack) HatId.NONE else engine.hat,
                    cape = if (isBack) CapeId.NONE else engine.cape,
                    alpha = if (isBack) 185 else 255,
                )
            }

            if (isPlastic && !engine.ducking) {
                drawBox3D(c, vw, vh, px, py + pHeight * 1.12f + 1.5f, 0f, 5.2f, 2.2f, 5.2f, 0xFFFFD618.toInt())
            }

            if (engine.hasShield) {
                for (s in 0 until 6) {
                    val ang = engine.elapsed * 3.4f + (s / 6f) * (PI.toFloat() * 2f)
                    drawBox3D(
                        c, vw, vh,
                        px + cos(ang) * 14f,
                        py + pHeight * 0.52f + sin(ang * 2f) * 2f,
                        sin(ang) * 14f,
                        2.8f, 2.8f, 2.8f,
                        0xFF58F0FF.toInt(),
                        emissive = 0.92f,
                    )
                }
            }
        }
    }

    /**
     * Sprite-Stacking 3D Voxel Extrusion: projects N slices along Z from back (-depth) to front (+depth)
     * in true 3D perspective space so every 2D pixel sprite gains unmistakable chunky 3D thickness!
     */
    private inline fun drawExtrudedSprite3D(
        c: Canvas,
        vw: Float,
        vh: Float,
        worldX: Float,
        worldBottomY: Float,
        worldZ: Float,
        spriteScale: Float,
        layers: Int,
        drawFn: (x: Float, y: Float, pixelScale: Float, isBackLayer: Boolean) -> Unit,
    ) {
        val halfDepth = layers * 0.95f
        for (l in 0 until layers) {
            val frac = if (layers <= 1) 1f else l.toFloat() / (layers - 1).toFloat()
            val z = worldZ - halfDepth + frac * (halfDepth * 2f)
            if (!project(worldX, worldBottomY, z, vw, vh)) continue
            val sc = (projPt[3] * spriteScale).coerceAtLeast(0.5f)
            val spriteW = 16f * sc
            val spriteH = 22f * sc
            drawFn(projPt[0] - spriteW * 0.5f, projPt[1] - spriteH, sc, l < layers - 1)
        }
    }

    private fun drawForegroundProps(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: BiomePalette,
        smoothScroll: Float,
        isNeon: Boolean,
        isPlastic: Boolean,
    ) {
        val propSpan = 88f
        val baseTile = floor(smoothScroll / propSpan).toInt()
        val propOff = -(smoothScroll - baseTile * propSpan)
        for (i in -2..9) {
            val id = baseTile + i
            if ((id and 1) != 0) continue
            val px = i * propSpan + propOff + 20f
            val fz = 22f + hashUnit(id * 23 + 5) * 5f
            when {
                isNeon -> drawBox3D(c, vw, vh, px, 2.2f, fz, 2.4f, 7f, 2.4f, 0xFF00F5FF.toInt(), emissive = 0.85f)
                isPlastic -> {
                    val col = PLASTIC_COLORS[((id + 2) % 6 + 6) % 6]
                    drawBox3D(c, vw, vh, px, 1.5f, fz, 7f, 4.5f, 7f, col)
                }
                engine.christmasTheme -> {
                    drawBox3D(c, vw, vh, px, 2.5f, fz, 2.2f, 7.5f, 2.2f, 0xFFE83848.toInt())
                    drawBox3D(c, vw, vh, px, 6.8f, fz, 3.2f, 2.4f, 3.2f, 0xFFFFE878.toInt(), emissive = 0.9f)
                }
                else -> drawBox3D(c, vw, vh, px, 0.8f, fz, 7.5f, 4.2f, 5.5f, biome.grassTrim)
            }
        }
    }

    private fun drawParticlesWeatherAndPopups3D(c: Canvas, vw: Float, vh: Float, engine: GameEngine) {
        // Particles as 3D micro-cubes
        for (i in 0 until engine.particles.size) {
            val pt = engine.particles[i]
            if (pt.life <= 0f) continue
            val sz = max(1.8f, pt.size * 1.15f)
            drawBox3D(c, vw, vh, pt.x, engine.groundY - pt.y, ((i % 5) - 2) * 1.6f, sz, sz, sz, pt.color, emissive = 0.55f)
        }

        // Rigid-body bouncing debris
        val debrisList = engine.physicsEngine.debris
        for (i in 0 until debrisList.size) {
            val d = debrisList[i]
            if (!d.active) continue
            val sz = max(2f, d.size * 1.2f)
            drawBox3D(c, vw, vh, d.x, engine.groundY - d.y, ((i % 5) - 2) * 2.0f, sz, sz, sz, d.color, emissive = 0.15f)
        }

        // Storm Lightning 3D-projected bolts & telegraphs
        val strikes = engine.weatherEngine.lightningStrikes
        for (i in 0 until strikes.size) {
            val ls = strikes[i]
            if (!project(ls.x, 2f, 0f, vw, vh)) continue
            val gx = projPt[0]; val gy = projPt[1]; val gScale = projPt[3]
            if (ls.active && project(ls.x, 190f, -4f, vw, vh)) {
                linePaint.strokeWidth = 8f
                linePaint.color = 0x8880F0FF.toInt()
                c.drawLine(projPt[0], projPt[1], gx, gy, linePaint)
                linePaint.strokeWidth = 3f
                linePaint.color = 0xFFFFFFFF.toInt()
                c.drawLine(projPt[0], projPt[1], gx, gy, linePaint)
            } else if (ls.telegraphTimer > 0f) {
                val r = max(14f, 18f * gScale * 0.45f)
                linePaint.strokeWidth = 3f
                linePaint.color = 0xFFFFE85C.toInt()
                c.drawRect(gx - r, gy - r * 0.45f, gx + r, gy + r * 0.45f, linePaint)
            }
        }

        // 3D-Projected Floating Score Popups
        val dp = ui.hudDp(vw, vh)
        val disp = ui.displayPaint
        disp.textAlign = Paint.Align.CENTER
        disp.textSize = 9.5f * dp
        for (i in 0 until engine.floatingTexts.size) {
            val ft = engine.floatingTexts[i]
            if (ft.life <= 0f) continue
            if (!project(ft.x, engine.groundY - ft.y + 8f, 2f, vw, vh)) continue
            val alpha = (ft.life / 0.85f * 255f).toInt().coerceIn(0, 255)
            disp.color = Color.argb(alpha, 8, 12, 28)
            c.drawText(ft.text, projPt[0] + 2f, projPt[1] + 2f, disp)
            disp.color = Color.argb(alpha, Color.red(ft.color), Color.green(ft.color), Color.blue(ft.color))
            c.drawText(ft.text, projPt[0], projPt[1], disp)
        }
    }
}
