package com.gabigtr123.pixelstride.nativealpha

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs
import kotlin.math.min

class Mode3DTest {
    private val noopFeedback = object : EngineFeedback {
        override fun onJump(isDouble: Boolean) {}
        override fun onCoin(combo: Int) {}
        override fun onStomp() {}
        override fun onPowerUp() {}
        override fun onZap() {}
        override fun onHit() {}
        override fun onBossKo() {}
        override fun onBiomeChanged(zoneIndex: Int) {}
        override fun onBossActiveChanged(active: Boolean) {}
        override fun onGameOver(snapshot: RunSnapshot) {}
    }

    @Test
    fun engineDefaultsTo2DAndToggles3DMode() {
        val engine = GameEngine(noopFeedback)
        assertFalse(engine.render3D)

        engine.render3D = true
        assertTrue(engine.render3D)

        engine.render3D = false
        assertFalse(engine.render3D)
    }

    @Test
    fun world3DHashIsDeterministicAndInUnitRange() {
        val a = World3DRenderer.hashUnit(42)
        val b = World3DRenderer.hashUnit(42)
        assertEquals(a, b, 0f)
        for (i in -50..50) {
            val v = World3DRenderer.hashUnit(i * 13 + 7)
            assertTrue("Expected hash in [0,1], got $v", v in 0f..1f)
        }
    }

    @Test
    fun safeBiomeIndexHandlesNegativeAndMatchesFrostVsVolcanic() {
        assertEquals(0, World3DRenderer.safeBiomeIndex(0))
        assertEquals(4, World3DRenderer.safeBiomeIndex(4))
        assertEquals(5, World3DRenderer.safeBiomeIndex(5))
        assertEquals(BIOMES.size - 1, World3DRenderer.safeBiomeIndex(-1))
        // Verify canonical BIOMES ordering so Frost Tundra (#4) & Volcanic Forge (#5) never regress
        assertTrue(BIOMES[4].name.contains("FROST", ignoreCase = true))
        assertTrue(BIOMES[5].name.contains("VOLCANIC", ignoreCase = true))
    }

    @Test
    fun lateralCameraFramesHeroAndKeepsZeroYawAcrossAllViewports() {
        val engine = GameEngine(noopFeedback)
        engine.startNewRun()
        engine.cameraController.launchProgress = 1f
        engine.cameraController.lookAheadX = 24f

        val view = FloatArray(16)
        val proj = FloatArray(16)
        val vp = FloatArray(16)
        val eye = FloatArray(3)
        val pt = FloatArray(4)

        val viewports = arrayOf(
            floatArrayOf(1080f, 2520f), // 9:21 tall phone portrait
            floatArrayOf(1080f, 2400f), // 9:20 phone portrait
            floatArrayOf(1080f, 1920f), // 9:16 phone portrait
            floatArrayOf(1536f, 2048f), // 3:4 tablet portrait
            floatArrayOf(1920f, 1080f), // 16:9 desktop/landscape
            floatArrayOf(2400f, 1080f), // 20:9 phone landscape
        )

        for (size in viewports) {
            val vw = size[0]
            val vh = size[1]
            val isPortrait = (vw / vh) < 0.92f
            engine.configureViewport(vw < vh)
            World3DRenderer.computeCameraMatricesInto(vw, vh, engine, view, proj, vp, eye)

            for (i in 0 until 16) {
                assertTrue("Non-finite viewProj[$i] at ${vw}x$vh", vp[i].isFinite())
            }

            // Straight-on lateral camera: eye.x aligns directly with target centerX (zero oblique yaw)
            val baseCenterX = if (isPortrait) {
                engine.playerX + min(72f, engine.worldWidth * 0.25f)
            } else {
                engine.playerX + 110f
            }
            val expectedCenterX = baseCenterX + engine.cameraController.lookAheadX * (if (isPortrait) 0.34f else 0.50f)
            assertTrue(
                "Expected lateral eyeX=$expectedCenterX, got ${eye[0]} at ${vw}x$vh",
                abs(eye[0] - expectedCenterX) < 1e-2f,
            )

            val heroX = engine.playerX + engine.playerWidth * 0.5f
            val visible = World3DRenderer.projectPoint(vp, proj, heroX, 0f, 0f, vw, vh, pt)
            assertTrue("Hero not visible at ${vw}x$vh", visible)
            val xFrac = pt[0] / vw
            val yFrac = pt[1] / vh
            assertTrue(
                "Hero X=$xFrac out of safe frame [0.06, 0.55] at ${vw}x$vh",
                xFrac in 0.06f..0.55f,
            )
            assertTrue(
                "Hero Y=$yFrac out of safe frame [0.15, 0.94] at ${vw}x$vh",
                yFrac in 0.15f..0.94f,
            )
        }
    }

    @Test
    fun localizedStringsCover3DMode() {
        assertTrue(Strings.mode3dStatus(AppLang.EN, true).contains("3D"))
        assertTrue(Strings.mode3dStatus(AppLang.RO, true).contains("3D"))
        assertTrue(Strings.mode3dStatus(AppLang.EN, false).contains("2D"))
        assertTrue(Strings.mode3dStatus(AppLang.RO, false).contains("2D"))
    }

    @Test
    fun rainLensEffectComputesIntensityAndAgslShader() {
        val engine = GameEngine(noopFeedback)
        val effect = RainLensEffect()
        val params = FloatArray(3)

        engine.weatherEngine.current = WeatherCondition.CLEAR
        engine.weatherEngine.intensity = 0f
        engine.weatherEngine.wetness = 0f
        assertFalse(effect.computeParams(engine, params))
        assertEquals(0f, params[0], 1e-4f)

        engine.weatherEngine.current = WeatherCondition.STORM
        engine.weatherEngine.intensity = 1f
        engine.weatherEngine.windVx = -70f
        assertTrue(effect.computeParams(engine, params))
        assertEquals(1f, params[0], 1e-4f)
        assertEquals(1f, params[1], 1e-4f)
        assertTrue("Expected negative normalized wind, got ${params[2]}", params[2] < 0f)

        // Lingering droplets after rain stops while glass is still wet
        engine.weatherEngine.current = WeatherCondition.CLEAR
        engine.weatherEngine.intensity = 0f
        engine.weatherEngine.wetness = 0.6f
        assertTrue(effect.computeParams(engine, params))
        assertTrue("Expected lingering wetness intensity, got ${params[0]}", params[0] in 0.15f..0.4f)

        assertTrue(RainLensEffect.RAIN_LENS_AGSL.contains("uniform shader uScene"))
        assertTrue(RainLensEffect.RAIN_LENS_AGSL.contains("half4 main(float2 fragCoord)"))
    }
}
