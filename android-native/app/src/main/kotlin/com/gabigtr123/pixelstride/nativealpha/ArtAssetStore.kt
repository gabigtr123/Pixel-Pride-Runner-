package com.gabigtr123.pixelstride.nativealpha

import android.content.res.AssetManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory

/**
 * Lazy-loading bitmap cache for HD-2D WebP art assets bundled in `assets/art/`.
 * Accepts a nullable [AssetManager] so pure JVM unit tests gracefully fall back
 * to procedural rendering without requiring Android framework resources.
 */
internal class ArtAssetStore(
    private val assets: AssetManager? = null,
) {
    private val backdropCache = HashMap<String, Bitmap>(10)
    private val failedBackdrops = HashSet<String>()

    fun getBackdrop(id: String): Bitmap? {
        val mgr = assets ?: return null
        backdropCache[id]?.let { return it }
        if (failedBackdrops.contains(id)) return null

        val path = BACKDROP_ASSET_PATHS[id] ?: return null
        return try {
            val decoded = mgr.open(path).use { stream ->
                BitmapFactory.decodeStream(stream)
            }
            if (decoded != null) {
                backdropCache[id] = decoded
                decoded
            } else {
                failedBackdrops.add(id)
                null
            }
        } catch (_: Throwable) {
            failedBackdrops.add(id)
            null
        }
    }

    companion object {
        val BACKDROP_ASSET_PATHS: Map<String, String> = mapOf(
            "highlands" to "art/bg-highlands.webp",
            "canyon" to "art/bg-canyon.webp",
            "starlight" to "art/bg-starlight.webp",
            "dawn" to "art/bg-dawn.webp",
            "winter" to "art/bg-winter.webp",
            "volcanic" to "art/bg-volcanic.webp",
            "neon" to "art/bg-neon.webp",
            "atlantis" to "art/bg-atlantis.webp",
            "clockwork" to "art/bg-clockwork.webp",
            "astral" to "art/bg-astral.webp",
        )

        fun resolveBackdropId(
            level: Int,
            zoneIndex: Int,
            winterTheme: Boolean = false,
            christmasTheme: Boolean = false,
            odysseyStage: Int = 0,
        ): String {
            if (christmasTheme || winterTheme) return "winter"

            val worldIdx = if (odysseyStage in 1..8) {
                odysseyStage - 1
            } else {
                (level - 1).coerceAtLeast(0) % 8
            }
            val biomeCount = 10
            val biomeIdx = ((zoneIndex % biomeCount) + biomeCount) % biomeCount

            return when {
                biomeIdx == 7 || (biomeIdx < 6 && worldIdx == 5) -> "atlantis"
                biomeIdx == 8 || (biomeIdx < 6 && worldIdx == 6) -> "clockwork"
                biomeIdx == 9 || (biomeIdx < 6 && worldIdx == 7) -> "astral"
                biomeIdx == 6 || (biomeIdx < 6 && worldIdx == 4) -> "neon"
                biomeIdx == 5 -> "volcanic"
                biomeIdx == 4 -> "winter"
                biomeIdx == 3 -> "dawn"
                biomeIdx == 2 -> "starlight"
                biomeIdx == 1 -> "canyon"
                else -> "highlands"
            }
        }
    }
}
