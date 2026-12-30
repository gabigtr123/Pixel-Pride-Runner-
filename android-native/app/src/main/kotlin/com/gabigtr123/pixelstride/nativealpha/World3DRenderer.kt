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
 * Pure-Kotlin, strictly zero-allocation Hardware-Canvas 3D Perspective Voxel & Diorama Renderer for Android.
 * Mirrors Web 3D Mode (Beta): aspect-adaptive 4x4 perspective camera (Diorama 3/4 oblique & Chase corridor),
 * calibrated directional N·L face lighting with cool sky-tinted shadows & crisp sunlit edge bevels,
 * atmospheric depth fog, segmented floor planes (zero near-plane culling pops), extended Chase horizon,
 * all 10 biome 3D landmarks + Winter/Christmas/Neon/Plastic Brick themes, full 3D weather precipitation,
 * 3D Verlet cloth cape, gameplay telegraphs, and genuine articulated 3D voxel figurines for all heroes,
 * enemies, bosses, pets, and power-ups (zero 2D sprite copying or stacking).
 */
internal class World3DRenderer(
    private val ui: PixelUiToolkit,
    private val parallax: ParallaxRenderer? = null,
) {
    private val viewMat = FloatArray(16)
    private val projMat = FloatArray(16)
    private val viewProj = FloatArray(16)

    // Pre-allocated scratch arrays for strictly zero per-frame GC churn at 90Hz/120Hz
    private val polyPath = Path()
    private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val skyPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val linePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val boxX = FloatArray(8)
    private val boxY = FloatArray(8)
    private val boxZ = FloatArray(8)
    private val pyrX = FloatArray(5)
    private val pyrY = FloatArray(5)
    private val pyrZ = FloatArray(5)
    private val pxOut = FloatArray(8)
    private val pyOut = FloatArray(8)
    private val projPt = FloatArray(4) // x, y, depth, scale
    private val skyGradColors = IntArray(3)
    private val skyGradStops = floatArrayOf(0f, 0.46f, 1f)
    private val fallbackBiome = MutableBiomePalette()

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
    private var activeFogColor = 0xFF70B8F0.toInt()
    private var activeSkyTint = 0xFF5490E0.toInt()
    private var activeSunWarmTint = 0xFFFFE6B8.toInt()
    private var activeSunWarmMix = 0.14f
    private var sunShaftStrength = 0f
    private var heroLightX = 0f
    private var heroLightY = 0f
    private var heroLightColor = 0xFF70E8FF.toInt()
    private var heroLightRadius = 0f
    private var accentLightX = 0f
    private var accentLightY = 0f
    private var accentLightColor = 0xFFFF6828.toInt()
    private var accentLightRadius = 0f

    companion object {
        private val PLASTIC_COLORS = intArrayOf(
            0xFFE42A2A.toInt(),
            0xFF1E6CE0.toInt(),
            0xFFF8C818.toInt(),
            0xFF24B444.toInt(),
            0xFFF47818.toInt(),
            0xFFF2F5FA.toInt(),
        )

        fun safeBiomeIndex(zoneIndex: Int): Int {
            val n = BIOMES.size
            return ((zoneIndex % n) + n) % n
        }

        fun hashUnit(n: Int): Float {
            var x = n xor 0x9E3779B9.toInt()
            x = (x xor (x ushr 16)) * 0x85EBCA6B.toInt()
            x = (x xor (x ushr 13)) * 0xC2B2AE35.toInt()
            x = x xor (x ushr 16)
            return ((x and 0x7FFFFFFF).toFloat() / 2147483647f)
        }

        fun quantizeColor(c: Int): Int {
            val r = Color.red(c) and 0xF8
            val g = Color.green(c) and 0xF8
            val b = Color.blue(c) and 0xF8
            return Color.rgb(r, g, b)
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

        fun shadeWithSkyBounce(color: Int, factor: Float, skyTint: Int, coolMix: Float): Int {
            val shaded = shadeColor(color, factor)
            return if (coolMix > 0.01f) lerpColor(shaded, skyTint, coolMix) else shaded
        }

        fun shadeWithWarmSun(color: Int, factor: Float, warmTint: Int, warmMix: Float): Int {
            val shaded = shadeColor(color, factor)
            return if (warmMix > 0.01f) lerpColor(shaded, warmTint, warmMix) else shaded
        }

        fun addLocalLight(color: Int, lightColor: Int, intensity: Float): Int {
            if (intensity <= 0.01f) return color
            val r = (Color.red(color) + Color.red(lightColor) * intensity).toInt().coerceIn(0, 255)
            val g = (Color.green(color) + Color.green(lightColor) * intensity).toInt().coerceIn(0, 255)
            val b = (Color.blue(color) + Color.blue(lightColor) * intensity).toInt().coerceIn(0, 255)
            return Color.rgb(r, g, b)
        }

        internal fun setLookAtMat(out: FloatArray, ex: Float, ey: Float, ez: Float, tx: Float, ty: Float, tz: Float) {
            var zx = ex - tx
            var zy = ey - ty
            var zz = ez - tz
            val zLen = hypot(hypot(zx, zy), zz).coerceAtLeast(1e-5f)
            zx /= zLen; zy /= zLen; zz /= zLen

            // up = (0, 1, 0)
            var xx = zz
            val xy = 0f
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

        internal fun setPerspectiveMat(out: FloatArray, fovYRad: Float, aspect: Float, near: Float, far: Float) {
            val f = 1f / tan(fovYRad * 0.5f)
            val nf = 1f / (near - far)
            out.fill(0f)
            out[0] = f / aspect
            out[5] = f
            out[10] = (far + near) * nf
            out[11] = -1f
            out[14] = 2f * far * near * nf
        }

        internal fun mulMat4Into(out: FloatArray, a: FloatArray, b: FloatArray) {
            for (col in 0 until 4) {
                val o = col * 4
                val b0 = b[o]; val b1 = b[o + 1]; val b2 = b[o + 2]; val b3 = b[o + 3]
                out[o] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3
                out[o + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3
                out[o + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3
                out[o + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3
            }
        }

        /**
         * Pure-Kotlin aspect-adaptive 3D camera solver (testable in pure JVM JUnit without Android Canvas stubs).
         * Writes view/proj/viewProj matrices and camera eye `(x, y, z)` into caller-owned arrays.
         */
        internal fun computeCameraMatricesInto(
            vw: Float,
            vh: Float,
            engine: GameEngine,
            outView: FloatArray,
            outProj: FloatArray,
            outViewProj: FloatArray,
            outEye: FloatArray,
        ) {
            val safeVw = vw.coerceAtLeast(1f)
            val safeVh = vh.coerceAtLeast(1f)
            val aspect = (safeVw / safeVh).coerceAtLeast(0.25f)
            val isPortrait = aspect < 0.92f
            val cam = engine.cameraController
            val titleBlend = (1f - cam.launchProgress.coerceIn(0f, 1f))
            val speedRatio = ((engine.effectiveScrollSpeed - 140f) / 170f).coerceIn(0f, 1f)
            val dashBoost = if (engine.dashTimer > 0f) 1f else 0f
            val flowBoost = if (engine.flowOverdriveTimer > 0f) 1f else 0f
            val duckOnGround = engine.ducking && engine.onGround
            val playerFeetY = engine.playerY + (if (duckOnGround) engine.playerDuckHeight else engine.playerStandHeight)
            val playerAlt = max(0f, engine.groundY - playerFeetY)

            val shakeMag = if (engine.screenShake > 0.2f) engine.screenShake * 0.55f else 0f
            val shakeX = if (shakeMag > 0f) sin(engine.shakePhase * 68f) * shakeMag else 0f
            val shakeY = if (shakeMag > 0f) cos(engine.shakePhase * 84f) * shakeMag else 0f

            // Straight-on lateral 3D side-view matching 2D normal mode: zero oblique yaw, level ground horizon, crisp 3D depth parallax
            val zoomScale = 1f / (cam.zoom * (1f + titleBlend * 0.03f)).coerceIn(0.94f, 1.08f)
            val fovDeg = (if (isPortrait) 46f else 38f) +
                speedRatio * 2.2f +
                dashBoost * 3.0f +
                flowBoost * 1.6f -
                titleBlend * 1.5f
            val tanHalfFov = tan((fovDeg * (PI.toFloat() / 180f)) * 0.5f)
            val horizFactor = (tanHalfFov * aspect).coerceAtLeast(0.16f)

            val minHalfSpan = if (isPortrait) max(112f, engine.worldWidth * 0.42f) else 165f
            val neededCamZ = minHalfSpan / horizFactor
            val camZ = max(if (isPortrait) 330f else 270f, neededCamZ) * zoomScale
            val baseCenterX = if (isPortrait) {
                engine.playerX + min(72f, engine.worldWidth * 0.25f)
            } else {
                engine.playerX + 110f
            }
            val lookScale = if (isPortrait) 0.34f else 0.50f
            val centerX = baseCenterX + cam.lookAheadX * lookScale
            val centerY = (if (isPortrait) 50f else 48f) + playerAlt * 0.22f - cam.offsetY * 0.25f
            val eyeElevY = (if (isPortrait) 18f else 16f) + titleBlend * 4f

            val targetX = centerX + shakeX * 0.4f
            val targetY = centerY + shakeY * 0.4f
            val targetZ = 0f
            val eyeX = centerX + shakeX
            val eyeY = centerY + eyeElevY + shakeY
            val eyeZ = camZ

            outEye[0] = eyeX
            outEye[1] = eyeY
            outEye[2] = eyeZ
            setLookAtMat(outView, eyeX, eyeY, eyeZ, targetX, targetY, targetZ)
            setPerspectiveMat(outProj, fovDeg * (PI.toFloat() / 180f), aspect, 12f, 1150f)
            mulMat4Into(outViewProj, outProj, outView)
        }

        internal fun projectPoint(
            viewProj: FloatArray,
            projMat: FloatArray,
            wx: Float,
            wy: Float,
            wz: Float,
            vw: Float,
            vh: Float,
            out: FloatArray,
        ): Boolean {
            val cx = viewProj[0] * wx + viewProj[4] * wy + viewProj[8] * wz + viewProj[12]
            val cy = viewProj[1] * wx + viewProj[5] * wy + viewProj[9] * wz + viewProj[13]
            val cw = viewProj[3] * wx + viewProj[7] * wy + viewProj[11] * wz + viewProj[15]
            if (cw <= 2f) return false
            val invW = 1f / cw
            out[0] = (cx * invW * 0.5f + 0.5f) * vw
            out[1] = (0.5f - cy * invW * 0.5f) * vh
            out[2] = cw
            out[3] = (vh * 0.5f * projMat[5]) * invW
            return true
        }
    }

    private val eyeScratch = FloatArray(3)

    fun releaseTransientCaches() {
        cachedSkyShader = null
        skyPaint.shader = null
        cachedSkyW = -1f
        cachedSkyH = -1f
    }

    internal fun computeCameraMatrices(vw: Float, vh: Float, engine: GameEngine) {
        computeCameraMatricesInto(vw, vh, engine, viewMat, projMat, viewProj, eyeScratch)
        camEyeX = eyeScratch[0]
        camEyeY = eyeScratch[1]
        camEyeZ = eyeScratch[2]
    }

    internal fun projectWorldPoint(wx: Float, wy: Float, wz: Float, vw: Float, vh: Float, out: FloatArray): Boolean {
        return projectPoint(viewProj, projMat, wx, wy, wz, vw, vh, out)
    }

    fun renderWorld3D(c: Canvas, vw: Float, vh: Float, engine: GameEngine) {
        val biome = resolveActiveBiome(engine)
        val biomeIdx = safeBiomeIndex(engine.zoneIndex)
        nightFactor = engine.nightFactor().coerceIn(0f, 1f)
        val isNeon = engine.neonTheme || (!engine.christmasTheme && !engine.winterTheme && !engine.plasticTheme && biomeIdx == 6)
        val isPlastic = engine.plasticTheme

        // Compute directional sun arc synchronized with 30s day/night cycle
        val sunsetBell = sin(nightFactor * PI.toFloat())
        sunDirX = 0.44f - sunsetBell * 0.16f
        sunDirY = if (isNeon) 0.66f else 0.80f - sunsetBell * 0.22f
        sunDirZ = 0.48f
        val sLen = hypot(hypot(sunDirX, sunDirY), sunDirZ).coerceAtLeast(0.001f)
        sunDirX /= sLen
        sunDirY /= sLen
        sunDirZ /= sLen

        // Split-tone warm sunlit highlight tint & volumetric sun-shaft intensity
        val wEng = engine.weatherEngine
        val clearSkyFactor = ((1f - nightFactor * 0.85f) *
            (1f - wEng.fogDensity * 0.85f) *
            (1f - wEng.wetness * 0.72f) *
            (1f - wEng.snowAccumulation * 0.80f)).coerceIn(0f, 1f)
        activeSunWarmTint = when {
            isNeon -> 0xFF70ECFF.toInt()
            nightFactor > 0.65f -> 0xFF9AC4FF.toInt()
            sunsetBell > 0.2f -> lerpColor(0xFFFFE4AE.toInt(), 0xFFFF9658.toInt(), sunsetBell * 0.82f)
            else -> 0xFFFFE4AE.toInt()
        }
        activeSunWarmMix = when {
            isNeon -> 0.16f
            nightFactor > 0.65f -> 0.10f
            else -> 0.12f + sunsetBell * 0.11f
        }
        sunShaftStrength = if (isNeon) {
            0.22f
        } else if (biome.celestialType == CelestialType.SUN || biome.celestialType == CelestialType.DAWN) {
            clearSkyFactor * (0.28f + sunsetBell * 0.24f)
        } else {
            0f
        }

        // Dynamic Hero & Boss/Volcanic point lights (strictly primitive fields, zero allocations)
        val pHeight = engine.currentPlayerHeight()
        heroLightX = engine.playerX + engine.playerWidth * 0.5f
        heroLightY = (engine.groundY - (engine.playerY + pHeight * 0.55f)).coerceAtLeast(6f)
        val heroGlowing = isNeon || nightFactor > 0.35f || engine.flowOverdriveTimer > 0f || engine.dashTimer > 0f || engine.hasShield
        heroLightColor = when {
            engine.flowOverdriveTimer > 0f -> 0xFFFFDC66.toInt()
            engine.hasShield -> 0xFF68F0FF.toInt()
            else -> engine.hero.accentColor
        }
        heroLightRadius = when {
            engine.flowOverdriveTimer > 0f || engine.dashTimer > 0f -> 118f
            engine.hasShield -> 102f
            isNeon -> 108f
            nightFactor > 0.35f -> 88f
            heroGlowing -> 82f
            else -> 0f
        }

        val activeBoss = engine.activeBoss
        if (activeBoss != null) {
            accentLightX = activeBoss.x + activeBoss.width * 0.5f
            accentLightY = (engine.groundY - (activeBoss.y + activeBoss.height * 0.5f)).coerceAtLeast(10f)
            accentLightColor = if (activeBoss.enraged || activeBoss.kind == BossKind.OMEGA_ECLIPSE) {
                0xFFFF3868.toInt()
            } else {
                0xFFFF7A32.toInt()
            }
            accentLightRadius = 128f
        } else if (biomeIdx == 5 && !isPlastic) {
            accentLightX = heroLightX + 74f
            accentLightY = 6f
            accentLightColor = 0xFFFF5A1F.toInt()
            accentLightRadius = 96f
        } else if (isNeon) {
            accentLightX = heroLightX + 86f
            accentLightY = 18f
            accentLightColor = 0xFFFF2E97.toInt()
            accentLightRadius = 96f
        } else {
            accentLightRadius = 0f
        }

        computeCameraMatrices(vw, vh, engine)

        // 1. Procedural 3D Sky Dome + Gated Night Stars + Crescent Moon/Sun + Soft Aurora
        drawSkyDome(c, vw, vh, engine, biome, biomeIdx, isNeon)

        // 2. Distant Layered 3D Mountains (fog-blended) & Puffy Multi-Tier Voxel Clouds
        val smoothScroll = engine.scrollX
        drawDistantMountainsAndClouds(c, vw, vh, engine, biome, biomeIdx, smoothScroll, isNeon, isPlastic)

        // 3. Segmented Background Valley / Lava / Ocean / Synthwave Grid & All 10 Biome Landmarks
        drawBackgroundPlaneAndLandmarks(c, vw, vh, engine, biome, biomeIdx, smoothScroll, isNeon, isPlastic)

        // 4. Split-Sorted Elevated 3D Causeway Track, Stratified Cliff & Surface Patches
        drawTrackAndPatches(c, vw, vh, engine, biome, biomeIdx, smoothScroll, isNeon, isPlastic)

        // 5. Ground Contact Shadows (drawn BEFORE platforms so shadows never paint over platforms!)
        drawGroundShadows(c, vw, vh, engine, onPlatformsOnly = false)

        // 6. 3D Geysers, Heat Thermals, Best Distance Flag (14px/m) & 3D Platforms
        drawGeysersFlagAndPlatforms(c, vw, vh, engine, biome, isNeon, isPlastic)

        // 7. Platform-Top Contact Shadows (when hero/hazards are over an elevated platform)
        drawGroundShadows(c, vw, vh, engine, onPlatformsOnly = true)

        // 8. 3D Pickups, Hazards, Ghost, Pet, Boss & Sculpted 3D Hero with Verlet Cape
        drawCollectibles3D(c, vw, vh, engine, isPlastic)
        drawHazards3D(c, vw, vh, engine, isNeon, isPlastic)
        drawGhostPetBossAndHero3D(c, vw, vh, engine, isPlastic)

        // 9. Grounded Foreground Cliff Outcrop Props (sorted around camera X, zero floating blocks!)
        drawForegroundProps(c, vw, vh, engine, biome, biomeIdx, smoothScroll, isNeon, isPlastic)

        // 10. 3D Particles, Weather Precipitation, Biome Motes, Forked Storm Lightning & Popups
        drawParticlesWeatherAndPopups3D(c, vw, vh, engine, biome, biomeIdx)
    }

    private fun resolveActiveBiome(engine: GameEngine): MutableBiomePalette {
        val p = parallax
        if (p != null) {
            return p.resolveBiome(engine)
        }
        val src = when {
            engine.christmasTheme -> CHRISTMAS_BIOME_PALETTE
            engine.winterTheme -> WINTER_BIOME_PALETTE
            engine.neonTheme -> BIOMES[6]
            engine.plasticTheme -> PLASTIC_BIOME_PALETTE
            else -> BIOMES[safeBiomeIndex(engine.zoneIndex)]
        }
        fallbackBiome.copyFrom(src)
        return fallbackBiome
    }

    private fun project(wx: Float, wy: Float, wz: Float, vw: Float, vh: Float): Boolean {
        return projectWorldPoint(wx, wy, wz, vw, vh, projPt)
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

    private fun applyLocalLights(color: Int, wx: Float, wy: Float, wz: Float): Int {
        if (abs(wz) > 46f) return color
        var out = color
        if (heroLightRadius > 1f) {
            val dx = wx - heroLightX
            val dy = wy - heroLightY
            val d2 = dx * dx + dy * dy + wz * wz
            val r2 = heroLightRadius * heroLightRadius
            if (d2 < r2) {
                val att = 1f - hypot(hypot(dx, dy), wz) / heroLightRadius
                out = addLocalLight(out, heroLightColor, att * att * 0.28f)
            }
        }
        if (accentLightRadius > 1f) {
            val dx = wx - accentLightX
            val dy = wy - accentLightY
            val d2 = dx * dx + dy * dy + wz * wz
            val r2 = accentLightRadius * accentLightRadius
            if (d2 < r2) {
                val att = 1f - hypot(hypot(dx, dy), wz) / accentLightRadius
                out = addLocalLight(out, accentLightColor, att * att * 0.30f)
            }
        }
        return out
    }

    /**
     * Zero-allocation perspective-projected 3D shaded box with:
     * - Split-tone directional lighting (warm sunlit +Y/+X vs rich cool sky-tinted -X/-Y shadows)
     * - Dynamic Hero & Boss/Volcanic local point-light bounce across nearby voxels
     * - Solid bottom (-Y) face for clouds, elevated platforms & floating obelisks
     * - Dual-edge tactile voxel beveling (sunlit top-front catchlight + cool bottom crease AO)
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
        fogBlend: Float = 0f,
        bevelHighlight: Boolean = false,
    ) {
        val hx = sx * 0.5f
        val hy = sy * 0.5f
        val hz = sz * 0.5f
        val x0 = cx - hx; val x1 = cx + hx
        val y0 = cy - hy; val y1 = cy + hy
        val z0 = cz - hz; val z1 = cz + hz

        boxX[0] = x0; boxX[1] = x1; boxX[2] = x1; boxX[3] = x0
        boxX[4] = x0; boxX[5] = x1; boxX[6] = x1; boxX[7] = x0
        boxY[0] = y0; boxY[1] = y0; boxY[2] = y0; boxY[3] = y0
        boxY[4] = y1; boxY[5] = y1; boxY[6] = y1; boxY[7] = y1
        boxZ[0] = z1; boxZ[1] = z1; boxZ[2] = z0; boxZ[3] = z0
        boxZ[4] = z1; boxZ[5] = z1; boxZ[6] = z0; boxZ[7] = z0

        for (i in 0 until 8) {
            val wx = boxX[i]; val wy = boxY[i]; val wz = boxZ[i]
            val cw = viewProj[3] * wx + viewProj[7] * wy + viewProj[11] * wz + viewProj[15]
            if (cw <= 2f) return
            val invW = 1f / cw
            val pcx = viewProj[0] * wx + viewProj[4] * wy + viewProj[8] * wz + viewProj[12]
            val pcy = viewProj[1] * wx + viewProj[5] * wy + viewProj[9] * wz + viewProj[13]
            pxOut[i] = (pcx * invW * 0.5f + 0.5f) * vw
            pyOut[i] = (0.5f - pcy * invW * 0.5f) * vh
        }

        var minX = pxOut[0]; var maxX = pxOut[0]
        var minY = pyOut[0]; var maxY = pyOut[0]
        for (i in 1 until 8) {
            if (pxOut[i] < minX) minX = pxOut[i]
            if (pxOut[i] > maxX) maxX = pxOut[i]
            if (pyOut[i] < minY) minY = pyOut[i]
            if (pyOut[i] > maxY) maxY = pyOut[i]
        }
        if (maxX < -48f || minX > vw + 48f || maxY < -48f || minY > vh + 48f) return

        var col = if (fogBlend > 0.01f && emissive < 0.5f) {
            lerpColor(baseColor, activeFogColor, fogBlend * (1f - emissive * 0.7f))
        } else {
            baseColor
        }
        if (emissive < 0.4f) {
            col = applyLocalLights(col, cx, cy, cz)
        }

        val nightDim = if (emissive > 0.4f) 1.08f else (1f - nightFactor * 0.24f)
        val topLit = ((0.70f + sunDirY * 0.44f) * nightDim).coerceAtLeast(0.48f)
        val botLit = (0.42f * nightDim).coerceAtLeast(0.28f)
        val frontLit = ((0.56f + sunDirZ * 0.42f) * nightDim).coerceAtLeast(0.38f)
        // Sun is at +X (sunDirX > 0): +X face catches warm direct sun, -X face sits in lush cool sky shadow!
        val rightSunLit = ((0.58f + max(0f, sunDirX) * 0.44f) * nightDim).coerceAtLeast(0.38f)
        val leftShadowLit = ((0.44f + max(0f, -sunDirX) * 0.34f) * nightDim).coerceAtLeast(0.32f)
        val coolShadowMix = if (emissive > 0.4f) 0f else 0.18f
        val warmSunMix = if (emissive > 0.4f) 0f else activeSunWarmMix

        // Visible side face (-X cool shadow side vs +X warm sunlit side)
        if (camEyeX < x0) {
            drawQuad(
                c, pxOut[3], pyOut[3], pxOut[0], pyOut[0], pxOut[4], pyOut[4], pxOut[7], pyOut[7],
                shadeWithSkyBounce(col, leftShadowLit, activeSkyTint, coolShadowMix),
            )
        } else if (camEyeX > x1) {
            drawQuad(
                c, pxOut[1], pyOut[1], pxOut[2], pyOut[2], pxOut[6], pyOut[6], pxOut[5], pyOut[5],
                shadeWithWarmSun(col, rightSunLit, activeSunWarmTint, warmSunMix * 0.85f),
            )
        }

        // Bottom face (-Y) when box sits above the camera (clouds, elevated platforms, floating obelisks)
        if (camEyeY < y0) {
            drawQuad(
                c, pxOut[0], pyOut[0], pxOut[1], pyOut[1], pxOut[2], pyOut[2], pxOut[3], pyOut[3],
                shadeWithSkyBounce(col, botLit, activeSkyTint, coolShadowMix * 1.25f),
            )
        }

        // Front face (+Z) with subtle warm/cool balance
        if (camEyeZ > z1) {
            drawQuad(
                c, pxOut[0], pyOut[0], pxOut[1], pyOut[1], pxOut[5], pyOut[5], pxOut[4], pyOut[4],
                shadeWithSkyBounce(col, frontLit, activeSkyTint, coolShadowMix * 0.25f),
            )
        }

        // Top face (+Y) with warm sunlit tint + dual-edge MagicaVoxel beveling
        if (camEyeY > y1) {
            drawQuad(
                c, pxOut[4], pyOut[4], pxOut[5], pyOut[5], pxOut[6], pyOut[6], pxOut[7], pyOut[7],
                shadeWithWarmSun(col, topLit, activeSunWarmTint, warmSunMix),
            )
            if (bevelHighlight && camEyeZ > z1) {
                // Warm sunlit top-front bevel catchlight
                linePaint.strokeWidth = 1.6f
                linePaint.color = shadeColor(
                    lerpColor(col, activeSunWarmTint, warmSunMix * 1.4f),
                    (topLit * 1.20f).coerceAtMost(1.38f),
                    alpha = 165,
                )
                c.drawLine(pxOut[4], pyOut[4], pxOut[5], pyOut[5], linePaint)
                // Subtle cool-indigo bottom-front crease AO edge for tactile diorama depth
                linePaint.strokeWidth = 1.2f
                linePaint.color = shadeColor(activeSkyTint, 0.24f, alpha = 92)
                c.drawLine(pxOut[0], pyOut[0], pxOut[1], pyOut[1], linePaint)
            }
        }
    }

    /**
     * Zero-allocation perspective-projected 4-sided 3D Pyramid with screen-space frustum culling
     * and split-tone +X warm sunlit vs -X cool-shadow slope lighting.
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
        fogBlend: Float = 0f,
    ) {
        val hx = sx * 0.5f
        val hz = sz * 0.5f
        pyrX[0] = cx - hx; pyrX[1] = cx + hx; pyrX[2] = cx + hx; pyrX[3] = cx - hx; pyrX[4] = cx
        pyrY[0] = baseY; pyrY[1] = baseY; pyrY[2] = baseY; pyrY[3] = baseY; pyrY[4] = baseY + sy
        pyrZ[0] = cz + hz; pyrZ[1] = cz + hz; pyrZ[2] = cz - hz; pyrZ[3] = cz - hz; pyrZ[4] = cz

        for (i in 0 until 5) {
            val cw = viewProj[3] * pyrX[i] + viewProj[7] * pyrY[i] + viewProj[11] * pyrZ[i] + viewProj[15]
            if (cw <= 2f) return
            val invW = 1f / cw
            val pcx = viewProj[0] * pyrX[i] + viewProj[4] * pyrY[i] + viewProj[8] * pyrZ[i] + viewProj[12]
            val pcy = viewProj[1] * pyrX[i] + viewProj[5] * pyrY[i] + viewProj[9] * pyrZ[i] + viewProj[13]
            pxOut[i] = (pcx * invW * 0.5f + 0.5f) * vw
            pyOut[i] = (0.5f - pcy * invW * 0.5f) * vh
        }

        var minX = pxOut[0]; var maxX = pxOut[0]
        var minY = pyOut[0]; var maxY = pyOut[0]
        for (i in 1 until 5) {
            if (pxOut[i] < minX) minX = pxOut[i]
            if (pxOut[i] > maxX) maxX = pxOut[i]
            if (pyOut[i] < minY) minY = pyOut[i]
            if (pyOut[i] > maxY) maxY = pyOut[i]
        }
        if (maxX < -48f || minX > vw + 48f || maxY < -48f || minY > vh + 48f) return

        var col = if (fogBlend > 0.01f && emissive < 0.5f) {
            lerpColor(baseColor, activeFogColor, fogBlend * (1f - emissive * 0.7f))
        } else {
            baseColor
        }
        if (emissive < 0.4f) {
            col = applyLocalLights(col, cx, baseY + sy * 0.4f, cz)
        }

        val nightDim = if (emissive > 0.4f) 1.08f else (1f - nightFactor * 0.24f)
        val warmSunMix = if (emissive > 0.4f) 0f else activeSunWarmMix
        if (camEyeX < cx) {
            // Viewing -X cool shadow slope
            drawTri(
                c, pxOut[3], pyOut[3], pxOut[0], pyOut[0], pxOut[4], pyOut[4],
                shadeWithSkyBounce(col, 0.70f * nightDim, activeSkyTint, if (emissive > 0.4f) 0f else 0.18f),
            )
        } else {
            // Viewing +X warm sun-lit slope
            drawTri(
                c, pxOut[1], pyOut[1], pxOut[2], pyOut[2], pxOut[4], pyOut[4],
                shadeWithWarmSun(col, 0.96f * nightDim, activeSunWarmTint, warmSunMix * 0.9f),
            )
        }
        drawTri(
            c, pxOut[0], pyOut[0], pxOut[1], pyOut[1], pxOut[4], pyOut[4],
            shadeWithWarmSun(col, 1.04f * nightDim, activeSunWarmTint, warmSunMix * 0.5f),
        )
    }

    private fun drawSkyDome(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: MutableBiomePalette,
        biomeIdx: Int,
        isNeon: Boolean,
    ) {
        val nf = nightFactor
        val sunsetBell = sin(nightFactor * PI.toFloat())
        var topCol = if (isNeon) 0xFF050214.toInt() else lerpColor(biome.skyTop, 0xFF060A1E.toInt(), nf * 0.80f)
        var midCol = if (isNeon) 0xFF16083C.toInt() else lerpColor(biome.skyMid, 0xFF101C42.toInt(), nf * 0.76f)
        var horCol = if (isNeon) 0xFF460E74.toInt() else lerpColor(biome.skyHorizon, 0xFF1E3264.toInt(), nf * 0.66f)

        if (!isNeon && !engine.christmasTheme && sunsetBell > 0.1f) {
            horCol = lerpColor(horCol, 0xFFFF8E52.toInt(), sunsetBell * 0.36f)
            midCol = lerpColor(midCol, 0xFF9C446C.toInt(), sunsetBell * 0.20f)
        }
        val fogD = engine.weatherEngine.fogDensity
        if (fogD > 0.05f) {
            val fogTint = lerpColor(0xFFB8D0E4.toInt(), 0xFF22304C.toInt(), nf * 0.75f)
            horCol = lerpColor(horCol, fogTint, fogD * 0.50f)
        }
        val flash = engine.weatherEngine.lightningFlash.coerceIn(0f, 1f)
        if (flash > 0.02f) {
            topCol = lerpColor(topCol, 0xFFE8F4FF.toInt(), flash * 0.5f)
            midCol = lerpColor(midCol, 0xFFE8F4FF.toInt(), flash * 0.6f)
            horCol = lerpColor(horCol, 0xFFF2FAFF.toInt(), flash * 0.65f)
        }

        activeFogColor = horCol
        activeSkyTint = if (isNeon) 0xFF483088.toInt() else lerpColor(midCol, 0xFF68A8F0.toInt(), 0.45f)

        // Quantize gradient keys to 5-bit RGB so day/night cycle doesn't reallocate LinearGradient every frame!
        val qTop = quantizeColor(topCol)
        val qMid = quantizeColor(midCol)
        val qHor = quantizeColor(horCol)
        if (cachedSkyShader == null || cachedSkyW != vw || cachedSkyH != vh ||
            cachedSkyTop != qTop || cachedSkyMid != qMid || cachedSkyHor != qHor
        ) {
            cachedSkyW = vw; cachedSkyH = vh
            cachedSkyTop = qTop; cachedSkyMid = qMid; cachedSkyHor = qHor
            skyGradColors[0] = qTop
            skyGradColors[1] = qMid
            skyGradColors[2] = qHor
            cachedSkyShader = LinearGradient(0f, 0f, 0f, vh, skyGradColors, skyGradStops, Shader.TileMode.CLAMP)
            skyPaint.shader = cachedSkyShader
        }
        c.drawRect(0f, 0f, vw, vh, skyPaint)

        // Twinkling night stars — gated so bright daytime sky NEVER shows stray stars!
        val nightStarFade = if (nf > 0.36f) ((nf - 0.36f) / 0.42f).coerceIn(0f, 1f) * 0.94f else 0f
        val starAlpha = max(biome.starAlpha, if (isNeon) 0.90f else nightStarFade)
        if (starAlpha > 0.05f) {
            for (i in 0 until 36) {
                val sx = hashUnit(i * 31 + 7) * vw
                val sy = hashUnit(i * 47 + 13) * vh * 0.48f
                val twinkle = 0.55f + 0.45f * sin(engine.elapsed * (2.5f + (i % 5)) + i)
                fillPaint.color = Color.argb((starAlpha * twinkle * 235f).toInt().coerceIn(0, 255), 240, 248, 255)
                val sz = if (i % 4 == 0) 3.2f else 2f
                c.drawRect(sx, sy, sx + sz, sy + sz, fillPaint)
            }
        }

        // Soft layered Aurora Borealis curtains in Winter / Christmas / Crystal Peaks / Frost Tundra / Astral
        if (engine.winterTheme || engine.christmasTheme || biomeIdx == 3 || biomeIdx == 4 || biomeIdx == 9) {
            val auroraAlpha = if (engine.winterTheme || engine.christmasTheme || biomeIdx == 4) {
                max(0.45f, nf * 0.85f)
            } else {
                nf * 0.60f
            }
            if (auroraAlpha > 0.08f) {
                val segs = 20
                val segW = vw / segs
                for (s in 0 until segs) {
                    val x0 = s * segW
                    val wave1 = sin(s * 0.42f + engine.elapsed * 0.75f) * vh * 0.042f
                    val wave2 = cos(s * 0.35f - engine.elapsed * 0.55f) * vh * 0.032f
                    val curtain = 0.65f + 0.35f * sin(s * 1.1f + engine.elapsed * 1.2f)
                    val ay1 = vh * 0.16f + wave1
                    fillPaint.color = Color.argb((auroraAlpha * curtain * 64f).toInt().coerceIn(0, 110), 48, 245, 178)
                    c.drawRect(x0, ay1, x0 + segW + 1.5f, ay1 + vh * 0.075f, fillPaint)
                    val ay2 = vh * 0.21f + wave2
                    fillPaint.color = Color.argb((auroraAlpha * curtain * 48f).toInt().coerceIn(0, 90), 152, 92, 255)
                    c.drawRect(x0, ay2, x0 + segW + 1.5f, ay2 + vh * 0.055f, fillPaint)
                }
            }
        }

        // Celestial Sun / Sunset / Crescent Moon / Synthwave Striped Sun
        val celX = vw * 0.74f
        val celY = vh * (0.20f + sunsetBell * 0.08f)
        val celR = min(vw, vh) * 0.075f
        val isMoon = !isNeon && (biome.celestialType == CelestialType.MOON || nf > 0.65f)

        // Soft feathered volumetric sun shafts radiating downward-left from the sun disc (zero allocations)
        if (sunShaftStrength > 0.04f && !isMoon) {
            val drift = sin(engine.elapsed * 0.42f) * vw * 0.014f
            for (b in 0 until 3) {
                val pulse = 0.72f + 0.28f * sin(engine.elapsed * (0.58f + b * 0.17f) + b * 2.1f)
                val topSpread = celR * (0.55f + b * 0.42f)
                val botSpread = vw * (0.065f + b * 0.032f)
                val targetX = celX - vw * (0.14f + b * 0.18f) + drift * (0.7f + b * 0.25f)
                val targetY = vh * (0.74f + b * 0.06f)
                val outerAlpha = (sunShaftStrength * pulse * 22f).toInt().coerceIn(0, 32)
                val innerAlpha = (sunShaftStrength * pulse * 28f).toInt().coerceIn(0, 38)
                drawQuad(
                    c,
                    celX - topSpread, celY,
                    celX + topSpread, celY,
                    targetX + botSpread, targetY,
                    targetX - botSpread, targetY,
                    shadeColor(biome.celestialColor, 1.04f, alpha = outerAlpha),
                )
                drawQuad(
                    c,
                    celX - topSpread * 0.46f, celY,
                    celX + topSpread * 0.46f, celY,
                    targetX + botSpread * 0.48f, targetY,
                    targetX - botSpread * 0.48f, targetY,
                    shadeColor(biome.celestialColor, 1.08f, alpha = innerAlpha),
                )
            }
        }

        fillPaint.color = shadeColor(biome.celestialColor, 1.0f, alpha = 52)
        c.drawCircle(celX, celY, celR * 2.1f, fillPaint)
        fillPaint.color = shadeColor(biome.celestialColor, 1.0f, alpha = 92)
        c.drawCircle(celX, celY, celR * 1.38f, fillPaint)
        fillPaint.color = biome.celestialColor
        c.drawCircle(celX, celY, celR, fillPaint)

        if (isNeon) {
            // Synthwave scanline stripes sampled from sky color at that height
            val bandCol = lerpColor(topCol, midCol, (celY / (vh * 0.46f)).coerceIn(0f, 1f))
            fillPaint.color = bandCol
            for (k in 0 until 4) {
                val sy = celY + celR * (0.10f + k * 0.22f)
                c.drawRect(celX - celR * 1.04f, sy, celX + celR * 1.04f, sy + celR * 0.09f, fillPaint)
            }
        } else if (isMoon) {
            // Crisp crescent moon shadow cutout
            val maskCol = lerpColor(topCol, midCol, (celY / (vh * 0.46f)).coerceIn(0f, 1f))
            fillPaint.color = maskCol
            c.drawCircle(celX + celR * 0.36f, celY - celR * 0.18f, celR * 0.84f, fillPaint)
        }
    }

    private fun drawDistantMountainsAndClouds(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: MutableBiomePalette,
        biomeIdx: Int,
        smoothScroll: Float,
        isNeon: Boolean,
        isPlastic: Boolean,
    ) {
        val isSnowy = engine.winterTheme || engine.christmasTheme || biomeIdx == 3 || biomeIdx == 4
        val isVolcanic = !engine.winterTheme && !engine.christmasTheme && !isNeon && !isPlastic && biomeIdx == 5

        // Distant layered MagicaVoxel mountains / neon megatowers (0.16x parallax, atmospheric fog blended)
        val mtnSpan = 104f
        val mtnScroll = smoothScroll * 0.16f
        val baseMtn = floor(mtnScroll / mtnSpan).toInt()
        val mtnOff = -(mtnScroll - baseMtn * mtnSpan)
        for (i in -3..10) {
            val id = baseMtn + i
            val mx = i * mtnSpan + mtnOff
            val h = 62f + hashUnit(id * 41 + 3) * 56f
            val w = 70f + hashUnit(id * 17 + 9) * 40f
            val mz = -114f - hashUnit(id * 53 + 11) * 32f
            val mtnFog = 0.32f
            when {
                isNeon -> {
                    drawBox3D(c, vw, vh, mx, h * 0.45f - 20f, mz, w * 0.46f, h, w * 0.40f, biome.farMountain, fogBlend = 0.25f)
                    drawBox3D(c, vw, vh, mx, h * 0.90f - 20f, mz + w * 0.21f, w * 0.46f, 2.5f, 2f, 0xFFFF2E97.toInt(), emissive = 0.90f)
                }
                isPlastic -> {
                    val col = PLASTIC_COLORS[((id % 6) + 6) % 6]
                    drawBox3D(c, vw, vh, mx, h * 0.36f - 20f, mz, w * 0.54f, h * 0.72f, w * 0.44f, col, fogBlend = 0.18f, bevelHighlight = true)
                }
                else -> {
                    // Stepped foothill base + main voxel peak + snowy cap / volcanic caldera!
                    drawBox3D(c, vw, vh, mx, h * 0.18f - 24f, mz + 6f, w * 0.84f, h * 0.34f, w * 0.64f, shadeColor(biome.farMountain, 0.86f), fogBlend = mtnFog)
                    drawPyramid3D(c, vw, vh, mx, -24f, mz, w, h, w * 0.84f, biome.farMountain, fogBlend = mtnFog)
                    if (isSnowy || biomeIdx == 0) {
                        drawPyramid3D(c, vw, vh, mx, -24f + h * 0.68f, mz, w * 0.34f, h * 0.34f, w * 0.30f, 0xFFF4FAFF.toInt(), fogBlend = mtnFog * 0.55f)
                    } else if (isVolcanic) {
                        drawBox3D(c, vw, vh, mx, -24f + h * 0.86f, mz, w * 0.20f, 4.5f, w * 0.20f, 0xFFFF5C18.toInt(), emissive = 0.88f)
                    }
                }
            }
        }

        // Bright Sunlit Multi-Tier Puffy Cumulus Voxel Clouds (with solid bottom faces!)
        val cloudSpan = 138f
        val cloudScroll = smoothScroll * 0.09f + engine.elapsed * 7.2f
        val baseCloud = floor(cloudScroll / cloudSpan).toInt()
        val cloudOff = -(cloudScroll - baseCloud * cloudSpan)
        val sunsetBell = sin(nightFactor * PI.toFloat())
        val baseCloudCol = if (isNeon) {
            0xFF361862.toInt()
        } else {
            val dayBright = lerpColor(0xFFFDFEFF.toInt(), biome.cloudMain, 0.22f)
            val dusk = lerpColor(dayBright, 0xFFFFD8BA.toInt(), sunsetBell * 0.42f)
            lerpColor(dusk, 0xFF425482.toInt(), nightFactor * 0.52f)
        }
        val cloudTopCol = shadeColor(baseCloudCol, 1.04f)
        for (i in -2..7) {
            val id = baseCloud + i
            val cx = i * cloudSpan + cloudOff
            val cy = 112f + hashUnit(id * 31 + 5) * 32f
            val cz = -52f - hashUnit(id * 19 + 13) * 46f
            val cw = 30f + hashUnit(id * 11 + 2) * 22f
            drawBox3D(c, vw, vh, cx, cy, cz, cw, 7.2f, 15f, baseCloudCol, emissive = if (isNeon) 0.25f else 0.12f)
            drawBox3D(c, vw, vh, cx - cw * 0.16f, cy + 5.2f, cz + 0.6f, cw * 0.56f, 6.4f, 12.5f, cloudTopCol, emissive = if (isNeon) 0.25f else 0.14f)
            drawBox3D(c, vw, vh, cx + cw * 0.22f, cy + 3.6f, cz - 1.0f, cw * 0.40f, 4.8f, 10.5f, baseCloudCol, emissive = if (isNeon) 0.25f else 0.12f)
        }
    }

    private fun drawBackgroundPlaneAndLandmarks(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: MutableBiomePalette,
        biomeIdx: Int,
        smoothScroll: Float,
        isNeon: Boolean,
        isPlastic: Boolean,
    ) {
        val isFrost = !isNeon && !isPlastic && !engine.christmasTheme && !engine.winterTheme && biomeIdx == 4
        val isVolcanic = !isNeon && !isPlastic && !engine.christmasTheme && !engine.winterTheme && biomeIdx == 5
        val isAtlantis = !isNeon && !isPlastic && !engine.christmasTheme && !engine.winterTheme && biomeIdx == 7
        val isSnowy = engine.winterTheme || engine.christmasTheme || isFrost

        // Segmented Valley / Lava / Ocean / River Floor Strips so Chase near-plane NEVER culls the whole floor!
        val bgCol = when {
            isNeon -> 0xFF060318.toInt()
            isPlastic -> 0xFF1A5CC4.toInt()
            isAtlantis -> 0xFF0E6888.toInt()
            isVolcanic -> 0xFFE84818.toInt()
            isFrost -> 0xFFCAE8FA.toInt()
            else -> shadeColor(biome.nearHill, 0.78f)
        }
        val fgFloorCol = when {
            isNeon -> 0xFF060318.toInt()
            isPlastic -> 0xFF1856B8.toInt()
            isAtlantis -> 0xFF0C5A78.toInt()
            isVolcanic -> 0xFFD84014.toInt()
            isSnowy -> 0xFF90D0F0.toInt()
            else -> 0xFF2B8BC4.toInt()
        }
        val stripW = 105f
        val stripScroll = smoothScroll % stripW
        for (s in -2..10) {
            val sx = s * stripW - stripScroll + stripW * 0.5f
            drawBox3D(c, vw, vh, sx, -23f, -92f, stripW + 1f, 3f, 150f, bgCol, emissive = if (isVolcanic) 0.62f else 0f, fogBlend = 0.22f)
            drawBox3D(c, vw, vh, sx, -28f, 92f, stripW + 1f, 3f, 148f, fgFloorCol, emissive = if (isVolcanic) 0.55f else 0.04f)
            // Animated water shimmer highlights on river / Atlantis ocean!
            if (!isNeon && !isPlastic && !isVolcanic && !isSnowy) {
                val shimZ = 48f + ((s and 3) * 18f) + sin(engine.elapsed * 2.2f + s) * 3f
                drawBox3D(c, vw, vh, sx + sin(engine.elapsed * 1.8f + s) * 6f, -26.2f, shimZ, 18f, 0.5f, 3.2f, 0xFF88DCFF.toInt(), emissive = 0.55f)
            }
        }

        if (isNeon) {
            // Glowing perspective synthwave horizon grid lines!
            linePaint.strokeWidth = 2f
            linePaint.color = 0xCC00F5FF.toInt()
            for (z in -34 downTo -142 step 26) {
                if (project(-80f, -19.5f, z.toFloat(), vw, vh)) {
                    val x0 = projPt[0]; val y0 = projPt[1]
                    if (project(620f, -19.5f, z.toFloat(), vw, vh)) {
                        c.drawLine(x0, y0, projPt[0], projPt[1], linePaint)
                    }
                }
            }
            linePaint.color = 0xAA9C38FF.toInt()
            val gSpacing = 38f
            val gOff = -(smoothScroll % gSpacing)
            for (g in -3..18) {
                val gx = g * gSpacing + gOff
                if (project(gx, -19.5f, -24f, vw, vh)) {
                    val x0 = projPt[0]; val y0 = projPt[1]
                    if (project(gx, -19.5f, -148f, vw, vh)) {
                        c.drawLine(x0, y0, projPt[0], projPt[1], linePaint)
                    }
                }
            }
        }

        // Mid-ground 3D biome landmarks for ALL 10 Biomes + Winter/Christmas/Neon/Plastic, split around camEyeX!
        val propSpan = 58f
        val baseTile = floor(smoothScroll / propSpan).toInt()
        val propOff = -(smoothScroll - baseTile * propSpan)
        val splitIdx = floor((camEyeX - propOff) / propSpan).toInt().coerceIn(-4, 16)

        for (i in -3..splitIdx) {
            drawLandmarkTile(c, vw, vh, engine, biome, biomeIdx, baseTile + i, i * propSpan + propOff, isNeon, isPlastic)
        }
        for (i in 15 downTo splitIdx + 1) {
            drawLandmarkTile(c, vw, vh, engine, biome, biomeIdx, baseTile + i, i * propSpan + propOff, isNeon, isPlastic)
        }
    }

    private fun drawLandmarkTile(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: MutableBiomePalette,
        biomeIdx: Int,
        id: Int,
        px: Float,
        isNeon: Boolean,
        isPlastic: Boolean,
    ) {
        val r1 = hashUnit(id * 13 + 7)
        val r2 = hashUnit(id * 29 + 17)
        val pz = -28f - r1 * 22f
        val fog = 0.14f

        when {
            isPlastic -> {
                val c1 = PLASTIC_COLORS[(r1 * 6f).toInt().coerceIn(0, 5)]
                val c2 = PLASTIC_COLORS[(r2 * 6f).toInt().coerceIn(0, 5)]
                val h = 18f + r2 * 24f
                drawBox3D(c, vw, vh, px, h * 0.5f - 12f, pz, 15f, h, 13f, c1, bevelHighlight = true)
                drawBox3D(c, vw, vh, px, h - 7f, pz, 11f, 9f, 11f, c2, bevelHighlight = true)
                drawBox3D(c, vw, vh, px - 2.8f, h - 1.5f, pz, 3.2f, 1.8f, 3.2f, shadeColor(c2, 1.08f))
                drawBox3D(c, vw, vh, px + 2.8f, h - 1.5f, pz, 3.2f, 1.8f, 3.2f, shadeColor(c2, 1.08f))
            }
            isNeon -> {
                val h = 34f + r2 * 54f
                val w = 16f + r1 * 10f
                drawBox3D(c, vw, vh, px, h * 0.5f - 18f, pz - 8f, w, h, w * 0.85f, 0xFF160C36.toInt(), fogBlend = fog)
                val neon = if (r2 > 0.5f) 0xFF00F5FF.toInt() else 0xFFFF2E97.toInt()
                drawBox3D(c, vw, vh, px, h * 0.5f - 16f, pz - 8f + w * 0.45f, 2.2f, h * 0.82f, 1.2f, neon, emissive = 0.92f)
                drawBox3D(c, vw, vh, px, h - 17.5f, pz - 8f, w * 1.04f, 1.6f, w * 0.90f, neon, emissive = 0.88f)
            }
            engine.christmasTheme || engine.winterTheme -> {
                if (engine.christmasTheme && r2 > 0.62f) {
                    drawBox3D(c, vw, vh, px, 4f, pz, 17f, 15f, 13f, 0xFFA42834.toInt(), fogBlend = fog)
                    drawPyramid3D(c, vw, vh, px, 11.5f, pz, 21f, 12f, 17f, 0xFFF4FAFF.toInt(), fogBlend = fog)
                    drawBox3D(c, vw, vh, px, 4f, pz + 6.8f, 5f, 5f, 1f, 0xFFFFE66C.toInt(), emissive = 0.92f)
                } else {
                    drawBox3D(c, vw, vh, px, -2f, pz, 4f, 12f, 4f, 0xFF6C3E24.toInt(), fogBlend = fog)
                    drawPyramid3D(c, vw, vh, px, 2f, pz, 16f, 15f, 16f, 0xFF1E7848.toInt(), fogBlend = fog)
                    drawPyramid3D(c, vw, vh, px, 12f, pz, 11.5f, 13f, 11.5f, 0xFFF2FAFF.toInt(), fogBlend = fog)
                }
            }
            biomeIdx == 1 -> {
                // Pyramid Canyon
                if (r2 > 0.45f) {
                    drawPyramid3D(c, vw, vh, px, -16f, pz - 8f, 24f + r1 * 12f, 22f + r2 * 20f, 24f + r1 * 12f, biome.ruinColor, fogBlend = fog)
                } else {
                    drawBox3D(c, vw, vh, px, 6f, pz + 4f, 4.5f, 20f, 4.5f, 0xFF2E9848.toInt(), fogBlend = fog)
                    drawBox3D(c, vw, vh, px - 5.5f, 9f, pz + 4f, 6f, 3.5f, 3.5f, 0xFF2E9848.toInt(), fogBlend = fog)
                    drawBox3D(c, vw, vh, px + 5.5f, 7f, pz + 4f, 6f, 3.5f, 3.5f, 0xFF2E9848.toInt(), fogBlend = fog)
                }
            }
            biomeIdx == 2 -> {
                // Starlight Citadel illuminated skyscrapers!
                val h = 34f + r2 * 48f
                val w = 17f + r1 * 9f
                drawBox3D(c, vw, vh, px, h * 0.5f - 18f, pz - 8f, w, h, w * 0.85f, biome.ruinColor, fogBlend = fog)
                var wy = 4f
                while (wy < h - 18f) {
                    drawBox3D(c, vw, vh, px - 3.5f, wy - 12f, pz - 8f + w * 0.44f, 3.0f, 3.4f, 0.8f, 0xFFFFE272.toInt(), emissive = 0.88f)
                    drawBox3D(c, vw, vh, px + 3.5f, wy - 12f, pz - 8f + w * 0.44f, 3.0f, 3.4f, 0.8f, 0xFFFFE272.toInt(), emissive = 0.88f)
                    wy += 11f
                }
            }
            biomeIdx == 3 -> {
                // Crystal Peaks
                val cCol = if (r2 > 0.5f) 0xFF48E8FF.toInt() else 0xFFC878FF.toInt()
                drawPyramid3D(c, vw, vh, px, -12f, pz, 11f, 24f + r2 * 28f, 11f, cCol, emissive = 0.38f, fogBlend = fog)
            }
            biomeIdx == 4 -> {
                // Frost Tundra glaciers & snow-laden Arctic pines!
                if (r2 > 0.55f) {
                    val h = 18f + r1 * 22f
                    drawBox3D(c, vw, vh, px, h * 0.4f - 14f, pz, 15f, h * 0.8f, 12f, 0xFF7CE4FF.toInt(), emissive = 0.16f, fogBlend = fog, bevelHighlight = true)
                    drawPyramid3D(c, vw, vh, px + 2f, h * 0.72f - 14f, pz, 11f, h * 0.55f, 10f, 0xFFE8FAFF.toInt(), emissive = 0.22f, fogBlend = fog)
                } else {
                    drawBox3D(c, vw, vh, px, -3f, pz, 4f, 13f, 4f, 0xFF5C3B28.toInt(), fogBlend = fog)
                    drawPyramid3D(c, vw, vh, px, 2f, pz, 16f, 14f, 16f, 0xFF1D6B52.toInt(), fogBlend = fog)
                    drawPyramid3D(c, vw, vh, px, 11f, pz, 12f, 12f, 12f, 0xFFF2FAFF.toInt(), fogBlend = fog)
                }
            }
            biomeIdx == 5 -> {
                // Volcanic Forge basalt monoliths & glowing magma chimneys!
                val h = 22f + r2 * 26f
                if (r2 > 0.52f) {
                    drawBox3D(c, vw, vh, px, h * 0.45f - 14f, pz, 11f, h, 11f, 0xFF2B1D26.toInt(), fogBlend = fog)
                    drawBox3D(c, vw, vh, px, h * 0.45f - 14f, pz + 5.6f, 2.2f, h * 0.72f, 1.0f, 0xFFFF5A18.toInt(), emissive = 0.88f)
                } else {
                    drawPyramid3D(c, vw, vh, px, -10f, pz, 18f, 22f, 18f, 0xFF2B1D26.toInt(), fogBlend = fog)
                    drawBox3D(c, vw, vh, px, 12.5f, pz, 6f, 3.2f, 6f, 0xFFFF5A18.toInt(), emissive = 0.92f)
                }
            }
            biomeIdx == 7 -> {
                // Sunken Atlantis Greek marble columns + glowing underwater coral!
                val h = 24f + r2 * 20f
                drawBox3D(c, vw, vh, px, h * 0.5f - 14f, pz, 7.5f, h, 7.5f, 0xFFC8E4EA.toInt(), fogBlend = fog, bevelHighlight = true)
                drawBox3D(c, vw, vh, px, h - 14f, pz, 11f, 3.2f, 11f, 0xFFE2F4F8.toInt(), fogBlend = fog)
                val coral = if (r1 > 0.5f) 0xFFFF5898.toInt() else 0xFF38F0C8.toInt()
                drawBox3D(c, vw, vh, px + 9f, -6f, pz + 6f, 4.5f, 11f, 4.5f, coral, emissive = 0.42f)
            }
            biomeIdx == 8 -> {
                // Clockwork Skyship brass industrial towers + golden cogs!
                val h = 26f + r2 * 24f
                drawBox3D(c, vw, vh, px, h * 0.5f - 14f, pz - 4f, 13f, h, 13f, 0xFFB88438.toInt(), fogBlend = fog, bevelHighlight = true)
                val pulse = 13f + sin(engine.elapsed * 3f + id) * 1.5f
                drawBox3D(c, vw, vh, px, h - 10f, pz + 4f, pulse, pulse, 2.6f, 0xFFFFE068.toInt(), emissive = 0.24f)
            }
            biomeIdx == 9 -> {
                // Astral Citadel floating obelisks (with solid bottom faces!)
                val bob = sin(engine.elapsed * 1.6f + id) * 4f
                drawBox3D(c, vw, vh, px, 16f + bob, pz - 4f, 11f, 22f, 11f, 0xFF221646.toInt(), fogBlend = fog)
                drawPyramid3D(c, vw, vh, px, 27f + bob, pz - 4f, 9f, 10f, 9f, 0xFFC868FF.toInt(), emissive = 0.78f)
            }
            else -> {
                // Highland Meadows: ancient stone ruin arches, layered voxel oak trees, 3-tier pines & warm lanterns!
                if (r2 > 0.72f) {
                    drawBox3D(c, vw, vh, px - 6.5f, 4f, pz, 5f, 20f, 6f, biome.ruinColor, fogBlend = fog)
                    drawBox3D(c, vw, vh, px + 6.5f, 4f, pz, 5f, 20f, 6f, biome.ruinColor, fogBlend = fog)
                    drawBox3D(c, vw, vh, px, 15f, pz, 19f, 4.5f, 7f, biome.ruinHighlight, fogBlend = fog, bevelHighlight = true)
                } else if (r2 > 0.38f) {
                    drawBox3D(c, vw, vh, px, -1f, pz, 4.4f, 15f, 4.4f, 0xFF6E3E22.toInt(), fogBlend = fog)
                    drawBox3D(c, vw, vh, px, 9.5f, pz, 16f, 9f, 14f, biome.nearHill, fogBlend = fog, bevelHighlight = true)
                    drawBox3D(c, vw, vh, px - 2f, 15.5f, pz + 1f, 12f, 7f, 11f, biome.grassTop, fogBlend = fog, bevelHighlight = true)
                    // Roadside glowing lantern
                    drawBox3D(c, vw, vh, px + 11f, 3.5f, -18.5f, 2f, 10f, 2f, 0xFF6E3E22.toInt())
                    drawBox3D(c, vw, vh, px + 11f, 9.2f, -18.5f, 3.6f, 3.6f, 3.6f, 0xFFFFE672.toInt(), emissive = 0.65f + nightFactor * 0.35f)
                } else {
                    drawBox3D(c, vw, vh, px, -3f, pz, 4.2f, 13f, 4.2f, 0xFF6E3E22.toInt(), fogBlend = fog)
                    drawPyramid3D(c, vw, vh, px, 2f, pz, 16f, 13f, 16f, shadeColor(biome.nearHill, 0.90f), fogBlend = fog)
                    drawPyramid3D(c, vw, vh, px, 10f, pz, 12.5f, 12f, 12.5f, biome.nearHill, fogBlend = fog)
                    drawPyramid3D(c, vw, vh, px, 17f, pz, 8.5f, 10f, 8.5f, biome.grassTop, fogBlend = fog)
                }
            }
        }
    }

    private fun drawTrackAndPatches(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: MutableBiomePalette,
        biomeIdx: Int,
        smoothScroll: Float,
        isNeon: Boolean,
        isPlastic: Boolean,
    ) {
        val tileW = 28f
        val baseTile = floor(smoothScroll / tileW).toInt()
        val tileOff = -(smoothScroll - baseTile * tileW)

        // Split track tiles strictly around camEyeX so nearer tiles ALWAYS paint over farther tiles!
        // Extended to i = 36 so Landscape Chase NEVER sees an abrupt floating track cutoff!
        val minI = -5
        val maxI = 36
        val splitIdx = floor((camEyeX - tileOff - tileW * 0.5f) / tileW).toInt().coerceIn(minI - 1, maxI)

        val snowBlend = (engine.weatherEngine.snowAccumulation * 0.7f + if (biomeIdx == 4) 0.45f else 0f).coerceIn(0f, 0.92f)
        val isVolcanic = !isNeon && !isPlastic && !engine.winterTheme && !engine.christmasTheme && biomeIdx == 5

        for (i in minI..splitIdx) {
            drawTrackTile(c, vw, vh, engine, biome, baseTile + i, i * tileW + tileOff + tileW * 0.5f, tileW, isNeon, isPlastic, isVolcanic, snowBlend)
        }
        for (i in maxI downTo splitIdx + 1) {
            drawTrackTile(c, vw, vh, engine, biome, baseTile + i, i * tileW + tileOff + tileW * 0.5f, tileW, isNeon, isPlastic, isVolcanic, snowBlend)
        }

        // Weather surface patches (puddles, ice, snowdrifts)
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
            // Segment wide patches so near-plane never clips the entire puddle
            val segs = max(1, (p.width / 48f).toInt())
            val sw = p.width / segs
            for (s in 0 until segs) {
                val sx = p.x + (s + 0.5f) * sw
                drawBox3D(c, vw, vh, sx, h * 0.5f, 0f, sw + 0.4f, h, 22f, col, emissive = 0.14f)
            }
        }
    }

    private fun drawTrackTile(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: MutableBiomePalette,
        worldTile: Int,
        cx: Float,
        tileW: Float,
        isNeon: Boolean,
        isPlastic: Boolean,
        isVolcanic: Boolean,
        snowBlend: Float,
    ) {
        val alt = (worldTile and 1) == 0
        if (isPlastic) {
            val brickCol = PLASTIC_COLORS[((worldTile % 6) + 6) % 6]
            val lowerCol = PLASTIC_COLORS[(((worldTile + 2) % 6) + 6) % 6]
            val topCol = if (alt) 0xFF28B848.toInt() else 0xFF22A640.toInt()
            drawBox3D(c, vw, vh, cx, -24f, 0f, tileW - 0.4f, 14f, 29.6f, lowerCol)
            drawBox3D(c, vw, vh, cx, -10.5f, 0f, tileW - 0.4f, 14.5f, 30.4f, brickCol)
            drawBox3D(c, vw, vh, cx, -1.5f, 0f, tileW - 0.2f, 3.2f, 31.4f, topCol, bevelHighlight = true)
            // Front & back glossy ABS studs
            drawBox3D(c, vw, vh, cx - 7f, 0.7f, -11.5f, 4.4f, 1.4f, 4.4f, 0xFF56E276.toInt())
            drawBox3D(c, vw, vh, cx + 7f, 0.7f, -11.5f, 4.4f, 1.4f, 4.4f, 0xFF56E276.toInt())
            drawBox3D(c, vw, vh, cx - 7f, 0.7f, 11.5f, 4.4f, 1.4f, 4.4f, 0xFF56E276.toInt())
            drawBox3D(c, vw, vh, cx + 7f, 0.7f, 11.5f, 4.4f, 1.4f, 4.4f, 0xFF56E276.toInt())
        } else {
            val dirtCol = if (alt) biome.dirtMain else shadeColor(biome.dirtMain, 0.92f)
            val baseGrass = if (snowBlend > 0.05f) lerpColor(biome.grassTop, 0xFFF2F8FF.toInt(), snowBlend) else biome.grassTop
            val grassCol = if (alt) baseGrass else shadeColor(baseGrass, 0.94f)
            val curbCol = if (isNeon) 0xFF00F5FF.toInt() else if (isVolcanic) 0xFFFF5A24.toInt() else biome.grassTrim
            val curbEm = if (isNeon) 0.85f else if (isVolcanic) 0.25f else 0f

            // Back curb rail
            drawBox3D(c, vw, vh, cx, -2.2f, -16.0f, tileW + 0.3f, 3.4f, 1.6f, curbCol, emissive = curbEm)
            // Stratified cliff body (lower dark strata + upper dirt + under-lip AO shadow)
            drawBox3D(c, vw, vh, cx, -25.5f, 0f, tileW + 0.3f, 14f, 29.6f, biome.dirtDark)
            drawBox3D(c, vw, vh, cx, -11.5f, 0f, tileW + 0.3f, 17f, 30.2f, dirtCol)
            // Masonry cliff brick accent
            if (alt) {
                drawBox3D(c, vw, vh, cx - 4.5f, -9.5f, 15.4f, 9.5f, 3.8f, 1.0f, biome.dirtAccent, emissive = if (isNeon || isVolcanic) 0.42f else 0f)
            }
            // Top grass/track slab + crisp front curb
            drawBox3D(c, vw, vh, cx, -1.6f, 0f, tileW + 0.3f, 3.2f, 31.4f, grassCol, emissive = if (isNeon) 0.10f else 0f, bevelHighlight = true)
            drawBox3D(c, vw, vh, cx, -2.2f, 16.0f, tileW + 0.3f, 3.4f, 1.8f, curbCol, emissive = curbEm)
            if (isNeon) {
                drawBox3D(c, vw, vh, cx, 0.25f, 0f, 13f, 0.5f, 1.6f, 0xFFFF2E97.toInt(), emissive = 0.90f)
            } else if (snowBlend < 0.3f && !isVolcanic && (worldTile % 3) == 0) {
                val flCol = if (alt) 0xFFFFE868.toInt() else 0xFFFF84B4.toInt()
                drawBox3D(c, vw, vh, cx + 4f, 0.8f, -13.2f, 2.2f, 1.6f, 2.2f, flCol, emissive = 0.15f)
            }
        }
    }

    private fun drawGeysersFlagAndPlatforms(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: MutableBiomePalette,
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
                    drawBox3D(c, vw, vh, cx + sin(engine.elapsed * 7f + s) * 3f, by, 0f, sz, sz, sz, 0xFF78F8FF.toInt(), emissive = 0.72f)
                }
            }
        }

        // Heat Thermal Updraft columns
        val thermals = engine.weatherEngine.thermals
        for (i in 0 until thermals.size) {
            val th = thermals[i]
            val cx = th.x + th.width * 0.5f
            for (s in 0 until 4) {
                val frac = ((engine.elapsed * 1.8f + th.phase + s * 0.25f) % 1f)
                val ty = frac * th.height
                drawBox3D(c, vw, vh, cx + sin(engine.elapsed * 5f + s) * 3.5f, ty, (s - 1.5f) * 2.5f, 2.2f, 8.5f, 2.2f, 0xFFFF9038.toInt(), emissive = 0.82f)
            }
        }

        // Best Distance Flag (exact Android 14px/meter scale + PLAYING guard + emerald beaten color!)
        if (engine.phase == GamePhase.PLAYING && engine.runStartBestDistance >= 25) {
            val flagX = engine.playerX + engine.playerWidth * 0.5f + (engine.runStartBestDistance - engine.distance) * 14f
            if (flagX > -40f && flagX < 560f) {
                val beaten = engine.distance >= engine.runStartBestDistance
                drawBox3D(c, vw, vh, flagX, 16f, -11f, 2f, 32f, 2f, 0xFFF4D858.toInt())
                drawBox3D(
                    c, vw, vh, flagX + 7.5f, 28f, -11f, 14f, 8f, 1.4f,
                    if (beaten) 0xFF48F888.toInt() else 0xFFFFD038.toInt(),
                    emissive = if (beaten) 0.72f else 0.45f,
                )
            }
        }

        // 3D Platforms (back pylons drawn BEFORE rail!)
        val snowBlend = (engine.weatherEngine.snowAccumulation * 0.65f).coerceIn(0f, 0.85f)
        for (i in 0 until engine.platforms.size) {
            val plat = engine.platforms[i]
            if (plat.collapsed && plat.y > engine.groundY + 60f) continue
            val topY = engine.groundY - plat.y
            val cx = plat.x + plat.width * 0.5f
            val jitter = if (plat.crumbling) sin(engine.elapsed * 54f + plat.id) * 1.4f else 0f

            when (plat.kind) {
                PlatformKind.ZIP_RAIL -> {
                    // Draw back support pylons FIRST (z = -5f), then glowing rail (z = 0f) in front!
                    drawBox3D(c, vw, vh, cx - plat.width * 0.4f, topY * 0.5f, -5f, 3f, max(4f, topY), 3f, 0xFF4A5878.toInt())
                    drawBox3D(c, vw, vh, cx + plat.width * 0.4f, topY * 0.5f, -5f, 3f, max(4f, topY), 3f, 0xFF4A5878.toInt())
                    val col = if (isNeon) 0xFF00F5FF.toInt() else 0xFF78F0FF.toInt()
                    drawBox3D(c, vw, vh, cx, topY - 1.4f, 0f, plat.width, 3.2f, 4.5f, col, emissive = 0.78f, bevelHighlight = true)
                }
                PlatformKind.SPRING -> {
                    val bounce = if (plat.springAnimTimer > 0f) sin(plat.springAnimTimer * 28f) * 3.5f else 0f
                    drawBox3D(c, vw, vh, cx, topY - 4.5f, 0f, plat.width, 5.5f, 18f, 0xFF44506C.toInt())
                    drawBox3D(c, vw, vh, cx, topY - 1.2f + bounce * 0.4f, 0f, plat.width * 0.5f, 3.5f + abs(bounce), 10f, 0xFFD2DCE8.toInt())
                    drawBox3D(c, vw, vh, cx, topY + 1.2f + bounce, 0f, plat.width * 0.92f, 3.2f, 15f, 0xFFFF3848.toInt(), emissive = 0.42f, bevelHighlight = true)
                }
                PlatformKind.CRUMBLING -> {
                    drawBox3D(c, vw, vh, cx + jitter, topY - 5f, 0f, plat.width, 9f, 18f, 0xFF885240.toInt())
                    drawBox3D(c, vw, vh, cx + jitter, topY - 1f, 0f, plat.width * 0.85f, 2f, 17f, 0xFFFF8838.toInt(), emissive = if (plat.crumbling) 0.72f else 0.18f)
                }
                PlatformKind.MOVING -> {
                    drawBox3D(c, vw, vh, cx, topY - 5f, 0f, plat.width, 9f, 18f, 0xFF344C78.toInt())
                    drawBox3D(c, vw, vh, cx, topY - 1f, 0f, plat.width + 0.6f, 2.4f, 18.8f, 0xFF58E8FF.toInt(), emissive = 0.62f, bevelHighlight = true)
                    // Hover thrusters underneath
                    drawBox3D(c, vw, vh, cx - plat.width * 0.28f, topY - 11.5f, 0f, 3.6f, 4.2f, 3.6f, 0xFF58E8FF.toInt(), emissive = 0.88f)
                    drawBox3D(c, vw, vh, cx + plat.width * 0.28f, topY - 11.5f, 0f, 3.6f, 4.2f, 3.6f, 0xFF58E8FF.toInt(), emissive = 0.88f)
                }
                PlatformKind.SOLID -> {
                    if (isPlastic) {
                        val bCol = PLASTIC_COLORS[plat.id % PLASTIC_COLORS.size]
                        drawBox3D(c, vw, vh, cx, topY - 5f, 0f, plat.width, 9f, 19f, bCol, bevelHighlight = true)
                        val studCount = (plat.width / 14f).toInt().coerceIn(2, 6)
                        val step = plat.width / studCount
                        for (s in 0 until studCount) {
                            val sx = plat.x + (s + 0.5f) * step
                            drawBox3D(c, vw, vh, sx, topY + 0.4f, 4f, 3.8f, 1.4f, 3.8f, shadeColor(bCol, 1.08f))
                        }
                    } else {
                        val topC = if (snowBlend > 0.05f) lerpColor(biome.grassTop, 0xFFF2F8FF.toInt(), snowBlend) else biome.grassTop
                        drawBox3D(c, vw, vh, cx, topY - 5.5f, 0f, plat.width, 7.5f, 18.5f, biome.dirtMain)
                        drawBox3D(c, vw, vh, cx, topY - 1.3f, 0f, plat.width + 0.6f, 2.8f, 19.2f, topC, emissive = if (isNeon) 0.45f else 0f, bevelHighlight = true)
                    }
                }
            }
        }
    }

    private fun drawGroundShadows(c: Canvas, vw: Float, vh: Float, engine: GameEngine, onPlatformsOnly: Boolean) {
        val duckOnGround = engine.ducking && engine.onGround
        val pHeight = if (duckOnGround) engine.playerDuckHeight else engine.playerStandHeight
        val pFeetY = engine.playerY + pHeight
        val pCx = engine.playerX + engine.playerWidth * 0.5f

        // Check if player is directly above a platform surface
        var platTop2D = engine.groundY
        var overPlat = false
        for (i in 0 until engine.platforms.size) {
            val pl = engine.platforms[i]
            if (pl.collapsed) continue
            if (pCx >= pl.x && pCx <= pl.x + pl.width && pFeetY <= pl.y + 4f && pl.y < platTop2D) {
                platTop2D = pl.y
                overPlat = true
            }
        }
        if (overPlat == onPlatformsOnly) {
            val surfaceWorldY = (engine.groundY - platTop2D) + 0.35f
            val pAlt = max(0f, platTop2D - pFeetY)
            drawContactShadow(c, vw, vh, pCx, surfaceWorldY, 0f, 10f, pAlt)
        }

        if (!onPlatformsOnly) {
            val boss = engine.activeBoss
            if (boss != null) {
                val bAlt = max(0f, engine.groundY - (boss.y + boss.height))
                drawContactShadow(c, vw, vh, boss.x + boss.width * 0.5f, 0.35f, 0f, boss.width * 0.48f, bAlt)
            }
            for (i in 0 until engine.hazards.size) {
                val h = engine.hazards[i]
                if (h.defeated) continue
                val alt = max(0f, engine.groundY - (h.y + h.height))
                drawContactShadow(c, vw, vh, h.x + h.width * 0.5f, 0.35f, 0f, h.width * 0.42f, alt)
            }
        }
    }

    private fun drawContactShadow(c: Canvas, vw: Float, vh: Float, wx: Float, wy: Float, wz: Float, radius: Float, alt: Float) {
        if (!project(wx, wy, wz, vw, vh)) return
        val shrink = (1f - alt / 160f).coerceIn(0.28f, 1f)
        val rx = radius * projPt[3] * shrink
        val ry = rx * 0.34f
        fillPaint.color = Color.argb((122f * shrink).toInt().coerceIn(24, 132), 10, 16, 38)
        c.drawOval(projPt[0] - rx, projPt[1] - ry, projPt[0] + rx, projPt[1] + ry, fillPaint)
    }

    private fun drawCollectibles3D(c: Canvas, vw: Float, vh: Float, engine: GameEngine, isPlastic: Boolean) {
        for (i in 0 until engine.collectibles.size) {
            val col = engine.collectibles[i]
            val bob = sin(engine.elapsed * 4.8f + col.bobPhase) * 2.8f
            // Android stores CollectibleEntity.x/y as CENTER coordinates!
            val wx = col.x
            val wy = (engine.groundY - col.y) + bob
            if (col.type == CollectibleType.COIN || col.type == CollectibleType.STAR_COIN) {
                val spin = cos(engine.elapsed * 4.2f + col.bobPhase)
                val thick = if (col.type == CollectibleType.STAR_COIN) 12.5f else 8.2f
                val wSpin = max(2.4f, abs(spin) * thick)
                val gold = if (col.type == CollectibleType.STAR_COIN) 0xFFFFEE48.toInt() else 0xFFFFD428.toInt()
                drawBox3D(c, vw, vh, wx, wy, 0f, wSpin, thick, 3.4f, gold, emissive = 0.52f, bevelHighlight = true)
                if (isPlastic) {
                    drawBox3D(c, vw, vh, wx, wy, 1.8f, wSpin * 0.55f, thick * 0.55f, 1.6f, 0xFFFFF498.toInt(), emissive = 0.58f)
                }
            } else {
                drawPickup3DModel(c, vw, vh, col.type, wx, wy, engine.elapsed * 3.4f + col.bobPhase)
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
                        else -> 0xFFE4EFFC.toInt()
                    }
                    drawBox3D(c, vw, vh, cx, baseY + 1.4f, 0f, h.width, 2.8f, 11f, baseCol)
                    val step = h.width / 3f
                    for (s in 0 until 3) {
                        val sx = h.x + (s + 0.5f) * step
                        val sh = if (s == 1) h.height - 1.5f else h.height - 4f
                        drawPyramid3D(c, vw, vh, sx, baseY + 2.5f, 0f, step * 0.95f, sh, 9f, tipCol, emissive = if (isNeon) 0.80f else 0.10f)
                    }
                }
                HazardType.FLAME -> {
                    // Always draw brazier, strictly distinguish dormant vs telegraph vs active flame!
                    val isTelegraph = !h.defeated && !h.isActive && h.telegraphTimer > 0f
                    drawBox3D(c, vw, vh, cx, baseY + 1.8f, 0f, h.width * 0.9f, 3.6f, 11f, 0xFF3C2E42.toInt())
                    if (!h.defeated && h.isActive) {
                        val fh = h.height
                        drawPyramid3D(c, vw, vh, cx, baseY + 3.2f, 0f, h.width * 0.85f, fh, h.width * 0.85f, 0xFFFF4C18.toInt(), emissive = 0.88f)
                        drawPyramid3D(c, vw, vh, cx, baseY + 3.2f, 0f, h.width * 0.45f, fh * 0.72f, h.width * 0.45f, 0xFFFFEC58.toInt(), emissive = 0.96f)
                    } else if (isTelegraph) {
                        val pulse = 0.55f + 0.45f * sin(engine.elapsed * 32f)
                        val th = 5f + pulse * 4.5f
                        drawPyramid3D(c, vw, vh, cx, baseY + 3.5f, 0f, h.width * 0.48f, th, h.width * 0.48f, 0xFFFFD848.toInt(), emissive = 0.92f)
                    }
                }
                HazardType.HOPPER -> {
                    val crouch = (!h.isActive && h.telegraphTimer > 0f) || (((h.animPhase * 1.4f).toInt() % 2) != 0 && h.vy == 0f)
                    val telegraphFlash = !h.isActive && h.telegraphTimer > 0f && (((engine.elapsed * 18f).toInt() % 2) == 0)
                    drawHopper3DModel(
                        c = c,
                        vw = vw,
                        vh = vh,
                        cx = cx,
                        baseY = baseY,
                        crouch = crouch,
                        stomped = h.stomped,
                        whiteFlash = telegraphFlash,
                        isNeon = isNeon,
                        isChristmas = engine.christmasTheme,
                        isPlastic = isPlastic,
                    )
                }
                HazardType.SWOOPER -> {
                    if (h.telegraphTimer > 0f && !h.stomped) {
                        // Draw pulsing '!' warning badge instead of premature sprite
                        if (project(min(h.x, engine.worldWidth - 14f), engine.groundY - (h.y + h.height * 0.5f), 0f, vw, vh)) {
                            drawWarningBadge3D(c, projPt[0].coerceIn(28f, vw - 28f), projPt[1].coerceIn(48f, vh - 48f), vw, vh, 0xFFFF5470.toInt(), engine.elapsed)
                        }
                    } else {
                        drawSwooper3DModel(
                            c = c,
                            vw = vw,
                            vh = vh,
                            cx = cx,
                            baseY = baseY,
                            elapsed = engine.elapsed,
                            phase = h.animPhase + i * 1.3f,
                            stomped = h.stomped,
                            isNeon = isNeon,
                            isChristmas = engine.christmasTheme,
                            isPlastic = isPlastic,
                        )
                    }
                }
            }
        }
    }

    private fun drawWarningBadge3D(c: Canvas, bx: Float, by: Float, vw: Float, vh: Float, color: Int, elapsed: Float) {
        val dp = ui.hudDp(vw, vh)
        val pulse = 0.72f + 0.28f * sin(elapsed * 26f)
        val r = 12f * dp * pulse
        fillPaint.color = 0xD00A0C1C.toInt()
        c.drawCircle(bx, by, r, fillPaint)
        linePaint.strokeWidth = 2.2f * dp
        linePaint.color = color
        c.drawCircle(bx, by, r, linePaint)
        val disp = ui.displayPaint
        disp.textAlign = Paint.Align.CENTER
        disp.textSize = 10.5f * dp
        disp.color = color
        c.drawText("!", bx, by + 3.8f * dp, disp)
    }

    private fun drawGhostPetBossAndHero3D(c: Canvas, vw: Float, vh: Float, engine: GameEngine, isPlastic: Boolean) {
        // 1. Articulated 3D Holographic Ghost Runner (z = -9, strictly guarded to PLAYING + true ghost hero!)
        if (engine.phase == GamePhase.PLAYING && engine.ghostVisible) {
            val ghostHero = engine.ghostPlayback?.ghost?.hero ?: engine.hero
            val gy = engine.groundY - engine.ghostFeetY
            drawHero3DModel(
                c = c,
                vw = vw,
                vh = vh,
                hero = ghostHero,
                custom = engine.customHero,
                px = engine.ghostScreenX,
                py = gy,
                pz = -9f,
                scaleX = 1.0f,
                scaleY = 1.0f,
                onGround = gy <= 1.5f,
                isDucking = engine.ghostDucking,
                elapsed = engine.elapsed,
                whiteFlash = false,
                hat = HatId.NONE,
                isPlastic = false,
                isGhost = true,
                emissiveBoost = 0.72f,
            )
        }

        // 2. Articulated 3D Pet Companion (ground pets bound near ground, flying pets soar above!)
        if (engine.pet != PetId.NONE) {
            val duckOnGround = engine.ducking && engine.onGround
            val pHeight = if (duckOnGround) engine.playerDuckHeight else engine.playerStandHeight
            val heroFeetWorldY = engine.groundY - (engine.playerY + pHeight)
            val isGroundPet = engine.pet == PetId.FOX || engine.pet == PetId.CYBER_CAT || engine.pet == PetId.REINDEER
            val py = if (isGroundPet) {
                heroFeetWorldY + abs(sin(engine.elapsed * 9f)) * 2.5f
            } else {
                heroFeetWorldY + 18f + sin(engine.elapsed * 5.2f) * 3.4f
            }
            drawPet3DModel(c, vw, vh, engine.pet, engine.playerX - 20f, py, -7.5f, engine.elapsed)
        }

        // 3. Towering Articulated 3D Voxel Boss (all 8 bespoke animated 3D models!)
        val boss = engine.activeBoss
        if (boss != null) {
            val bx = boss.x + boss.width * 0.5f
            val by = engine.groundY - (boss.y + boss.height)
            val flashBoss = boss.hurtFlash > 0f || (boss.telegraphing && ((engine.elapsed * 20f).toInt() % 2 == 0))
            drawBoss3DModel(
                c = c,
                vw = vw,
                vh = vh,
                kind = boss.kind,
                bx = bx,
                by = by,
                height = boss.height,
                elapsed = engine.elapsed,
                whiteFlash = flashBoss,
                enraged = boss.enraged,
                omegaPhase = boss.omegaPhase,
            )
            if (boss.telegraphing) {
                if (project(bx, by + boss.height + 16f, 2f, vw, vh)) {
                    drawWarningBadge3D(c, projPt[0], projPt[1], vw, vh, 0xFFFFE05C.toInt(), engine.elapsed)
                }
            }
            if (boss.enraged || boss.kind == BossKind.OMEGA_ECLIPSE) {
                val count = if (boss.kind == BossKind.OMEGA_ECLIPSE) 4 + boss.omegaPhase.coerceIn(1, 3) * 2 else 6
                val orbR = if (boss.kind == BossKind.OMEGA_ECLIPSE) 24f + boss.omegaPhase * 3f else 24f
                for (r in 0 until count) {
                    val ang = engine.elapsed * (3.8f + boss.omegaPhase * 0.8f) + (r.toFloat() / count) * (PI.toFloat() * 2f)
                    val col = if (boss.kind == BossKind.OMEGA_ECLIPSE && boss.omegaPhase >= 3 && (r and 1) == 0) {
                        0xFFFFE048.toInt()
                    } else {
                        0xFFFF38C8.toInt()
                    }
                    drawBox3D(c, vw, vh, bx + cos(ang) * orbR, by + boss.height * 0.5f + sin(ang) * (orbR * 0.72f), sin(ang) * 12f, 3.2f, 3.2f, 3.2f, col, emissive = 0.94f)
                }
            }
        }
        val bossKind = boss?.kind
        for (i in 0 until engine.bossProjectiles.size) {
            val pr = engine.bossProjectiles[i]
            val py3 = engine.groundY - pr.y
            val col = when {
                pr.reversed || pr.returning -> 0xFFFFE05C.toInt()
                bossKind == BossKind.FROST_KRAMPUS -> 0xFF88F2FF.toInt()
                bossKind == BossKind.ABYSS_KRAKEN -> 0xFF38F4D8.toInt()
                bossKind == BossKind.CHRONO_AUTOMATON -> 0xFFFFCC48.toInt()
                else -> 0xFFFF4098.toInt()
            }
            drawBox3D(c, vw, vh, pr.x, py3, 0f, pr.size * 1.15f, pr.size * 1.15f, pr.size * 1.15f, col, emissive = 0.92f)
        }

        // 4. Articulated 3D Hero Figurine (zero 2D sprite stacking!)
        val blinkHide = engine.hurtBlinkTimer > 0f && ((engine.elapsed * 18f).toInt() % 2 == 1)
        val duckOnGround = engine.ducking && engine.onGround
        val pHeight = if (duckOnGround) engine.playerDuckHeight else engine.playerStandHeight
        val px = engine.playerX + engine.playerWidth * 0.5f
        val py = engine.groundY - (engine.playerY + pHeight)
        val physScaleX = engine.physicsEngine.scaleX.coerceIn(0.76f, 1.32f)
        val physScaleY = engine.physicsEngine.scaleY.coerceIn(0.76f, 1.32f)

        // Back half of Orbiting Shield cubes (z < 0 drawn BEFORE hero!)
        if (engine.hasShield) {
            for (s in 0 until 6) {
                val ang = engine.elapsed * 3.4f + (s / 6f) * (PI.toFloat() * 2f)
                val sz = sin(ang) * 14f
                if (sz < 0f) {
                    drawBox3D(c, vw, vh, px + cos(ang) * 14f, py + pHeight * 0.52f + sin(ang * 2f) * 2f, sz, 2.8f, 2.8f, 2.8f, 0xFF58F0FF.toInt(), emissive = 0.92f)
                }
            }
        }

        // 5-node Verlet 3D Cloth Cape (drawn behind hero at z = -2.8f!)
        if (engine.cape != CapeId.NONE) {
            val cloth = engine.physicsEngine.cloth
            val capeCol = when (engine.cape) {
                CapeId.HERO -> 0xFFE83848.toInt()
                CapeId.JETPACK -> 0xFF58E8FF.toInt()
                CapeId.WINGS -> 0xFFFFF2A8.toInt()
                CapeId.NONE -> 0
            }
            val capeEm = if (engine.cape == CapeId.JETPACK) 0.65f else if (engine.cape == CapeId.WINGS) 0.35f else 0.05f
            for (k in 0 until cloth.size - 1) {
                val a = cloth[k]
                val b = cloth[k + 1]
                val mx = (a.x + b.x) * 0.5f
                val my = engine.groundY - (a.y + b.y) * 0.5f
                val len = max(3.2f, hypot(b.x - a.x, b.y - a.y) + 1.2f)
                val flZ = sin(engine.elapsed * 14f + k * 1.1f) * 1.0f
                drawBox3D(c, vw, vh, mx, my, -2.8f + flZ, len, 3.0f, 5.6f - k * 0.5f, capeCol, emissive = capeEm)
            }
        }

        // Air Dash / Turbo / Smoke Dash 3D afterimage cubes
        if (engine.dashTimer > 0f || engine.smokeDashTimer > 0f || engine.turboTimer > 0f) {
            val trailCol = when {
                engine.turboTimer > 0f -> 0xFFFFE05C.toInt()
                engine.smokeDashTimer > 0f -> 0xFFC878FF.toInt()
                else -> 0xFF58F0FF.toInt()
            }
            for (t in 1..3) {
                drawBox3D(c, vw, vh, px - t * 10f, py + pHeight * 0.5f, 0f, 8f - t, pHeight * 0.78f, 6f, trailCol, emissive = 0.78f)
            }
        }

        // Ground Slam Shockwave 3D Ring
        if (engine.slamShockwaveTimer > 0f) {
            val sr = engine.slamShockwaveRadius * (1f - engine.slamShockwaveTimer / 0.35f).coerceIn(0.15f, 1f)
            for (k in 0 until 8) {
                val ang = (k / 8f) * (PI.toFloat() * 2f)
                drawBox3D(c, vw, vh, engine.slamShockwaveX + cos(ang) * sr, 1.4f, sin(ang) * sr * 0.42f, 4f, 2f, 2.5f, 0xFFFFC842.toInt(), emissive = 0.92f)
            }
        }

        // Volt Spark Chain-Lightning 3D Arc
        if (engine.voltArcTimer > 0f) {
            val sy = py + pHeight * 0.55f
            val ey = engine.groundY - engine.voltArcTargetY
            for (s in 0 until 5) {
                val f = (s + 0.5f) / 5f
                val ax = px + (engine.voltArcTargetX - px) * f
                val ay = sy + (ey - sy) * f + sin(engine.elapsed * 40f + s * 2f) * 4f
                drawBox3D(c, vw, vh, ax, ay, 2f, 7f, 2.2f, 2.2f, 0xFF88F6FF.toInt(), emissive = 0.96f)
            }
        }

        // 3D Holographic Hero Afterimage Speed Echoes (Dash, Boost Ring, Vault, Meteor Slam, Flow!)
        if (!blinkHide) {
            for (ai in engine.afterimages.indices) {
                val g = engine.afterimages[ai]
                if (!g.active || g.maxLife <= 0f) continue
                val t = (g.life / g.maxLife).coerceIn(0f, 1f)
                val gx = g.x + engine.playerWidth * 0.5f
                val gy = (engine.groundY - g.y).coerceAtLeast(0f)
                val gh = (if (g.ducking) engine.playerDuckHeight else engine.playerStandHeight) * 0.92f
                val gw = 9.5f * (0.55f + t * 0.45f)
                val gz = 6.0f * (0.55f + t * 0.45f)
                val echoCol = lerpColor(activeFogColor, g.color, 0.45f + t * 0.55f)
                drawBox3D(c, vw, vh, gx, gy + gh * 0.40f, -1.0f - ai * 0.2f, gw, gh * 0.58f, gz, echoCol, emissive = 0.62f + t * 0.3f)
                drawBox3D(c, vw, vh, gx + 0.6f, gy + gh * 0.80f, -1.0f - ai * 0.2f, gw * 0.72f, gh * 0.30f, gz * 0.8f, 0xFFE8FAFF.toInt(), emissive = 0.72f + t * 0.24f)
            }
        }

        // Genuine Articulated 3D Hero Figurine (all 8 Heroes + Custom Hero + 3D Hats + Plastic Stud!)
        if (!blinkHide) {
            drawHero3DModel(
                c = c,
                vw = vw,
                vh = vh,
                hero = engine.hero,
                custom = engine.customHero,
                px = px,
                py = py,
                pz = 0f,
                scaleX = physScaleX * 1.08f,
                scaleY = physScaleY * 1.08f,
                onGround = engine.onGround,
                isDucking = duckOnGround,
                elapsed = engine.elapsed,
                whiteFlash = engine.hurtBlinkTimer > 0.12f,
                hat = engine.hat,
                isPlastic = isPlastic,
                isGhost = false,
                emissiveBoost = if (engine.flowOverdriveTimer > 0f || engine.turboTimer > 0f) 0.24f else 0f,
            )
        }

        // Front half of Orbiting Shield cubes (z >= 0 drawn AFTER hero!)
        if (engine.hasShield) {
            for (s in 0 until 6) {
                val ang = engine.elapsed * 3.4f + (s / 6f) * (PI.toFloat() * 2f)
                val sz = sin(ang) * 14f
                if (sz >= 0f) {
                    drawBox3D(c, vw, vh, px + cos(ang) * 14f, py + pHeight * 0.52f + sin(ang * 2f) * 2f, sz, 2.8f, 2.8f, 2.8f, 0xFF58F0FF.toInt(), emissive = 0.92f)
                }
            }
        }
    }

    private fun heroPaletteFor(hero: HeroId, custom: CustomHeroConfig, isGhost: Boolean): Map<Char, Int> {
        if (isGhost) return SpriteMatrices.GHOST_HERO_PALETTE
        return when (hero) {
            HeroId.STRIDE -> SpriteMatrices.STRIDE_PALETTE
            HeroId.LILY -> SpriteMatrices.LILY_PALETTE
            HeroId.KNIGHT -> SpriteMatrices.KNIGHT_PALETTE
            HeroId.NINJA -> SpriteMatrices.NINJA_PALETTE
            HeroId.ASTRO -> SpriteMatrices.ASTRO_PALETTE
            HeroId.VOLT -> SpriteMatrices.VOLT_PALETTE
            HeroId.GOLEM -> SpriteMatrices.GOLEM_PALETTE
            HeroId.CUSTOM -> custom.toPalette()
        }
    }

    private fun palColor(pal: Map<Char, Int>, key: Char, fallback: Int, whiteFlash: Boolean): Int {
        if (whiteFlash) return 0xFFFFFFFF.toInt()
        return pal[key] ?: fallback
    }

    /**
     * Zero-allocation genuine articulated 3D voxel figurine for all 8 Heroes + Custom Hero + Holographic Ghost.
     * Drawn strictly back-to-front along Z (far arm/leg -> torso/head/gear/hat -> near leg/arm).
     */
    private fun drawHero3DModel(
        c: Canvas,
        vw: Float,
        vh: Float,
        hero: HeroId,
        custom: CustomHeroConfig,
        px: Float,
        py: Float,
        pz: Float,
        scaleX: Float,
        scaleY: Float,
        onGround: Boolean,
        isDucking: Boolean,
        elapsed: Float,
        whiteFlash: Boolean,
        hat: HatId,
        isPlastic: Boolean,
        isGhost: Boolean,
        emissiveBoost: Float,
    ) {
        val pal = heroPaletteFor(hero, custom, isGhost)
        val hair = palColor(pal, 'H', 0xFF304488.toInt(), whiteFlash)
        val hairHi = palColor(pal, 'h', 0xFF5878D0.toInt(), whiteFlash)
        val visor = palColor(pal, 'V', pal['E'] ?: 0xFFFFE066.toInt(), whiteFlash)
        val skin = palColor(pal, 'S', 0xFFFFCC98.toInt(), whiteFlash)
        val scarf = palColor(pal, 'R', 0xFFE83B48.toInt(), whiteFlash)
        val tunic = palColor(pal, 'T', 0xFFF4F2E8.toInt(), whiteFlash)
        val trim = palColor(pal, 't', 0xFFB8C2DC.toInt(), whiteFlash)
        val pants = palColor(pal, 'B', 0xFF283668.toInt(), whiteFlash)
        val boots = palColor(pal, 'O', 0xFFF09028.toInt(), whiteFlash)

        val baseEm = if (whiteFlash) 0.92f else if (isGhost) 0.72f else emissiveBoost
        val visorEm = if (whiteFlash) 0.95f else if (isGhost) 0.92f else max(0.62f, emissiveBoost + 0.48f)
        val isGolem = hero == HeroId.GOLEM
        val isFemale = hero == HeroId.LILY || (hero == HeroId.CUSTOM && custom.isFemale)

        val stride = elapsed * 11.5f
        val swing = if (onGround && !isDucking) sin(stride) else if (!onGround) 0.65f else 0.4f
        val runBob = if (onGround && !isDucking) abs(sin(stride)) * 1.25f else 0f
        val duckDrop = if (isDucking) -5.4f else 0f

        val baseY = py + (if (isDucking) 7.4f else 10.6f) * scaleY
        val legLen = (if (isDucking) 4.2f else 6.0f) * scaleY
        val legW = (if (isGolem) 4.0f else 3.2f) * scaleX
        val torsoW = (if (isGolem) 9.4f else 7.6f) * scaleX
        val torsoH = (if (isDucking) 6.2f else 7.8f) * scaleY
        val torsoD = if (isGolem) 9.6f else 7.8f
        val torsoY = baseY + (1.2f + runBob + duckDrop * 0.35f) * scaleY
        val shY = torsoY + torsoH * 0.30f
        val armZ = if (isGolem) 6.1f else 4.9f
        val armLen = (if (isGolem) 6.8f else 5.8f) * scaleY
        val armW = (if (isGolem) 3.7f else 2.7f) * scaleX

        fun drawArmSide(sideZ: Float, dir: Float) {
            val ax = px + dir * 2.8f * scaleX
            val ay = shY - armLen * 0.45f + abs(dir) * 0.9f * scaleY
            if (hero == HeroId.KNIGHT || isGolem || hero == HeroId.VOLT) {
                val pCol = if (hero == HeroId.VOLT) scarf else hairHi
                drawBox3D(c, vw, vh, px, shY + 0.8f * scaleY, pz + sideZ, armW + 1.4f, 2.8f * scaleY, armW + 1.2f, pCol, emissive = if (hero == HeroId.VOLT) 0.45f else baseEm, bevelHighlight = true)
            }
            drawBox3D(c, vw, vh, ax, ay, pz + sideZ, armW, armLen, armW, tunic, emissive = baseEm)
            val handCol = if (hero == HeroId.KNIGHT || hero == HeroId.ASTRO) boots else skin
            drawBox3D(c, vw, vh, ax + dir * 1.4f * scaleX, ay - armLen * 0.48f, pz + sideZ, armW + 0.3f, 2.3f * scaleY, armW + 0.3f, handCol, emissive = baseEm)
        }

        fun drawLegSide(sideZ: Float, dir: Float) {
            val lx = px + dir * 3.4f * scaleX
            val lift = max(0f, dir) * 1.5f * scaleY
            val hipY = baseY - 3.2f * scaleY + runBob * 0.3f * scaleY
            drawBox3D(c, vw, vh, lx, hipY - legLen * 0.45f + lift, pz + sideZ, legW, legLen, legW, pants, emissive = baseEm)
            drawBox3D(c, vw, vh, lx + 1.0f * scaleX + dir * 0.9f * scaleX, hipY - legLen - 0.5f * scaleY + lift, pz + sideZ, (if (isGolem) 5.4f else 4.9f) * scaleX, 2.6f * scaleY, legW + 0.4f, boots, emissive = baseEm, bevelHighlight = true)
        }

        // ---- LAYER 1: Far Arm & Far Leg (z < 0, painted behind torso!) ----
        drawArmSide(-armZ, -swing)
        drawLegSide(-2.3f, swing)

        // ---- LAYER 2: Back Gear (Astro jetpack, Ninja katana, trailing scarf) ----
        if (hero == HeroId.ASTRO) {
            drawBox3D(c, vw, vh, px - torsoW * 0.62f, torsoY + 0.5f * scaleY, pz - 2.1f, 3.4f * scaleX, 6.6f * scaleY, 3.2f, hairHi, emissive = baseEm, bevelHighlight = true)
            drawBox3D(c, vw, vh, px - torsoW * 0.62f, torsoY + 0.5f * scaleY, pz + 2.1f, 3.4f * scaleX, 6.6f * scaleY, 3.2f, hairHi, emissive = baseEm, bevelHighlight = true)
            drawPyramid3D(c, vw, vh, px - torsoW * 0.62f, torsoY - 2.8f * scaleY, pz - 2.1f, 2.6f, -3.4f * scaleY, 2.6f, scarf, emissive = 0.88f)
            drawPyramid3D(c, vw, vh, px - torsoW * 0.62f, torsoY - 2.8f * scaleY, pz + 2.1f, 2.6f, -3.4f * scaleY, 2.6f, scarf, emissive = 0.88f)
        } else if (hero == HeroId.NINJA) {
            drawBox3D(c, vw, vh, px - torsoW * 0.58f, torsoY + 2.2f * scaleY, pz, 2.0f * scaleX, 12.5f * scaleY, 2.0f, hairHi, emissive = baseEm)
            drawBox3D(c, vw, vh, px - torsoW * 0.42f, torsoY + 8.4f * scaleY, pz, 3.2f * scaleX, 1.5f * scaleY, 2.8f, scarf, emissive = 0.25f)
        }
        // Fluttering 3D neck scarf tail
        drawBox3D(c, vw, vh, px - torsoW * 0.62f, torsoY + torsoH * 0.42f + sin(elapsed * 14f) * 0.6f, pz, 3.6f * scaleX, 2.0f * scaleY, 4.4f, scarf, emissive = baseEm + 0.06f)

        // ---- LAYER 3: Sculpted 3D Torso, Belt, Emblem & Scarf Collar ----
        drawBox3D(c, vw, vh, px, torsoY, pz, torsoW, torsoH, torsoD, tunic, emissive = baseEm, bevelHighlight = true)
        drawBox3D(c, vw, vh, px, torsoY - torsoH * 0.36f, pz, torsoW + 0.5f, 1.8f * scaleY, torsoD + 0.5f, trim, emissive = baseEm)
        if (isGolem) {
            drawBox3D(c, vw, vh, px + torsoW * 0.46f, torsoY + 0.5f * scaleY, pz, 1.4f, 3.4f * scaleY, 3.4f, visor, emissive = visorEm)
        } else {
            drawBox3D(c, vw, vh, px + torsoW * 0.48f, torsoY + 0.7f * scaleY, pz, 1.0f, 2.6f * scaleY, 3.0f, scarf, emissive = baseEm + 0.08f)
        }
        drawBox3D(c, vw, vh, px, torsoY + torsoH * 0.52f, pz, torsoW + 1.1f, 2.2f * scaleY, torsoD + 1.1f, scarf, emissive = baseEm + 0.06f)

        // ---- LAYER 4: Sculpted 3D Head, Visor/Eyes & Signature Hero Gear ----
        val headW = (if (isGolem) 9.8f else 8.8f) * scaleX
        val headH = (if (isGolem) 8.6f else 8.2f) * scaleY
        val headD = if (isGolem) 9.8f else 8.6f
        val headY = torsoY + torsoH * 0.5f + 4.7f * scaleY
        val headBaseCol = if (hero == HeroId.KNIGHT || hero == HeroId.ASTRO || hero == HeroId.NINJA || isGolem) hair else skin

        drawBox3D(c, vw, vh, px + 0.2f * scaleX, headY, pz, headW, headH, headD, headBaseCol, emissive = baseEm, bevelHighlight = true)

        // Front-facing Visor / Glowing Eyes (+X wrapping slightly onto +Z for Diorama + Chase clarity!)
        when {
            hero == HeroId.ASTRO || hero == HeroId.KNIGHT || hero == HeroId.VOLT || hero == HeroId.STRIDE -> {
                drawBox3D(c, vw, vh, px + headW * 0.46f, headY + 0.4f * scaleY, pz, 1.8f, (if (hero == HeroId.ASTRO) 4.1f else 2.5f) * scaleY, headD * 0.88f, visor, emissive = visorEm, bevelHighlight = true)
            }
            hero == HeroId.NINJA -> {
                drawBox3D(c, vw, vh, px + headW * 0.46f, headY + 0.4f * scaleY, pz, 1.5f, 2.4f * scaleY, headD * 0.78f, skin, emissive = baseEm)
                drawBox3D(c, vw, vh, px + headW * 0.52f, headY + 0.5f * scaleY, pz - 1.9f, 1.0f, 1.3f * scaleY, 1.8f, visor, emissive = visorEm)
                drawBox3D(c, vw, vh, px + headW * 0.52f, headY + 0.5f * scaleY, pz + 1.9f, 1.0f, 1.3f * scaleY, 1.8f, visor, emissive = visorEm)
            }
            isGolem -> {
                drawBox3D(c, vw, vh, px + headW * 0.50f, headY + 0.4f * scaleY, pz - 2.2f, 1.2f, 1.8f * scaleY, 2.0f, visor, emissive = visorEm)
                drawBox3D(c, vw, vh, px + headW * 0.50f, headY + 0.4f * scaleY, pz + 2.2f, 1.2f, 1.8f * scaleY, 2.0f, visor, emissive = visorEm)
            }
            else -> {
                val eyeCol = if (whiteFlash) 0xFFFFFFFF.toInt() else 0xFF141628.toInt()
                drawBox3D(c, vw, vh, px + headW * 0.50f, headY + 0.4f * scaleY, pz - 1.9f, 1.0f, 2.0f * scaleY, 1.6f, eyeCol, emissive = baseEm)
                drawBox3D(c, vw, vh, px + headW * 0.50f, headY + 0.4f * scaleY, pz + 1.9f, 1.0f, 2.0f * scaleY, 1.6f, eyeCol, emissive = baseEm)
            }
        }

        // Signature Hero Hair / Plume / Antenna / Crest
        val headTopY = headY + headH * 0.5f
        when {
            hero == HeroId.KNIGHT -> {
                drawBox3D(c, vw, vh, px - 0.2f, headTopY + 0.8f * scaleY, pz, headW * 0.94f, 2.0f * scaleY, 2.4f, hairHi, emissive = baseEm)
                drawBox3D(c, vw, vh, px - 2.8f * scaleX, headTopY + 2.1f * scaleY, pz, 5.4f * scaleX, 3.0f * scaleY, 2.2f, scarf, emissive = baseEm + 0.1f)
            }
            hero == HeroId.NINJA -> {
                drawBox3D(c, vw, vh, px, headY + 2.2f * scaleY, pz, headW + 0.7f, 1.6f * scaleY, headD + 0.7f, scarf, emissive = baseEm + 0.25f)
                drawBox3D(c, vw, vh, px - headW * 0.70f, headY + 1.8f * scaleY + sin(elapsed * 16f) * 0.7f, pz - 1.2f, 4.4f * scaleX, 1.3f * scaleY, 1.4f, scarf, emissive = baseEm + 0.3f)
            }
            hero == HeroId.ASTRO -> {
                drawBox3D(c, vw, vh, px - 0.4f, headTopY + 1.6f * scaleY, pz, 1.2f, 3.4f * scaleY, 1.2f, hairHi, emissive = baseEm)
                drawBox3D(c, vw, vh, px - 0.4f, headTopY + 3.6f * scaleY, pz, 2.2f, 2.2f * scaleY, 2.2f, visor, emissive = visorEm)
            }
            hero == HeroId.VOLT -> {
                drawBox3D(c, vw, vh, px, headTopY + 0.8f * scaleY, pz, headW + 0.5f, 2.0f * scaleY, headD + 0.5f, hair, emissive = baseEm)
                drawPyramid3D(c, vw, vh, px + 1.0f * scaleX, headTopY + 1.5f * scaleY, pz, 3.4f, 4.8f * scaleY, 2.6f, visor, emissive = visorEm)
                drawPyramid3D(c, vw, vh, px - 2.0f * scaleX, headTopY + 1.5f * scaleY, pz, 2.8f, 3.8f * scaleY, 2.2f, scarf, emissive = visorEm)
            }
            isGolem -> {
                drawBox3D(c, vw, vh, px + 0.8f, headTopY - 0.3f * scaleY, pz, headW + 0.9f, 2.4f * scaleY, headD + 0.5f, hairHi, emissive = baseEm)
                drawPyramid3D(c, vw, vh, px - 1.0f, headTopY + 0.7f * scaleY, pz, 4.2f, 3.8f * scaleY, 4.2f, visor, emissive = visorEm)
            }
            else -> {
                // Stride / Lily / Custom: sculpted 3D hair cap + ponytail/lily or windswept spikes
                drawBox3D(c, vw, vh, px - 0.4f, headTopY - 0.3f * scaleY, pz, headW + 0.8f, 2.8f * scaleY, headD + 0.8f, hair, emissive = baseEm)
                drawBox3D(c, vw, vh, px - headW * 0.44f, headY + 0.5f * scaleY, pz, 2.4f * scaleX, headH * 0.82f, headD + 0.6f, hair, emissive = baseEm)
                drawBox3D(c, vw, vh, px - 0.8f, headTopY + 1.3f * scaleY, pz, headW * 0.72f, 1.8f * scaleY, headD * 0.74f, hairHi, emissive = baseEm)
                if (isFemale) {
                    val ponyBob = sin(stride) * 0.7f
                    drawBox3D(c, vw, vh, px - headW * 0.68f, headY + 0.2f * scaleY + ponyBob, pz, 4.4f * scaleX, 4.2f * scaleY, 4.2f, hair, emissive = baseEm)
                    drawBox3D(c, vw, vh, px - headW * 0.88f, headY - 2.3f * scaleY + ponyBob, pz, 3.4f * scaleX, 4.0f * scaleY, 3.4f, hairHi, emissive = baseEm)
                    val leafCol = palColor(pal, 'L', 0xFF48C868.toInt(), whiteFlash)
                    val flowerCol = palColor(pal, 'F', 0xFFFFFDF5.toInt(), whiteFlash)
                    drawBox3D(c, vw, vh, px - headW * 0.46f, headY + 2.3f * scaleY, pz, 2.2f, 2.2f * scaleY, 5.2f, leafCol, emissive = baseEm)
                    drawBox3D(c, vw, vh, px - 1.0f, headY + 3.4f * scaleY, pz + headD * 0.52f, 2.8f, 2.8f * scaleY, 1.4f, flowerCol, emissive = baseEm + 0.14f)
                } else {
                    drawPyramid3D(c, vw, vh, px - 2.4f * scaleX, headTopY + 1.8f * scaleY, pz, 4.2f, 3.8f * scaleY, 4.4f, hair, emissive = baseEm)
                    drawPyramid3D(c, vw, vh, px + 1.4f * scaleX, headTopY + 1.8f * scaleY, pz, 3.6f, 3.2f * scaleY, 4.0f, hairHi, emissive = baseEm)
                }
            }
        }

        // ---- LAYER 5: 3D Hats & Plastic Brick Minifigure Head Stud ----
        val tallHat = hat == HatId.CROWN || hat == HatId.WIZARD || hat == HatId.SANTA
        if (isPlastic && !isDucking && !tallHat && !isGhost) {
            drawBox3D(c, vw, vh, px, headTopY + 2.2f * scaleY, pz, 4.6f, 1.8f * scaleY, 4.6f, 0xFFFFD618.toInt(), bevelHighlight = true)
        }
        when (hat) {
            HatId.CROWN -> {
                drawBox3D(c, vw, vh, px, headTopY + 2.0f * scaleY, pz, 9.2f, 2.8f * scaleY, 7.6f, 0xFFFFD628.toInt(), emissive = 0.42f, bevelHighlight = true)
                drawPyramid3D(c, vw, vh, px - 2.8f, headTopY + 3.4f * scaleY, pz, 2.6f, 3.2f * scaleY, 2.6f, 0xFFFFE448.toInt(), emissive = 0.52f)
                drawPyramid3D(c, vw, vh, px, headTopY + 3.4f * scaleY, pz, 3.0f, 4.0f * scaleY, 3.0f, 0xFFFFE448.toInt(), emissive = 0.56f)
                drawPyramid3D(c, vw, vh, px + 2.8f, headTopY + 3.4f * scaleY, pz, 2.6f, 3.2f * scaleY, 2.6f, 0xFFFFE448.toInt(), emissive = 0.52f)
            }
            HatId.WIZARD -> {
                drawBox3D(c, vw, vh, px, headTopY + 1.4f * scaleY, pz, 12.2f, 1.6f * scaleY, 12.2f, 0xFF5238C8.toInt(), emissive = 0.22f)
                drawPyramid3D(c, vw, vh, px - 0.6f, headTopY + 2.2f * scaleY, pz, 8.6f, 10.2f * scaleY, 8.6f, 0xFF6242E0.toInt(), emissive = 0.26f)
            }
            HatId.SANTA -> {
                drawBox3D(c, vw, vh, px, headTopY + 1.8f * scaleY, pz, 10.6f, 2.2f * scaleY, 8.8f, 0xFFF6FAFF.toInt(), emissive = 0.12f)
                drawPyramid3D(c, vw, vh, px - 1.0f, headTopY + 2.8f * scaleY, pz, 8.4f, 8.2f * scaleY, 7.6f, 0xFFE6283C.toInt(), emissive = 0.10f)
                drawBox3D(c, vw, vh, px - 4.0f, headTopY + 9.2f * scaleY, pz, 2.8f, 2.8f * scaleY, 2.8f, 0xFFFFFFFF.toInt(), emissive = 0.24f)
            }
            HatId.VISOR -> {
                drawBox3D(c, vw, vh, px + headW * 0.52f, headY + 0.5f * scaleY, pz, 2.4f, 2.6f * scaleY, headD + 0.8f, 0xFF00F5FF.toInt(), emissive = 0.92f)
            }
            HatId.HALO -> {
                val hover = sin(elapsed * 6f) * 1.1f
                for (a in 0 until 6) {
                    val ang = elapsed * 2.5f + (a / 6f) * (PI.toFloat() * 2f)
                    drawBox3D(c, vw, vh, px + cos(ang) * 5.6f, headTopY + 5.6f * scaleY + hover, pz + sin(ang) * 5.6f, 2.2f, 1.4f, 2.2f, 0xFFFFF072.toInt(), emissive = 0.96f)
                }
            }
            HatId.NONE -> Unit
        }

        // ---- LAYER 6: Near Leg & Near Arm (z > 0, painted cleanly in front of torso!) ----
        drawLegSide(2.3f, -swing)
        drawArmSide(armZ, swing)
    }

    /**
     * Genuine articulated 3D Hopper enemy (stepped frog-mech dome, bulging eyes facing -X, bouncing feet).
     */
    private fun drawHopper3DModel(
        c: Canvas,
        vw: Float,
        vh: Float,
        cx: Float,
        baseY: Float,
        crouch: Boolean,
        stomped: Boolean,
        whiteFlash: Boolean,
        isNeon: Boolean,
        isChristmas: Boolean,
        isPlastic: Boolean,
    ) {
        val bodyCol = if (whiteFlash) 0xFFFFFFFF.toInt() else when {
            isNeon -> 0xFF00E8FF.toInt()
            isChristmas -> 0xFFE43448.toInt()
            isPlastic -> 0xFF24C448.toInt()
            else -> 0xFF48C858.toInt()
        }
        val bellyCol = if (whiteFlash) 0xFFFFFFFF.toInt() else when {
            isNeon -> 0xFF161438.toInt()
            isChristmas -> 0xFFFFF8EE.toInt()
            else -> 0xFF98F288.toInt()
        }
        val eyeAccent = if (whiteFlash) 0xFFFFFFFF.toInt() else if (isNeon) 0xFFFF2E97.toInt() else 0xFFFFE848.toInt()
        val em = if (whiteFlash) 0.92f else if (isNeon) 0.36f else 0f
        val sx = if (crouch) 1.16f else 1.0f
        val sy = if (stomped) 0.55f else if (crouch) 0.78f else 1.0f

        // Far foot (-Z)
        drawBox3D(c, vw, vh, cx - 1.8f, baseY + 1.4f * sy, -4.5f, 5.2f * sx, 2.8f * sy, 3.4f, bellyCol, emissive = em)
        // Stepped 3D dome body + belly stripe
        drawBox3D(c, vw, vh, cx, baseY + 6.0f * sy, 0f, 14.4f * sx, 7.8f * sy, 12.0f, bodyCol, emissive = em, bevelHighlight = true)
        drawBox3D(c, vw, vh, cx - 1.6f, baseY + 4.0f * sy, 0f, 12.2f * sx, 2.8f * sy, 12.4f, bellyCol, emissive = em)
        drawBox3D(c, vw, vh, cx + 0.4f, baseY + 10.6f * sy, 0f, 11.0f * sx, 4.2f * sy, 9.6f, bodyCol, emissive = em, bevelHighlight = true)
        // Bulging 3D eyes facing -X toward the runner (far eye then near eye)
        drawBox3D(c, vw, vh, cx - 6.6f * sx, baseY + 8.8f * sy, -3.1f, 2.6f, 3.2f * sy, 3.0f, 0xFFFFFFFF.toInt(), emissive = if (whiteFlash) 0.95f else 0.22f)
        drawBox3D(c, vw, vh, cx - 7.6f * sx, baseY + 8.8f * sy, -3.1f, 1.2f, 1.8f * sy, 1.6f, if (isNeon) eyeAccent else 0xFF141628.toInt(), emissive = if (isNeon) 0.92f else 0f)
        drawBox3D(c, vw, vh, cx - 6.6f * sx, baseY + 8.8f * sy, 3.1f, 2.6f, 3.2f * sy, 3.0f, 0xFFFFFFFF.toInt(), emissive = if (whiteFlash) 0.95f else 0.22f)
        drawBox3D(c, vw, vh, cx - 7.6f * sx, baseY + 8.8f * sy, 3.1f, 1.2f, 1.8f * sy, 1.6f, if (isNeon) eyeAccent else 0xFF141628.toInt(), emissive = if (isNeon) 0.92f else 0f)
        // Top crest (Santa hat, LEGO stud, or glowing fin)
        if (!stomped) {
            when {
                isChristmas -> {
                    drawPyramid3D(c, vw, vh, cx + 0.5f, baseY + 12.6f * sy, 0f, 7.6f, 6.4f * sy, 7.6f, 0xFFE82838.toInt())
                    drawBox3D(c, vw, vh, cx + 2.2f, baseY + 18.6f * sy, 0f, 2.6f, 2.6f, 2.6f, 0xFFFFFFFF.toInt(), emissive = 0.25f)
                }
                isPlastic -> {
                    drawBox3D(c, vw, vh, cx, baseY + 13.4f * sy, 0f, 4.6f, 1.8f, 4.6f, bodyCol, bevelHighlight = true)
                }
                else -> {
                    drawPyramid3D(c, vw, vh, cx + 1.0f, baseY + 12.4f * sy, 0f, 3.6f, 4.0f * sy, 3.6f, eyeAccent, emissive = if (isNeon) 0.88f else 0.25f)
                }
            }
        }
        // Near foot (+Z)
        drawBox3D(c, vw, vh, cx - 1.8f, baseY + 1.4f * sy, 4.5f, 5.2f * sx, 2.8f * sy, 3.4f, bellyCol, emissive = em)
    }

    /**
     * Genuine articulated 3D Swooper bat-drone with REAL flapping 3D wings along +/-Z!
     */
    private fun drawSwooper3DModel(
        c: Canvas,
        vw: Float,
        vh: Float,
        cx: Float,
        baseY: Float,
        elapsed: Float,
        phase: Float,
        stomped: Boolean,
        isNeon: Boolean,
        isChristmas: Boolean,
        isPlastic: Boolean,
    ) {
        val bodyCol = when {
            isNeon -> 0xFFB838FF.toInt()
            isChristmas -> 0xFFD82838.toInt()
            isPlastic -> 0xFF1E6CE0.toInt()
            else -> 0xFF6C34A8.toInt()
        }
        val wingCol = when {
            isNeon -> 0xFFFF2E97.toInt()
            isChristmas -> 0xFF34B858.toInt()
            isPlastic -> 0xFFF8C818.toInt()
            else -> 0xFF9C54E8.toInt()
        }
        val eyeCol = if (isNeon) 0xFF00F5FF.toInt() else 0xFFFFE848.toInt()
        val em = if (isNeon) 0.38f else 0f
        val cy = baseY + 6.4f
        val flapY = if (stomped) -3.5f else sin(elapsed * 15f + phase) * 3.8f

        // Far flapping 3D wing (-Z)
        drawBox3D(c, vw, vh, cx + 2.2f, cy + 1.0f + flapY * 1.55f, -13.2f, 5.4f, 1.4f, 5.2f, bodyCol, emissive = em)
        drawBox3D(c, vw, vh, cx + 1.0f, cy + 0.8f + flapY, -7.6f, 7.6f, 1.8f, 9.2f, wingCol, emissive = em + 0.14f, bevelHighlight = true)

        // Aerodynamic bat-drone fuselage + ears + fierce eyes
        drawBox3D(c, vw, vh, cx, cy, 0f, 12.0f, 6.2f, 7.4f, bodyCol, emissive = em, bevelHighlight = true)
        drawPyramid3D(c, vw, vh, cx - 2.4f, cy + 3.0f, -2.3f, 2.8f, 3.4f, 2.8f, wingCol, emissive = em)
        drawPyramid3D(c, vw, vh, cx - 2.4f, cy + 3.0f, 2.3f, 2.8f, 3.4f, 2.8f, wingCol, emissive = em)
        drawBox3D(c, vw, vh, cx - 5.9f, cy + 0.8f, -1.9f, 1.4f, 2.0f, 2.0f, eyeCol, emissive = 0.94f)
        drawBox3D(c, vw, vh, cx - 5.9f, cy + 0.8f, 1.9f, 1.4f, 2.0f, 2.0f, eyeCol, emissive = 0.94f)

        // Near flapping 3D wing (+Z)
        drawBox3D(c, vw, vh, cx + 1.0f, cy + 0.8f + flapY, 7.6f, 7.6f, 1.8f, 9.2f, wingCol, emissive = em + 0.14f, bevelHighlight = true)
        drawBox3D(c, vw, vh, cx + 2.2f, cy + 1.0f + flapY * 1.55f, 13.2f, 5.4f, 1.4f, 5.2f, bodyCol, emissive = em)
    }

    /**
     * Towering bespoke articulated 3D Voxel Boss models for ALL 8 Bosses!
     */
    private fun drawBoss3DModel(
        c: Canvas,
        vw: Float,
        vh: Float,
        kind: BossKind,
        bx: Float,
        by: Float,
        height: Float,
        elapsed: Float,
        whiteFlash: Boolean,
        enraged: Boolean,
        omegaPhase: Int,
    ) {
        val flashEm = if (whiteFlash) 0.94f else if (enraged) 0.24f else 0.08f
        val bob = sin(elapsed * 3.2f) * 1.8f
        fun col(hex: Int): Int = if (whiteFlash) 0xFFFFFFFF.toInt() else hex

        when (kind) {
            BossKind.IRON_BEETLE -> {
                val armor = col(0xFF4A5A78.toInt())
                val armorHi = col(0xFF8CA2C8.toInt())
                val horn = col(0xFFF2C248.toInt())
                val eye = col(0xFFFF3248.toInt())
                // Far 3 scuttling legs (-Z)
                for (l in -1..1) {
                    val step = max(0f, sin(elapsed * 12f + l * 2.1f) * 2.4f)
                    drawBox3D(c, vw, vh, bx + l * 10f, by + 4f + step, -13.2f, 4.2f, 8.2f, 3.6f, armorHi, emissive = flashEm)
                }
                // Armored scarab dome + head + visor + golden horn
                drawBox3D(c, vw, vh, bx, by + 13f, 0f, 33f, 16f, 23f, armor, emissive = flashEm, bevelHighlight = true)
                drawBox3D(c, vw, vh, bx + 2f, by + 22f, 0f, 25f, 7f, 19f, armorHi, emissive = flashEm, bevelHighlight = true)
                drawBox3D(c, vw, vh, bx - 16f, by + 11f, 0f, 8f, 11f, 17f, shadeColor(armor, 0.85f), emissive = flashEm)
                drawBox3D(c, vw, vh, bx - 20.4f, by + 12f, 0f, 2.2f, 4.2f, 13.5f, eye, emissive = 0.95f)
                drawPyramid3D(c, vw, vh, bx - 23.5f, by + 13.5f, 0f, 6.2f, 12.5f, 6.2f, horn, emissive = 0.28f)
                // Near 3 scuttling legs (+Z)
                for (l in -1..1) {
                    val step = max(0f, -sin(elapsed * 12f + l * 2.1f) * 2.4f)
                    drawBox3D(c, vw, vh, bx + l * 10f, by + 4f + step, 13.2f, 4.2f, 8.2f, 3.6f, armorHi, emissive = flashEm)
                }
            }
            BossKind.SAND_GOLEM -> {
                val stone = col(0xFFD6A258.toInt())
                val stoneDk = col(0xFF9E6A32.toInt())
                val rune = col(0xFF38F4E8.toInt())
                val swing = sin(elapsed * 4.5f) * 4.5f
                drawBox3D(c, vw, vh, bx - 8f, by + 13f + swing, -15.5f, 11.5f, 11.5f, 9.5f, stoneDk, emissive = flashEm, bevelHighlight = true)
                drawBox3D(c, vw, vh, bx, by + 15f, 0f, 25f, 22f, 21f, stone, emissive = flashEm, bevelHighlight = true)
                drawBox3D(c, vw, vh, bx, by + 29f, 0f, 17.5f, 11f, 17.5f, stoneDk, emissive = flashEm, bevelHighlight = true)
                drawBox3D(c, vw, vh, bx - 13.2f, by + 16f, 0f, 2.2f, 8.5f, 8.5f, rune, emissive = 0.95f)
                drawBox3D(c, vw, vh, bx - 9.2f, by + 30f, -4.0f, 1.8f, 3.2f, 3.2f, rune, emissive = 0.96f)
                drawBox3D(c, vw, vh, bx - 9.2f, by + 30f, 4.0f, 1.8f, 3.2f, 3.2f, rune, emissive = 0.96f)
                drawBox3D(c, vw, vh, bx - 8f, by + 13f - swing, 15.5f, 11.5f, 11.5f, 9.5f, stoneDk, emissive = flashEm, bevelHighlight = true)
            }
            BossKind.NEON_DRONE -> {
                val hull = col(0xFF1C1442.toInt())
                val cyan = col(0xFF00F5FF.toInt())
                val pink = col(0xFFFF2E97.toInt())
                // Far thruster pod (-Z)
                drawBox3D(c, vw, vh, bx + 2f, by + 19f + bob * 1.4f, -17.5f, 11f, 8f, 6f, hull, emissive = flashEm)
                drawPyramid3D(c, vw, vh, bx + 2f, by + 14.5f + bob * 1.4f, -17.5f, 5f, -6.5f, 5f, cyan, emissive = 0.94f)
                // Main hovering core + equatorial neon ring + magenta eye
                drawBox3D(c, vw, vh, bx, by + 18f + bob, 0f, 26f, 16f, 24f, hull, emissive = flashEm, bevelHighlight = true)
                drawBox3D(c, vw, vh, bx, by + 18f + bob, 0f, 29f, 3.2f, 27f, cyan, emissive = 0.92f)
                drawBox3D(c, vw, vh, bx - 13.8f, by + 18f + bob, 0f, 3.0f, 8.2f, 11f, pink, emissive = 0.96f)
                // Near thruster pod (+Z)
                drawBox3D(c, vw, vh, bx + 2f, by + 19f + bob * 1.4f, 17.5f, 11f, 8f, 6f, hull, emissive = flashEm)
                drawPyramid3D(c, vw, vh, bx + 2f, by + 14.5f + bob * 1.4f, 17.5f, 5f, -6.5f, 5f, cyan, emissive = 0.94f)
            }
            BossKind.CRYSTAL_WYRM -> {
                val body = col(0xFF48D8FF.toInt())
                val spine = col(0xFFD478FF.toInt())
                val eye = col(0xFFFFE848.toInt())
                // Tail segments back-to-front then horned head
                for (s in 4 downTo 1) {
                    val sy = by + 15f + sin(elapsed * 4.2f - s * 0.9f) * 5.0f
                    val sz = 12f - s * 1.5f
                    val sx = bx - 8f + s * 10.5f
                    drawBox3D(c, vw, vh, sx, sy, cos(elapsed * 3.2f - s) * 2.2f, 9.8f, sz, sz, body, emissive = max(0.28f, flashEm), bevelHighlight = true)
                    drawPyramid3D(c, vw, vh, sx, sy + sz * 0.5f, 0f, 4.4f, 6.2f, 4.4f, spine, emissive = 0.65f)
                }
                val hy = by + 16f + sin(elapsed * 4.2f) * 3.5f
                drawPyramid3D(c, vw, vh, bx - 6f, hy + 6.5f, -4.5f, 4.2f, 8.2f, 4.2f, spine, emissive = 0.68f)
                drawBox3D(c, vw, vh, bx - 10f, hy, 0f, 15.5f, 12.5f, 13.5f, body, emissive = max(0.32f, flashEm), bevelHighlight = true)
                drawBox3D(c, vw, vh, bx - 18.2f, hy + 1.5f, -3.8f, 2.0f, 3.2f, 3.0f, eye, emissive = 0.96f)
                drawBox3D(c, vw, vh, bx - 18.2f, hy + 1.5f, 3.8f, 2.0f, 3.2f, 3.0f, eye, emissive = 0.96f)
                drawPyramid3D(c, vw, vh, bx - 6f, hy + 6.5f, 4.5f, 4.2f, 8.2f, 4.2f, spine, emissive = 0.68f)
            }
            BossKind.FROST_KRAMPUS -> {
                val fur = col(0xFF34385C.toInt())
                val coat = col(0xFFB82438.toInt())
                val frost = col(0xFF88EEFF.toInt())
                val horn = col(0xFFE8E4D8.toInt())
                drawBox3D(c, vw, vh, bx, by + 24f + bob, -12.8f, 9.5f, 8f, 6.8f, frost, emissive = 0.42f, bevelHighlight = true)
                drawPyramid3D(c, vw, vh, bx - 2f, by + 36f + bob, -7.2f, 5.0f, 10.5f, 5.0f, horn, emissive = 0.12f)
                drawBox3D(c, vw, vh, bx, by + 16f + bob, 0f, 23f, 22f, 19.5f, coat, emissive = flashEm, bevelHighlight = true)
                drawBox3D(c, vw, vh, bx, by + 30f + bob, 0f, 16.5f, 12.5f, 15.5f, fur, emissive = flashEm, bevelHighlight = true)
                drawBox3D(c, vw, vh, bx - 8.8f, by + 31f + bob, -3.6f, 2.0f, 3.0f, 3.0f, frost, emissive = 0.96f)
                drawBox3D(c, vw, vh, bx - 8.8f, by + 31f + bob, 3.6f, 2.0f, 3.0f, 3.0f, frost, emissive = 0.96f)
                drawPyramid3D(c, vw, vh, bx - 2f, by + 36f + bob, 7.2f, 5.0f, 10.5f, 5.0f, horn, emissive = 0.12f)
                drawBox3D(c, vw, vh, bx, by + 24f + bob, 12.8f, 9.5f, 8f, 6.8f, frost, emissive = 0.42f, bevelHighlight = true)
            }
            BossKind.ABYSS_KRAKEN -> {
                val mantle = col(0xFF1C7898.toInt())
                val glow = col(0xFF48F8D8.toInt())
                val eye = col(0xFFFFE048.toInt())
                // Back 2 waving tentacles
                for (t in 0..1) {
                    val tz = (t - 1.5f) * 7.5f
                    for (seg in 0 until 3) {
                        val wave = sin(elapsed * 5.2f + t * 1.4f + seg * 0.9f) * 3.8f
                        drawBox3D(c, vw, vh, bx - 5f + wave, by + 12f - seg * 5.0f + bob, tz, 5.2f - seg * 0.8f, 5.8f, 4.8f - seg * 0.7f, if (seg == 2) glow else mantle, emissive = if (seg == 2) 0.68f else flashEm)
                    }
                }
                drawBox3D(c, vw, vh, bx, by + 24f + bob, 0f, 23f, 17.5f, 21f, mantle, emissive = flashEm, bevelHighlight = true)
                drawPyramid3D(c, vw, vh, bx + 2.5f, by + 32.5f + bob, 0f, 19.5f, 12f, 17.5f, shadeColor(mantle, 1.12f), emissive = flashEm)
                drawBox3D(c, vw, vh, bx - 12.2f, by + 22f + bob, -5.2f, 2.2f, 4.2f, 4.2f, eye, emissive = 0.96f)
                drawBox3D(c, vw, vh, bx - 12.2f, by + 22f + bob, 5.2f, 2.2f, 4.2f, 4.2f, eye, emissive = 0.96f)
                // Front 2 waving tentacles
                for (t in 2..3) {
                    val tz = (t - 1.5f) * 7.5f
                    for (seg in 0 until 3) {
                        val wave = sin(elapsed * 5.2f + t * 1.4f + seg * 0.9f) * 3.8f
                        drawBox3D(c, vw, vh, bx - 5f + wave, by + 12f - seg * 5.0f + bob, tz, 5.2f - seg * 0.8f, 5.8f, 4.8f - seg * 0.7f, if (seg == 2) glow else mantle, emissive = if (seg == 2) 0.68f else flashEm)
                    }
                }
            }
            BossKind.CHRONO_AUTOMATON -> {
                val brass = col(0xFFC88C34.toInt())
                val gold = col(0xFFFFE062.toInt())
                val core = col(0xFF48F4FF.toInt())
                val pist = sin(elapsed * 6f) * 4.0f
                val gearPulse = 20f + sin(elapsed * 5f) * 2.5f
                drawBox3D(c, vw, vh, bx - 10f + pist, by + 15f, -14.8f, 13.5f, 6.2f, 6.2f, gold, emissive = flashEm, bevelHighlight = true)
                drawBox3D(c, vw, vh, bx + 13.5f, by + 21f, 0f, 3.6f, gearPulse, gearPulse, gold, emissive = 0.35f)
                drawBox3D(c, vw, vh, bx, by + 17f, 0f, 23f, 23.5f, 21f, brass, emissive = flashEm, bevelHighlight = true)
                drawBox3D(c, vw, vh, bx, by + 31.5f, 0f, 15.5f, 10f, 15.5f, shadeColor(brass, 1.08f), emissive = flashEm, bevelHighlight = true)
                drawBox3D(c, vw, vh, bx - 12.2f, by + 18f, 0f, 2.4f, 8.2f, 8.2f, core, emissive = 0.96f)
                drawBox3D(c, vw, vh, bx - 8.2f, by + 31.5f, 0f, 2.0f, 3.2f, 10.5f, core, emissive = 0.95f)
                drawBox3D(c, vw, vh, bx - 10f - pist, by + 15f, 14.8f, 13.5f, 6.2f, 6.2f, gold, emissive = flashEm, bevelHighlight = true)
            }
            BossKind.OMEGA_ECLIPSE -> {
                val voidCol = col(0xFF1C103A.toInt())
                val magenta = col(0xFFFF32B8.toInt())
                val solar = col(0xFFFFE454.toInt())
                val sc = 1.0f + max(0, omegaPhase - 1) * 0.08f
                val cy = by + height * 0.52f + bob
                val wingLift = sin(elapsed * 5.5f) * 3.8f
                // Far cosmic wings (-Z)
                drawBox3D(c, vw, vh, bx + 6f, cy + 6f + wingLift, -17f * sc, 13.5f * sc, 5.0f, 13.5f * sc, magenta, emissive = 0.92f)
                drawBox3D(c, vw, vh, bx + 10f, cy - 3f - wingLift, -15f * sc, 10.5f * sc, 4.0f, 10.5f * sc, solar, emissive = 0.88f)
                // Void body + radiant eclipse core + crowned head
                drawBox3D(c, vw, vh, bx, cy, 0f, 23f * sc, 25f * sc, 21f * sc, voidCol, emissive = flashEm, bevelHighlight = true)
                drawBox3D(c, vw, vh, bx - 12.2f * sc, cy + 2f, 0f, 3.2f, 10.5f * sc, 10.5f * sc, solar, emissive = 0.98f)
                drawBox3D(c, vw, vh, bx, cy + 16.5f * sc, 0f, 14.5f * sc, 10.5f * sc, 14.5f * sc, shadeColor(voidCol, 1.2f), emissive = flashEm)
                drawBox3D(c, vw, vh, bx - 7.8f * sc, cy + 16.5f * sc, 0f, 2.2f, 3.6f, 10.5f * sc, magenta, emissive = 0.98f)
                drawPyramid3D(c, vw, vh, bx, cy + 22f * sc, -4.4f, 4.0f, 8.0f, 4.0f, solar, emissive = 0.92f)
                drawPyramid3D(c, vw, vh, bx, cy + 22f * sc, 0f, 4.8f, 10.0f, 4.8f, solar, emissive = 0.96f)
                drawPyramid3D(c, vw, vh, bx, cy + 22f * sc, 4.4f, 4.0f, 8.0f, 4.0f, solar, emissive = 0.92f)
                // Near cosmic wings (+Z)
                drawBox3D(c, vw, vh, bx + 6f, cy + 6f + wingLift, 17f * sc, 13.5f * sc, 5.0f, 13.5f * sc, magenta, emissive = 0.92f)
                drawBox3D(c, vw, vh, bx + 10f, cy - 3f - wingLift, 15f * sc, 10.5f * sc, 4.0f, 10.5f * sc, solar, emissive = 0.88f)
            }
        }
    }

    /**
     * Adorable articulated 3D Voxel Pet Companions (all 6 Pets: Fox, Owl, Dragon, Reindeer, Cyber Cat, Phoenix).
     */
    private fun drawPet3DModel(
        c: Canvas,
        vw: Float,
        vh: Float,
        pet: PetId,
        px: Float,
        py: Float,
        pz: Float,
        elapsed: Float,
    ) {
        val flap = sin(elapsed * 14f) * 2.4f
        when (pet) {
            PetId.FOX -> {
                val fur = 0xFFF47824.toInt()
                val cream = 0xFFFFF4E4.toInt()
                val wag = sin(elapsed * 10f) * 1.4f
                drawBox3D(c, vw, vh, px - 6.6f, py + 6.0f, pz + wag * 0.4f, 6.0f, 3.4f, 3.4f, fur)
                drawBox3D(c, vw, vh, px - 9.2f, py + 7.0f, pz + wag * 0.6f, 3.0f, 3.0f, 3.0f, cream, emissive = 0.12f)
                drawBox3D(c, vw, vh, px, py + 4.5f, pz, 9.8f, 5.4f, 6.0f, fur, bevelHighlight = true)
                drawBox3D(c, vw, vh, px + 5.0f, py + 7.2f, pz, 6.0f, 5.4f, 5.6f, fur, bevelHighlight = true)
                drawBox3D(c, vw, vh, px + 8.2f, py + 6.2f, pz, 2.8f, 2.4f, 3.2f, cream)
                drawPyramid3D(c, vw, vh, px + 4.4f, py + 9.8f, pz - 1.8f, 2.4f, 3.2f, 2.4f, fur)
                drawPyramid3D(c, vw, vh, px + 4.4f, py + 9.8f, pz + 1.8f, 2.4f, 3.2f, 2.4f, fur)
            }
            PetId.OWL -> {
                val brown = 0xFF8C5C38.toInt()
                val belly = 0xFFF2DFC4.toInt()
                val eye = 0xFFFFE448.toInt()
                drawBox3D(c, vw, vh, px - 0.5f, py + 6.5f + flap, pz - 5.4f, 5.2f, 1.6f, 5.0f, brown)
                drawBox3D(c, vw, vh, px, py + 6.0f, pz, 8.0f, 9.0f, 7.4f, brown, bevelHighlight = true)
                drawBox3D(c, vw, vh, px + 3.7f, py + 5.2f, pz, 1.4f, 5.4f, 5.0f, belly)
                drawBox3D(c, vw, vh, px + 4.1f, py + 8.1f, pz - 1.8f, 1.4f, 2.4f, 2.4f, eye, emissive = 0.74f)
                drawBox3D(c, vw, vh, px + 4.1f, py + 8.1f, pz + 1.8f, 1.4f, 2.4f, 2.4f, eye, emissive = 0.74f)
                drawBox3D(c, vw, vh, px - 0.5f, py + 6.5f + flap, pz + 5.4f, 5.2f, 1.6f, 5.0f, brown)
            }
            PetId.DRAGON -> {
                val scale = 0xFF28B868.toInt()
                val gold = 0xFFFFE058.toInt()
                val flame = 0xFFFF5418.toInt()
                drawBox3D(c, vw, vh, px, py + 7.4f + flap, pz - 5.8f, 6.0f, 1.5f, 6.4f, flame, emissive = 0.48f)
                drawBox3D(c, vw, vh, px - 7.2f, py + 5.4f, pz, 4.4f, 2.4f, 2.4f, flame, emissive = 0.90f)
                drawBox3D(c, vw, vh, px, py + 5.4f, pz, 10.2f, 5.6f, 6.0f, scale, emissive = 0.14f, bevelHighlight = true)
                drawBox3D(c, vw, vh, px + 5.6f, py + 7.4f, pz, 5.6f, 5.0f, 5.0f, scale, emissive = 0.16f)
                drawPyramid3D(c, vw, vh, px + 4.6f, py + 9.8f, pz - 1.6f, 2.0f, 3.2f, 2.0f, gold, emissive = 0.35f)
                drawPyramid3D(c, vw, vh, px + 4.6f, py + 9.8f, pz + 1.6f, 2.0f, 3.2f, 2.0f, gold, emissive = 0.35f)
                drawBox3D(c, vw, vh, px, py + 7.4f + flap, pz + 5.8f, 6.0f, 1.5f, 6.4f, flame, emissive = 0.48f)
            }
            PetId.REINDEER -> {
                val brown = 0xFF9C5E34.toInt()
                val antler = 0xFFE6D0A4.toInt()
                val nose = 0xFFFF2438.toInt()
                drawBox3D(c, vw, vh, px + 4.2f, py + 12.6f, pz - 2.1f, 1.6f, 4.6f, 1.6f, antler)
                drawBox3D(c, vw, vh, px, py + 5.2f, pz, 10.2f, 5.8f, 6.0f, brown, bevelHighlight = true)
                drawBox3D(c, vw, vh, px + 5.2f, py + 8.4f, pz, 5.6f, 5.4f, 5.2f, brown, bevelHighlight = true)
                drawBox3D(c, vw, vh, px + 8.6f, py + 7.8f, pz, 2.4f, 2.4f, 2.4f, nose, emissive = 0.96f)
                drawBox3D(c, vw, vh, px + 4.2f, py + 12.6f, pz + 2.1f, 1.6f, 4.6f, 1.6f, antler)
            }
            PetId.CYBER_CAT -> {
                val body = 0xFF1E2648.toInt()
                val cyan = 0xFF00F5FF.toInt()
                val pink = 0xFFFF38B8.toInt()
                drawBox3D(c, vw, vh, px - 6.6f, py + 6.4f, pz, 5.2f, 1.6f, 1.6f, cyan, emissive = 0.90f)
                drawBox3D(c, vw, vh, px, py + 4.5f, pz, 9.6f, 5.0f, 5.8f, body, emissive = 0.12f, bevelHighlight = true)
                drawBox3D(c, vw, vh, px + 4.8f, py + 7.2f, pz, 5.8f, 5.2f, 5.6f, body, emissive = 0.12f)
                drawBox3D(c, vw, vh, px + 7.9f, py + 7.4f, pz, 1.4f, 2.2f, 4.4f, cyan, emissive = 0.96f)
                drawPyramid3D(c, vw, vh, px + 4.4f, py + 9.8f, pz - 1.8f, 2.2f, 3.0f, 2.2f, pink, emissive = 0.85f)
                drawPyramid3D(c, vw, vh, px + 4.4f, py + 9.8f, pz + 1.8f, 2.2f, 3.0f, 2.2f, pink, emissive = 0.85f)
            }
            PetId.PHOENIX -> {
                val crimson = 0xFFFF3828.toInt()
                val gold = 0xFFFFE448.toInt()
                drawBox3D(c, vw, vh, px, py + 7.2f + flap, pz - 6.6f, 7.4f, 1.6f, 8.0f, gold, emissive = 0.92f)
                drawBox3D(c, vw, vh, px - 7.8f, py + 5.8f, pz, 7.0f, 2.2f, 3.4f, gold, emissive = 0.88f)
                drawBox3D(c, vw, vh, px, py + 6.0f, pz, 10.2f, 5.4f, 5.8f, crimson, emissive = 0.65f, bevelHighlight = true)
                drawBox3D(c, vw, vh, px + 5.3f, py + 7.8f, pz, 5.0f, 4.6f, 4.6f, gold, emissive = 0.82f)
                drawBox3D(c, vw, vh, px, py + 7.2f + flap, pz + 6.6f, 7.4f, 1.6f, 8.0f, gold, emissive = 0.92f)
            }
            PetId.NONE -> Unit
        }
    }

    /**
     * Sculpted rotating 3D voxel Power-Up icons (Shield, Heart, Horseshoe Magnet, Gift, Double Score, Slow-Mo, Turbo Dash).
     */
    private fun drawPickup3DModel(
        c: Canvas,
        vw: Float,
        vh: Float,
        type: CollectibleType,
        cx: Float,
        cy: Float,
        spin: Float,
    ) {
        val wFactor = max(0.38f, abs(cos(spin)))
        when (type) {
            CollectibleType.SHIELD -> {
                drawBox3D(c, vw, vh, cx, cy, 0f, 10.2f * wFactor, 10.4f, 3.8f, 0xFF38E4FF.toInt(), emissive = 0.58f, bevelHighlight = true)
                drawBox3D(c, vw, vh, cx, cy, 0.5f, 5.2f * wFactor, 5.4f, 4.4f, 0xFFD8FCFF.toInt(), emissive = 0.92f)
            }
            CollectibleType.HEART -> {
                val red = 0xFFFF2E58.toInt()
                val off = 2.6f * wFactor
                drawBox3D(c, vw, vh, cx - off, cy + 2.2f, 0f, 4.8f * wFactor + 1.2f, 4.8f, 4.6f, red, emissive = 0.45f, bevelHighlight = true)
                drawBox3D(c, vw, vh, cx + off, cy + 2.2f, 0f, 4.8f * wFactor + 1.2f, 4.8f, 4.6f, red, emissive = 0.45f, bevelHighlight = true)
                drawBox3D(c, vw, vh, cx, cy - 1.0f, 0f, 6.2f * wFactor + 1.6f, 4.4f, 4.4f, red, emissive = 0.45f)
                drawPyramid3D(c, vw, vh, cx, cy - 3.0f, 0f, 5.4f * wFactor + 1.2f, -4.4f, 4.4f, 0xFFFF88A8.toInt(), emissive = 0.56f)
            }
            CollectibleType.MAGNET -> {
                val red = 0xFFF2384C.toInt()
                val silver = 0xFFE2F0FF.toInt()
                val off = 3.4f * wFactor
                drawBox3D(c, vw, vh, cx, cy + 3.6f, 0f, 9.4f * wFactor + 1.4f, 3.0f, 3.6f, red, emissive = 0.45f, bevelHighlight = true)
                drawBox3D(c, vw, vh, cx - off, cy - 0.5f, 0f, 2.8f, 5.8f, 3.6f, red, emissive = 0.45f)
                drawBox3D(c, vw, vh, cx + off, cy - 0.5f, 0f, 2.8f, 5.8f, 3.6f, red, emissive = 0.45f)
                drawBox3D(c, vw, vh, cx - off, cy - 4.2f, 0f, 3.0f, 2.4f, 3.8f, silver, emissive = 0.72f)
                drawBox3D(c, vw, vh, cx + off, cy - 4.2f, 0f, 3.0f, 2.4f, 3.8f, silver, emissive = 0.72f)
            }
            CollectibleType.GIFT -> {
                val w = 9.8f * (0.72f + 0.28f * wFactor)
                drawBox3D(c, vw, vh, cx, cy, 0f, w, 9.4f, 9.6f, 0xFFEA3452.toInt(), emissive = 0.26f, bevelHighlight = true)
                drawBox3D(c, vw, vh, cx, cy, 0f, w + 0.6f, 2.2f, 10.2f, 0xFFFFD838.toInt(), emissive = 0.55f)
                drawBox3D(c, vw, vh, cx, cy, 0f, 2.4f, 9.9f, 10.2f, 0xFFFFD838.toInt(), emissive = 0.55f)
                drawBox3D(c, vw, vh, cx, cy + 5.6f, 0f, 5.0f, 2.2f, 3.0f, 0xFFFFEC6C.toInt(), emissive = 0.72f)
            }
            CollectibleType.DOUBLE_SCORE -> {
                drawBox3D(c, vw, vh, cx, cy, 0f, 8.2f * wFactor + 1.5f, 8.2f, 4.2f, 0xFFFFDC34.toInt(), emissive = 0.76f, bevelHighlight = true)
                drawBox3D(c, vw, vh, cx, cy, 0.5f, 4.8f * wFactor + 1.2f, 4.8f, 4.8f, 0xFFFFF496.toInt(), emissive = 0.90f)
            }
            CollectibleType.SLOW_MO -> {
                drawBox3D(c, vw, vh, cx, cy + 4.8f, 0f, 8.0f, 1.8f, 7.6f, 0xFFFFD648.toInt(), emissive = 0.45f, bevelHighlight = true)
                drawBox3D(c, vw, vh, cx, cy - 4.8f, 0f, 8.0f, 1.8f, 7.6f, 0xFFFFD648.toInt(), emissive = 0.45f, bevelHighlight = true)
                drawPyramid3D(c, vw, vh, cx, cy + 4.0f, 0f, 6.2f, -4.4f, 6.0f, 0xFF74F2FF.toInt(), emissive = 0.78f)
                drawPyramid3D(c, vw, vh, cx, cy - 4.0f, 0f, 6.2f, 4.4f, 6.0f, 0xFF74F2FF.toInt(), emissive = 0.78f)
            }
            CollectibleType.TURBO_DASH -> {
                drawBox3D(c, vw, vh, cx + 1.4f, cy + 2.8f, 0f, 4.4f, 6.0f, 3.6f, 0xFFFFE038.toInt(), emissive = 0.88f, bevelHighlight = true)
                drawBox3D(c, vw, vh, cx - 1.4f, cy - 2.8f, 0f, 4.4f, 6.0f, 3.6f, 0xFFFFB828.toInt(), emissive = 0.92f)
            }
            CollectibleType.BOOST_RING -> {
                val segs = 8
                val radY = 12.0f
                val radZ = 9.0f
                for (s in 0 until segs) {
                    val ang = (s.toFloat() / segs) * (PI.toFloat() * 2f) + spin * 0.35f
                    val sy = cos(ang) * radY
                    val sz = sin(ang) * radZ
                    val col = if (s % 2 == 1) 0xFF58F0FF.toInt() else 0xFFFFE05C.toInt()
                    drawBox3D(c, vw, vh, cx, cy + sy, sz, 3.2f, 5.4f, 3.4f, col, emissive = 0.90f, bevelHighlight = true)
                }
                drawBox3D(c, vw, vh, cx, cy, 0f, 3.0f, 5.0f, 5.0f, 0xFFC8FAFF.toInt(), emissive = 0.96f)
            }
            CollectibleType.COIN, CollectibleType.STAR_COIN -> Unit
        }
    }

    private fun drawForegroundProps(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: MutableBiomePalette,
        biomeIdx: Int,
        smoothScroll: Float,
        isNeon: Boolean,
        isPlastic: Boolean,
    ) {
        // Grounded stepped cliffside outcrops extending cleanly into the river (zero floating blocks!)
        val propSpan = 88f
        val baseTile = floor(smoothScroll / propSpan).toInt()
        val propOff = -(smoothScroll - baseTile * propSpan)
        val splitIdx = floor((camEyeX - propOff - 20f) / propSpan).toInt().coerceIn(-3, 12)
        val isVolcanic = !isNeon && !isPlastic && !engine.winterTheme && !engine.christmasTheme && biomeIdx == 5

        for (i in -2..splitIdx) {
            drawForegroundTile(c, vw, vh, engine, biome, baseTile + i, i * propSpan + propOff + 20f, isNeon, isPlastic, isVolcanic)
        }
        for (i in 11 downTo splitIdx + 1) {
            drawForegroundTile(c, vw, vh, engine, biome, baseTile + i, i * propSpan + propOff + 20f, isNeon, isPlastic, isVolcanic)
        }
    }

    private fun drawForegroundTile(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: MutableBiomePalette,
        id: Int,
        px: Float,
        isNeon: Boolean,
        isPlastic: Boolean,
        isVolcanic: Boolean,
    ) {
        if ((id and 1) != 0) return
        val fz = 21f + hashUnit(id * 23 + 5) * 4.5f
        when {
            isNeon -> {
                drawBox3D(c, vw, vh, px, -11.5f, fz, 3.6f, 21f, 3.6f, 0xFF180C38.toInt())
                drawBox3D(c, vw, vh, px, 1.8f, fz, 2.4f, 6.2f, 2.4f, 0xFF00F5FF.toInt(), emissive = 0.88f)
            }
            isPlastic -> {
                val baseCol = PLASTIC_COLORS[((id + 1) % 6 + 6) % 6]
                val topCol = PLASTIC_COLORS[((id + 3) % 6 + 6) % 6]
                drawBox3D(c, vw, vh, px, -13.5f, fz, 7.8f, 23f, 7.8f, baseCol)
                drawBox3D(c, vw, vh, px, 0.2f, fz, 6.8f, 4.0f, 6.8f, topCol, bevelHighlight = true)
            }
            engine.christmasTheme -> {
                drawBox3D(c, vw, vh, px, -14.5f, fz, 7.4f, 21f, 7.4f, biome.dirtMain)
                drawBox3D(c, vw, vh, px, -3.0f, fz, 8.0f, 2.4f, 8.0f, 0xFFF2FAFF.toInt())
                drawBox3D(c, vw, vh, px, 1.6f, fz, 2.2f, 7.2f, 2.2f, 0xFFE83848.toInt())
                drawBox3D(c, vw, vh, px, 5.8f, fz, 3.2f, 2.4f, 3.2f, 0xFFFFE878.toInt(), emissive = 0.90f)
            }
            else -> {
                // Grounded cliffside rock buttress reaching down to the terrace + low bush/moss cap!
                drawBox3D(c, vw, vh, px, -15.5f, fz, 9.2f, 19.5f, 7.6f, biome.dirtDark)
                drawBox3D(c, vw, vh, px, -5.0f, fz, 8.6f, 2.8f, 7.0f, biome.dirtMain)
                drawBox3D(c, vw, vh, px, -1.8f, fz, 7.4f, 3.6f, 5.8f, biome.grassTrim, emissive = if (isVolcanic) 0.32f else 0f, bevelHighlight = true)
            }
        }
    }

    private fun drawParticlesWeatherAndPopups3D(
        c: Canvas,
        vw: Float,
        vh: Float,
        engine: GameEngine,
        biome: MutableBiomePalette,
        biomeIdx: Int,
    ) {
        // 1. Pooled Particles as 3D micro-cubes
        for (i in 0 until engine.particles.size) {
            val pt = engine.particles[i]
            if (pt.life <= 0f) continue
            val sz = max(1.8f, pt.size * 1.15f)
            drawBox3D(c, vw, vh, pt.x, engine.groundY - pt.y, ((i % 5) - 2) * 1.6f, sz, sz, sz, pt.color, emissive = 0.58f)
        }

        // 2. Scientific Rigid-Body Bouncing Debris
        val debrisList = engine.physicsEngine.debris
        for (i in 0 until debrisList.size) {
            val d = debrisList[i]
            if (!d.active) continue
            val sz = max(2f, d.size * 1.2f)
            drawBox3D(c, vw, vh, d.x, engine.groundY - d.y, ((i % 5) - 2) * 2.0f, sz, sz, sz, d.color, emissive = 0.15f)
        }

        // 3. Full 3D Weather Precipitation (Rain, Storm, Snow, Heat) & Biome Ambient Motes!
        val w = engine.weatherEngine
        val reg = w.current
        val intensity = w.intensity
        val t = engine.elapsed
        val dp = ui.hudDp(vw, vh)

        if (intensity > 0.08f && (reg == WeatherCondition.RAIN || reg == WeatherCondition.STORM || reg == WeatherCondition.SNOW || reg == WeatherCondition.HEAT)) {
            val count = if (reg == WeatherCondition.SNOW) (34f * intensity).toInt() else (42f * intensity).toInt()
            for (i in 0 until count) {
                val rx = hashUnit(i * 19 + 1)
                val ry = hashUnit(i * 37 + 5)
                val rz = hashUnit(i * 53 + 9)
                val z = -22f + rz * 44f
                when (reg) {
                    WeatherCondition.RAIN, WeatherCondition.STORM -> {
                        val fall = if (reg == WeatherCondition.STORM) 245f else 190f
                        val px = (((rx * 520f - t * (engine.effectiveScrollSpeed * 0.45f - w.windVx * 0.35f)) % 520f) + 520f) % 520f - 30f
                        val py = 180f - ((ry * 185f + t * fall) % 185f)
                        if (project(px, py, z, vw, vh)) {
                            val sx = projPt[0]; val sy = projPt[1]
                            linePaint.strokeWidth = 1.6f * dp
                            linePaint.color = 0xAA98E4FF.toInt()
                            c.drawLine(sx, sy, sx - (3.5f - w.windVx * 0.03f) * dp, sy + 11f * dp, linePaint)
                        }
                    }
                    WeatherCondition.SNOW -> {
                        val px = (((rx * 520f - t * (32f - w.windVx * 0.2f) + sin(t * 2f + i) * 12f) % 520f) + 520f) % 520f - 30f
                        val py = 175f - ((ry * 180f + t * 42f) % 180f)
                        drawBox3D(c, vw, vh, px, py, z, 2.2f, 2.2f, 2.2f, 0xFFF4FAFF.toInt(), emissive = 0.65f)
                    }
                    WeatherCondition.HEAT -> {
                        val px = (((rx * 500f - t * 36f) % 500f) + 500f) % 500f - 20f
                        val py = (ry * 150f + t * 36f) % 150f
                        drawBox3D(c, vw, vh, px, py, z, 1.8f, 1.8f, 1.8f, 0xFFFF8C28.toInt(), emissive = 0.92f)
                    }
                    else -> Unit
                }
            }

            // 3D Raindrop Impact Splash Crowns on track ground, puddles, and elevated platform roofs
            if (reg == WeatherCondition.RAIN || reg == WeatherCondition.STORM) {
                val isStorm = reg == WeatherCondition.STORM
                val splashCount = ((if (isStorm) 24f else 14f) * intensity).toInt()
                val rate = if (isStorm) 4.4f else 3.4f
                for (i in 0 until splashCount) {
                    val rawPhase = t * rate + hashUnit(i * 71 + 17) * 6f
                    val bucket = floor(rawPhase).toInt()
                    val phase = rawPhase - bucket
                    val sx = -20f + hashUnit(bucket * 43 + i * 29 + 3) * 460f
                    val sz = -13f + hashUnit(bucket * 19 + i * 67 + 11) * 26f
                    val fade = 1f - phase
                    if (project(sx, 0.35f, sz, vw, vh)) {
                        val cx = projPt[0]
                        val cy = projPt[1]
                        val sc = projPt[3].coerceAtLeast(0.2f)
                        val ringR = (1.8f + phase * (if (isStorm) 7.6f else 5.8f)) * sc
                        linePaint.strokeWidth = (1.2f * dp * fade).coerceAtLeast(0.7f)
                        linePaint.color = Color.argb((fade * 175f).toInt().coerceIn(0, 255), 196, 240, 255)
                        c.drawOval(cx - ringR, cy - ringR * 0.32f, cx + ringR, cy + ringR * 0.32f, linePaint)
                    }
                    if (phase < 0.72f) {
                        val pNorm = phase / 0.72f
                        val arcY = 0.6f + (if (isStorm) 7.2f else 5.2f) * pNorm * (1f - pNorm) * 4f
                        val spread = 1.0f + pNorm * (if (isStorm) 5.0f else 3.6f)
                        val dSize = max(0.6f, 1.25f * (1f - pNorm * 0.55f))
                        for (k in 0 until 3) {
                            val ang = k * 2.094f + hashUnit(bucket + i * 13) * 6.28f
                            drawBox3D(
                                c, vw, vh,
                                sx + cos(ang) * spread,
                                arcY,
                                sz + sin(ang) * spread * 0.65f,
                                dSize, dSize, dSize,
                                0xFFD0F4FF.toInt(),
                                emissive = 0.72f,
                            )
                        }
                    }
                }
                // Elevated platform roof splashes
                for (pi in 0 until engine.platforms.size) {
                    val pl = engine.platforms[pi]
                    if (pl.collapsed || pl.x + pl.width < -20f || pl.x > 460f) continue
                    val topY = engine.groundY - pl.y
                    val pCount = ((pl.width / 34f) * intensity).toInt().coerceIn(2, 4)
                    for (j in 0 until pCount) {
                        val rawPhase = t * (rate + 0.4f) + hashUnit(pi * 31 + j * 53 + 7) * 5f
                        val bucket = floor(rawPhase).toInt()
                        val phase = rawPhase - bucket
                        val sx = pl.x + 4f + hashUnit(bucket * 23 + pi * 17 + j * 41) * max(4f, pl.width - 8f)
                        val sz = -8f + hashUnit(bucket * 11 + j * 37) * 16f
                        val fade = 1f - phase
                        if (project(sx, topY + 0.35f, sz, vw, vh)) {
                            val cx = projPt[0]
                            val cy = projPt[1]
                            val sc = projPt[3].coerceAtLeast(0.2f)
                            val ringR = (1.5f + phase * 4.8f) * sc
                            linePaint.strokeWidth = (1.1f * dp * fade).coerceAtLeast(0.6f)
                            linePaint.color = Color.argb((fade * 170f).toInt().coerceIn(0, 255), 205, 244, 255)
                            c.drawOval(cx - ringR, cy - ringR * 0.30f, cx + ringR, cy + ringR * 0.30f, linePaint)
                        }
                        if (phase < 0.65f) {
                            val pNorm = phase / 0.65f
                            val arcY = topY + 0.5f + 4.2f * pNorm * (1f - pNorm) * 4f
                            val spread = 0.8f + pNorm * 3.1f
                            drawBox3D(c, vw, vh, sx - spread, arcY, sz, 0.9f, 0.9f, 0.9f, 0xFFD8F6FF.toInt(), emissive = 0.7f)
                            drawBox3D(c, vw, vh, sx + spread, arcY, sz + 0.5f, 0.9f, 0.9f, 0.9f, 0xFFD8F6FF.toInt(), emissive = 0.7f)
                        }
                    }
                }
            }
        } else if (engine.winterTheme || engine.christmasTheme || biome.weather == "snow" || biome.weather == "embers" || biomeIdx == 7) {
            val count = 20
            for (i in 0 until count) {
                val rx = hashUnit(i * 23 + 3)
                val ry = hashUnit(i * 41 + 7)
                val z = -20f + hashUnit(i * 61 + 11) * 40f
                when {
                    engine.winterTheme || engine.christmasTheme || biome.weather == "snow" -> {
                        val px = (((rx * 500f - t * 26f + sin(t * 1.8f + i) * 10f) % 500f) + 500f) % 500f - 20f
                        val py = 165f - ((ry * 170f + t * 34f) % 170f)
                        drawBox3D(c, vw, vh, px, py, z, 2.0f, 2.0f, 2.0f, 0xFFF4FAFF.toInt(), emissive = 0.58f)
                    }
                    biome.weather == "embers" -> {
                        val px = (((rx * 500f - t * 32f) % 500f) + 500f) % 500f - 20f
                        val py = (ry * 145f + t * 32f) % 145f
                        drawBox3D(c, vw, vh, px, py, z, 1.8f, 1.8f, 1.8f, 0xFFFF7A24.toInt(), emissive = 0.92f)
                    }
                    else -> {
                        // Sunken Atlantis rising bubbles
                        val px = (((rx * 480f - t * 20f + sin(t * 2.5f + i) * 6f) % 480f) + 480f) % 480f - 20f
                        val py = (ry * 140f + t * 26f) % 140f
                        drawBox3D(c, vw, vh, px, py, z, 2.2f, 2.2f, 2.2f, 0xFF88F6FF.toInt(), emissive = 0.72f)
                    }
                }
            }
        }

        // Astral Wind Gust streaks
        if (engine.windActiveTimer > 0f || engine.windTelegraphTimer > 0f) {
            linePaint.strokeWidth = 2f * dp
            linePaint.color = if (engine.windActiveTimer > 0f) 0xAA98F4FF.toInt() else 0x66FFE878.toInt()
            for (i in 0 until 8) {
                val wy = vh * (0.18f + i * 0.08f)
                val wx = vw - (((t * 780f + i * 190f) % (vw * 1.2f)))
                c.drawLine(wx, wy, wx - 42f * dp, wy, linePaint)
            }
        }

        // 4. Jagged Forked Storm Lightning Bolts & Pulsing Telegraph Brackets
        val strikes = engine.weatherEngine.lightningStrikes
        for (i in 0 until strikes.size) {
            val ls = strikes[i]
            if (!project(ls.x, 2f, 0f, vw, vh)) continue
            val gx = projPt[0]; val gy = projPt[1]; val gScale = projPt[3]
            if (ls.active && project(ls.x, 190f, -4f, vw, vh)) {
                val sx = projPt[0]; val sy = projPt[1]
                polyPath.rewind()
                polyPath.moveTo(sx, sy)
                for (seg in 1..6) {
                    val f = seg / 7f
                    val jx = sin(ls.seed * 3.1f + seg * 11.7f) * 14f * dp
                    polyPath.lineTo(sx + (gx - sx) * f + jx, sy + (gy - sy) * f)
                }
                polyPath.lineTo(gx, gy)
                linePaint.strokeWidth = 8.5f * dp
                linePaint.color = 0x8880F0FF.toInt()
                c.drawPath(polyPath, linePaint)
                linePaint.strokeWidth = 3f * dp
                linePaint.color = 0xFFFFFFFF.toInt()
                c.drawPath(polyPath, linePaint)
            } else if (ls.telegraphTimer > 0f) {
                val pulse = 0.55f + 0.45f * sin(engine.elapsed * 26f)
                val r = max(14f * dp, 18f * gScale * 0.45f)
                linePaint.strokeWidth = 2.6f * dp
                linePaint.color = Color.argb((pulse * 255f).toInt().coerceIn(80, 255), 255, 232, 92)
                c.drawRect(gx - r, gy - r * 0.45f, gx + r, gy + r * 0.45f, linePaint)
            }
        }

        // Storm full-screen lightning flash
        if (w.lightningFlash > 0.02f) {
            fillPaint.color = Color.argb((w.lightningFlash * 78f).toInt().coerceIn(0, 96), 225, 245, 255)
            c.drawRect(0f, 0f, vw, vh, fillPaint)
        }

        // 5. 3D-Projected Floating Score Popups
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
