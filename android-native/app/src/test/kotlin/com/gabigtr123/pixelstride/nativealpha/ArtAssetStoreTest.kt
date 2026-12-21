package com.gabigtr123.pixelstride.nativealpha

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ArtAssetStoreTest {
    @Test
    fun resolveBackdropIdMapsAllTenBiomesAndThemes() {
        assertEquals(10, ArtAssetStore.BACKDROP_ASSET_PATHS.size)
        for (path in ArtAssetStore.BACKDROP_ASSET_PATHS.values) {
            assertTrue("Expected art/bg-*.webp path, got $path", path.startsWith("art/bg-") && path.endsWith(".webp"))
        }

        assertEquals("winter", ArtAssetStore.resolveBackdropId(level = 1, zoneIndex = 0, winterTheme = true))
        assertEquals("winter", ArtAssetStore.resolveBackdropId(level = 1, zoneIndex = 0, christmasTheme = true))
        assertEquals("neon", ArtAssetStore.resolveBackdropId(level = 1, zoneIndex = 0, neonTheme = true))
        assertEquals("highlands", ArtAssetStore.resolveBackdropId(level = 1, zoneIndex = 0))
        assertEquals("canyon", ArtAssetStore.resolveBackdropId(level = 2, zoneIndex = 1))
        assertEquals("starlight", ArtAssetStore.resolveBackdropId(level = 3, zoneIndex = 2))
        assertEquals("dawn", ArtAssetStore.resolveBackdropId(level = 4, zoneIndex = 3))
        assertEquals("winter", ArtAssetStore.resolveBackdropId(level = 4, zoneIndex = 4))
        assertEquals("volcanic", ArtAssetStore.resolveBackdropId(level = 4, zoneIndex = 5))
        assertEquals("neon", ArtAssetStore.resolveBackdropId(level = 5, zoneIndex = 6))
        assertEquals("atlantis", ArtAssetStore.resolveBackdropId(level = 6, zoneIndex = 7))
        assertEquals("clockwork", ArtAssetStore.resolveBackdropId(level = 7, zoneIndex = 8))
        assertEquals("astral", ArtAssetStore.resolveBackdropId(level = 8, zoneIndex = 9))
        assertEquals("astral", ArtAssetStore.resolveBackdropId(level = 1, zoneIndex = 0, odysseyStage = 8))
    }

    @Test
    fun nullAssetManagerFallsBackSafely() {
        val store = ArtAssetStore(assets = null)
        assertNull(store.getBackdrop("highlands"))
        assertNull(store.getParallaxLayer("highlands", "far"))
        assertNull(store.getCloudsLayer())
        assertEquals("art/layers/highlands-mid.webp", ArtAssetStore.getParallaxLayerPath("highlands", "mid"))
        assertEquals("art/layers/clouds.webp", ArtAssetStore.CLOUDS_LAYER_ASSET_PATH)
    }
}
