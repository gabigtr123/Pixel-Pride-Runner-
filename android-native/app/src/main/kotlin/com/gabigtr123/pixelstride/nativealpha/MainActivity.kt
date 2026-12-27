package com.gabigtr123.pixelstride.nativealpha

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.view.KeyEvent
import android.view.KeyboardShortcutGroup
import android.view.KeyboardShortcutInfo
import android.view.Menu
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
        Android18Compat.configureDebugStrictMode(this)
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

        dispatchWidgetIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        dispatchWidgetIntent(intent)
    }

    private fun dispatchWidgetIntent(launchIntent: Intent?) {
        val action = WidgetLaunchAction.fromIntent(launchIntent) ?: return
        // Consume once so rotation/recreation doesn't re-trigger the widget launch action
        launchIntent?.removeExtra(WidgetLaunchAction.EXTRA_WIDGET_ACTION)
        launchIntent?.action = Intent.ACTION_MAIN
        gameView.handleWidgetLaunchAction(action)
    }

    override fun onProvideKeyboardShortcuts(
        data: MutableList<KeyboardShortcutGroup>,
        menu: Menu?,
        deviceId: Int,
    ) {
        val controls = KeyboardShortcutGroup(
            "Pixel Stride",
            listOf(
                KeyboardShortcutInfo("Jump / Start", KeyEvent.KEYCODE_SPACE, 0),
                KeyboardShortcutInfo("Slide / Vault / Drop", KeyEvent.KEYCODE_DPAD_DOWN, 0),
                KeyboardShortcutInfo("Air Dash", KeyEvent.KEYCODE_X, 0),
                KeyboardShortcutInfo("Pause / Back", KeyEvent.KEYCODE_P, 0),
                KeyboardShortcutInfo("Mute Audio", KeyEvent.KEYCODE_M, 0),
                KeyboardShortcutInfo("Toggle 3D Mode (Beta)", KeyEvent.KEYCODE_3, 0),
                KeyboardShortcutInfo("Cycle 3D Camera", KeyEvent.KEYCODE_C, 0),
            ),
        )
        data.add(controls)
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

    override fun onStop() {
        gameView.onHostStop()
        super.onStop()
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (::gameView.isInitialized) {
            gameView.onTrimMemoryLevel(level)
        }
    }

    override fun onDestroy() {
        gameView.onHostDestroy()
        super.onDestroy()
    }
}
