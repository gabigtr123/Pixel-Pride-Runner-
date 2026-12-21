package com.gabigtr123.pixelstride.nativealpha

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class CameraAndFlowV8Test {

    private class NoopFeedback : EngineFeedback {
        override fun onJump(isDouble: Boolean) = Unit
        override fun onCoin(combo: Int) = Unit
        override fun onStomp() = Unit
        override fun onPowerUp() = Unit
        override fun onZap() = Unit
        override fun onHit() = Unit
        override fun onBossKo() = Unit
        override fun onBiomeChanged(zoneIndex: Int) = Unit
        override fun onBossActiveChanged(active: Boolean) = Unit
        override fun onGameOver(snapshot: RunSnapshot) = Unit
    }

    @Test
    fun cameraControllerLookAheadZoomPunchAndImpactRingsWork() {
        val cam = CameraController()
        cam.reset(isTitle = true)
        assertEquals(0f, cam.launchProgress, 0.001f)

        cam.triggerPunch(0.05f, 0.4f)
        cam.spawnImpactRing(120f, 200f, 36f, 0xFFFFE05C.toInt(), 2.2f, 0.3f)
        assertEquals(1, cam.impactRings.count { it.active })

        repeat(40) {
            cam.step(
                dt = 1f / 60f,
                isPlaying = true,
                speed = 260f,
                baseSpeed = 165f,
                maxSpeed = 320f,
                altitude = 90f,
                isDashing = false,
                isTurbo = false,
                isHydroplane = false,
                isFlowOverdrive = false,
            )
        }

        assertTrue("launchProgress should sweep toward 1.0 during play", cam.launchProgress > 0.85f)
        assertTrue("lookAheadX should advance at high speed", cam.lookAheadX > 4f)
        assertTrue("offsetY should track high altitude", cam.offsetY > 3f)
        assertTrue("zoom should settle smoothly back near 1.0", abs(cam.zoom - 1f) < 0.05f)
        assertEquals("impact ring should deactivate after duration", 0, cam.impactRings.count { it.active })
    }

    @Test
    fun slideJumpVaultBoostAndFlowOverdriveWorkOnAndroid() {
        val engine = GameEngine(NoopFeedback())
        engine.startNewRun()
        assertTrue(engine.onGround)

        // Slide then jump -> Slide-Jump Vault Boost!
        engine.setDuck(true)
        engine.pressJump()
        assertTrue("Slide-Jump Vault should grant horizontal impulse", engine.physicsEngine.vxImpulse >= GameEngine.VAULT_JUMP_IMPULSE * 0.9f)
        assertTrue("Slide-Jump Vault should set vaultBoostTimer", engine.vaultBoostTimer > 0f)
        assertTrue("Slide-Jump Vault should feed Flow meter", engine.flowMeter >= 14f)

        // Fill Flow meter to 100 -> Apex Flow Overdrive (1.5x score mult)
        val baseMult = engine.currentScoreMult()
        engine.addFlow(100f)
        assertTrue("Flow Overdrive should activate at 100%", engine.flowOverdriveTimer > 7f)
        assertEquals(baseMult * GameEngine.FLOW_OVERDRIVE_SCORE_MULT, engine.currentScoreMult(), 0.01f)
        assertTrue("Flow activation should spawn an impact ring", engine.cameraController.impactRings.any { it.active })

        // Verify Flow decays cleanly over time and resets on new run
        engine.update(0.1f)
        assertTrue("Flow Overdrive timer should count down", engine.flowOverdriveTimer < GameEngine.FLOW_OVERDRIVE_DURATION)
        engine.startNewRun()
        assertEquals(0f, engine.flowMeter, 0.001f)
        assertEquals(0f, engine.flowOverdriveTimer, 0.001f)
        assertFalse(engine.cameraController.impactRings.any { it.active })
    }
}
