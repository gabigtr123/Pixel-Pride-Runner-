package com.gabigtr123.pixelstride.nativealpha

import android.content.ComponentCallbacks2
import android.content.Context
import android.content.pm.ApplicationInfo
import android.os.StrictMode
import android.view.KeyEvent

/**
 * Android 18 (API 38) compatibility and runtime hygiene helpers:
 * - Explicit trim-memory classification (never uses `level >= TRIM_MEMORY_UI_HIDDEN`, which skips
 *   `TRIM_MEMORY_RUNNING_LOW` under Android 18 soft memory limits).
 * - Global keyboard navigation guard so Meta-chord system shortcuts (`Meta+Back`, `Meta+F1`,
 *   `Meta+Shift+Back`, `Meta+Shift+F1`) always pass through untouched to WindowManagerService.
 * - Debug-only StrictMode policy verifying zero non-SDK API usage and explicit URI grants.
 */
internal object Android18Compat {
    enum class MemoryTrimAction {
        NONE,
        RELEASE_UI_CACHES,
        RELEASE_ALL_CACHES,
    }

    @Suppress("DEPRECATION")
    fun classifyTrimMemoryLevel(level: Int): MemoryTrimAction = when (level) {
        ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL,
        ComponentCallbacks2.TRIM_MEMORY_COMPLETE,
        ComponentCallbacks2.TRIM_MEMORY_MODERATE,
        -> MemoryTrimAction.RELEASE_ALL_CACHES

        ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW,
        ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN,
        ComponentCallbacks2.TRIM_MEMORY_BACKGROUND,
        -> MemoryTrimAction.RELEASE_UI_CACHES

        else -> MemoryTrimAction.NONE
    }

    /**
     * Returns true when a key event holds the system Meta modifier (Android 18 global window
     * focus cycling: Meta+Back / Meta+F1 / Meta+Shift+Back / Meta+Shift+F1, desktop shortcuts).
     */
    fun isSystemMetaNavigationEvent(event: KeyEvent): Boolean = event.isMetaPressed

    /**
     * Enables non-intrusive logging StrictMode checks in debug builds so regressions against
     * Android 18's non-SDK restrictions or implicit URI grants surface immediately in Logcat.
     */
    fun configureDebugStrictMode(context: Context) {
        val isDebuggable = (context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        if (!isDebuggable) return

        val builder = StrictMode.VmPolicy.Builder()
            .detectNonSdkApiUsage()
            .detectLeakedClosableObjects()
            .detectFileUriExposure()
            .penaltyLog()
        // Android 18 (API 38) adds StrictMode.VmPolicy.Builder.detectImplicitUriPermissionGrant()
        // Invoke safely when running on Android 18+ without breaking compileSdk 37 builds.
        runCatching {
            val method = builder.javaClass.getMethod("detectImplicitUriPermissionGrant")
            method.invoke(builder)
        }
        StrictMode.setVmPolicy(builder.build())
    }
}
