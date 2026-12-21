package com.gabigtr123.pixelstride.nativealpha

import android.content.ComponentCallbacks2
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class Android18AndWidgetTest {
    @Test
    @Suppress("DEPRECATION")
    fun android18TrimMemoryHandlesRunningLowExplicitly() {
        // Android 18 soft memory limit guidance: TRIM_MEMORY_RUNNING_LOW (numeric 10) is lower
        // than TRIM_MEMORY_UI_HIDDEN (20) and must still trigger UI/shader cache reclamation!
        assertEquals(
            Android18Compat.MemoryTrimAction.RELEASE_UI_CACHES,
            Android18Compat.classifyTrimMemoryLevel(ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW),
        )
        assertEquals(
            Android18Compat.MemoryTrimAction.RELEASE_UI_CACHES,
            Android18Compat.classifyTrimMemoryLevel(ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN),
        )
        assertEquals(
            Android18Compat.MemoryTrimAction.RELEASE_UI_CACHES,
            Android18Compat.classifyTrimMemoryLevel(ComponentCallbacks2.TRIM_MEMORY_BACKGROUND),
        )
        assertEquals(
            Android18Compat.MemoryTrimAction.RELEASE_ALL_CACHES,
            Android18Compat.classifyTrimMemoryLevel(ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL),
        )
        assertEquals(
            Android18Compat.MemoryTrimAction.RELEASE_ALL_CACHES,
            Android18Compat.classifyTrimMemoryLevel(ComponentCallbacks2.TRIM_MEMORY_MODERATE),
        )
        assertEquals(
            Android18Compat.MemoryTrimAction.RELEASE_ALL_CACHES,
            Android18Compat.classifyTrimMemoryLevel(ComponentCallbacks2.TRIM_MEMORY_COMPLETE),
        )
        assertEquals(
            Android18Compat.MemoryTrimAction.NONE,
            Android18Compat.classifyTrimMemoryLevel(0),
        )
    }

    @Test
    fun widgetLaunchActionsParseAndStayDistinct() {
        val codes = WidgetLaunchAction.entries.map { it.requestCode }.toSet()
        assertEquals(WidgetLaunchAction.entries.size, codes.size)

        for (action in WidgetLaunchAction.entries) {
            assertEquals(action, WidgetLaunchAction.fromRaw(action.intentAction))
            assertEquals(action, WidgetLaunchAction.fromRaw(action.name))
        }
        assertNull(WidgetLaunchAction.fromRaw(null))
        assertNull(WidgetLaunchAction.fromRaw(""))
        assertNull(WidgetLaunchAction.fromRaw("unknown_action"))
    }

    @Test
    fun widgetSnapshotFormatsEnglishAndRomanianCleanly() {
        val mDone = DailyMissionItem("m1", "Score 1,200", 1200, 1500, 35)
        val mOpen = DailyMissionItem("m2", "Collect 40 coins", 40, 18, 30)
        assertEquals("✓ Score 1,200", PixelStrideWidgetSnapshot.formatMissionLine(mDone))
        assertEquals("○ Collect 40 coins (18/40)", PixelStrideWidgetSnapshot.formatMissionLine(mOpen))

        val en = PixelStrideWidgetSnapshot(
            bestScore = 12450,
            bestDistance = 840,
            totalCoins = 340,
            hero = HeroId.VOLT,
            customHero = CustomHeroConfig(),
            hat = HatId.CROWN,
            cape = CapeId.WINGS,
            pet = PetId.PHOENIX,
            streakDays = 4,
            odysseyStars = 14,
            odysseyMaxStars = 24,
            missionsDone = 2,
            missionsTotal = 3,
            missionLines = listOf(
                PixelStrideWidgetSnapshot.formatMissionLine(mDone),
                PixelStrideWidgetSnapshot.formatMissionLine(mOpen),
            ),
            lang = AppLang.EN,
        )
        assertEquals("BEST 12,450", en.formattedBestLabel())
        assertTrue(en.formattedHeroStatsLine().contains("340 C"))
        assertTrue(en.formattedHeroStatsLine().contains("★ 14/24"))
        assertTrue(en.formattedHeroStatsLine().contains("DAY 4"))
        assertEquals("DAY 4 STREAK", en.formattedStreakHeader())
        assertEquals("2/3 DONE", en.formattedMissionBadge())
        assertEquals("BEST 840M", en.formattedBestDistance())

        val ro = en.copy(lang = AppLang.RO)
        assertTrue(ro.formattedBestLabel().startsWith("MAX "))
        assertTrue(ro.formattedHeroStatsLine().contains("ZIUA 4"))
        assertEquals("SERIE ZIUA 4", ro.formattedStreakHeader())
        assertEquals("2/3 GATA", ro.formattedMissionBadge())
        assertTrue(ro.formattedBestDistance().startsWith("MAX "))
    }
}
