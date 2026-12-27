package com.gabigtr123.pixelstride.nativealpha

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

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
    fun engineDefaultsTo2DAndToggles3DAndCameraModes() {
        val engine = GameEngine(noopFeedback)
        assertFalse(engine.render3D)
        assertEquals(Camera3DMode.DIORAMA, engine.camera3D)

        engine.render3D = true
        engine.camera3D = Camera3DMode.CHASE
        assertTrue(engine.render3D)
        assertEquals(Camera3DMode.CHASE, engine.camera3D)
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
    fun localizedStringsCover3DModeAndCamera() {
        assertTrue(Strings.mode3dStatus(AppLang.EN, true).contains("3D"))
        assertTrue(Strings.mode3dStatus(AppLang.RO, true).contains("3D"))
        assertTrue(Strings.mode3dStatus(AppLang.EN, false).contains("2D"))
        assertTrue(Strings.camera3dStatus(AppLang.EN, Camera3DMode.CHASE).contains("CHASE"))
        assertTrue(Strings.camera3dStatus(AppLang.RO, Camera3DMode.DIORAMA).contains("DIORAMA"))
    }
}
