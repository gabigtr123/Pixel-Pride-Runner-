package com.gabigtr123.pixelstride.nativealpha

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle
import android.widget.RemoteViews

/**
 * 4x2 Resizable Home Screen Widget: displays the player's equipped 16-bit Hero (+ Pet/Hat/Cape),
 * Best Score, Coin Bank, Odyssey Stars, Daily Streak, and one-tap PLAY / DAILY launch actions.
 */
class PixelStrideHeroWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
    ) {
        if (appWidgetIds.isEmpty()) return
        val snapshot = PixelStrideWidgets.loadSnapshot(context)
        updateWidgets(context, appWidgetManager, appWidgetIds, snapshot)
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle,
    ) {
        val snapshot = PixelStrideWidgets.loadSnapshot(context)
        updateWidgets(context, appWidgetManager, intArrayOf(appWidgetId), snapshot)
    }

    companion object {
        internal fun updateWidgets(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetIds: IntArray,
            snapshot: PixelStrideWidgetSnapshot,
        ) {
            val avatarBmp = runCatching { PixelStrideWidgets.renderHeroAvatarBitmap(snapshot) }.getOrNull()
            try {
                for (widgetId in appWidgetIds) {
                    val views = RemoteViews(context.packageName, R.layout.widget_hero_card)
                    views.setTextViewText(R.id.widget_hero_title, snapshot.hero.displayName)
                    views.setTextViewText(R.id.widget_hero_best, snapshot.formattedBestLabel())
                    views.setTextViewText(R.id.widget_hero_stats, snapshot.formattedHeroStatsLine())
                    views.setTextViewText(
                        R.id.widget_btn_play,
                        if (snapshot.lang == AppLang.RO) "▶ JOACĂ" else "▶ PLAY",
                    )
                    views.setTextViewText(
                        R.id.widget_btn_daily,
                        if (snapshot.lang == AppLang.RO) "⚡ ZILNIC" else "⚡ DAILY",
                    )

                    if (avatarBmp != null) {
                        views.setImageViewBitmap(R.id.widget_hero_avatar, avatarBmp)
                    } else {
                        views.setImageViewResource(R.id.widget_hero_avatar, R.mipmap.ic_launcher)
                    }

                    views.setOnClickPendingIntent(
                        R.id.widget_btn_play,
                        PixelStrideWidgets.buildLaunchPendingIntent(context, WidgetLaunchAction.PLAY_ENDLESS),
                    )
                    views.setOnClickPendingIntent(
                        R.id.widget_btn_daily,
                        PixelStrideWidgets.buildLaunchPendingIntent(context, WidgetLaunchAction.PLAY_DAILY),
                    )
                    views.setOnClickPendingIntent(
                        R.id.widget_hero_header,
                        PixelStrideWidgets.buildLaunchPendingIntent(context, WidgetLaunchAction.OPEN_ODYSSEY),
                    )

                    appWidgetManager.updateAppWidget(widgetId, views)
                }
            } finally {
                avatarBmp?.recycle()
            }
        }
    }
}
