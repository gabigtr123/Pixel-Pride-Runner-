package com.gabigtr123.pixelstride.nativealpha

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import java.util.Locale
import kotlin.math.sin

/**
 * Renders non-meta overlays and HUD screens: Title, Playing HUD (incl. Boss HUD & touch pads),
 * Pause, Game Over, Weather modal, Run Card modal, and Toast banners.
 */
internal class OverlayHudRenderer(
    private val ui: PixelUiToolkit,
) {
    private val activePillsBuilder = StringBuilder(48)
    private val hudScoreBuilder = StringBuilder(16)
    private val hudStatsBuilder = StringBuilder(40)

    companion object {
        private val HERO_ACTIONS = arrayOf(
            HeroId.STRIDE to UiAction.SELECT_HERO_STRIDE,
            HeroId.LILY to UiAction.SELECT_HERO_LILY,
            HeroId.KNIGHT to UiAction.SELECT_HERO_KNIGHT,
            HeroId.NINJA to UiAction.SELECT_HERO_NINJA,
            HeroId.ASTRO to UiAction.SELECT_HERO_ASTRO,
            HeroId.CUSTOM to UiAction.SELECT_HERO_CUSTOM,
        )
        private val MODE_ACTIONS = arrayOf(
            GameMode.ENDLESS to UiAction.SELECT_MODE_ENDLESS,
            GameMode.DAILY to UiAction.SELECT_MODE_DAILY,
            GameMode.HARDCORE to UiAction.SELECT_MODE_HARDCORE,
            GameMode.BOSS_RUSH to UiAction.SELECT_MODE_BOSS_RUSH,
        )
        private val THEME_OPTIONS = arrayOf(
            Triple(ThemeMode.CLASSIC, "CLASSIC", UiAction.SET_THEME_CLASSIC),
            Triple(ThemeMode.WINTER, "WINTER", UiAction.SET_THEME_WINTER),
            Triple(ThemeMode.CHRISTMAS, "XMAS", UiAction.SET_THEME_CHRISTMAS),
        )
        private val TOD_OPTIONS = arrayOf(
            TimeOfDayMode.AUTO to UiAction.SET_TOD_AUTO,
            TimeOfDayMode.DAY to UiAction.SET_TOD_DAY,
            TimeOfDayMode.NIGHT to UiAction.SET_TOD_NIGHT,
        )
        private val CITY_ACTIONS = arrayOf(
            UiAction.CITY_0,
            UiAction.CITY_1,
            UiAction.CITY_2,
            UiAction.CITY_3,
            UiAction.CITY_4,
            UiAction.CITY_5,
        )
        private val PRESET_CITY_LABELS = Array(WeatherService.PRESET_CITIES.size) { i ->
            WeatherService.PRESET_CITIES[i].name.uppercase(Locale.US)
        }
    }

    fun drawTitleOverlay(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        engine: GameEngine,
        meta: MetaProgressionManager,
        muted: Boolean,
        lang: AppLang,
    ) {
        val paint = ui.paint
        val strokePaint = ui.strokePaint
        val barDp = ui.hudDp(vw, vh)
        val safeW = (vw - leftSafe - rightSafe).coerceAtLeast(120f)
        val cx = leftSafe + safeW / 2f

        // Top HUD bar with crisp 8-bit pixel icons: STREAK | COINS SHOP | TROPHY | WEATHER | AUDIO (cutout-safe!)
        val isLandscape = vw > vh
        val h = 34f * barDp
        val gap = 4f * barDp
        val muteW = 42f * barDp
        val leftBarW = minOf(safeW - muteW - gap, 404f * barDp)
        val dailyW = leftBarW * 0.24f
        val shopW = leftBarW * 0.24f
        val trophyW = leftBarW * 0.17f
        val wxW = leftBarW - dailyW - shopW - trophyW - gap * 3f

        var bx = leftSafe
        val dailyRect = RectF(bx, topSafe, bx + dailyW, topSafe + h)
        ui.drawPixelButtonSecondary(
            c,
            dailyRect,
            "D${meta.streakDays} ${meta.completedDailyCount()}/3",
            7.0f * barDp,
            barDp,
            textColor = 0xFFFFE05C.toInt(),
            icon = PixelSprites.UiIcon.STREAK,
        )
        if (meta.hasUnclaimedDaily()) {
            paint.color = 0xFF78F0A8.toInt()
            c.drawRect(dailyRect.right - 8f * barDp, dailyRect.top + 3f * barDp, dailyRect.right - 2f * barDp, dailyRect.top + 9f * barDp, paint)
        }
        ui.buttons.add(
            HitButton(
                action = UiAction.OPEN_DAILY,
                rect = ui.expandHitRect(dailyRect, 44f * barDp, maxPadX = 2f * barDp, maxPadY = 5f * barDp),
                contentDescription = "Daily missions, day ${meta.streakDays} streak, ${meta.completedDailyCount()} of 3 completed",
            ),
        )

        bx += dailyW + gap
        val shopRect = RectF(bx, topSafe, bx + shopW, topSafe + h)
        val shopLabel = if (engine.totalCoins >= 10000) "${engine.totalCoins}" else "${engine.totalCoins}C"
        ui.drawPixelButtonSecondary(
            c,
            shopRect,
            shopLabel,
            7.2f * barDp,
            barDp,
            textColor = 0xFFFFF4A8.toInt(),
            icon = PixelSprites.UiIcon.COIN,
        )
        ui.buttons.add(
            HitButton(
                action = UiAction.OPEN_SHOP,
                rect = ui.expandHitRect(shopRect, 44f * barDp, maxPadX = 2f * barDp, maxPadY = 5f * barDp),
                contentDescription = "Shop, ${engine.totalCoins} coins",
            ),
        )

        bx += shopW + gap
        val trophyRect = RectF(bx, topSafe, bx + trophyW, topSafe + h)
        ui.drawPixelButtonSecondary(
            c,
            trophyRect,
            "${meta.unlockedTrophies.size}",
            7.6f * barDp,
            barDp,
            textColor = 0xFFFFE05C.toInt(),
            icon = PixelSprites.UiIcon.TROPHY,
        )
        if (meta.hasUnclaimedTrophy()) {
            paint.color = 0xFF78F0A8.toInt()
            c.drawRect(trophyRect.right - 8f * barDp, trophyRect.top + 3f * barDp, trophyRect.right - 2f * barDp, trophyRect.top + 9f * barDp, paint)
        }
        ui.buttons.add(
            HitButton(
                action = UiAction.OPEN_TROPHY,
                rect = ui.expandHitRect(trophyRect, 44f * barDp, maxPadX = 2f * barDp, maxPadY = 5f * barDp),
                contentDescription = "Trophy room, ${meta.unlockedTrophies.size} of ${ALL_ACHIEVEMENTS.size} unlocked",
            ),
        )

        bx += trophyW + gap
        val wxRect = RectF(bx, topSafe, bx + wxW, topSafe + h)
        val wxIcon = if (engine.christmasTheme) {
            PixelSprites.UiIcon.TREE
        } else {
            PixelSprites.weatherUiIcon(engine.effectiveWeather(), engine.nightFactor() >= 0.62f)
        }
        val wxBadge = if (engine.christmasTheme) "XMAS" else engine.weatherBadgeLabel()
        ui.drawPixelButtonSecondary(
            c,
            wxRect,
            wxBadge,
            6.8f * barDp,
            barDp,
            textColor = if (engine.christmasTheme) 0xFF78F0A8.toInt() else 0xFF78E8FF.toInt(),
            icon = wxIcon,
        )
        ui.buttons.add(
            HitButton(
                action = UiAction.OPEN_WEATHER,
                rect = ui.expandHitRect(wxRect, 44f * barDp, maxPadX = 2f * barDp, maxPadY = 5f * barDp),
                contentDescription = "Weather and theme, $wxBadge",
            ),
        )

        val muteRect = RectF(vw - rightSafe - muteW, topSafe, vw - rightSafe, topSafe + h)
        ui.drawPixelButtonSecondary(
            c,
            muteRect,
            "",
            7.5f * barDp,
            barDp,
            icon = if (muted) PixelSprites.UiIcon.SOUND_OFF else PixelSprites.UiIcon.SOUND_ON,
        )
        ui.buttons.add(
            HitButton(
                action = UiAction.TOGGLE_MUTE,
                rect = ui.expandHitRect(muteRect, 44f * barDp, maxPadX = 2f * barDp, maxPadY = 5f * barDp),
                contentDescription = if (muted) "Unmute audio" else "Mute audio",
            ),
        )

        val perkText = if (engine.hero == HeroId.CUSTOM) {
            Strings.tapCustomEdit(lang, engine.bestScore)
        } else {
            Strings.heroPerkLine(lang, engine.hero, engine.pet, engine.bestScore)
        }

        val bodyTop = topSafe + h + 8f * barDp
        val bodyAvailH = (vh - bodyTop - bottomSafe).coerceAtLeast(140f)
        val startPulseAlpha = (90f + 65f * sin(engine.elapsed * 4.5f)).toInt().coerceIn(30, 170)

        if (isLandscape) {
            // 2-column Landscape Arcade Deck: Left (Logo + Center-Stage START RUN + Perk) | Right (6 Heroes + 4 Modes)
            val ldp = minOf(safeW / 560f, bodyAvailH / 186f, ui.safeDensity() * 1.4f)
            val colGap = 14f * ldp
            val leftW = (safeW - colGap) * 0.44f
            val rightW = safeW - colGap - leftW
            val leftCx = leftSafe + leftW / 2f
            val rightLeft = leftSafe + leftW + colGap

            val logoW = minOf(leftW, 218f * ldp)
            val logoH = logoW * (116f / 420f)
            val startH = 44f * ldp
            val perkH = 19f * ldp
            val leftTopY = bodyTop + 4f * ldp

            drawTitleLogo(c, leftCx - logoW / 2f, leftTopY, logoW, logoH)

            val startY = leftTopY + logoH + 8f * ldp
            val startRect = RectF(leftSafe, startY, leftSafe + leftW, startY + startH)
            strokePaint.color = Color.argb(startPulseAlpha, 255, 224, 92)
            strokePaint.strokeWidth = 2.5f * ldp
            c.drawRect(startRect.left - 3f * ldp, startRect.top - 3f * ldp, startRect.right + 3f * ldp, startRect.bottom + 3f * ldp, strokePaint)
            val startLabel = Strings.startRun(lang)
            ui.drawPixelButtonPrimary(c, startRect, startLabel, 12f * ldp, ldp, icon = PixelSprites.UiIcon.PLAY_DARK)
            ui.buttons.add(HitButton(UiAction.START_RUN, startRect, contentDescription = startLabel))

            val perkY = startY + startH + 6f * ldp
            paint.color = 0xC0111324.toInt()
            c.drawRect(leftSafe, perkY, leftSafe + leftW, perkY + perkH, paint)
            ui.drawFittedText(c, perkText, leftCx, perkY + 13f * ldp, 7.2f * ldp, leftW - 8f * ldp, 0xFF78F0A8.toInt(), minMaxW = 24f)

            val heroRowH = 34f * ldp
            val heroRowGap = 5f * ldp
            val modeH = 30f * ldp
            val rightStackH = heroRowH * 2f + heroRowGap + 10f * ldp + modeH
            val rightTopY = bodyTop + (bodyAvailH - rightStackH) / 2f

            val heroGap = 4f * ldp
            val heroW = (rightW - heroGap * 2f) / 3f
            for (i in HERO_ACTIONS.indices) {
                val (hId, action) = HERO_ACTIONS[i]
                val col = i % 3
                val row = i / 3
                val rx = rightLeft + col * (heroW + heroGap)
                val ry = rightTopY + row * (heroRowH + heroRowGap)
                val rect = RectF(rx, ry, rx + heroW, ry + heroRowH)
                val selected = engine.hero == hId
                drawHeroPill(c, rect, hId, selected, engine.elapsed, engine.customHero, ldp)
                ui.buttons.add(
                    HitButton(
                        action = action,
                        rect = ui.expandHitRect(rect, 40f * ldp, maxPadX = 2f * ldp, maxPadY = 2f * ldp),
                        contentDescription = "Hero ${hId.displayName}, ${hId.perk}${if (selected) ", selected" else ""}",
                    ),
                )
            }

            val modeY = rightTopY + heroRowH * 2f + heroRowGap + 10f * ldp
            val modeGap = 4f * ldp
            val modeW = (rightW - modeGap * 3f) / 4f
            for (i in MODE_ACTIONS.indices) {
                val (m, action) = MODE_ACTIONS[i]
                val rx = rightLeft + i * (modeW + modeGap)
                val rect = RectF(rx, modeY, rx + modeW, modeY + modeH)
                val modeBest = engine.bestScoreForMode(m)
                val bestSub = if (modeBest > 0) formatCompactBest(modeBest) else null
                val selected = engine.mode == m
                ui.drawModePill(c, rect, m.shortLabel, selected, ldp, subLabel = bestSub)
                ui.buttons.add(
                    HitButton(
                        action = action,
                        rect = ui.expandHitRect(rect, 40f * ldp, maxPadX = 2f * ldp, maxPadY = 4f * ldp),
                        contentDescription = "Mode ${m.label}${if (selected) ", selected" else ""}",
                    ),
                )
            }
        } else {
            // Portrait Arcade Layout
            val dp = minOf(safeW / 344f, bodyAvailH / 380f, ui.safeDensity() * 1.4f)
            val logoW = minOf(safeW - 12f * dp, 316f * dp)
            val logoH = logoW * (116f / 420f)
            val logoY = bodyTop + 6f * dp
            drawTitleLogo(c, cx - logoW / 2f, logoY, logoW, logoH)

            val stackW = minOf(safeW - 6f * dp, 344f * dp)
            val startW = minOf(stackW, 296f * dp)
            val startH = 52f * dp
            val modeH = 28f * dp
            val heroRowH = 30f * dp
            val heroRowGap = 4f * dp
            val perkH = 20f * dp
            val deckH = startH + 12f * dp + modeH + 9f * dp + (heroRowH * 2f + heroRowGap) + 7f * dp + perkH

            val worldScale = minOf(vw / engine.worldWidth, vh / engine.worldHeight)
            val worldOffsetY = WorldRenderer.computeWorldOffsetY(vw, vh, true, engine, worldScale)
            val screenGroundY = worldOffsetY + engine.groundY * worldScale
            val minDeckTop = logoY + logoH + 12f * dp
            val maxDeckTop = (vh - bottomSafe - deckH - 8f * dp).coerceAtLeast(minDeckTop)
            val startY = (screenGroundY + 10f * dp).coerceIn(minDeckTop, maxDeckTop)

            // Center-stage START RUN button with subtle breathing gold rim
            val startRect = RectF(cx - startW / 2f, startY, cx + startW / 2f, startY + startH)
            strokePaint.color = Color.argb(startPulseAlpha, 255, 224, 92)
            strokePaint.strokeWidth = 2.5f * dp
            c.drawRect(startRect.left - 3.5f * dp, startRect.top - 3.5f * dp, startRect.right + 3.5f * dp, startRect.bottom + 3.5f * dp, strokePaint)
            val startLabel = Strings.startRun(lang)
            ui.drawPixelButtonPrimary(c, startRect, startLabel, 13.5f * dp, dp, icon = PixelSprites.UiIcon.PLAY_DARK)
            ui.buttons.add(HitButton(UiAction.START_RUN, startRect, contentDescription = startLabel))

            // 4 Game Mode pills right below START RUN
            val modeY = startY + startH + 12f * dp
            val modeGap = 5f * dp
            val modeW = (stackW - modeGap * 3f) / 4f
            for (i in MODE_ACTIONS.indices) {
                val (m, action) = MODE_ACTIONS[i]
                val rx = cx - stackW / 2f + i * (modeW + modeGap)
                val rect = RectF(rx, modeY, rx + modeW, modeY + modeH)
                val modeBest = engine.bestScoreForMode(m)
                val bestSub = if (modeBest > 0) formatCompactBest(modeBest) else null
                val selected = engine.mode == m
                ui.drawModePill(c, rect, m.shortLabel, selected, dp, subLabel = bestSub)
                ui.buttons.add(
                    HitButton(
                        action = action,
                        rect = ui.expandHitRect(rect, 38f * dp, maxPadX = 2f * dp, maxPadY = 3.5f * dp),
                        contentDescription = "Mode ${m.label}${if (selected) ", selected" else ""}",
                    ),
                )
            }

            // 6-Hero selector grid (2 rows x 3 cols)
            val heroTopY = modeY + modeH + 9f * dp
            val heroGap = 4f * dp
            val heroW = (stackW - heroGap * 2f) / 3f
            for (i in HERO_ACTIONS.indices) {
                val (hId, action) = HERO_ACTIONS[i]
                val col = i % 3
                val row = i / 3
                val rx = cx - stackW / 2f + col * (heroW + heroGap)
                val ry = heroTopY + row * (heroRowH + heroRowGap)
                val rect = RectF(rx, ry, rx + heroW, ry + heroRowH)
                val selected = engine.hero == hId
                drawHeroPill(c, rect, hId, selected, engine.elapsed, engine.customHero, dp)
                ui.buttons.add(
                    HitButton(
                        action = action,
                        rect = ui.expandHitRect(rect, 38f * dp, maxPadX = 2f * dp, maxPadY = 2f * dp),
                        contentDescription = "Hero ${hId.displayName}, ${hId.perk}${if (selected) ", selected" else ""}",
                    ),
                )
            }

            // Hero Perk & Best Score strip
            val perkY = heroTopY + heroRowH * 2f + heroRowGap + 7f * dp
            val perkW = minOf(stackW, 320f * dp)
            paint.color = 0xC0111324.toInt()
            c.drawRect(cx - perkW / 2f, perkY, cx + perkW / 2f, perkY + perkH, paint)
            ui.drawFittedText(c, perkText, cx, perkY + 13.5f * dp, 8f * dp, perkW - 10f * dp, 0xFF78F0A8.toInt(), minMaxW = 24f)
        }
    }

    fun drawWeatherModal(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        engine: GameEngine,
        lang: AppLang,
    ) {
        val frame = ui.drawModalFrame(
            c = c,
            vw = vw,
            vh = vh,
            topSafe = topSafe,
            bottomSafe = bottomSafe,
            leftSafe = leftSafe,
            rightSafe = rightSafe,
            designW = 336f,
            designH = 396f,
            scrimColor = 0xC80B0D1A.toInt(),
            innerPadH = 16f,
            registerModalRect = true,
            title = Strings.weatherTitle(lang),
            titleSize = 11f,
            titleColor = 0xFF78E8FF.toInt(),
            titleYOffset = 32f,
            titleMaxW = 336f - 72f,
            closeAction = UiAction.CLOSE_WEATHER,
            closeDescription = "Close weather menu",
            closeLeftOffset = 46f,
        )
        val dp = frame.dp
        val cx = frame.cx
        val topY = frame.topY
        val innerW = frame.innerW
        val leftX = frame.leftX
        val displayPaint = ui.displayPaint

        // Section 0: Seasonal Theme (CLASSIC / WINTER / XMAS)
        var curY = topY + 56f * dp
        displayPaint.textAlign = Paint.Align.LEFT
        displayPaint.textSize = 8.2f * dp
        displayPaint.color = 0xFFFFE05C.toInt()
        c.drawText(if (lang == AppLang.RO) "TEMA SEZONIERA" else "SEASONAL THEME", leftX, curY, displayPaint)
        curY += 7f * dp
        val themeW = (innerW - 12f * dp) / 3f
        for (i in THEME_OPTIONS.indices) {
            val (mode, label, act) = THEME_OPTIONS[i]
            val r = RectF(leftX + i * (themeW + 6f * dp), curY, leftX + i * (themeW + 6f * dp) + themeW, curY + 30f * dp)
            val icon = when (mode) {
                ThemeMode.CLASSIC -> PixelSprites.UiIcon.SUN
                ThemeMode.WINTER -> PixelSprites.UiIcon.SNOW
                ThemeMode.CHRISTMAS -> PixelSprites.UiIcon.TREE
            }
            val accent = if (mode == ThemeMode.CHRISTMAS) 0xFF78F0A8.toInt() else 0xFFFFE05C.toInt()
            val selected = engine.themeMode == mode
            ui.drawModePill(c, r, label, selected, dp, icon = icon, accentColor = accent)
            ui.buttons.add(
                HitButton(
                    action = act,
                    rect = ui.expandHitRect(r, 38f * dp, maxPadX = 2.5f * dp, maxPadY = 3f * dp),
                    contentDescription = "Theme $label${if (selected) ", selected" else ""}",
                ),
            )
        }

        // Section 1: Day / Night Cycle
        curY += 44f * dp
        displayPaint.textAlign = Paint.Align.LEFT
        displayPaint.textSize = 8.2f * dp
        displayPaint.color = 0xFFFFE05C.toInt()
        c.drawText("DAY / NIGHT CYCLE", leftX, curY, displayPaint)
        curY += 7f * dp
        val todW = (innerW - 12f * dp) / 3f
        for (i in TOD_OPTIONS.indices) {
            val (tod, act) = TOD_OPTIONS[i]
            val r = RectF(leftX + i * (todW + 6f * dp), curY, leftX + i * (todW + 6f * dp) + todW, curY + 30f * dp)
            val selected = engine.timeOfDayMode == tod
            ui.drawModePill(c, r, tod.label, selected, dp)
            ui.buttons.add(
                HitButton(
                    action = act,
                    rect = ui.expandHitRect(r, 38f * dp, maxPadX = 2.5f * dp, maxPadY = 3f * dp),
                    contentDescription = "Time of day ${tod.label}${if (selected) ", selected" else ""}",
                ),
            )
        }

        // Section 2: Weather Condition (AUTO + 5 Manual presets)
        curY += 44f * dp
        displayPaint.textAlign = Paint.Align.LEFT
        displayPaint.textSize = 8.2f * dp
        displayPaint.color = 0xFFFFE05C.toInt()
        c.drawText("WEATHER ENGINE", leftX, curY, displayPaint)
        curY += 7f * dp
        val wxColW = (innerW - 10f * dp) / 3f
        for (i in 0 until 6) {
            val col = i % 3
            val row = i / 3
            val rx = leftX + col * (wxColW + 5f * dp)
            val ry = curY + row * 33f * dp
            val r = RectF(rx, ry, rx + wxColW, ry + 28f * dp)
            val label: String
            val active: Boolean
            val act: UiAction
            when (i) {
                0 -> {
                    label = "AUTO"
                    active = engine.weatherSource == WeatherSource.AUTO
                    act = UiAction.SET_WX_AUTO
                }
                1 -> {
                    label = "SUN"
                    active = engine.weatherSource == WeatherSource.MANUAL && engine.manualWeather == WeatherCondition.CLEAR
                    act = UiAction.SET_WX_CLEAR
                }
                2 -> {
                    label = "RAIN"
                    active = engine.weatherSource == WeatherSource.MANUAL && engine.manualWeather == WeatherCondition.RAIN
                    act = UiAction.SET_WX_RAIN
                }
                3 -> {
                    label = "STORM"
                    active = engine.weatherSource == WeatherSource.MANUAL && engine.manualWeather == WeatherCondition.STORM
                    act = UiAction.SET_WX_STORM
                }
                4 -> {
                    label = "SNOW"
                    active = engine.weatherSource == WeatherSource.MANUAL && engine.manualWeather == WeatherCondition.SNOW
                    act = UiAction.SET_WX_SNOW
                }
                else -> {
                    label = "FOG"
                    active = engine.weatherSource == WeatherSource.MANUAL && engine.manualWeather == WeatherCondition.FOG
                    act = UiAction.SET_WX_FOG
                }
            }
            ui.drawModePill(c, r, label, active, dp)
            ui.buttons.add(
                HitButton(
                    action = act,
                    rect = ui.expandHitRect(r, 36f * dp, maxPadX = 2f * dp, maxPadY = 2f * dp),
                    contentDescription = "Weather $label${if (active) ", selected" else ""}",
                ),
            )
        }

        // Section 3: Live Open-Meteo GPS Sync + 6 Preset Cities (clean 3x2 grid!)
        curY += 76f * dp
        displayPaint.textAlign = Paint.Align.LEFT
        displayPaint.textSize = 8.2f * dp
        displayPaint.color = 0xFFFFE05C.toInt()
        c.drawText("LIVE SYNC (OPEN-METEO)", leftX, curY, displayPaint)
        curY += 7f * dp

        val gpsRect = RectF(leftX, curY, leftX + innerW, curY + 36f * dp)
        ui.drawPixelButtonPrimary(c, gpsRect, "DETECT DEVICE GPS", 9.5f * dp, dp)
        ui.buttons.add(HitButton(UiAction.DETECT_GPS_WEATHER, gpsRect, contentDescription = "Detect device GPS weather"))

        // Preset Cities (3x2 full grid)
        curY += 43f * dp
        val cityW = (innerW - 8f * dp) / 3f
        for (i in WeatherService.PRESET_CITIES.indices) {
            if (i >= CITY_ACTIONS.size) break
            val col = i % 3
            val row = i / 3
            val rx = leftX + col * (cityW + 4f * dp)
            val ry = curY + row * 33f * dp
            val r = RectF(rx, ry, rx + cityW, ry + 28f * dp)
            val city = WeatherService.PRESET_CITIES[i]
            val active = engine.weatherSource == WeatherSource.LIVE && engine.liveLocationName == city.label
            ui.drawModePill(c, r, PRESET_CITY_LABELS[i], active, dp)
            ui.buttons.add(
                HitButton(
                    action = CITY_ACTIONS[i],
                    rect = ui.expandHitRect(r, 36f * dp, maxPadX = 2f * dp, maxPadY = 2f * dp),
                    contentDescription = "Sync weather for ${city.name}${if (active) ", selected" else ""}",
                ),
            )
        }

        // Status line
        val status = engine.weatherStatusMsg ?: if (engine.weatherSource == WeatherSource.LIVE && engine.liveWeather != null) {
            "${engine.liveLocationName}: ${engine.liveWeather!!.label} ${engine.liveTemperatureC ?: ""}C"
        } else {
            "Tap GPS or pick a city for real-time weather!"
        }
        ui.drawFittedText(c, status, cx, frame.panelRect.bottom - 14f * dp, 9.0f * dp, innerW, 0xFF78F0A8.toInt(), minMaxW = 24f)
    }

    fun drawPlayingHud(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        engine: GameEngine,
        muted: Boolean,
        lang: AppLang,
        leftHanded: Boolean,
        showTouchButtons: Boolean,
    ) {
        val paint = ui.paint
        val displayPaint = ui.displayPaint
        val uiPaint = ui.uiPaint
        val dp = ui.hudDp(vw, vh)
        val isLandscape = vw > vh
        val safeW = (vw - leftSafe - rightSafe).coerceAtLeast(1f)
        val hudLeft = leftSafe + 8f * dp
        val hudRight = vw - rightSafe - 4f * dp
        val hudCx = leftSafe + safeW / 2f

        // Top-left Score + Level + Hearts (zero per-frame String allocations via StringBuilders!)
        hudScoreBuilder.setLength(0)
        hudScoreBuilder.append(engine.score.toInt())
        displayPaint.textAlign = Paint.Align.LEFT
        displayPaint.textSize = 16f * dp
        displayPaint.color = 0xFF0F1120.toInt()
        c.drawText(hudScoreBuilder, 0, hudScoreBuilder.length, hudLeft + 2.5f * dp, topSafe + 24.5f * dp, displayPaint)
        displayPaint.color = 0xFFFFFFFF.toInt()
        c.drawText(hudScoreBuilder, 0, hudScoreBuilder.length, hudLeft, topSafe + 22f * dp, displayPaint)

        hudStatsBuilder.setLength(0)
        hudStatsBuilder.append("LV ").append(engine.level).append(" · ").append(engine.distance.toInt()).append("M · ").append(engine.runCoins).append('C')
        uiPaint.textAlign = Paint.Align.LEFT
        uiPaint.textSize = 11f * dp
        // 1.5dp drop shadow ensures crisp contrast over bright Winter / Sunlit skies!
        uiPaint.color = 0xFF0F1120.toInt()
        c.drawText(hudStatsBuilder, 0, hudStatsBuilder.length, hudLeft + 1.5f * dp, topSafe + 43.5f * dp, uiPaint)
        uiPaint.color = 0xFFFFE05C.toInt()
        c.drawText(hudStatsBuilder, 0, hudStatsBuilder.length, hudLeft, topSafe + 42f * dp, uiPaint)

        // Crisp pixel heart sprites + hollow 8-bit sockets in HUD!
        for (i in 0 until engine.maxHp) {
            val hx = hudLeft + i * 22f * dp
            val hy = topSafe + 50f * dp
            if (i < engine.hp) {
                PixelSprites.drawCollectible(c, CollectibleType.HEART, hx, hy, 1.8f * dp, 0f)
            } else {
                PixelSprites.drawUiIcon(c, PixelSprites.UiIcon.HEART_EMPTY, hx, hy, 1.8f * dp)
            }
        }
        if (engine.hasShield) {
            val sx = hudLeft + engine.maxHp * 22f * dp + 4f * dp
            PixelSprites.drawCollectible(c, CollectibleType.SHIELD, sx, topSafe + 49f * dp, 1.6f * dp, 0f)
        }

        activePillsBuilder.setLength(0)
        if (engine.turboTimer > 0f) activePillsBuilder.append("TURBO")
        if (engine.doubleScoreTimer > 0f) {
            if (activePillsBuilder.isNotEmpty()) activePillsBuilder.append(" · ")
            activePillsBuilder.append("2X")
        }
        if (engine.magnetTimer > 0f) {
            if (activePillsBuilder.isNotEmpty()) activePillsBuilder.append(" · ")
            activePillsBuilder.append("MAGNET")
        }
        if (engine.slowMoTimer > 0f) {
            if (activePillsBuilder.isNotEmpty()) activePillsBuilder.append(" · ")
            activePillsBuilder.append("SLOW")
        }
        if (activePillsBuilder.isNotEmpty()) {
            uiPaint.textSize = 10f * dp
            uiPaint.color = 0xFF0F1120.toInt()
            c.drawText(activePillsBuilder, 0, activePillsBuilder.length, hudLeft + 1.5f * dp, topSafe + 81.5f * dp, uiPaint)
            uiPaint.color = 0xFF78E8FF.toInt()
            c.drawText(activePillsBuilder, 0, activePillsBuilder.length, hudLeft, topSafe + 80f * dp, uiPaint)
        }

        // Combo Multiplier pill + shrinking timer bar (94dp wide so "x8 COMBO" fits with generous padding!)
        if (engine.combo > 1 && engine.comboTimer > 0f) {
            val cbLabel = "x${engine.combo} COMBO"
            val cbW = 94f * dp
            val cbH = 26f * dp
            val cbX = hudRight - cbW
            val cbY = topSafe + 44f * dp
            ui.drawBorderedRect(c, RectF(cbX, cbY, cbX + cbW, cbY + cbH), 0xE0141830.toInt(), 0xFFFFE05C.toInt(), 2f * dp)
            val fillFrac = (engine.comboTimer / 3.2f).coerceIn(0f, 1f)
            paint.color = 0xFF0A0C18.toInt()
            c.drawRect(cbX + 3f * dp, cbY + cbH - 6f * dp, cbX + cbW - 3f * dp, cbY + cbH - 2.5f * dp, paint)
            paint.color = 0xFFFFB838.toInt()
            c.drawRect(cbX + 3f * dp, cbY + cbH - 6f * dp, cbX + 3f * dp + (cbW - 6f * dp) * fillFrac, cbY + cbH - 2.5f * dp, paint)
            ui.drawFittedText(
                c = c,
                text = cbLabel,
                x = cbX + cbW / 2f,
                y = cbY + (cbH - 6f * dp) / 2f,
                baseSize = 8.2f * dp,
                maxW = cbW - 10f * dp,
                color = 0xFFFFF4A8.toInt(),
                useDisplayFont = true,
                align = Paint.Align.CENTER,
                verticalCenter = true,
            )
        }

        // Top-center Boss HUD Bar (drops below top HUD row whenever safeW/dp < 520f so it never collides with score!)
        var bannerTopY = topSafe + (if (activePillsBuilder.isNotEmpty()) 92f else 78f) * dp
        val bossInlineTop = isLandscape && (safeW / dp) >= 520f
        engine.activeBoss?.let { boss ->
            val bossW = minOf(safeW - 24f * dp, 214f * dp).coerceAtLeast(80f)
            val bossH = 26f * dp
            val bossX = hudCx - bossW / 2f
            val bossY = if (bossInlineTop) topSafe + 4f * dp else bannerTopY
            ui.drawBorderedRect(
                c,
                RectF(bossX, bossY, bossX + bossW, bossY + bossH),
                0xE6121526.toInt(),
                if (boss.enraged) 0xFFFF38C8.toInt() else 0xFFFF5068.toInt(),
                2f * dp,
            )

            val bossTitle = if (boss.enraged) "${boss.kind.displayName} (ENRAGED)" else boss.kind.displayName
            ui.drawFittedText(
                c = c,
                text = bossTitle,
                x = hudCx,
                y = bossY + 11.5f * dp,
                baseSize = 7.2f * dp,
                maxW = bossW - 12f * dp,
                color = if (boss.enraged) 0xFFFF88E8.toInt() else 0xFFFFB0BC.toInt(),
                useDisplayFont = true,
            )

            // Segmented HP bar
            val segGap = 2.5f * dp
            val segCount = boss.maxHp.coerceAtLeast(1)
            val barLeft = bossX + 6f * dp
            val barTotalW = bossW - 12f * dp
            val segW = (barTotalW - segGap * (segCount - 1)) / segCount
            for (s in 0 until segCount) {
                val sx = barLeft + s * (segW + segGap)
                paint.color = if (s < boss.hp) {
                    if (boss.enraged) 0xFFFF38C8.toInt() else 0xFFFF4868.toInt()
                } else {
                    0xFF222846.toInt()
                }
                c.drawRect(sx, bossY + 16f * dp, sx + segW, bossY + bossH - 4f * dp, paint)
            }
            bannerTopY = if (!bossInlineTop) {
                bossY + bossH + 6f * dp
            } else {
                maxOf(bannerTopY, bossY + bossH + 8f * dp)
            }
        }

        // Retro Level-Up / Biome / Boss / Daily Seed Banner (shifts cleanly below activePills & Boss HUD!)
        engine.bannerText?.let { bTxt ->
            if (engine.bannerTimer > 0f) {
                val bW = minOf(safeW - 16f * dp, 268f * dp).coerceAtLeast(80f)
                val bH = 28f * dp
                val bX = hudCx - bW / 2f
                val bY = bannerTopY
                ui.drawBorderedRect(c, RectF(bX, bY, bX + bW, bY + bH), 0xE6121526.toInt(), engine.bannerColor, 2f * dp)
                ui.drawFittedText(
                    c = c,
                    text = bTxt,
                    x = hudCx,
                    y = bY + bH / 2f,
                    baseSize = 9.2f * dp,
                    maxW = bW - 12f * dp,
                    color = engine.bannerColor,
                    useDisplayFont = true,
                    align = Paint.Align.CENTER,
                    verticalCenter = true,
                    minMaxW = 24f,
                )
            }
        }

        // Top-right Pause & Audio buttons with crisp 8-bit pixel icons!
        val pauseRect = RectF(hudRight - 40f * dp, topSafe, hudRight, topSafe + 38f * dp)
        val muteRect = RectF(hudRight - 86f * dp, topSafe, hudRight - 46f * dp, topSafe + 38f * dp)
        ui.drawPixelButtonSecondary(c, pauseRect, "", 11f * dp, dp, icon = PixelSprites.UiIcon.PAUSE)
        ui.drawPixelButtonSecondary(
            c,
            muteRect,
            "",
            9f * dp,
            dp,
            icon = if (muted) PixelSprites.UiIcon.SOUND_OFF else PixelSprites.UiIcon.SOUND_ON,
        )
        ui.buttons.add(
            HitButton(
                action = UiAction.TOGGLE_PAUSE,
                rect = ui.expandHitRect(pauseRect, 44f * dp, maxPadX = 3f * dp, maxPadY = 4f * dp),
                contentDescription = "Pause game",
            ),
        )
        ui.buttons.add(
            HitButton(
                action = UiAction.TOGGLE_MUTE,
                rect = ui.expandHitRect(muteRect, 44f * dp, maxPadX = 3f * dp, maxPadY = 4f * dp),
                contentDescription = if (muted) "Unmute audio" else "Mute audio",
            ),
        )

        // Bottom touch pads (hidden when user toggles BTNS OFF; compact & translucent in Landscape via direct paint alpha!)
        if (showTouchButtons) {
            val padW = (if (isLandscape) 88f else 108f) * dp
            val padH = (if (isLandscape) 46f else 56f) * dp
            val padY = vh - bottomSafe - padH
            val leftPadX = leftSafe + 6f * dp
            val rightPadX = vw - rightSafe - 6f * dp - padW
            val leftRect = RectF(leftPadX, padY, leftPadX + padW, padY + padH)
            val rightRect = RectF(rightPadX, padY, rightPadX + padW, padY + padH)
            val duckRect = if (leftHanded) rightRect else leftRect
            val jumpRect = if (leftHanded) leftRect else rightRect

            val padAlpha = if (isLandscape) 185 else 255
            val btnTextSz = (if (isLandscape) 10f else 11.5f) * dp
            val duckLabel = Strings.duckBtn(lang)
            val jumpLabel = Strings.jumpBtn(lang)
            ui.drawPixelButtonSecondary(c, duckRect, duckLabel, btnTextSz, dp, alpha = padAlpha)
            ui.drawPixelButtonPrimary(c, jumpRect, jumpLabel, btnTextSz + 0.5f * dp, dp, alpha = padAlpha)
            ui.buttons.add(HitButton(UiAction.DUCK_BTN, duckRect, contentDescription = duckLabel))
            ui.buttons.add(HitButton(UiAction.JUMP_BTN, jumpRect, contentDescription = jumpLabel))
        }
    }

    fun drawPauseOverlay(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        musicMuted: Boolean,
        sfxMuted: Boolean,
        hapticsEnabled: Boolean,
        swipeEnabled: Boolean,
        lang: AppLang,
        leftHanded: Boolean,
        showTouchButtons: Boolean,
    ) {
        val frame = ui.drawModalFrame(
            c = c,
            vw = vw,
            vh = vh,
            topSafe = topSafe,
            bottomSafe = bottomSafe,
            leftSafe = leftSafe,
            rightSafe = rightSafe,
            designW = 308f,
            designH = 332f,
            scrimColor = 0xB80B0D1A.toInt(),
            innerPadH = 16f,
            registerModalRect = true,
            title = Strings.paused(lang),
            titleSize = 17f,
            titleColor = 0xFFFFE05C.toInt(),
            titleYOffset = 34f,
            titleAlign = Paint.Align.CENTER,
        )
        val dp = frame.dp
        val topY = frame.topY
        val innerW = frame.innerW
        val leftX = frame.leftX

        val btnH = 38f * dp
        val resumeRect = RectF(leftX, topY + 52f * dp, leftX + innerW, topY + 52f * dp + btnH)
        val restartRect = RectF(leftX, topY + 98f * dp, leftX + innerW, topY + 98f * dp + btnH)
        val titleRect = RectF(leftX, topY + 144f * dp, leftX + innerW, topY + 144f * dp + btnH)

        val resumeLabel = Strings.resume(lang)
        val restartLabel = Strings.restart(lang)
        val titleLabel = Strings.title(lang)
        ui.drawPixelButtonPrimary(c, resumeRect, resumeLabel, 11.5f * dp, dp, icon = PixelSprites.UiIcon.PLAY_DARK)
        ui.drawPixelButtonSecondary(c, restartRect, restartLabel, 10.5f * dp, dp, icon = PixelSprites.UiIcon.RESTART)
        ui.drawPixelButtonSecondary(c, titleRect, titleLabel, 10.5f * dp, dp, icon = PixelSprites.UiIcon.HOME)
        ui.buttons.add(HitButton(UiAction.RESUME, resumeRect, contentDescription = resumeLabel))
        ui.buttons.add(HitButton(UiAction.RESTART, restartRect, contentDescription = restartLabel))
        ui.buttons.add(HitButton(UiAction.TITLE, titleRect, contentDescription = titleLabel))

        // Row 1 toggles: MUS, SFX, VIB, SWIPE
        val row1Y = topY + 194f * dp
        val toggleGap = 5f * dp
        val toggle4W = (innerW - toggleGap * 3f) / 4f
        val row1Labels = arrayOf(
            if (musicMuted) "MUS OFF" else "MUS ON",
            if (sfxMuted) "SFX OFF" else "SFX ON",
            if (hapticsEnabled) "VIB ON" else "VIB OFF",
            if (swipeEnabled) "SWIPE" else "NO SWP",
        )
        val row1On = booleanArrayOf(!musicMuted, !sfxMuted, hapticsEnabled, swipeEnabled)
        val row1Actions = arrayOf(UiAction.TOGGLE_MUSIC, UiAction.TOGGLE_SFX, UiAction.TOGGLE_HAPTICS, UiAction.TOGGLE_SWIPE)
        val row1Descs = arrayOf(
            if (musicMuted) "Music off, tap to enable" else "Music on, tap to mute",
            if (sfxMuted) "Sound effects off, tap to enable" else "Sound effects on, tap to mute",
            if (hapticsEnabled) "Haptics on, tap to disable" else "Haptics off, tap to enable",
            if (swipeEnabled) "Swipe controls on, tap to disable" else "Swipe controls off, tap to enable",
        )
        for (i in 0 until 4) {
            val rx = leftX + i * (toggle4W + toggleGap)
            val r = RectF(rx, row1Y, rx + toggle4W, row1Y + 32f * dp)
            ui.drawModePill(c, r, row1Labels[i], row1On[i], dp)
            ui.buttons.add(
                HitButton(
                    action = row1Actions[i],
                    rect = ui.expandHitRect(r, 40f * dp, maxPadX = 2.5f * dp, maxPadY = 3.5f * dp),
                    contentDescription = row1Descs[i],
                ),
            )
        }

        // Row 2 toggles: BTNS ON/OFF (binary on/off), L-HAND/R-HAND & LANG (neutral cyan selector pills!)
        val row2Y = topY + 234f * dp
        val toggle3W = (innerW - toggleGap * 2f) / 3f
        val btnsRect = RectF(leftX, row2Y, leftX + toggle3W, row2Y + 32f * dp)
        ui.drawModePill(c, btnsRect, if (showTouchButtons) "BTNS ON" else "BTNS OFF", showTouchButtons, dp)
        ui.buttons.add(
            HitButton(
                action = UiAction.TOGGLE_TOUCH_BTNS,
                rect = ui.expandHitRect(btnsRect, 40f * dp, maxPadX = 2.5f * dp, maxPadY = 3.5f * dp),
                contentDescription = if (showTouchButtons) "Touch buttons on, tap to hide" else "Touch buttons hidden, tap to show",
            ),
        )

        val handRect = RectF(leftX + (toggle3W + toggleGap), row2Y, leftX + (toggle3W + toggleGap) + toggle3W, row2Y + 32f * dp)
        ui.drawModePill(c, handRect, if (leftHanded) "L-HAND" else "R-HAND", true, dp, accentColor = 0xFF78E8FF.toInt())
        ui.buttons.add(
            HitButton(
                action = UiAction.TOGGLE_LEFT_HAND,
                rect = ui.expandHitRect(handRect, 40f * dp, maxPadX = 2.5f * dp, maxPadY = 3.5f * dp),
                contentDescription = if (leftHanded) "Left-handed controls, tap to switch" else "Right-handed controls, tap to switch",
            ),
        )

        val langRect = RectF(leftX + 2f * (toggle3W + toggleGap), row2Y, leftX + innerW, row2Y + 32f * dp)
        ui.drawModePill(c, langRect, "LANG: ${lang.code}", true, dp, accentColor = 0xFF78E8FF.toInt())
        ui.buttons.add(
            HitButton(
                action = UiAction.TOGGLE_LANG,
                rect = ui.expandHitRect(langRect, 40f * dp, maxPadX = 2.5f * dp, maxPadY = 3.5f * dp),
                contentDescription = "Language ${lang.code}, tap to switch",
            ),
        )

        // Row 3: Clipboard Save Code Export / Import
        val row3Y = topY + 276f * dp
        val halfW = (innerW - toggleGap) / 2f
        val exportRect = RectF(leftX, row3Y, leftX + halfW, row3Y + 34f * dp)
        val importRect = RectF(leftX + halfW + toggleGap, row3Y, leftX + innerW, row3Y + 34f * dp)
        val exportLabel = Strings.exportSave(lang)
        val importLabel = Strings.importSave(lang)
        ui.drawPixelButtonSecondary(c, exportRect, exportLabel, 7.5f * dp, dp, textColor = 0xFF78E8FF.toInt())
        ui.drawPixelButtonSecondary(c, importRect, importLabel, 7.5f * dp, dp, textColor = 0xFF78F0A8.toInt())
        ui.buttons.add(
            HitButton(
                action = UiAction.EXPORT_SAVE,
                rect = ui.expandHitRect(exportRect, 42f * dp, maxPadX = 2.5f * dp, maxPadY = 3.5f * dp),
                contentDescription = exportLabel,
            ),
        )
        ui.buttons.add(
            HitButton(
                action = UiAction.IMPORT_SAVE,
                rect = ui.expandHitRect(importRect, 42f * dp, maxPadX = 2.5f * dp, maxPadY = 3.5f * dp),
                contentDescription = importLabel,
            ),
        )
    }

    fun drawGameOverOverlay(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        engine: GameEngine,
        meta: MetaProgressionManager,
        lang: AppLang,
    ) {
        val snap = engine.lastRun
        val hasTrophy = meta.newlyUnlockedTrophies.isNotEmpty()
        val hasNewBest = snap?.isNewBest == true
        val basePanelH = if (hasTrophy && hasNewBest) 368f else 352f
        val frame = ui.drawModalFrame(
            c = c,
            vw = vw,
            vh = vh,
            topSafe = topSafe,
            bottomSafe = bottomSafe,
            leftSafe = leftSafe,
            rightSafe = rightSafe,
            designW = 330f,
            designH = basePanelH,
            scrimColor = 0xC80B0D1A.toInt(),
            innerPadH = 16f,
            registerModalRect = false,
            title = Strings.runOver(lang),
            titleSize = 16f,
            titleColor = 0xFFFF6878.toInt(),
            titleYOffset = 40f,
            titleAlign = Paint.Align.CENTER,
        )
        val dp = frame.dp
        val cx = frame.cx
        val topY = frame.topY
        val innerW = frame.innerW
        val panelRect = frame.panelRect
        val paint = ui.paint
        val uiPaint = ui.uiPaint

        var badgeY = topY + 60f * dp
        if (hasNewBest) {
            ui.drawFittedText(
                c = c,
                text = Strings.newBest(lang),
                x = cx,
                y = badgeY,
                baseSize = 8.5f * dp,
                maxW = innerW,
                color = 0xFF78F0A8.toInt(),
                useDisplayFont = true,
            )
            badgeY += 16f * dp
        }
        if (hasTrophy) {
            val extra = meta.newlyUnlockedTrophies.size - 1
            val rawT = Strings.trophyUnlocked(lang, meta.newlyUnlockedTrophies.first().title)
            val tText = if (extra > 0) "$rawT (+$extra)" else rawT
            uiPaint.textAlign = Paint.Align.LEFT
            uiPaint.textSize = 9.5f * dp
            uiPaint.color = 0xFFFFE05C.toInt()
            val iconS = 1.15f * dp
            val iconW = 10f * iconS
            val gapW = 5f * dp
            var tw = uiPaint.measureText(tText)
            val maxTextW = (innerW - iconW - gapW).coerceAtLeast(40f)
            if (tw > maxTextW && tw > 0f) {
                uiPaint.textSize *= (maxTextW / tw)
                tw = uiPaint.measureText(tText)
            }
            val startX = cx - (iconW + gapW + tw) / 2f
            PixelSprites.drawUiIcon(c, PixelSprites.UiIcon.TROPHY, startX, badgeY - 10f * dp, iconS)
            c.drawText(tText, startX + iconW + gapW, badgeY, uiPaint)
            badgeY += 14f * dp
        }

        // 3-stat readout row (auto-fitted & comma-formatted so high scores never overlap!)
        val statY = maxOf(topY + 86f * dp, badgeY + 12f * dp)
        paint.color = 0xFF303A68.toInt()
        c.drawRect(panelRect.left + 16f * dp, statY - 12f * dp, panelRect.right - 16f * dp, statY - 10f * dp, paint)
        c.drawRect(panelRect.left + 16f * dp, statY + 42f * dp, panelRect.right - 16f * dp, statY + 44f * dp, paint)

        val colW = innerW / 3f
        val scoreNum = snap?.score ?: engine.score.toInt()
        val bestNum = snap?.bestScore ?: engine.bestScore
        val distNum = snap?.distance ?: 0
        val cols = listOf(
            Triple(Strings.score(lang), String.format(Locale.US, "%,d", scoreNum), 0xFFFFFFFF.toInt()),
            Triple(Strings.best(lang), String.format(Locale.US, "%,d", bestNum), 0xFFFFE05C.toInt()),
            Triple(Strings.dist(lang), "${String.format(Locale.US, "%,d", distNum)}M", 0xFF78E8FF.toInt()),
        )
        for (i in cols.indices) {
            val colCx = panelRect.left + 16f * dp + colW * (i + 0.5f)
            uiPaint.textAlign = Paint.Align.CENTER
            uiPaint.textSize = 9.5f * dp
            uiPaint.color = 0xFFA2B0D8.toInt()
            c.drawText(cols[i].first, colCx, statY + 6f * dp, uiPaint)
            ui.drawFittedText(
                c = c,
                text = cols[i].second,
                x = colCx,
                y = statY + 30f * dp,
                baseSize = 13f * dp,
                maxW = colW - 6f * dp,
                color = cols[i].third,
                useDisplayFont = true,
                minMaxW = 24f,
            )
        }

        ui.drawFittedText(
            c = c,
            text = Strings.runStatsSummary(lang, snap?.coins ?: 0, snap?.stomps ?: 0, snap?.bossesDefeated ?: 0),
            x = cx,
            y = statY + 65f * dp,
            baseSize = 10.8f * dp,
            maxW = innerW,
            color = 0xFFE4EAF8.toInt(),
            minMaxW = 24f,
        )

        val cardLabel = Strings.viewCard(lang)
        val retryLabel = Strings.tryAgain(lang)
        val titleLabel = Strings.title(lang)
        val cardBtnRect = RectF(cx - innerW / 2f, statY + 80f * dp, cx + innerW / 2f, statY + 124f * dp)
        ui.drawPixelButtonSecondary(c, cardBtnRect, cardLabel, 9f * dp, dp, textColor = 0xFFFFE05C.toInt())
        ui.buttons.add(HitButton(UiAction.VIEW_RUN_CARD, cardBtnRect, contentDescription = cardLabel))

        val retryRect = RectF(cx - innerW / 2f, statY + 136f * dp, cx + innerW / 2f, statY + 184f * dp)
        val titleRect = RectF(cx - innerW / 2f, statY + 196f * dp, cx + innerW / 2f, statY + 236f * dp)
        ui.drawPixelButtonPrimary(c, retryRect, retryLabel, 12.5f * dp, dp, icon = PixelSprites.UiIcon.PLAY_DARK)
        ui.drawPixelButtonSecondary(c, titleRect, titleLabel, 11f * dp, dp, icon = PixelSprites.UiIcon.HOME)
        ui.buttons.add(HitButton(UiAction.RESTART, retryRect, contentDescription = retryLabel))
        ui.buttons.add(HitButton(UiAction.TITLE, titleRect, contentDescription = titleLabel))
    }

    fun drawRunCardModal(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        preview: Bitmap?,
        lang: AppLang,
    ) {
        val isLandscape = vw > vh
        val aspect = 640f / 900f
        val shareLabel = Strings.sharePng(lang)
        val saveLabel = Strings.savePng(lang)
        val backLabel = Strings.backToSummary(lang)
        val strokePaint = ui.strokePaint

        if (isLandscape) {
            // 2-column side-by-side Landscape layout: Card preview on left | Large action buttons on right!
            val frame = ui.drawModalFrame(
                c = c,
                vw = vw,
                vh = vh,
                topSafe = topSafe,
                bottomSafe = bottomSafe,
                leftSafe = leftSafe,
                rightSafe = rightSafe,
                designW = 480f,
                designH = 316f,
                scrimColor = 0xDC0B0D1A.toInt(),
                innerPadH = 16f,
                registerModalRect = true,
                closeAction = UiAction.CLOSE_RUN_CARD,
                closeDescription = "Close run card",
            )
            val dp = frame.dp
            val topY = frame.topY
            val panelW = frame.panelW
            val panelH = frame.panelH
            val panelRect = frame.panelRect

            val imgAvailH = panelH - 28f * dp
            val imgAvailW = panelW * 0.48f - 20f * dp
            val drawH = minOf(imgAvailH, imgAvailW / aspect)
            val drawW = drawH * aspect
            val imgLeft = panelRect.left + 16f * dp + (imgAvailW - drawW) / 2f
            val imgTop = topY + (panelH - drawH) / 2f
            val imgRect = RectF(imgLeft, imgTop, imgLeft + drawW, imgTop + drawH)
            if (preview != null && !preview.isRecycled) {
                c.drawBitmap(preview, null, imgRect, ui.bmpPaint)
                strokePaint.color = 0xFF121324.toInt()
                strokePaint.strokeWidth = 2f * dp
                c.drawRect(imgRect, strokePaint)
            }

            val rightX = panelRect.left + panelW * 0.50f
            val rightW = panelRect.right - 16f * dp - rightX
            ui.drawShadowDisplayText(
                c,
                "RUN CARD",
                rightX,
                topY + 34f * dp,
                12.5f * dp,
                0xFFFFE05C.toInt(),
                dp,
                Paint.Align.LEFT,
                maxW = rightW - 42f * dp,
            )

            val btnTop = topY + 70f * dp
            val shareRect = RectF(rightX, btnTop, rightX + rightW, btnTop + 50f * dp)
            val saveRect = RectF(rightX, btnTop + 64f * dp, rightX + rightW, btnTop + 114f * dp)
            val backRect = RectF(rightX, btnTop + 132f * dp, rightX + rightW, btnTop + 178f * dp)
            ui.drawPixelButtonPrimary(c, shareRect, shareLabel, 10.5f * dp, dp)
            ui.drawPixelButtonSecondary(c, saveRect, saveLabel, 10.5f * dp, dp, textColor = 0xFFFFE05C.toInt())
            ui.drawPixelButtonSecondary(c, backRect, backLabel, 8.5f * dp, dp, textColor = 0xFFD0DCFA.toInt())
            ui.buttons.add(HitButton(UiAction.SHARE_CARD, shareRect, contentDescription = shareLabel))
            ui.buttons.add(HitButton(UiAction.SAVE_CARD, saveRect, contentDescription = saveLabel))
            ui.buttons.add(HitButton(UiAction.CLOSE_RUN_CARD, backRect, contentDescription = backLabel))
        } else {
            val frame = ui.drawModalFrame(
                c = c,
                vw = vw,
                vh = vh,
                topSafe = topSafe,
                bottomSafe = bottomSafe,
                leftSafe = leftSafe,
                rightSafe = rightSafe,
                designW = 330f,
                designH = 512f,
                scrimColor = 0xDC0B0D1A.toInt(),
                innerPadH = 14f,
                registerModalRect = true,
                closeAction = UiAction.CLOSE_RUN_CARD,
                closeDescription = "Close run card",
            )
            val dp = frame.dp
            val cx = frame.cx
            val topY = frame.topY
            val panelW = frame.panelW
            val panelH = frame.panelH
            val innerW = frame.innerW

            // Preview bitmap inside modal (preserving 640:900 aspect ratio with clearance above bottom button shadow)
            val imgAvailH = panelH - 160f * dp
            val imgAvailW = panelW - 28f * dp
            val drawH = minOf(imgAvailH, imgAvailW / aspect)
            val drawW = drawH * aspect
            val imgRect = RectF(cx - drawW / 2f, topY + 46f * dp, cx + drawW / 2f, topY + 46f * dp + drawH)
            if (preview != null && !preview.isRecycled) {
                c.drawBitmap(preview, null, imgRect, ui.bmpPaint)
                strokePaint.color = 0xFF121324.toInt()
                strokePaint.strokeWidth = 2f * dp
                c.drawRect(imgRect, strokePaint)
            }

            // SHARE PNG + SAVE PNG row
            val btnRowY = imgRect.bottom + 12f * dp
            val halfW = (innerW - 10f * dp) / 2f
            val shareRect = RectF(cx - innerW / 2f, btnRowY, cx - innerW / 2f + halfW, btnRowY + 42f * dp)
            val saveRect = RectF(cx + 5f * dp, btnRowY, cx + innerW / 2f, btnRowY + 42f * dp)
            ui.drawPixelButtonPrimary(c, shareRect, shareLabel, 9.5f * dp, dp)
            ui.drawPixelButtonSecondary(c, saveRect, saveLabel, 9.5f * dp, dp, textColor = 0xFFFFE05C.toInt())
            ui.buttons.add(HitButton(UiAction.SHARE_CARD, shareRect, contentDescription = shareLabel))
            ui.buttons.add(HitButton(UiAction.SAVE_CARD, saveRect, contentDescription = saveLabel))

            // Back button rendered with Press Start 2P (where '←' is natively supported!)
            val backRect = RectF(cx - innerW / 2f, btnRowY + 50f * dp, cx + innerW / 2f, btnRowY + 84f * dp)
            ui.drawPixelButtonSecondary(c, backRect, backLabel, 8f * dp, dp, textColor = 0xFFD0DCFA.toInt())
            ui.buttons.add(HitButton(UiAction.CLOSE_RUN_CARD, backRect, contentDescription = backLabel))
        }
    }

    fun drawToast(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        msg: String,
    ) {
        val dp = ui.hudDp(vw, vh).coerceAtLeast(0.75f)
        val safeW = ui.safeAvailSpan(vw, leftSafe, rightSafe, 0f)
        val cx = (leftSafe + (vw - leftSafe - rightSafe) / 2f).coerceIn(safeW / 2f, (vw - safeW / 2f).coerceAtLeast(safeW / 2f))
        val w = minOf(safeW - 16f * dp, 324f * dp).coerceAtLeast(minOf(safeW, 120f))
        val h = 34f * dp
        val y = (vh - bottomSafe - 24f * dp).coerceIn(topSafe + h / 2f + 8f * dp, (vh - h / 2f - 4f).coerceAtLeast(topSafe + h / 2f))
        val rect = RectF(cx - w / 2f, y - h / 2f, cx + w / 2f, y + h / 2f)
        ui.drawBorderedRect(c, rect, 0xEE142A26.toInt(), 0xFF78F0A8.toInt(), 2f * dp)
        ui.drawFittedText(
            c = c,
            text = msg,
            x = rect.centerX(),
            y = rect.centerY(),
            baseSize = 10.5f * dp,
            maxW = w - 16f * dp,
            color = 0xFF78F0A8.toInt(),
            useDisplayFont = false,
            align = Paint.Align.CENTER,
            verticalCenter = true,
            minMaxW = 24f,
        )
    }

    /**
     * Coordinate-for-coordinate native port of PixelStrideTitleLogo (420x116 viewBox) from PixelIcons.tsx.
     */
    private fun drawTitleLogo(c: Canvas, x: Float, y: Float, w: Float, h: Float) {
        val paint = ui.paint
        val displayPaint = ui.displayPaint
        val sx = w / 420f
        val sy = h / 116f
        c.save()
        c.translate(x, y)
        c.scale(sx, sy)

        // Stepped 8-bit dark border crest
        paint.color = 0xFF121324.toInt()
        c.drawRect(52f, 10f, 368f, 18f, paint)
        c.drawRect(44f, 18f, 376f, 104f, paint)
        c.drawRect(52f, 104f, 368f, 112f, paint)

        // Inner navy cartridge plaque
        paint.color = 0xFF1A2246.toInt()
        c.drawRect(56f, 16f, 364f, 100f, paint)
        c.drawRect(50f, 22f, 370f, 94f, paint)
        // Bevel top highlight & bottom shade
        paint.color = 0xFF465C9E.toInt()
        c.drawRect(56f, 16f, 364f, 20f, paint)
        paint.color = 0xFF0F142C.toInt()
        c.drawRect(56f, 96f, 364f, 100f, paint)

        // Flowing crimson scarf tails on left & right
        paint.color = 0xFF121324.toInt()
        c.drawRect(18f, 42f, 46f, 52f, paint)
        c.drawRect(8f, 50f, 30f, 60f, paint)
        paint.color = 0xFFE83B48.toInt()
        c.drawRect(20f, 44f, 48f, 50f, paint)
        paint.color = 0xFFC42438.toInt()
        c.drawRect(10f, 52f, 32f, 58f, paint)

        paint.color = 0xFF121324.toInt()
        c.drawRect(374f, 42f, 402f, 52f, paint)
        c.drawRect(390f, 50f, 412f, 60f, paint)
        paint.color = 0xFFE83B48.toInt()
        c.drawRect(372f, 44f, 400f, 50f, paint)
        paint.color = 0xFFC42438.toInt()
        c.drawRect(388f, 52f, 410f, 58f, paint)

        // Golden corner pixel rivets
        paint.color = 0xFFFFD872.toInt()
        c.drawRect(58f, 24f, 63f, 29f, paint)
        c.drawRect(357f, 24f, 362f, 29f, paint)
        c.drawRect(58f, 87f, 63f, 92f, paint)
        c.drawRect(357f, 87f, 362f, 92f, paint)

        // PIXEL (gold) + STRIDE (cream) with hard 4px stepped shadow
        displayPaint.textAlign = Paint.Align.CENTER
        displayPaint.textSize = 30f
        displayPaint.color = 0xFF0B0D1A.toInt()
        c.drawText("PIXEL", 214f, 60f, displayPaint)
        displayPaint.color = 0xFFFFE05C.toInt()
        c.drawText("PIXEL", 210f, 56f, displayPaint)

        displayPaint.textSize = 28f
        displayPaint.color = 0xFF0B0D1A.toInt()
        c.drawText("STRIDE", 214f, 94f, displayPaint)
        displayPaint.color = 0xFFF8F6EE.toInt()
        c.drawText("STRIDE", 210f, 90f, displayPaint)

        c.restore()
    }

    private fun drawHeroPill(
        c: Canvas,
        rect: RectF,
        hero: HeroId,
        selected: Boolean,
        animTime: Float,
        customHero: CustomHeroConfig,
        dp: Float,
    ) {
        val paint = ui.paint
        paint.color = 0xFF0A0C18.toInt()
        c.drawRect(rect.left, rect.top + 3.5f * dp, rect.right, rect.bottom + 3.5f * dp, paint)
        ui.drawBorderedRect(
            c,
            rect,
            if (selected) 0xFF1F2952.toInt() else 0xE6141830.toInt(),
            if (selected) 0xFFFFE05C.toInt() else 0xFF6B79A8.toInt(),
            (if (selected) 3f else 2f) * dp,
        )

        val spScale = 1.25f * dp
        val spX = rect.left + 5f * dp
        val spY = rect.centerY() - (19f * spScale) / 2f
        PixelSprites.drawHero(
            c,
            hero,
            spX,
            spY,
            spScale,
            onGround = true,
            ducking = false,
            animTime = if (selected) animTime else 0f,
            custom = customHero,
        )

        ui.drawFittedText(
            c = c,
            text = hero.displayName,
            x = spX + 21f * dp,
            y = rect.centerY(),
            baseSize = 7f * dp,
            maxW = rect.right - (spX + 21f * dp) - 4f * dp,
            color = if (selected) 0xFFFFF4A8.toInt() else 0xFFC8D2EE.toInt(),
            useDisplayFont = true,
            align = Paint.Align.LEFT,
            verticalCenter = true,
            minMaxW = 14f,
        )
    }

    private fun formatCompactBest(score: Int): String = when {
        score >= 100_000 -> "${score / 1000}K"
        score >= 1_000 -> "${score / 1000}.${(score % 1000) / 100}K"
        else -> "$score"
    }
}
