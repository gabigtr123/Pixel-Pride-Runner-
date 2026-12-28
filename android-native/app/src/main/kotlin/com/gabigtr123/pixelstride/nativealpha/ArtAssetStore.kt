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
    private val layerCache = HashMap<String, HashMap<String, Bitmap>>(12)
    private var cloudsBitmap: Bitmap? = null
    private var cloudsFailed: Boolean = false
    private val failedKeys = HashSet<String>()

    fun getParallaxLayer(id: String, plane: String): Bitmap? {
        val mgr = assets ?: return null
        val planes = layerCache[id]
        if (planes != null) {
            planes[plane]?.let { return it }
        }
        val cacheKey = "$id:$plane"
        if (failedKeys.contains(cacheKey)) return null

        val path = getParallaxLayerPath(id, plane)
        val decoded = decodeAsset(mgr, path)
        if (decoded != null) {
            val bucket = planes ?: HashMap<String, Bitmap>(4).also { layerCache[id] = it }
            bucket[plane] = decoded
            return decoded
        }
        failedKeys.add(cacheKey)
        return null
    }

    fun getCloudsLayer(): Bitmap? {
        val mgr = assets ?: return null
        cloudsBitmap?.let { return it }
        if (cloudsFailed) return null

        val decoded = decodeAsset(mgr, CLOUDS_LAYER_ASSET_PATH)
        if (decoded != null) {
            cloudsBitmap = decoded
            return decoded
        }
        cloudsFailed = true
        return null
    }

    fun getBackdrop(id: String): Bitmap? = getParallaxLayer(id, "mid")

    /**
     * Releases decoded parallax bitmaps when the app is stopped or under Android 18 soft memory limits.
     * Drops references cleanly instead of calling recycle() so hardware RenderThread never hits a recycled bitmap.
     */
    fun clearCache() {
        layerCache.clear()
        cloudsBitmap = null
    }

    private fun decodeAsset(mgr: AssetManager, path: String): Bitmap? {
        return try {
            val opts = BitmapFactory.Options().apply {
                inScaled = false
            }
            mgr.open(path).use { stream ->
                BitmapFactory.decodeStream(stream, null, opts)
            }
        } catch (_: Throwable) {
            null
        }
    }

    companion object {
        const val CLOUDS_LAYER_ASSET_PATH = "art/layers/clouds.webp"

        val PARALLAX_PLANES: List<String> = listOf("far", "mid", "near")

        fun getParallaxLayerPath(id: String, plane: String): String = "art/layers/$id-$plane.webp"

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
            neonTheme: Boolean = false,
            plasticTheme: Boolean = false,
        ): String {
            if (christmasTheme || winterTheme) return "winter"
            if (neonTheme) return "neon"
            if (plasticTheme) return "plastic"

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
