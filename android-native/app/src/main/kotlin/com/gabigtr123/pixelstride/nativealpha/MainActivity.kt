package com.gabigtr123.pixelstride.nativealpha

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : ComponentActivity() {
    private lateinit var gameView: GameView

    private val locationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { granted ->
        gameView.onLocationPermissionResult(granted)
    }

    private val backCallback = object : OnBackPressedCallback(false) {
        override fun handleOnBackPressed() {
            if (!gameView.handleBackPress()) {
                isEnabled = false
                onBackPressedDispatcher.onBackPressed()
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        gameView = GameView(this).apply {
            onRequestGpsLocation = { requestNativeGpsLocation() }
            onPhaseChanged = { phase ->
                backCallback.isEnabled = (phase != GamePhase.TITLE)
            }
        }
        setContentView(gameView)

        ViewCompat.setOnApplyWindowInsetsListener(gameView) { _, insets ->
            val stableBars = insets.getInsetsIgnoringVisibility(WindowInsetsCompat.Type.systemBars())
            val cutout = insets.getInsets(WindowInsetsCompat.Type.displayCutout())
            val gestures = insets.getInsets(WindowInsetsCompat.Type.mandatorySystemGestures())
            gameView.updateInsets(
                top = maxOf(stableBars.top, cutout.top, gestures.top).toFloat(),
                bottom = maxOf(stableBars.bottom, cutout.bottom, gestures.bottom).toFloat(),
                left = maxOf(stableBars.left, cutout.left, gestures.left).toFloat(),
                right = maxOf(stableBars.right, cutout.right, gestures.right).toFloat(),
            )
            insets
        }
        ViewCompat.requestApplyInsets(gameView)

        hideSystemBars()

        // Predictive Back: keep callback disabled on TITLE so Android 15+ back-to-home works natively
        backCallback.isEnabled = (gameView.currentPhase != GamePhase.TITLE)
        onBackPressedDispatcher.addCallback(this, backCallback)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    private fun hideSystemBars() {
        WindowCompat.getInsetsController(window, window.decorView).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
        }
    }

    private fun requestNativeGpsLocation() {
        val hasCoarse = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_COARSE_LOCATION,
        ) == PackageManager.PERMISSION_GRANTED
        if (hasCoarse) {
            gameView.onLocationPermissionResult(true)
        } else {
            locationPermissionLauncher.launch(Manifest.permission.ACCESS_COARSE_LOCATION)
        }
    }

    override fun onResume() {
        super.onResume()
        gameView.onHostResume()
    }

    override fun onPause() {
        super.onPause()
        gameView.onHostPause()
    }

    override fun onDestroy() {
        gameView.onHostDestroy()
        super.onDestroy()
    }
}
