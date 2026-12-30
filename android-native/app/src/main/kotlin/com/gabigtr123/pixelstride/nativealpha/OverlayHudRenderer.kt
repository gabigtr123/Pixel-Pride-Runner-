package com.gabigtr123.pixelstride.nativealpha

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import java.util.Locale
import kotlin.math.roundToInt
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
    private val hudRect = RectF()
    private val hudPauseRect = RectF()
    private val hudMuteRect = RectF()
    private val hudToggle3dRect = RectF()
    private val hudLeftPadRect = RectF()
    private val hudRightPadRect = RectF()
    private val hudDashPadRect = RectF()
    private val hudPauseHitRect = RectF()
    private val hudMuteHitRect = RectF()
    private val hudToggle3dHitRect = RectF()
    private val hudDashHitRect = RectF()

    private val hudPauseButton = HitButton(UiAction.TOGGLE_PAUSE, hudPauseHitRect, contentDescription = "Pause game")
    private val hudMuteButtonOn = HitButton(UiAction.TOGGLE_MUTE, hudMuteHitRect, contentDescription = "Unmute audio")
    private val hudMuteButtonOff = HitButton(UiAction.TOGGLE_MUTE, hudMuteHitRect, contentDescription = "Mute audio")
    private val hudToggle3dButton2D = HitButton(UiAction.TOGGLE_3D, hudToggle3dHitRect, contentDescription = "Switch to 3D mode beta")
    private val hudToggle3dButton3D = HitButton(UiAction.TOGGLE_3D, hudToggle3dHitRect, contentDescription = "Switch to 2D mode")
    private val hudDashButtonReady = HitButton(UiAction.DASH_BTN, hudDashHitRect, contentDescription = "Air dash, ready")
    private val hudDashButtonCooling = HitButton(UiAction.DASH_BTN, hudDashHitRect, contentDescription = "Air dash, recharging")
    private var hudPadsLang: AppLang? = null
    private var hudPadsLeftHanded: Boolean? = null
    private var hudDuckButton: HitButton? = null
    private var hudJumpButton: HitButton? = null

    companion object {
        private val HERO_ACTIONS = arrayOf(
            HeroId.STRIDE to UiAction.SELECT_HERO_STRIDE,
            HeroId.LILY to UiAction.SELECT_HERO_LILY,
            HeroId.KNIGHT to UiAction.SELECT_HERO_KNIGHT,
            HeroId.NINJA to UiAction.SELECT_HERO_NINJA,
            HeroId.ASTRO to UiAction.SELECT_HERO_ASTRO,
            HeroId.VOLT to UiAction.BUY_HERO,
            HeroId.GOLEM to UiAction.BUY_HERO,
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
            Triple(ThemeMode.NEON, "NEON", UiAction.SET_THEME_NEON),
            Triple(ThemeMode.PLASTIC, "BRICK", UiAction.SET_THEME_PLASTIC),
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

        private fun heroShortLabel(hero: HeroId): String = when (hero) {
            HeroId.VOLT -> "VOLT"
            HeroId.GOLEM -> "GOLEM"
            else -> hero.displayName
        }

        private fun relicShortTag(relic: RelicId): String = when (relic) {
            RelicId.VAMPIRIC_BOOTS -> "VAMP"
            RelicId.CHAIN_LIGHTNING -> "ARC"
            RelicId.ZERO_G_THRUSTERS -> "0-G"
            RelicId.MIDAS_MAGNET -> "MIDAS"
            RelicId.GLASS_CANNON -> "GLASS"
            RelicId.CHRONO_SHIELD -> "CHRON"
            RelicId.BOUNCY_SOLE -> "BOUNC"
            RelicId.CLOSE_CALL_KING -> "CLOSE"
            RelicId.PET_OVERCLOCK -> "PET+"
            RelicId.SHOCKWAVE_SLAM -> "SLAM"
            RelicId.COMBO_KEEPER -> "COMBO"
            RelicId.LUCKY_CLOVER -> "LUCK"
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

        // Top HUD bar with crisp 8-bit pixel icons: STREAK | COINS SHOP | TROPHY | WEATHER | 3D | AUDIO (cutout-safe!)
        val isLandscape = vw > vh
        val h = 34f * barDp
        val gap = 4f * barDp
        val muteW = 38f * barDp
        val title3dW = 42f * barDp
        val leftBarW = minOf(safeW - muteW - title3dW - gap * 2f, 380f * barDp)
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
        val title3dRect = RectF(muteRect.left - gap - title3dW, topSafe, muteRect.left - gap, topSafe + h)
        ui.drawPixelButtonSecondary(
            c,
            title3dRect,
            if (engine.render3D) "3D" else "2D",
            7.6f * barDp,
            barDp,
            textColor = if (engine.render3D) 0xFF78FAFF.toInt() else 0xFFFFE05C.toInt(),
        )
        ui.buttons.add(
            HitButton(
                action = UiAction.TOGGLE_3D,
                rect = ui.expandHitRect(title3dRect, 44f * barDp, maxPadX = 2f * barDp, maxPadY = 5f * barDp),
                contentDescription = if (engine.render3D) "3D Voxel Mode enabled, tap for 2D" else "Enable 3D Voxel Mode Beta",
            ),
        )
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
        val challengeLabel = Strings.challenge(lang)

        if (isLandscape) {
            // 2-column Landscape Arcade Deck: Left (Logo + START RUN + CHALLENGE + Perk) | Right (8 Heroes + 4 Modes)
            val ldp = minOf(safeW / 580f, bodyAvailH / 186f, ui.safeDensity() * 1.4f)
            val colGap = 12f * ldp
            val leftW = (safeW - colGap) * 0.42f
            val rightW = safeW - colGap - leftW
            val leftCx = leftSafe + leftW / 2f
            val rightLeft = leftSafe + leftW + colGap

            val logoW = minOf(leftW, 214f * ldp)
            val logoH = logoW * (116f / 420f)
            val startH = 44f * ldp
            val perkH = 19f * ldp
            val leftTopY = bodyTop + 4f * ldp

            drawTitleLogo(c, leftCx - logoW / 2f, leftTopY, logoW, logoH)

            val startY = leftTopY + logoH + 8f * ldp
            val startGap = 6f * ldp
            val chalW = (leftW * 0.36f).coerceIn(66f * ldp, 96f * ldp)
            val startW = leftW - chalW - startGap
            val startRect = RectF(leftSafe, startY, leftSafe + startW, startY + startH)
            strokePaint.color = Color.argb(startPulseAlpha, 255, 224, 92)
            strokePaint.strokeWidth = 2.5f * ldp
            c.drawRect(startRect.left - 3f * ldp, startRect.top - 3f * ldp, startRect.right + 3f * ldp, startRect.bottom + 3f * ldp, strokePaint)
            val startLabel = Strings.startRun(lang)
            ui.drawPixelButtonPrimary(c, startRect, startLabel, 11f * ldp, ldp, icon = PixelSprites.UiIcon.PLAY_DARK)
            ui.buttons.add(HitButton(UiAction.START_RUN, startRect, contentDescription = startLabel))

            val chalRect = RectF(startRect.right + startGap, startY, leftSafe + leftW, startY + startH)
            ui.drawPixelButtonSecondary(
                c,
                chalRect,
                challengeLabel,
                7.6f * ldp,
                ldp,
                textColor = 0xFF78E8FF.toInt(),
                icon = PixelSprites.UiIcon.CHALLENGE,
            )
            ui.buttons.add(
                HitButton(
                    action = UiAction.IMPORT_CHALLENGE,
                    rect = chalRect,
                    contentDescription = "Import challenge or ghost replay code (PS5C or PS6G) from clipboard",
                ),
            )

            val perkY = startY + startH + 6f * ldp
            paint.color = 0xC0111324.toInt()
            c.drawRect(leftSafe, perkY, leftSafe + leftW, perkY + perkH, paint)
            ui.drawFittedText(c, perkText, leftCx, perkY + 13f * ldp, 7.2f * ldp, leftW - 8f * ldp, 0xFF78F0A8.toInt(), minMaxW = 24f)

            val heroRowH = 34f * ldp
            val heroRowGap = 5f * ldp
            val modeH = 30f * ldp
            val rightStackH = heroRowH * 2f + heroRowGap + 10f * ldp + modeH
            val rightTopY = bodyTop + (bodyAvailH - rightStackH) / 2f

            val heroGap = 3.5f * ldp
            val heroW = (rightW - heroGap * 3f) / 4f
            for (i in HERO_ACTIONS.indices) {
                val (hId, defaultAction) = HERO_ACTIONS[i]
                val col = i % 4
                val row = i / 4
                val rx = rightLeft + col * (heroW + heroGap)
                val ry = rightTopY + row * (heroRowH + heroRowGap)
                val rect = RectF(rx, ry, rx + heroW, ry + heroRowH)
                val selected = engine.hero == hId
                val owned = meta.isHeroOwned(hId)
                val price = meta.heroPrice(hId)
                val canAfford = engine.totalCoins >= price
                val resolvedAction = if (!owned) UiAction.BUY_HERO else defaultAction
                val payload = if (resolvedAction == UiAction.BUY_HERO) hId.name else ""
                drawHeroPill(c, rect, hId, selected, owned, price, canAfford, engine.elapsed, engine.customHero, ldp)
                val desc = if (owned) {
                    "Hero ${hId.displayName}, ${hId.perk}${if (selected) ", selected" else ""}"
                } else {
                    "Hero ${hId.displayName}, ${hId.perk}, locked, $price coins"
                }
                ui.buttons.add(
                    HitButton(
                        action = resolvedAction,
                        rect = ui.expandHitRect(rect, 40f * ldp, maxPadX = 1.5f * ldp, maxPadY = 2f * ldp),
                        payload = payload,
                        contentDescription = desc,
                    ),
                )
            }

            // 5 Mode pills: 4 classic modes + highlighted ODYSSEY World Map pill
            val modeY = rightTopY + heroRowH * 2f + heroRowGap + 10f * ldp
            val modeGap = 3.5f * ldp
            val modeW = (rightW - modeGap * 4f) / 5f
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
                        rect = ui.expandHitRect(rect, 38f * ldp, maxPadX = 1.5f * ldp, maxPadY = 4f * ldp),
                        contentDescription = "Mode ${m.label}${if (selected) ", selected" else ""}",
                    ),
                )
            }
            val odysseyLRect = RectF(
                rightLeft + 4f * (modeW + modeGap),
                modeY,
                rightLeft + rightW,
                modeY + modeH,
            )
            val totalStars = meta.totalOdysseyStars()
            ui.drawModePill(
                c = c,
                rect = odysseyLRect,
                label = "ODYSSEY",
                selected = engine.mode == GameMode.ODYSSEY,
                dp = ldp,
                accentColor = 0xFF78F0A8.toInt(),
                owned = true,
                subLabel = "★$totalStars/24",
            )
            ui.buttons.add(
                HitButton(
                    action = UiAction.OPEN_WORLD_MAP,
                    rect = ui.expandHitRect(odysseyLRect, 38f * ldp, maxPadX = 1.5f * ldp, maxPadY = 4f * ldp),
                    contentDescription = "Odyssey World Map, $totalStars of 24 stars earned",
                ),
            )
        } else {
            // Portrait Arcade Layout
            val dp = minOf(safeW / 344f, bodyAvailH / 380f, ui.safeDensity() * 1.4f)
            val logoW = minOf(safeW - 12f * dp, 316f * dp)
            val logoH = logoW * (116f / 420f)
            val logoY = bodyTop + 6f * dp
            drawTitleLogo(c, cx - logoW / 2f, logoY, logoW, logoH)

            val stackW = minOf(safeW - 6f * dp, 344f * dp)
            val startH = 50f * dp
            val modeH = 28f * dp
            val heroRowH = 31f * dp
            val heroRowGap = 4f * dp
            val perkH = 20f * dp
            val deckH = startH + 12f * dp + modeH + 9f * dp + (heroRowH * 2f + heroRowGap) + 7f * dp + perkH

            val worldScale = minOf(vw / engine.worldWidth, vh / engine.worldHeight)
            val worldOffsetY = WorldRenderer.computeWorldOffsetY(vw, vh, true, engine, worldScale)
            val screenGroundY = worldOffsetY + engine.groundY * worldScale
            val minDeckTop = logoY + logoH + 12f * dp
            val maxDeckTop = (vh - bottomSafe - deckH - 8f * dp).coerceAtLeast(minDeckTop)
            val startY = (screenGroundY + 10f * dp).coerceIn(minDeckTop, maxDeckTop)

            // Center-stage START RUN button + compact CHALLENGE / GHOST import button beside it
            val startGap = 7f * dp
            val chalW = minOf(104f * dp, stackW * 0.31f)
            val startW = stackW - chalW - startGap
            val deckLeft = cx - stackW / 2f
            val startRect = RectF(deckLeft, startY, deckLeft + startW, startY + startH)
            strokePaint.color = Color.argb(startPulseAlpha, 255, 224, 92)
            strokePaint.strokeWidth = 2.5f * dp
            c.drawRect(startRect.left - 3.5f * dp, startRect.top - 3.5f * dp, startRect.right + 3.5f * dp, startRect.bottom + 3.5f * dp, strokePaint)
            val startLabel = Strings.startRun(lang)
            ui.drawPixelButtonPrimary(c, startRect, startLabel, 12.5f * dp, dp, icon = PixelSprites.UiIcon.PLAY_DARK)
            ui.buttons.add(HitButton(UiAction.START_RUN, startRect, contentDescription = startLabel))

            val chalRect = RectF(startRect.right + startGap, startY, deckLeft + stackW, startY + startH)
            ui.drawPixelButtonSecondary(
                c,
                chalRect,
                challengeLabel,
                7.8f * dp,
                dp,
                textColor = 0xFF78E8FF.toInt(),
                icon = PixelSprites.UiIcon.CHALLENGE,
            )
            ui.buttons.add(
                HitButton(
                    action = UiAction.IMPORT_CHALLENGE,
                    rect = chalRect,
                    contentDescription = "Import challenge or ghost replay code (PS5C or PS6G) from clipboard",
                ),
            )

            // 5 Game Mode pills right below START RUN (4 classic modes + highlighted ODYSSEY World Map)
            val modeY = startY + startH + 12f * dp
            val modeGap = 3.5f * dp
            val modeW = (stackW - modeGap * 4f) / 5f
            for (i in MODE_ACTIONS.indices) {
                val (m, action) = MODE_ACTIONS[i]
                val rx = deckLeft + i * (modeW + modeGap)
                val rect = RectF(rx, modeY, rx + modeW, modeY + modeH)
                val modeBest = engine.bestScoreForMode(m)
                val bestSub = if (modeBest > 0) formatCompactBest(modeBest) else null
                val selected = engine.mode == m
                ui.drawModePill(c, rect, m.shortLabel, selected, dp, subLabel = bestSub)
                ui.buttons.add(
                    HitButton(
                        action = action,
                        rect = ui.expandHitRect(rect, 38f * dp, maxPadX = 1.5f * dp, maxPadY = 3.5f * dp),
                        contentDescription = "Mode ${m.label}${if (selected) ", selected" else ""}",
                    ),
                )
            }
            val odysseyPRect = RectF(
                deckLeft + 4f * (modeW + modeGap),
                modeY,
                deckLeft + stackW,
                modeY + modeH,
            )
            val totalStars = meta.totalOdysseyStars()
            ui.drawModePill(
                c = c,
                rect = odysseyPRect,
                label = "ODYSSEY",
                selected = engine.mode == GameMode.ODYSSEY,
                dp = dp,
                accentColor = 0xFF78F0A8.toInt(),
                owned = true,
                subLabel = "★$totalStars/24",
            )
            ui.buttons.add(
                HitButton(
                    action = UiAction.OPEN_WORLD_MAP,
                    rect = ui.expandHitRect(odysseyPRect, 38f * dp, maxPadX = 1.5f * dp, maxPadY = 3.5f * dp),
                    contentDescription = "Odyssey World Map, $totalStars of 24 stars earned",
                ),
            )

            // 8-Hero selector grid (2 rows x 4 cols)
            val heroTopY = modeY + modeH + 9f * dp
            val heroGap = 3.5f * dp
            val heroW = (stackW - heroGap * 3f) / 4f
            for (i in HERO_ACTIONS.indices) {
                val (hId, defaultAction) = HERO_ACTIONS[i]
                val col = i % 4
                val row = i / 4
                val rx = deckLeft + col * (heroW + heroGap)
                val ry = heroTopY + row * (heroRowH + heroRowGap)
                val rect = RectF(rx, ry, rx + heroW, ry + heroRowH)
                val selected = engine.hero == hId
                val owned = meta.isHeroOwned(hId)
                val price = meta.heroPrice(hId)
                val canAfford = engine.totalCoins >= price
                val resolvedAction = if (!owned) UiAction.BUY_HERO else defaultAction
                val payload = if (resolvedAction == UiAction.BUY_HERO) hId.name else ""
                drawHeroPill(c, rect, hId, selected, owned, price, canAfford, engine.elapsed, engine.customHero, dp)
                val desc = if (owned) {
                    "Hero ${hId.displayName}, ${hId.perk}${if (selected) ", selected" else ""}"
                } else {
                    "Hero ${hId.displayName}, ${hId.perk}, locked, $price coins"
                }
                ui.buttons.add(
                    HitButton(
                        action = resolvedAction,
                        rect = ui.expandHitRect(rect, 38f * dp, maxPadX = 1.5f * dp, maxPadY = 2f * dp),
                        payload = payload,
                        contentDescription = desc,
                    ),
                )
            }

            // Hero Perk & Best Score strip
            val perkY = heroTopY + heroRowH * 2f + heroRowGap + 7f * dp
            val perkW = minOf(stackW, 336f * dp)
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
            designH = 444f,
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

        // Section -1: 3D Voxel Mode (Beta)
        var curY = topY + 54f * dp
        displayPaint.textAlign = Paint.Align.LEFT
        displayPaint.textSize = 8.2f * dp
        displayPaint.color = 0xFF78FAFF.toInt()
        c.drawText(if (lang == AppLang.RO) "MOD 3D VOXEL (BETA)" else "3D VOXEL MODE (BETA)", leftX, curY, displayPaint)
        curY += 7f * dp
        val toggle3dRect = RectF(leftX, curY, leftX + innerW, curY + 30f * dp)
        val toggle3dLabel = if (engine.render3D) {
            if (lang == AppLang.RO) "MOD 3D ACTIVAT (LATERAL)" else "3D MODE ON (SIDE VIEW)"
        } else {
            if (lang == AppLang.RO) "ACTIVEAZA MOD 3D (BETA)" else "ENABLE 3D MODE (BETA)"
        }
        ui.drawModePill(c, toggle3dRect, toggle3dLabel, engine.render3D, dp, icon = PixelSprites.UiIcon.STAR, accentColor = 0xFF58F0FF.toInt())
        ui.buttons.add(
            HitButton(
                action = UiAction.TOGGLE_3D,
                rect = ui.expandHitRect(toggle3dRect, 38f * dp, maxPadX = 2.5f * dp, maxPadY = 3f * dp),
                contentDescription = if (engine.render3D) "3D Voxel Mode enabled, tap for 2D" else "Enable 3D Voxel Mode Beta",
            ),
        )

        // Section 0: World Theme (CLASSIC / WINTER / XMAS / NEON / BRICK)
        curY += 44f * dp
        displayPaint.textAlign = Paint.Align.LEFT
        displayPaint.textSize = 8.2f * dp
        displayPaint.color = 0xFFFFE05C.toInt()
        c.drawText(if (lang == AppLang.RO) "TEMA LUME" else "WORLD THEME", leftX, curY, displayPaint)
        curY += 7f * dp
        val themeGap = 5f * dp
        val themeCount = THEME_OPTIONS.size
        val themeW = (innerW - themeGap * (themeCount - 1)) / themeCount.toFloat()
        for (i in THEME_OPTIONS.indices) {
            val (mode, label, act) = THEME_OPTIONS[i]
            val rx = leftX + i * (themeW + themeGap)
            val r = RectF(rx, curY, rx + themeW, curY + 30f * dp)
            val icon = when (mode) {
                ThemeMode.CLASSIC -> PixelSprites.UiIcon.SUN
                ThemeMode.WINTER -> PixelSprites.UiIcon.SNOW
                ThemeMode.CHRISTMAS -> PixelSprites.UiIcon.TREE
                ThemeMode.NEON -> PixelSprites.UiIcon.STORM
                ThemeMode.PLASTIC -> PixelSprites.UiIcon.STAR
            }
            val accent = when (mode) {
                ThemeMode.CHRISTMAS -> 0xFF78F0A8.toInt()
                ThemeMode.NEON -> 0xFF58F8FF.toInt()
                ThemeMode.PLASTIC -> 0xFFFFD618.toInt()
                else -> 0xFFFFE05C.toInt()
            }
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
        val liveWx = engine.liveWeather
        val status = engine.weatherStatusMsg ?: if (engine.weatherSource == WeatherSource.LIVE && liveWx != null) {
            "${engine.liveLocationName}: ${liveWx.label} ${engine.liveTemperatureC ?: ""}C"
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
        if (engine.trickChain >= 2) {
            val rank = when {
                engine.trickChain >= 7 -> "OMG x${engine.trickChain}"
                engine.trickChain >= 5 -> "S-RANK x${engine.trickChain}"
                else -> "STYLE x${engine.trickChain}"
            }
            activePillsBuilder.append(rank)
        }
        if (engine.boostRingTimer > 0f) {
            if (activePillsBuilder.isNotEmpty()) activePillsBuilder.append(" · ")
            activePillsBuilder.append("RING SURGE")
        }
        if (engine.flowOverdriveTimer > 0f) {
            if (activePillsBuilder.isNotEmpty()) activePillsBuilder.append(" · ")
            activePillsBuilder.append("FLOW 1.5X")
        }
        if (engine.vaultBoostTimer > 0f) {
            if (activePillsBuilder.isNotEmpty()) activePillsBuilder.append(" · ")
            activePillsBuilder.append("VAULT")
        }
        if (engine.weatherEngine.hydroplaneTimer > 0f) {
            if (activePillsBuilder.isNotEmpty()) activePillsBuilder.append(" · ")
            activePillsBuilder.append("HYDRO")
        }
        if (engine.turboTimer > 0f) {
            if (activePillsBuilder.isNotEmpty()) activePillsBuilder.append(" · ")
            activePillsBuilder.append("TURBO")
        }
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

        // Compact Dash readiness / cooldown pip right below Hearts row
        val dashRowY = topSafe + 68f * dp
        val dashPipW = 58f * dp
        val dashPipH = 14f * dp
        val dashReady = engine.dashCooldown <= 0f && engine.dashTimer <= 0f
        val dashFill = if (dashReady) {
            1f
        } else {
            (1f - engine.dashCooldown / engine.dashMaxCooldown.coerceAtLeast(0.1f)).coerceIn(0f, 1f)
        }
        val dashRect = hudRect.apply { set(hudLeft, dashRowY, hudLeft + dashPipW, dashRowY + dashPipH) }
        ui.drawBorderedRect(
            c,
            dashRect,
            0xD8121526.toInt(),
            if (dashReady) 0xFF58E8FF.toInt() else 0xFF3A467A.toInt(),
            1.5f * dp,
        )
        if (dashFill > 0f) {
            paint.color = if (dashReady) 0x5058E8FF else 0x443A6898
            c.drawRect(
                dashRect.left + 1.5f * dp,
                dashRect.top + 1.5f * dp,
                dashRect.left + 1.5f * dp + (dashPipW - 3f * dp) * dashFill,
                dashRect.bottom - 1.5f * dp,
                paint,
            )
        }
        PixelSprites.drawUiIcon(
            c,
            PixelSprites.UiIcon.BOLT,
            dashRect.left + 3f * dp,
            dashRect.top + 2f * dp,
            1.0f * dp,
            alpha = if (dashReady) 255 else 135,
        )
        ui.drawFittedText(
            c = c,
            text = Strings.dash(lang),
            x = dashRect.left + 15f * dp,
            y = dashRect.centerY(),
            baseSize = 7.2f * dp,
            maxW = dashPipW - 18f * dp,
            color = if (dashReady) 0xFF78F4FF.toInt() else 0xFF8898C0.toInt(),
            useDisplayFont = false,
            align = Paint.Align.LEFT,
            verticalCenter = true,
            minMaxW = 12f,
        )

        var afterDashX = dashRect.right + 6f * dp

        // v8.0 Compact Flow Overdrive Gauge right beside Dash pip
        val flowW = 62f * dp
        val flowRect = hudRect.apply { set(afterDashX, dashRowY, afterDashX + flowW, dashRowY + dashPipH) }
        val flowActive = engine.flowOverdriveTimer > 0f
        val flowFrac = (engine.flowMeter / GameEngine.FLOW_MAX).coerceIn(0f, 1f)
        ui.drawBorderedRect(
            c,
            flowRect,
            if (flowActive) 0xE6362608.toInt() else 0xD8121526.toInt(),
            if (flowActive) 0xFFFFE05C.toInt() else 0xFF4A6698.toInt(),
            1.5f * dp,
        )
        if (flowFrac > 0.01f) {
            paint.color = if (flowActive) 0x88FFE05C.toInt() else 0x6038BDF8.toInt()
            c.drawRect(
                flowRect.left + 1.5f * dp,
                flowRect.top + 1.5f * dp,
                flowRect.left + 1.5f * dp + (flowW - 3f * dp) * flowFrac,
                flowRect.bottom - 1.5f * dp,
                paint,
            )
        }
        ui.drawFittedText(
            c = c,
            text = if (flowActive) "FLOW 1.5X" else "FLOW",
            x = flowRect.centerX(),
            y = flowRect.centerY(),
            baseSize = 6.8f * dp,
            maxW = flowW - 6f * dp,
            color = if (flowActive) 0xFFFFF4A8.toInt() else 0xFFC4E4FF.toInt(),
            useDisplayFont = false,
            align = Paint.Align.CENTER,
            verticalCenter = true,
            minMaxW = 14f,
        )
        afterDashX = flowRect.right + 6f * dp

        if (engine.mode == GameMode.ODYSSEY && engine.odysseyStage > 0) {
            val stgW = 74f * dp
            val stgRect = hudRect.apply { set(afterDashX, dashRowY, afterDashX + stgW, dashRowY + dashPipH) }
            val stgBorder = if (engine.odysseyRemix) 0xFFFF68D8.toInt() else 0xFFFFE05C.toInt()
            ui.drawBorderedRect(c, stgRect, 0xD8141830.toInt(), stgBorder, 1.5f * dp)
            val remixTag = if (engine.odysseyRemix) "+" else ""
            val stgLabel = "STG ${engine.odysseyStage}$remixTag ★ ${engine.runStarCoins}/3"
            ui.drawFittedText(
                c = c,
                text = stgLabel,
                x = stgRect.centerX(),
                y = stgRect.centerY(),
                baseSize = 7.0f * dp,
                maxW = stgW - 6f * dp,
                color = 0xFFFFE878.toInt(),
                useDisplayFont = false,
                align = Paint.Align.CENTER,
                verticalCenter = true,
                minMaxW = 16f,
            )
            afterDashX = stgRect.right + 6f * dp
        }

        if (activePillsBuilder.isNotEmpty()) {
            uiPaint.textAlign = Paint.Align.LEFT
            uiPaint.textSize = 9.5f * dp
            val pillX = afterDashX
            val pillBaseY = dashRowY + 10.5f * dp
            uiPaint.color = 0xFF0F1120.toInt()
            c.drawText(activePillsBuilder, 0, activePillsBuilder.length, pillX + 1.5f * dp, pillBaseY + 1.5f * dp, uiPaint)
            uiPaint.color = if (flowActive) 0xFFFFE05C.toInt() else 0xFF78E8FF.toInt()
            c.drawText(activePillsBuilder, 0, activePillsBuilder.length, pillX, pillBaseY, uiPaint)
        }

        // Compact Active Relics pill tray below Dash row when non-empty
        var hudBottomLeftY = dashRowY + dashPipH + 5f * dp
        if (engine.activeRelics.isNotEmpty()) {
            val maxShown = 5
            val totalRelics = engine.activeRelics.size
            val showCount = minOf(totalRelics, maxShown)
            val pillH = 14f * dp
            val pillGap = 3f * dp
            val maxTrayRight = hudRight - 102f * dp
            var rx = hudLeft
            for (i in 0 until showCount) {
                val relic = engine.activeRelics[i]
                val tag = relicShortTag(relic)
                val pw = 38f * dp
                if (rx + pw > maxTrayRight && i > 0) break
                val rRect = hudRect.apply { set(rx, hudBottomLeftY, rx + pw, hudBottomLeftY + pillH) }
                ui.drawBorderedRect(c, rRect, 0xD812162A.toInt(), relic.accentColor, 1.3f * dp)
                paint.color = relic.accentColor
                c.drawRect(rRect.left + 3f * dp, rRect.top + 4f * dp, rRect.left + 7f * dp, rRect.bottom - 4f * dp, paint)
                ui.drawFittedText(
                    c = c,
                    text = tag,
                    x = rRect.left + 9.5f * dp,
                    y = rRect.centerY(),
                    baseSize = 6.6f * dp,
                    maxW = pw - 11.5f * dp,
                    color = 0xFFF4F6FF.toInt(),
                    useDisplayFont = false,
                    align = Paint.Align.LEFT,
                    verticalCenter = true,
                    minMaxW = 10f,
                )
                rx += pw + pillGap
            }
            if (totalRelics > maxShown) {
                val extraW = 24f * dp
                val extraRect = hudRect.apply { set(rx, hudBottomLeftY, rx + extraW, hudBottomLeftY + pillH) }
                ui.drawBorderedRect(c, extraRect, 0xD812162A.toInt(), 0xFFFFE05C.toInt(), 1.3f * dp)
                ui.drawFittedText(
                    c = c,
                    text = "+${totalRelics - maxShown}",
                    x = extraRect.centerX(),
                    y = extraRect.centerY(),
                    baseSize = 6.8f * dp,
                    maxW = extraW - 4f * dp,
                    color = 0xFFFFE05C.toInt(),
                    useDisplayFont = false,
                    align = Paint.Align.CENTER,
                    verticalCenter = true,
                    minMaxW = 10f,
                )
            }
            hudBottomLeftY += pillH + 5f * dp
        }

        // Combo Multiplier pill + shrinking timer bar (94dp wide so "x8 COMBO" fits with generous padding!)
        var hudRightNextY = topSafe + 44f * dp
        if (engine.combo > 1 && engine.comboTimer > 0f) {
            val cbLabel = "x${engine.combo} COMBO"
            val cbW = 94f * dp
            val cbH = 26f * dp
            val cbX = hudRight - cbW
            val cbY = hudRightNextY
            hudRect.set(cbX, cbY, cbX + cbW, cbY + cbH)
            ui.drawBorderedRect(c, hudRect, 0xE0141830.toInt(), 0xFFFFE05C.toInt(), 2f * dp)
            val maxComboDur = GameEngine.COMBO_DURATION +
                if (engine.hasRelic(RelicId.COMBO_KEEPER)) GameEngine.COMBO_KEEPER_BONUS_SEC else 0f
            val fillFrac = (engine.comboTimer / maxComboDur).coerceIn(0f, 1f)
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
            hudRightNextY = cbY + cbH + 5f * dp
        }

        // Live Ghost Split pill (GHOST +14m emerald / GHOST -6m coral) when racing a ghost!
        if (engine.activeGhost != null) {
            val splitM = engine.ghostSplitMeters.roundToInt()
            val ahead = splitM >= 0
            val splitText = if (ahead) "GHOST +${splitM}m" else "GHOST ${splitM}m"
            val gW = 94f * dp
            val gH = 18f * dp
            val gX = hudRight - gW
            val gY = hudRightNextY
            val gBg = if (ahead) 0xE0102A20.toInt() else 0xE02A121C.toInt()
            val gCol = if (ahead) 0xFF78F0A8.toInt() else 0xFFFF6878.toInt()
            hudRect.set(gX, gY, gX + gW, gY + gH)
            ui.drawBorderedRect(c, hudRect, gBg, gCol, 1.6f * dp)
            ui.drawFittedText(
                c = c,
                text = splitText,
                x = gX + gW * 0.5f,
                y = gY + gH * 0.5f,
                baseSize = 7.4f * dp,
                maxW = gW - 8f * dp,
                color = gCol,
                useDisplayFont = false,
                align = Paint.Align.CENTER,
                verticalCenter = true,
                minMaxW = 16f,
            )
        }

        // Top-center Challenge Target bar (when running a PS5C- Challenge!)
        var bannerTopY = maxOf(topSafe + 86f * dp, hudBottomLeftY)
        val challengeInlineTop = isLandscape && (safeW / dp) >= 520f
        engine.activeChallenge?.let { ch ->
            val chW = minOf(safeW - 24f * dp, 188f * dp).coerceAtLeast(88f)
            val chH = 22f * dp
            val chX = hudCx - chW / 2f
            val chY = if (challengeInlineTop && engine.activeBoss == null) topSafe + 4f * dp else bannerTopY
            val beaten = engine.challengeBeaten
            val chBorder = if (beaten) 0xFF78F0A8.toInt() else 0xFFFFE05C.toInt()
            val chBg = if (beaten) 0xE6102A20.toInt() else 0xE6141830.toInt()
            hudRect.set(chX, chY, chX + chW, chY + chH)
            ui.drawBorderedRect(c, hudRect, chBg, chBorder, 1.8f * dp)
            if (!beaten) {
                val prog = (engine.score / ch.targetScore.coerceAtLeast(1)).coerceIn(0f, 1f)
                paint.color = 0xFF0A0C18.toInt()
                c.drawRect(chX + 3f * dp, chY + chH - 4.5f * dp, chX + chW - 3f * dp, chY + chH - 2f * dp, paint)
                paint.color = 0xFFFFE05C.toInt()
                c.drawRect(chX + 3f * dp, chY + chH - 4.5f * dp, chX + 3f * dp + (chW - 6f * dp) * prog, chY + chH - 2f * dp, paint)
            }
            val chLabel = if (beaten) {
                "★ ${Strings.challengeBeaten(lang)}"
            } else {
                "TARGET: ${formatCompactBest(ch.targetScore)}"
            }
            ui.drawFittedText(
                c = c,
                text = chLabel,
                x = hudCx,
                y = chY + (if (beaten) chH * 0.5f else (chH - 4f * dp) * 0.5f),
                baseSize = 7.4f * dp,
                maxW = chW - 10f * dp,
                color = if (beaten) 0xFF78F0A8.toInt() else 0xFFFFF4A8.toInt(),
                useDisplayFont = true,
                align = Paint.Align.CENTER,
                verticalCenter = true,
                minMaxW = 20f,
            )
            bannerTopY = if (!challengeInlineTop || engine.activeBoss != null) {
                chY + chH + 5f * dp
            } else {
                maxOf(bannerTopY, chY + chH + 6f * dp)
            }
        }

        // Top-center Boss HUD Bar (drops below top HUD row whenever safeW/dp < 520f so it never collides with score!)
        val bossInlineTop = isLandscape && (safeW / dp) >= 520f
        engine.activeBoss?.let { boss ->
            val bossW = minOf(safeW - 24f * dp, 214f * dp).coerceAtLeast(80f)
            val bossH = 26f * dp
            val bossX = hudCx - bossW / 2f
            val bossY = if (bossInlineTop) topSafe + 4f * dp else bannerTopY
            hudRect.set(bossX, bossY, bossX + bossW, bossY + bossH)
            ui.drawBorderedRect(
                c,
                hudRect,
                0xE6121526.toInt(),
                if (boss.enraged || boss.kind == BossKind.OMEGA_ECLIPSE) 0xFFFF38C8.toInt() else 0xFFFF5068.toInt(),
                2f * dp,
            )

            val bossTitle = when {
                boss.kind == BossKind.OMEGA_ECLIPSE -> "${boss.kind.displayName} · P${boss.omegaPhase}"
                boss.enraged -> "${boss.kind.displayName} (ENRAGED)"
                else -> boss.kind.displayName
            }
            ui.drawFittedText(
                c = c,
                text = bossTitle,
                x = hudCx,
                y = bossY + 11.5f * dp,
                baseSize = 7.2f * dp,
                maxW = bossW - 12f * dp,
                color = if (boss.enraged || boss.kind == BossKind.OMEGA_ECLIPSE) 0xFFFF88E8.toInt() else 0xFFFFB0BC.toInt(),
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
                    when {
                        boss.kind == BossKind.OMEGA_ECLIPSE && boss.omegaPhase >= 3 -> 0xFFFFE868.toInt()
                        boss.enraged || boss.kind == BossKind.OMEGA_ECLIPSE -> 0xFFFF38C8.toInt()
                        boss.kind == BossKind.ABYSS_KRAKEN -> 0xFF58F8E8.toInt()
                        boss.kind == BossKind.CHRONO_AUTOMATON -> 0xFFFFE05C.toInt()
                        else -> 0xFFFF4868.toInt()
                    }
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

        // Directional WIND warning pill (World 8 Astral Citadel wind gusts!)
        if ((engine.windTelegraphTimer > 0f || engine.windActiveTimer > 0f) && engine.windDirection != 0) {
            val isTailwind = engine.windDirection > 0
            val arrows = if (isTailwind) ">>>" else "<<<"
            val warnTag = if (engine.windTelegraphTimer > 0f) " !" else ""
            val windLabel = "WIND $arrows$warnTag"
            val wW = 108f * dp
            val wH = 20f * dp
            val wX = hudCx - wW * 0.5f
            val wY = bannerTopY
            val wCol = if (isTailwind) 0xFF58F0FF.toInt() else 0xFFFF9848.toInt()
            val wBg = if (isTailwind) 0xE2102438.toInt() else 0xE22E1810.toInt()
            hudRect.set(wX, wY, wX + wW, wY + wH)
            ui.drawBorderedRect(c, hudRect, wBg, wCol, 1.8f * dp)
            ui.drawFittedText(
                c = c,
                text = windLabel,
                x = hudCx,
                y = wY + wH * 0.5f,
                baseSize = 7.8f * dp,
                maxW = wW - 10f * dp,
                color = wCol,
                useDisplayFont = true,
                align = Paint.Align.CENTER,
                verticalCenter = true,
                minMaxW = 18f,
            )
            bannerTopY = wY + wH + 5f * dp
        }

        // Retro Level-Up / Biome / Boss / Daily Seed Banner (shifts cleanly below activePills, Challenge & Boss HUD!)
        engine.bannerText?.let { bTxt ->
            if (engine.bannerTimer > 0f) {
                val bW = minOf(safeW - 16f * dp, 268f * dp).coerceAtLeast(80f)
                val bH = 28f * dp
                val bX = hudCx - bW / 2f
                val bY = bannerTopY
                hudRect.set(bX, bY, bX + bW, bY + bH)
                ui.drawBorderedRect(c, hudRect, 0xE6121526.toInt(), engine.bannerColor, 2f * dp)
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

        // Top-right 3D, Audio & Pause buttons with crisp 8-bit pixel icons (zero per-frame RectF allocs!)
        val pauseRect = hudPauseRect.apply { set(hudRight - 40f * dp, topSafe, hudRight, topSafe + 38f * dp) }
        val muteRect = hudMuteRect.apply { set(hudRight - 86f * dp, topSafe, hudRight - 46f * dp, topSafe + 38f * dp) }
        val toggle3dHudRect = hudToggle3dRect.apply { set(hudRight - 132f * dp, topSafe, hudRight - 92f * dp, topSafe + 38f * dp) }
        ui.drawPixelButtonSecondary(
            c,
            toggle3dHudRect,
            if (engine.render3D) "3D" else "2D",
            8.5f * dp,
            dp,
            textColor = if (engine.render3D) 0xFF78FAFF.toInt() else 0xFFFFE05C.toInt(),
        )
        ui.expandHitRectInto(toggle3dHudRect, hudToggle3dHitRect, 44f * dp, maxPadX = 3f * dp, maxPadY = 4f * dp)
        ui.buttons.add(if (engine.render3D) hudToggle3dButton3D else hudToggle3dButton2D)
        ui.drawPixelButtonSecondary(c, pauseRect, "", 11f * dp, dp, icon = PixelSprites.UiIcon.PAUSE)
        ui.drawPixelButtonSecondary(
            c,
            muteRect,
            "",
            9f * dp,
            dp,
            icon = if (muted) PixelSprites.UiIcon.SOUND_OFF else PixelSprites.UiIcon.SOUND_ON,
        )
        ui.expandHitRectInto(pauseRect, hudPauseHitRect, 44f * dp, maxPadX = 3f * dp, maxPadY = 4f * dp)
        ui.expandHitRectInto(muteRect, hudMuteHitRect, 44f * dp, maxPadX = 3f * dp, maxPadY = 4f * dp)
        ui.buttons.add(hudPauseButton)
        ui.buttons.add(if (muted) hudMuteButtonOn else hudMuteButtonOff)

        // Bottom touch pads (hidden when user toggles BTNS OFF; compact & translucent via direct paint alpha, zero saveLayerAlpha!)
        if (showTouchButtons) {
            val padW = (if (isLandscape) 88f else 108f) * dp
            val padH = (if (isLandscape) 46f else 56f) * dp
            val padY = vh - bottomSafe - padH
            val leftPadX = leftSafe + 6f * dp
            val rightPadX = vw - rightSafe - 6f * dp - padW
            val leftRect = hudLeftPadRect.apply { set(leftPadX, padY, leftPadX + padW, padY + padH) }
            val rightRect = hudRightPadRect.apply { set(rightPadX, padY, rightPadX + padW, padY + padH) }
            val duckRect = if (leftHanded) rightRect else leftRect
            val jumpRect = if (leftHanded) leftRect else rightRect

            val padAlpha = if (isLandscape) 185 else 255
            val btnTextSz = (if (isLandscape) 10f else 11.5f) * dp
            val duckLabel = Strings.duckBtn(lang)
            val jumpLabel = Strings.jumpBtn(lang)
            ui.drawPixelButtonSecondary(c, duckRect, duckLabel, btnTextSz, dp, alpha = padAlpha)
            ui.drawPixelButtonPrimary(c, jumpRect, jumpLabel, btnTextSz + 0.5f * dp, dp, alpha = padAlpha)
            if (hudPadsLang != lang || hudPadsLeftHanded != leftHanded || hudDuckButton == null || hudJumpButton == null) {
                hudPadsLang = lang
                hudPadsLeftHanded = leftHanded
                hudDuckButton = HitButton(UiAction.DUCK_BTN, duckRect, contentDescription = duckLabel)
                hudJumpButton = HitButton(UiAction.JUMP_BTN, jumpRect, contentDescription = jumpLabel)
            }
            ui.buttons.add(hudDuckButton!!)
            ui.buttons.add(hudJumpButton!!)

            // Compact translucent DASH button above JUMP (obeying leftHanded & clear of bottom system gestures!)
            val dashBtnW = (if (isLandscape) 80f else 94f) * dp
            val dashBtnH = (if (isLandscape) 34f else 40f) * dp
            val dashBtnX = if (leftHanded) jumpRect.left else jumpRect.right - dashBtnW
            val dashBtnY = (jumpRect.top - dashBtnH - (if (isLandscape) 8f else 10f) * dp)
                .coerceAtLeast(topSafe + 48f * dp)
            val dashBtnRect = hudDashPadRect.apply { set(dashBtnX, dashBtnY, dashBtnX + dashBtnW, dashBtnY + dashBtnH) }
            val dashBtnAlpha = if (dashReady) (if (isLandscape) 185 else 230) else (if (isLandscape) 125 else 155)
            val dashBtnLabel = Strings.dashBtn(lang)
            ui.drawPixelButtonSecondary(
                c = c,
                rect = dashBtnRect,
                label = dashBtnLabel,
                textSize = (if (isLandscape) 8.4f else 9.4f) * dp,
                dp = dp,
                textColor = if (dashReady) 0xFF78F4FF.toInt() else 0xFF8898C0.toInt(),
                icon = PixelSprites.UiIcon.BOLT,
                alpha = dashBtnAlpha,
            )
            if (!dashReady && dashFill > 0f) {
                val barL = dashBtnRect.left + 6f * dp
                val barR = dashBtnRect.right - 6f * dp
                val barT = dashBtnRect.bottom - 5.5f * dp
                val barB = dashBtnRect.bottom - 3f * dp
                paint.color = ui.withAlpha(0xFF0A0C18.toInt(), dashBtnAlpha)
                c.drawRect(barL, barT, barR, barB, paint)
                paint.color = ui.withAlpha(0xFF58E8FF.toInt(), dashBtnAlpha)
                c.drawRect(barL, barT, barL + (barR - barL) * dashFill, barB, paint)
            }
            ui.expandHitRectInto(dashBtnRect, hudDashHitRect, 44f * dp, maxPadX = 2f * dp, maxPadY = 3f * dp)
            ui.buttons.add(if (dashReady) hudDashButtonReady else hudDashButtonCooling)
        }
    }

    fun drawRelicDraftOverlay(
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
        val isLandscape = vw > vh
        val choices = engine.pendingRelicChoices
        val frame = ui.drawModalFrame(
            c = c,
            vw = vw,
            vh = vh,
            topSafe = topSafe,
            bottomSafe = bottomSafe,
            leftSafe = leftSafe,
            rightSafe = rightSafe,
            designW = if (isLandscape) 510f else 336f,
            designH = if (isLandscape) 248f else 386f,
            scrimColor = 0xCC0B0D1A.toInt(),
            innerPadH = 16f,
            registerModalRect = true,
            title = Strings.chooseRelic(lang),
            titleSize = if (isLandscape) 13.5f else 12.5f,
            titleColor = 0xFFFFE05C.toInt(),
            titleYOffset = 32f,
            titleAlign = Paint.Align.LEFT,
            titleIcon = PixelSprites.UiIcon.RELIC,
            titleMaxW = if (isLandscape) 470f else 284f,
        )
        val dp = frame.dp
        val cx = frame.cx
        val topY = frame.topY
        val innerW = frame.innerW
        val leftX = frame.leftX
        val paint = ui.paint

        val subTitle = if (lang == AppLang.RO) {
            "BONUS PERMANENT PT ACEASTA RUNDA · RELICVE: ${engine.activeRelics.size}"
        } else {
            "PERMANENT RUN RELIC · OWNED: ${engine.activeRelics.size}"
        }
        ui.drawFittedText(
            c = c,
            text = subTitle,
            x = cx,
            y = topY + 51f * dp,
            baseSize = 8.4f * dp,
            maxW = innerW,
            color = 0xFF78E8FF.toInt(),
            useDisplayFont = false,
            align = Paint.Align.CENTER,
            minMaxW = 24f,
        )

        if (choices.isEmpty()) return

        val pickPrompt = if (lang == AppLang.RO) "ALEGE" else "PICK"
        val cardsTop = topY + 62f * dp
        val cardsBottom = frame.panelRect.bottom - 14f * dp
        val availH = (cardsBottom - cardsTop).coerceAtLeast(80f * dp)

        if (isLandscape) {
            // 3 crisp vertical cards side-by-side in Landscape
            val gap = 10f * dp
            val count = choices.size.coerceAtMost(3)
            val cardW = (innerW - gap * (count - 1)) / count.toFloat()
            for (i in 0 until count) {
                val relic = choices[i]
                val rx = leftX + i * (cardW + gap)
                val rect = RectF(rx, cardsTop, rx + cardW, cardsBottom)
                paint.color = 0xFF0A0C18.toInt()
                c.drawRect(rect.left, rect.top + 4f * dp, rect.right, rect.bottom + 4f * dp, paint)
                ui.drawBorderedRect(c, rect, 0xFF141A36.toInt(), relic.accentColor, 2.5f * dp)

                // Accent header strip
                paint.color = ui.withAlpha(relic.accentColor, 48)
                c.drawRect(rect.left + 2.5f * dp, rect.top + 2.5f * dp, rect.right - 2.5f * dp, rect.top + 30f * dp, paint)

                // Number badge [1] / [2] / [3]
                val badgeRect = RectF(rect.left + 8f * dp, rect.top + 7f * dp, rect.left + 32f * dp, rect.top + 25f * dp)
                ui.drawBorderedRect(c, badgeRect, 0xFF0D1022.toInt(), relic.accentColor, 1.5f * dp)
                ui.drawFittedText(
                    c = c,
                    text = "[${i + 1}]",
                    x = badgeRect.centerX(),
                    y = badgeRect.centerY(),
                    baseSize = 8f * dp,
                    maxW = badgeRect.width() - 4f * dp,
                    color = relic.accentColor,
                    useDisplayFont = true,
                    align = Paint.Align.CENTER,
                    verticalCenter = true,
                    minMaxW = 10f,
                )

                // Relic pixel icon
                PixelSprites.drawUiIcon(
                    c,
                    PixelSprites.UiIcon.RELIC,
                    rect.right - 26f * dp,
                    rect.top + 7f * dp,
                    1.8f * dp,
                )

                // Relic Name
                ui.drawFittedText(
                    c = c,
                    text = relic.displayName,
                    x = rect.centerX(),
                    y = rect.top + 52f * dp,
                    baseSize = 9.2f * dp,
                    maxW = cardW - 14f * dp,
                    color = relic.accentColor,
                    useDisplayFont = true,
                    align = Paint.Align.CENTER,
                    minMaxW = 24f,
                )

                // Short description (split into 2 balanced lines if long for crisp readability)
                drawWrappedRelicDesc(
                    c = c,
                    text = relic.shortDesc,
                    cx = rect.centerX(),
                    startY = rect.top + 78f * dp,
                    lineStep = 15f * dp,
                    baseSize = 9.2f * dp,
                    maxW = cardW - 14f * dp,
                    color = 0xFFE8F0FF.toInt(),
                )

                // Bottom PICK pill
                val btnRect = RectF(rect.left + 10f * dp, rect.bottom - 34f * dp, rect.right - 10f * dp, rect.bottom - 9f * dp)
                ui.drawBorderedRect(c, btnRect, 0xFF222C58.toInt(), relic.accentColor, 1.8f * dp)
                ui.drawFittedText(
                    c = c,
                    text = "$pickPrompt [${i + 1}]",
                    x = btnRect.centerX(),
                    y = btnRect.centerY(),
                    baseSize = 8.4f * dp,
                    maxW = btnRect.width() - 8f * dp,
                    color = 0xFFFFF4A8.toInt(),
                    useDisplayFont = true,
                    align = Paint.Align.CENTER,
                    verticalCenter = true,
                    minMaxW = 16f,
                )

                ui.buttons.add(
                    HitButton(
                        action = UiAction.PICK_RELIC,
                        rect = rect,
                        payload = i.toString(),
                        contentDescription = "Relic ${i + 1}: ${relic.displayName}, ${relic.shortDesc}",
                    ),
                )
            }
        } else {
            // 3 stacked horizontal cards in Portrait
            val count = choices.size.coerceAtMost(3)
            val gap = 10f * dp
            val cardH = ((availH - gap * (count - 1)) / count.toFloat()).coerceAtLeast(62f * dp)
            for (i in 0 until count) {
                val relic = choices[i]
                val ry = cardsTop + i * (cardH + gap)
                val rect = RectF(leftX, ry, leftX + innerW, ry + cardH)
                paint.color = 0xFF0A0C18.toInt()
                c.drawRect(rect.left, rect.top + 4f * dp, rect.right, rect.bottom + 4f * dp, paint)
                ui.drawBorderedRect(c, rect, 0xFF141A36.toInt(), relic.accentColor, 2.5f * dp)

                // Left accent stripe + badge column
                val leftColW = 54f * dp
                paint.color = ui.withAlpha(relic.accentColor, 42)
                c.drawRect(rect.left + 2.5f * dp, rect.top + 2.5f * dp, rect.left + leftColW, rect.bottom - 2.5f * dp, paint)

                PixelSprites.drawUiIcon(
                    c,
                    PixelSprites.UiIcon.RELIC,
                    rect.left + (leftColW - 22f * dp) / 2f,
                    rect.top + 12f * dp,
                    2.2f * dp,
                )
                val numRect = RectF(rect.left + 10f * dp, rect.bottom - 28f * dp, rect.left + leftColW - 10f * dp, rect.bottom - 9f * dp)
                ui.drawBorderedRect(c, numRect, 0xFF0D1022.toInt(), relic.accentColor, 1.5f * dp)
                ui.drawFittedText(
                    c = c,
                    text = "[${i + 1}]",
                    x = numRect.centerX(),
                    y = numRect.centerY(),
                    baseSize = 8f * dp,
                    maxW = numRect.width() - 4f * dp,
                    color = relic.accentColor,
                    useDisplayFont = true,
                    align = Paint.Align.CENTER,
                    verticalCenter = true,
                    minMaxW = 10f,
                )

                val textLeft = rect.left + leftColW + 10f * dp
                val textMaxW = rect.right - textLeft - 10f * dp
                ui.drawFittedText(
                    c = c,
                    text = relic.displayName,
                    x = textLeft,
                    y = rect.top + 26f * dp,
                    baseSize = 10f * dp,
                    maxW = textMaxW,
                    color = relic.accentColor,
                    useDisplayFont = true,
                    align = Paint.Align.LEFT,
                    minMaxW = 24f,
                )
                ui.drawFittedText(
                    c = c,
                    text = relic.shortDesc,
                    x = textLeft,
                    y = rect.top + 50f * dp,
                    baseSize = 9.6f * dp,
                    maxW = textMaxW,
                    color = 0xFFE8F0FF.toInt(),
                    useDisplayFont = false,
                    align = Paint.Align.LEFT,
                    minMaxW = 24f,
                )
                ui.drawFittedText(
                    c = c,
                    text = "$pickPrompt ▶",
                    x = rect.right - 10f * dp,
                    y = rect.bottom - 12f * dp,
                    baseSize = 7.6f * dp,
                    maxW = textMaxW,
                    color = 0xFFFFE05C.toInt(),
                    useDisplayFont = true,
                    align = Paint.Align.RIGHT,
                    minMaxW = 20f,
                )

                ui.buttons.add(
                    HitButton(
                        action = UiAction.PICK_RELIC,
                        rect = rect,
                        payload = i.toString(),
                        contentDescription = "Relic ${i + 1}: ${relic.displayName}, ${relic.shortDesc}",
                    ),
                )
            }
        }
    }

    private fun drawWrappedRelicDesc(
        c: Canvas,
        text: String,
        cx: Float,
        startY: Float,
        lineStep: Float,
        baseSize: Float,
        maxW: Float,
        color: Int,
    ) {
        val mid = text.length / 2
        var splitAt = -1
        var bestDist = Int.MAX_VALUE
        for (i in text.indices) {
            if (text[i] == ' ') {
                val d = kotlin.math.abs(i - mid)
                if (d < bestDist) {
                    bestDist = d
                    splitAt = i
                }
            }
        }
        if (splitAt > 0 && text.length > 14) {
            val line1 = text.substring(0, splitAt)
            val line2 = text.substring(splitAt + 1)
            ui.drawFittedText(c, line1, cx, startY, baseSize, maxW, color, useDisplayFont = false, align = Paint.Align.CENTER, minMaxW = 20f)
            ui.drawFittedText(c, line2, cx, startY + lineStep, baseSize, maxW, color, useDisplayFont = false, align = Paint.Align.CENTER, minMaxW = 20f)
        } else {
            ui.drawFittedText(c, text, cx, startY + lineStep * 0.4f, baseSize, maxW, color, useDisplayFont = false, align = Paint.Align.CENTER, minMaxW = 20f)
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
        selectedMusicTrack: MusicTrack = MusicTrack.AUTO,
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
            designH = 416f,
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
        val row1Y = topY + 192f * dp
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
        val row2Y = topY + 232f * dp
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

        // Row 2b: Compact Chiptune JUKEBOX selector (< JUKEBOX: TRACK >)
        val jukeY = topY + 272f * dp
        val jukeH = 32f * dp
        val arrowW = 34f * dp
        val jukePrevRect = RectF(leftX, jukeY, leftX + arrowW, jukeY + jukeH)
        val jukeNextRect = RectF(leftX + innerW - arrowW, jukeY, leftX + innerW, jukeY + jukeH)
        val jukeMidRect = RectF(jukePrevRect.right + 4f * dp, jukeY, jukeNextRect.left - 4f * dp, jukeY + jukeH)
        ui.drawPixelButtonSecondary(c, jukePrevRect, "<", 9.5f * dp, dp, textColor = 0xFFFFE05C.toInt())
        ui.drawPixelButtonSecondary(c, jukeNextRect, ">", 9.5f * dp, dp, textColor = 0xFFFFE05C.toInt())
        ui.drawModePill(
            c = c,
            rect = jukeMidRect,
            label = "JUKEBOX: ${selectedMusicTrack.label}",
            selected = selectedMusicTrack != MusicTrack.AUTO,
            dp = dp,
            accentColor = 0xFFFF68D8.toInt(),
        )
        ui.buttons.add(
            HitButton(
                action = UiAction.CYCLE_JUKEBOX,
                rect = ui.expandHitRect(jukePrevRect, 40f * dp, maxPadX = 2f * dp, maxPadY = 3f * dp),
                payload = "-1",
                contentDescription = "Previous jukebox track",
            ),
        )
        ui.buttons.add(
            HitButton(
                action = UiAction.CYCLE_JUKEBOX,
                rect = jukeMidRect,
                payload = "1",
                contentDescription = "Jukebox track ${selectedMusicTrack.label}, tap for next track",
            ),
        )
        ui.buttons.add(
            HitButton(
                action = UiAction.CYCLE_JUKEBOX,
                rect = ui.expandHitRect(jukeNextRect, 40f * dp, maxPadX = 2f * dp, maxPadY = 3f * dp),
                payload = "1",
                contentDescription = "Next jukebox track",
            ),
        )

        // Row 3: Clipboard Save Code Export / Import
        val row3Y = topY + 314f * dp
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

        // Row 4: Share PS5C- Challenge Code
        val row4Y = topY + 356f * dp
        val shareCodeRect = RectF(leftX, row4Y, leftX + innerW, row4Y + 34f * dp)
        val shareCodeLabel = Strings.shareCode(lang)
        ui.drawPixelButtonSecondary(
            c,
            shareCodeRect,
            shareCodeLabel,
            8.4f * dp,
            dp,
            textColor = 0xFFFFE05C.toInt(),
            icon = PixelSprites.UiIcon.CHALLENGE,
        )
        ui.buttons.add(
            HitButton(
                action = UiAction.COPY_CHALLENGE,
                rect = ui.expandHitRect(shareCodeRect, 42f * dp, maxPadX = 2.5f * dp, maxPadY = 3.5f * dp),
                contentDescription = "Copy challenge code to clipboard",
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
        val isOdysseyRun = engine.mode == GameMode.ODYSSEY && engine.odysseyStage > 0
        val odysseyCleared = engine.odysseyStageCleared
        val hasOmegaCrown = engine.omegaDefeatedThisRun || snap?.omegaDefeated == true
        val hasGhostBeaten = engine.ghostBeaten || snap?.ghostBeaten == true
        val hasTrophy = meta.newlyUnlockedTrophies.isNotEmpty()
        val hasNewBest = snap?.isNewBest == true
        val hasChalBeaten = snap?.challengeBeaten == true

        var extraBadgeH = 0f
        if (isOdysseyRun) extraBadgeH += 18f
        if (hasOmegaCrown) extraBadgeH += 16f
        if (hasGhostBeaten) extraBadgeH += 15f
        if (hasChalBeaten) extraBadgeH += 15f
        if (hasNewBest) extraBadgeH += 16f
        if (hasTrophy) extraBadgeH += 15f
        val statYOffset = maxOf(86f, 60f + extraBadgeH + 10f)
        val basePanelH = statYOffset + 250f

        val modalTitle = if (odysseyCleared) {
            if (lang == AppLang.RO) "ETAPA ${engine.odysseyStage} TERMINATA!" else "ODYSSEY STAGE CLEARED!"
        } else {
            Strings.runOver(lang)
        }
        val titleColor = if (odysseyCleared) 0xFF78F0A8.toInt() else 0xFFFF6878.toInt()

        val frame = ui.drawModalFrame(
            c = c,
            vw = vw,
            vh = vh,
            topSafe = topSafe,
            bottomSafe = bottomSafe,
            leftSafe = leftSafe,
            rightSafe = rightSafe,
            designW = 334f,
            designH = basePanelH,
            scrimColor = 0xC80B0D1A.toInt(),
            innerPadH = 16f,
            registerModalRect = false,
            title = modalTitle,
            titleSize = if (odysseyCleared) 13.2f else 16f,
            titleColor = titleColor,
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
        if (isOdysseyRun) {
            val stars = engine.odysseyStarsEarned.coerceIn(0, 3)
            val starRow = buildString(18) {
                append("STG ").append(engine.odysseyStage).append("  ")
                for (s in 1..3) {
                    if (s > 1) append(' ')
                    append(if (s <= stars) '★' else '☆')
                }
            }
            ui.drawFittedText(
                c = c,
                text = starRow,
                x = cx,
                y = badgeY,
                baseSize = 10.2f * dp,
                maxW = innerW,
                color = if (stars > 0) 0xFFFFE05C.toInt() else 0xFF98A8D8.toInt(),
                useDisplayFont = true,
            )
            badgeY += 18f * dp
        }
        if (hasOmegaCrown) {
            val crownLabel = if (lang == AppLang.RO) {
                "★ OMEGA INVINS — COROANA ODISEEA! ★"
            } else {
                "★ OMEGA VANQUISHED — ODYSSEY CROWN! ★"
            }
            ui.drawFittedText(
                c = c,
                text = crownLabel,
                x = cx,
                y = badgeY,
                baseSize = 8.4f * dp,
                maxW = innerW,
                color = 0xFFFFE05C.toInt(),
                useDisplayFont = true,
            )
            badgeY += 16f * dp
        }
        if (hasGhostBeaten) {
            val ghostLabel = if (lang == AppLang.RO) "★ FANTOMA INVINSA! ★" else "★ GHOST BEATEN! ★"
            ui.drawFittedText(
                c = c,
                text = ghostLabel,
                x = cx,
                y = badgeY,
                baseSize = 8.4f * dp,
                maxW = innerW,
                color = 0xFF78F4FF.toInt(),
                useDisplayFont = true,
            )
            badgeY += 15f * dp
        }
        if (hasChalBeaten) {
            ui.drawFittedText(
                c = c,
                text = "★ ${Strings.challengeBeaten(lang)} ★",
                x = cx,
                y = badgeY,
                baseSize = 8.4f * dp,
                maxW = innerW,
                color = 0xFF78F0A8.toInt(),
                useDisplayFont = true,
            )
            badgeY += 15f * dp
        }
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
        val statY = maxOf(topY + 86f * dp, badgeY + 10f * dp)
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

        val baseSummary = Strings.runStatsSummary(lang, snap?.coins ?: 0, snap?.stomps ?: 0, snap?.bossesDefeated ?: 0)
        val relicCount = snap?.activeRelics?.size ?: 0
        val fullSummary = if (relicCount > 0) {
            val rWord = if (lang == AppLang.RO) "RELICVE" else if (relicCount == 1) "RELIC" else "RELICS"
            "$baseSummary  ·  $relicCount $rWord"
        } else {
            baseSummary
        }
        ui.drawFittedText(
            c = c,
            text = fullSummary,
            x = cx,
            y = statY + 65f * dp,
            baseSize = 10.4f * dp,
            maxW = innerW,
            color = 0xFFE4EAF8.toInt(),
            minMaxW = 24f,
        )

        val cardLabel = "RUN CARD"
        val shareCodeLabel = Strings.shareCode(lang)
        val copyGhostLabel = if (lang == AppLang.RO) "COPIAZA GHOST" else "COPY GHOST"
        val retryLabel = Strings.tryAgain(lang)
        val titleLabel = Strings.title(lang)
        val showCopyGhost = engine.mode == GameMode.DAILY || engine.mode == GameMode.ODYSSEY || engine.activeChallenge != null

        // Share row: RUN CARD + SHARE CODE (+ COPY GHOST when in Daily/Odyssey/Challenge!)
        val btnGap = 6f * dp
        val leftX = cx - innerW / 2f
        val shareRowTop = statY + 78f * dp
        val shareRowBot = statY + 120f * dp
        if (showCopyGhost) {
            val thirdW = (innerW - btnGap * 2f) / 3f
            val cardBtnRect = RectF(leftX, shareRowTop, leftX + thirdW, shareRowBot)
            val shareCodeRect = RectF(cardBtnRect.right + btnGap, shareRowTop, cardBtnRect.right + btnGap + thirdW, shareRowBot)
            val copyGhostRect = RectF(shareCodeRect.right + btnGap, shareRowTop, leftX + innerW, shareRowBot)
            ui.drawPixelButtonSecondary(c, cardBtnRect, cardLabel, 7.2f * dp, dp, textColor = 0xFFFFE05C.toInt())
            ui.drawPixelButtonSecondary(c, shareCodeRect, shareCodeLabel, 6.8f * dp, dp, textColor = 0xFF78E8FF.toInt())
            ui.drawPixelButtonSecondary(c, copyGhostRect, copyGhostLabel, 6.8f * dp, dp, textColor = 0xFF78F0A8.toInt())
            ui.buttons.add(HitButton(UiAction.VIEW_RUN_CARD, cardBtnRect, contentDescription = Strings.viewCard(lang)))
            ui.buttons.add(HitButton(UiAction.COPY_CHALLENGE, shareCodeRect, contentDescription = "Copy challenge code to clipboard"))
            ui.buttons.add(HitButton(UiAction.COPY_GHOST, copyGhostRect, contentDescription = "Copy ghost replay code to clipboard"))
        } else {
            val cardW = (innerW - btnGap) * 0.52f
            val cardBtnRect = RectF(leftX, shareRowTop, leftX + cardW, shareRowBot)
            val shareCodeRect = RectF(cardBtnRect.right + btnGap, shareRowTop, leftX + innerW, shareRowBot)
            ui.drawPixelButtonSecondary(c, cardBtnRect, cardLabel, 8.6f * dp, dp, textColor = 0xFFFFE05C.toInt())
            ui.drawPixelButtonSecondary(
                c,
                shareCodeRect,
                shareCodeLabel,
                8.0f * dp,
                dp,
                textColor = 0xFF78E8FF.toInt(),
                icon = PixelSprites.UiIcon.CHALLENGE,
            )
            ui.buttons.add(HitButton(UiAction.VIEW_RUN_CARD, cardBtnRect, contentDescription = Strings.viewCard(lang)))
            ui.buttons.add(HitButton(UiAction.COPY_CHALLENGE, shareCodeRect, contentDescription = "Copy challenge code to clipboard"))
        }

        // Primary action row: NEXT STAGE + RETRY when Odyssey Stage 1..7 cleared, else full-width TRY AGAIN
        val actionTop = statY + 130f * dp
        val actionBot = statY + 178f * dp
        if (odysseyCleared && engine.odysseyStage in 1 until OdysseyCampaign.STAGE_COUNT) {
            val nextStage = engine.odysseyStage + 1
            val nextLabel = if (lang == AppLang.RO) "ETAPA $nextStage ▶" else "NEXT STAGE"
            val nextW = (innerW - btnGap) * 0.58f
            val nextRect = RectF(leftX, actionTop, leftX + nextW, actionBot)
            val retryRect = RectF(nextRect.right + btnGap, actionTop, leftX + innerW, actionBot)
            ui.drawPixelButtonPrimary(c, nextRect, nextLabel, 10.5f * dp, dp, icon = PixelSprites.UiIcon.PLAY_DARK)
            ui.drawPixelButtonSecondary(c, retryRect, retryLabel, 9.2f * dp, dp, icon = PixelSprites.UiIcon.RESTART)
            ui.buttons.add(
                HitButton(
                    action = UiAction.NEXT_ODYSSEY_STAGE,
                    rect = nextRect,
                    payload = nextStage.toString(),
                    contentDescription = "Start Odyssey stage $nextStage",
                ),
            )
            ui.buttons.add(HitButton(UiAction.RESTART, retryRect, contentDescription = retryLabel))
        } else {
            val retryRect = RectF(leftX, actionTop, leftX + innerW, actionBot)
            ui.drawPixelButtonPrimary(c, retryRect, retryLabel, 12.5f * dp, dp, icon = PixelSprites.UiIcon.PLAY_DARK)
            ui.buttons.add(HitButton(UiAction.RESTART, retryRect, contentDescription = retryLabel))
        }

        val titleRect = RectF(leftX, statY + 188f * dp, leftX + innerW, statY + 228f * dp)
        ui.drawPixelButtonSecondary(c, titleRect, titleLabel, 11f * dp, dp, icon = PixelSprites.UiIcon.HOME)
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
        val shareCodeLabel = Strings.shareCode(lang)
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

            val btnTop = topY + 62f * dp
            val shareRect = RectF(rightX, btnTop, rightX + rightW, btnTop + 46f * dp)
            val saveRect = RectF(rightX, btnTop + 56f * dp, rightX + rightW, btnTop + 102f * dp)
            val codeRect = RectF(rightX, btnTop + 112f * dp, rightX + rightW, btnTop + 154f * dp)
            val backRect = RectF(rightX, btnTop + 164f * dp, rightX + rightW, btnTop + 206f * dp)
            ui.drawPixelButtonPrimary(c, shareRect, shareLabel, 10f * dp, dp)
            ui.drawPixelButtonSecondary(c, saveRect, saveLabel, 10f * dp, dp, textColor = 0xFFFFE05C.toInt())
            ui.drawPixelButtonSecondary(
                c,
                codeRect,
                shareCodeLabel,
                8.5f * dp,
                dp,
                textColor = 0xFF78E8FF.toInt(),
                icon = PixelSprites.UiIcon.CHALLENGE,
            )
            ui.drawPixelButtonSecondary(c, backRect, backLabel, 8.2f * dp, dp, textColor = 0xFFD0DCFA.toInt())
            ui.buttons.add(HitButton(UiAction.SHARE_CARD, shareRect, contentDescription = shareLabel))
            ui.buttons.add(HitButton(UiAction.SAVE_CARD, saveRect, contentDescription = saveLabel))
            ui.buttons.add(HitButton(UiAction.COPY_CHALLENGE, codeRect, contentDescription = "Copy challenge code to clipboard"))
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
                designH = 516f,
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
            val imgAvailH = panelH - 162f * dp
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
            val btnRowY = imgRect.bottom + 10f * dp
            val halfW = (innerW - 8f * dp) / 2f
            val leftX = cx - innerW / 2f
            val shareRect = RectF(leftX, btnRowY, leftX + halfW, btnRowY + 40f * dp)
            val saveRect = RectF(leftX + halfW + 8f * dp, btnRowY, leftX + innerW, btnRowY + 40f * dp)
            ui.drawPixelButtonPrimary(c, shareRect, shareLabel, 9.2f * dp, dp)
            ui.drawPixelButtonSecondary(c, saveRect, saveLabel, 9.2f * dp, dp, textColor = 0xFFFFE05C.toInt())
            ui.buttons.add(HitButton(UiAction.SHARE_CARD, shareRect, contentDescription = shareLabel))
            ui.buttons.add(HitButton(UiAction.SAVE_CARD, saveRect, contentDescription = saveLabel))

            // SHARE CODE + BACK row
            val row2Y = btnRowY + 48f * dp
            val codeRect = RectF(leftX, row2Y, leftX + halfW, row2Y + 38f * dp)
            val backRect = RectF(leftX + halfW + 8f * dp, row2Y, leftX + innerW, row2Y + 38f * dp)
            ui.drawPixelButtonSecondary(
                c,
                codeRect,
                shareCodeLabel,
                7.6f * dp,
                dp,
                textColor = 0xFF78E8FF.toInt(),
                icon = PixelSprites.UiIcon.CHALLENGE,
            )
            ui.drawPixelButtonSecondary(c, backRect, backLabel, 7.6f * dp, dp, textColor = 0xFFD0DCFA.toInt())
            ui.buttons.add(HitButton(UiAction.COPY_CHALLENGE, codeRect, contentDescription = "Copy challenge code to clipboard"))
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
        owned: Boolean,
        price: Int,
        canAfford: Boolean,
        animTime: Float,
        customHero: CustomHeroConfig,
        dp: Float,
    ) {
        val paint = ui.paint
        paint.color = 0xFF0A0C18.toInt()
        c.drawRect(rect.left, rect.top + 3.5f * dp, rect.right, rect.bottom + 3.5f * dp, paint)
        val bgColor = when {
            selected -> 0xFF1F2952.toInt()
            !owned -> 0xD8101326.toInt()
            else -> 0xE6141830.toInt()
        }
        val borderColor = when {
            selected -> 0xFFFFE05C.toInt()
            !owned && canAfford -> 0xFFFFC848.toInt()
            !owned -> 0xFF445078.toInt()
            else -> 0xFF6B79A8.toInt()
        }
        ui.drawBorderedRect(
            c,
            rect,
            bgColor,
            borderColor,
            (if (selected) 3f else 2f) * dp,
        )

        val spScale = 1.12f * dp
        val spX = rect.left + 4f * dp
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
            alpha = if (owned) 255 else 155,
        )

        val textX = spX + 18.5f * dp
        val textMaxW = (rect.right - textX - 3f * dp).coerceAtLeast(14f)
        val label = heroShortLabel(hero)
        if (!owned && price > 0) {
            ui.drawFittedText(
                c = c,
                text = label,
                x = textX,
                y = rect.top + rect.height() * 0.34f,
                baseSize = 6.2f * dp,
                maxW = textMaxW,
                color = if (canAfford) 0xFFE8F0FF.toInt() else 0xFF98A4C8.toInt(),
                useDisplayFont = true,
                align = Paint.Align.LEFT,
                verticalCenter = true,
                minMaxW = 12f,
            )
            ui.drawFittedText(
                c = c,
                text = "${price}C",
                x = textX,
                y = rect.top + rect.height() * 0.74f,
                baseSize = 6.8f * dp,
                maxW = textMaxW,
                color = if (canAfford) 0xFFFFE05C.toInt() else 0xFFB89048.toInt(),
                useDisplayFont = false,
                align = Paint.Align.LEFT,
                verticalCenter = true,
                minMaxW = 12f,
            )
        } else {
            ui.drawFittedText(
                c = c,
                text = label,
                x = textX,
                y = rect.centerY(),
                baseSize = 6.6f * dp,
                maxW = textMaxW,
                color = if (selected) 0xFFFFF4A8.toInt() else 0xFFC8D2EE.toInt(),
                useDisplayFont = true,
                align = Paint.Align.LEFT,
                verticalCenter = true,
                minMaxW = 12f,
            )
        }
    }

    private fun formatCompactBest(score: Int): String = when {
        score >= 100_000 -> "${score / 1000}K"
        score >= 1_000 -> "${score / 1000}.${(score % 1000) / 100}K"
        else -> "$score"
    }
}
