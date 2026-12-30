package com.gabigtr123.pixelstride.nativealpha

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import java.text.NumberFormat
import java.util.Locale

enum class WidgetLaunchAction(
    val intentAction: String,
    val requestCode: Int,
) {
    PLAY_ENDLESS("com.gabigtr123.pixelstride.ACTION_WIDGET_PLAY", 4101),
    PLAY_DAILY("com.gabigtr123.pixelstride.ACTION_WIDGET_DAILY", 4102),
    OPEN_MISSIONS("com.gabigtr123.pixelstride.ACTION_WIDGET_MISSIONS", 4103),
    OPEN_ODYSSEY("com.gabigtr123.pixelstride.ACTION_WIDGET_ODYSSEY", 4104);

    companion object {
        const val EXTRA_WIDGET_ACTION = "com.gabigtr123.pixelstride.EXTRA_WIDGET_ACTION"

        fun fromIntent(intent: Intent?): WidgetLaunchAction? {
            if (intent == null) return null
            val fromExtra = intent.getStringExtra(EXTRA_WIDGET_ACTION)
            val fromAction = intent.action
            return entries.firstOrNull {
                it.intentAction == fromExtra || it.intentAction == fromAction || it.name == fromExtra
            }
        }

        fun fromRaw(raw: String?): WidgetLaunchAction? {
            if (raw.isNullOrBlank()) return null
            return entries.firstOrNull { it.intentAction == raw || it.name.equals(raw, ignoreCase = true) }
        }
    }
}

data class PixelStrideWidgetSnapshot(
    val bestScore: Int,
    val bestDistance: Int,
    val totalCoins: Int,
    val hero: HeroId,
    val customHero: CustomHeroConfig,
    val hat: HatId,
    val cape: CapeId,
    val pet: PetId,
    val streakDays: Int,
    val odysseyStars: Int,
    val odysseyMaxStars: Int,
    val missionsDone: Int,
    val missionsTotal: Int,
    val missionLines: List<String>,
    val lang: AppLang,
) {
    fun formattedBestLabel(): String {
        val nf = NumberFormat.getIntegerInstance(if (lang == AppLang.RO) Locale.forLanguageTag("ro-RO") else Locale.US)
        val prefix = if (lang == AppLang.RO) "MAX" else "BEST"
        return "$prefix ${nf.format(bestScore.coerceAtLeast(0))}"
    }

    fun formattedHeroStatsLine(): String {
        val nf = NumberFormat.getIntegerInstance(if (lang == AppLang.RO) Locale.forLanguageTag("ro-RO") else Locale.US)
        val coinUnit = if (lang == AppLang.RO) "M" else "C"
        val dayPrefix = if (lang == AppLang.RO) "ZIUA" else "DAY"
        return "${nf.format(totalCoins.coerceAtLeast(0))} $coinUnit · ★ $odysseyStars/$odysseyMaxStars · $dayPrefix ${streakDays.coerceAtLeast(1)}"
    }

    fun formattedStreakHeader(): String {
        val day = streakDays.coerceAtLeast(1)
        return if (lang == AppLang.RO) "SERIE ZIUA $day" else "DAY $day STREAK"
    }

    fun formattedMissionBadge(): String {
        val suffix = if (lang == AppLang.RO) "GATA" else "DONE"
        return "$missionsDone/$missionsTotal $suffix"
    }

    fun formattedBestDistance(): String {
        val nf = NumberFormat.getIntegerInstance(if (lang == AppLang.RO) Locale.forLanguageTag("ro-RO") else Locale.US)
        val prefix = if (lang == AppLang.RO) "MAX" else "BEST"
        return "$prefix ${nf.format(bestDistance.coerceAtLeast(0))}M"
    }

    companion object {
        const val PREFS_NAME = "pixel_stride_native_v4"

        fun formatMissionLine(item: DailyMissionItem): String {
            val mark = if (item.completed) "✓" else "○"
            val capped = item.progress.coerceIn(0, item.target.coerceAtLeast(1))
            return if (item.completed) {
                "$mark ${item.title}"
            } else {
                "$mark ${item.title} ($capped/${item.target})"
            }
        }

        fun fromPrefs(prefs: SharedPreferences): PixelStrideWidgetSnapshot {
            val meta = MetaProgressionManager(prefs, readOnly = true)
            val bestScore = prefs.getInt("best_score", 0).coerceAtLeast(0)
            val bestDistance = prefs.getInt("best_distance", 0).coerceAtLeast(0)
            val totalCoins = prefs.getInt("total_coins", 0).coerceAtLeast(0)
            val rawHero = prefs.getString("hero_name", null)
            val parsedHero = HeroId.entries.firstOrNull { it.name == rawHero } ?: HeroId.STRIDE
            val hero = if (meta.isHeroOwned(parsedHero)) parsedHero else HeroId.STRIDE
            val rawPet = prefs.getString("pet_name", null)
            val pet = PetId.entries.firstOrNull { it.name == rawPet } ?: PetId.NONE
            val rawLang = prefs.getString("lang_name", null)
            val lang = AppLang.entries.firstOrNull { it.name == rawLang } ?: AppLang.defaultForLocale()

            val missions = meta.dailyMissions
            val doneCount = missions.count { it.completed }
            val lines = missions.take(3).map { formatMissionLine(it) }

            return PixelStrideWidgetSnapshot(
                bestScore = bestScore,
                bestDistance = bestDistance,
                totalCoins = totalCoins,
                hero = hero,
                customHero = meta.customHero,
                hat = meta.equippedHat,
                cape = meta.equippedCape,
                pet = pet,
                streakDays = meta.streakDays.coerceAtLeast(1),
                odysseyStars = meta.totalOdysseyStars(),
                odysseyMaxStars = OdysseyCampaign.STAGE_COUNT * 3,
                missionsDone = doneCount,
                missionsTotal = missions.size.coerceAtLeast(1),
                missionLines = lines,
                lang = lang,
            )
        }
    }
}

internal object PixelStrideWidgets {
    fun loadSnapshot(context: Context): PixelStrideWidgetSnapshot {
        val prefs = context.applicationContext.getSharedPreferences(
            PixelStrideWidgetSnapshot.PREFS_NAME,
            Context.MODE_PRIVATE,
        )
        return PixelStrideWidgetSnapshot.fromPrefs(prefs)
    }

    fun buildLaunchPendingIntent(context: Context, action: WidgetLaunchAction): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).apply {
            this.action = action.intentAction
            putExtra(WidgetLaunchAction.EXTRA_WIDGET_ACTION, action.intentAction)
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP,
            )
        }
        return PendingIntent.getActivity(
            context,
            action.requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    /**
     * Renders the player's currently equipped 16-bit pixel-art Hero (with Hat, Cape, Custom palette,
     * and Pet Companion) onto a crisp transparent 112x112 Bitmap for the Home Screen Hero Widget.
     */
    fun renderHeroAvatarBitmap(snapshot: PixelStrideWidgetSnapshot): Bitmap {
        val size = 112
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val paint = Paint().apply { isAntiAlias = false }

        // Soft dark grounding shadow beneath feet
        paint.color = 0x66060814
        c.drawRect(24f, 94f, 88f, 102f, paint)

        val heroScale = 4.2f
        val heroX = if (snapshot.pet != PetId.NONE) 32f else 22f
        val heroY = 98f - 18.7f * heroScale
        PixelSprites.drawHero(
            canvas = c,
            hero = snapshot.hero,
            x = heroX,
            y = heroY,
            scale = heroScale,
            onGround = true,
            ducking = false,
            animTime = 0f,
            custom = snapshot.customHero,
            hat = snapshot.hat,
            cape = snapshot.cape,
        )

        if (snapshot.pet != PetId.NONE) {
            val petY = when (snapshot.pet) {
                PetId.FOX, PetId.CYBER_CAT -> 70f
                else -> 30f
            }
            PixelSprites.drawPet(c, snapshot.pet, 6f, petY, 2.8f)
        }

        return bmp
    }

    private val widgetExecutor = java.util.concurrent.Executors.newSingleThreadExecutor { runnable ->
        Thread(runnable, "PixelStrideWidgetRefresh").apply { isDaemon = true }
    }

    /**
     * Runs a widget BroadcastReceiver update on [widgetExecutor] and guarantees [pendingResult]
     * is finished even if the task throws or submission fails.
     */
    fun runWidgetTaskAsync(
        pendingResult: android.content.BroadcastReceiver.PendingResult?,
        task: () -> Unit,
    ) {
        val submitted = runCatching {
            widgetExecutor.execute {
                try {
                    runCatching(task)
                } finally {
                    pendingResult?.finish()
                }
            }
        }.isSuccess
        if (!submitted) {
            pendingResult?.finish()
        }
    }

    /**
     * Refreshes all pinned Pixel Stride Home Screen Widgets off the Main Thread
     * (zero-cost no-op when none are pinned; loads snapshot at most once).
     */
    fun requestUpdateAll(context: Context) {
        val appCtx = context.applicationContext
        runCatching {
            widgetExecutor.execute {
                runCatching {
                    val mgr = AppWidgetManager.getInstance(appCtx) ?: return@runCatching
                    val heroIds = mgr.getAppWidgetIds(ComponentName(appCtx, PixelStrideHeroWidgetProvider::class.java))
                    val dailyIds = mgr.getAppWidgetIds(ComponentName(appCtx, PixelStrideDailyWidgetProvider::class.java))
                    if (heroIds.isEmpty() && dailyIds.isEmpty()) return@runCatching
                    val snapshot = loadSnapshot(appCtx)
                    if (heroIds.isNotEmpty()) {
                        PixelStrideHeroWidgetProvider.updateWidgets(appCtx, mgr, heroIds, snapshot)
                    }
                    if (dailyIds.isNotEmpty()) {
                        PixelStrideDailyWidgetProvider.updateWidgets(appCtx, mgr, dailyIds, snapshot)
                    }
                }
            }
        }
    }
}
