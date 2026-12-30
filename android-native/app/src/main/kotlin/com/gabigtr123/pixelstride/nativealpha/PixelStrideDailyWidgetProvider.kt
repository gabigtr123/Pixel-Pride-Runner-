package com.gabigtr123.pixelstride.nativealpha

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews

/**
 * 2x2 Resizable Home Screen Widget: displays Daily Streak, Today's Daily Missions progress,
 * Best Distance, and direct tap actions to jump into Missions or start a quick Run.
 */
class PixelStrideDailyWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
    ) {
        if (appWidgetIds.isEmpty()) return
        val appCtx = context.applicationContext
        val ids = appWidgetIds.copyOf()
        val pending = goAsync()
        PixelStrideWidgets.runWidgetTaskAsync(pending) {
            val snapshot = PixelStrideWidgets.loadSnapshot(appCtx)
            updateWidgets(appCtx, appWidgetManager, ids, snapshot)
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle,
    ) {
        val appCtx = context.applicationContext
        val pending = goAsync()
        PixelStrideWidgets.runWidgetTaskAsync(pending) {
            val snapshot = PixelStrideWidgets.loadSnapshot(appCtx)
            updateWidgets(appCtx, appWidgetManager, intArrayOf(appWidgetId), snapshot)
        }
    }

    companion object {
        internal fun updateWidgets(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetIds: IntArray,
            snapshot: PixelStrideWidgetSnapshot,
        ) {
            for (widgetId in appWidgetIds) {
                val views = RemoteViews(context.packageName, R.layout.widget_daily_streak)
                views.setTextViewText(R.id.widget_daily_streak, snapshot.formattedStreakHeader())
                views.setTextViewText(R.id.widget_daily_count, snapshot.formattedMissionBadge())
                views.setTextViewText(R.id.widget_daily_dist, snapshot.formattedBestDistance())
                views.setTextViewText(
                    R.id.widget_daily_run_btn,
                    if (snapshot.lang == AppLang.RO) "▶ START" else "▶ RUN",
                )

                val m1 = snapshot.missionLines.getOrNull(0)
                val m2 = snapshot.missionLines.getOrNull(1)
                val m3 = snapshot.missionLines.getOrNull(2)

                if (m1 != null) {
                    views.setViewVisibility(R.id.widget_daily_m1, View.VISIBLE)
                    views.setTextViewText(R.id.widget_daily_m1, m1)
                } else {
                    views.setViewVisibility(R.id.widget_daily_m1, View.GONE)
                }

                if (m2 != null) {
                    views.setViewVisibility(R.id.widget_daily_m2, View.VISIBLE)
                    views.setTextViewText(R.id.widget_daily_m2, m2)
                } else {
                    views.setViewVisibility(R.id.widget_daily_m2, View.GONE)
                }

                val opts = appWidgetManager.getAppWidgetOptions(widgetId)
                val minHeightDp = opts.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110)
                if (m3 != null && minHeightDp >= 145) {
                    views.setViewVisibility(R.id.widget_daily_m3, View.VISIBLE)
                    views.setTextViewText(R.id.widget_daily_m3, m3)
                } else {
                    views.setViewVisibility(R.id.widget_daily_m3, View.GONE)
                }

                views.setOnClickPendingIntent(
                    R.id.widget_daily_body,
                    PixelStrideWidgets.buildLaunchPendingIntent(context, WidgetLaunchAction.OPEN_MISSIONS),
                )
                views.setOnClickPendingIntent(
                    R.id.widget_daily_streak,
                    PixelStrideWidgets.buildLaunchPendingIntent(context, WidgetLaunchAction.OPEN_MISSIONS),
                )
                views.setOnClickPendingIntent(
                    R.id.widget_daily_run_btn,
                    PixelStrideWidgets.buildLaunchPendingIntent(context, WidgetLaunchAction.PLAY_ENDLESS),
                )

                appWidgetManager.updateAppWidget(widgetId, views)
            }
        }
    }
}
