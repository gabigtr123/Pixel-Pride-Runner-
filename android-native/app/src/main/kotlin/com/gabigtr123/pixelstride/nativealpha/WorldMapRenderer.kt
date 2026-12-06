package com.gabigtr123.pixelstride.nativealpha

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF

/**
 * Renders the v6.0 8-Stage Odyssey World Map modal (Landscape 2x4 & Portrait 4x2),
 * displaying stage unlock progression, star ratings (0..24), biome accents, boss labels,
 * path connectors, and the Odyssey+ Remix toggle once unlocked.
 */
internal class WorldMapRenderer(
    private val ui: PixelUiToolkit,
) {
    fun drawWorldMapModal(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        meta: MetaProgressionManager,
        odysseyRemixEnabled: Boolean,
        lang: AppLang = AppLang.EN,
    ) {
        val isLandscape = vw > vh
        val titleText = if (lang == AppLang.RO) "HARTA ODISEEA" else "ODYSSEY MAP"
        val frame = ui.drawModalFrame(
            c = c,
            vw = vw,
            vh = vh,
            topSafe = topSafe,
            bottomSafe = bottomSafe,
            leftSafe = leftSafe,
            rightSafe = rightSafe,
            designW = if (isLandscape) 540f else 344f,
            designH = if (isLandscape) 316f else 472f,
            scrimColor = 0xD20B0D1A.toInt(),
            innerPadH = 14f,
            registerModalRect = true,
            title = titleText,
            titleSize = if (isLandscape) 12.5f else 11.5f,
            titleColor = 0xFFFFE05C.toInt(),
            titleYOffset = 32f,
            titleAlign = Paint.Align.LEFT,
            titleIcon = PixelSprites.UiIcon.MAP,
            titleMaxW = if (isLandscape) 440f else 248f,
            closeAction = UiAction.CLOSE_MODAL,
            closeDescription = "Close Odyssey World Map",
        )
        val dp = frame.dp
        val topY = frame.topY
        val leftX = frame.leftX
        val innerW = frame.innerW
        val paint = ui.paint

        // Header bar: Total Stars badge (★ X/24) + Odyssey+ Remix toggle pill
        val headerY = topY + 46f * dp
        val headerH = 28f * dp
        val totalStars = meta.totalOdysseyStars()
        val starBadgeW = minOf(innerW * 0.36f, 118f * dp)
        val starRect = RectF(leftX, headerY, leftX + starBadgeW, headerY + headerH)
        ui.drawStatusBadge(
            c = c,
            r = starRect,
            label = "$totalStars/24",
            textSize = 9.2f * dp,
            dp = dp,
            textColor = 0xFFFFE05C.toInt(),
            bgColor = 0xFF141A36.toInt(),
            borderColor = 0xFFFFE05C.toInt(),
            icon = PixelSprites.UiIcon.STAR,
        )

        val remixLeft = starRect.right + 8f * dp
        val remixRect = RectF(remixLeft, headerY, leftX + innerW, headerY + headerH)
        if (meta.odysseyPlusUnlocked) {
            val remixLabel = if (odysseyRemixEnabled) {
                if (lang == AppLang.RO) "ODYSSEY+ REMIX: PORNIT (1.5X)" else "ODYSSEY+ REMIX: ON (1.5X)"
            } else {
                if (lang == AppLang.RO) "ODYSSEY+ REMIX: OPRIT" else "ODYSSEY+ REMIX: OFF"
            }
            ui.drawModePill(
                c = c,
                rect = remixRect,
                label = remixLabel,
                selected = odysseyRemixEnabled,
                dp = dp,
                accentColor = 0xFFFF68D8.toInt(),
            )
            ui.buttons.add(
                HitButton(
                    action = UiAction.TOGGLE_ODYSSEY_REMIX,
                    rect = ui.expandHitRect(remixRect, 40f * dp, maxPadX = 2f * dp, maxPadY = 4f * dp),
                    contentDescription = if (odysseyRemixEnabled) {
                        "Odyssey Plus Remix enabled, 1.2x speed and 1.5x score, tap to disable"
                    } else {
                        "Odyssey Plus Remix disabled, tap to enable"
                    },
                ),
            )
        } else {
            val lockHint = if (lang == AppLang.RO) "TERMINA 8 PT REMIX+" else "CLEAR ALL 8 FOR REMIX+"
            ui.drawStatusBadge(
                c = c,
                r = remixRect,
                label = lockHint,
                textSize = 7.8f * dp,
                dp = dp,
                textColor = 0xFF8896C0.toInt(),
                bgColor = 0xFF0E1226.toInt(),
                borderColor = 0xFF2D3862.toInt(),
                icon = PixelSprites.UiIcon.LOCK,
            )
        }

        // Connected 8-stage grid: 2x4 in Landscape, 4x2 in Portrait
        val cols = if (isLandscape) 4 else 2
        val rows = if (isLandscape) 2 else 4
        val gridTop = headerY + headerH + 10f * dp
        val gridBottom = frame.panelRect.bottom - 14f * dp
        val gridH = (gridBottom - gridTop).coerceAtLeast(100f * dp)
        val colGap = (if (isLandscape) 9f else 10f) * dp
        val rowGap = (if (isLandscape) 12f else 10f) * dp
        val cellW = (innerW - colGap * (cols - 1)) / cols.toFloat()
        val cellH = (gridH - rowGap * (rows - 1)) / rows.toFloat()

        // Draw crisp pixel connector lines between consecutive stages before drawing node cards
        for (idx in 0 until OdysseyCampaign.STAGES.size - 1) {
            val colA = idx % cols
            val rowA = idx / cols
            val colB = (idx + 1) % cols
            val rowB = (idx + 1) / cols
            val unlockedNext = meta.isOdysseyStageUnlocked(idx + 2)
            paint.color = if (unlockedNext) 0xFFFFE05C.toInt() else 0xFF2E3860.toInt()
            if (rowA == rowB) {
                val x1 = leftX + colA * (cellW + colGap) + cellW
                val x2 = leftX + colB * (cellW + colGap)
                val cy = gridTop + rowA * (cellH + rowGap) + cellH * 0.5f
                c.drawRect(x1, cy - 2f * dp, x2, cy + 2f * dp, paint)
            } else {
                // Row wrap connector: short vertical drop from end of row to start of next row via center spine
                val yMid = gridTop + rowA * (cellH + rowGap) + cellH + rowGap * 0.5f
                val cx1 = leftX + colA * (cellW + colGap) + cellW * 0.5f
                val cx2 = leftX + colB * (cellW + colGap) + cellW * 0.5f
                c.drawRect(cx1 - 1.5f * dp, gridTop + rowA * (cellH + rowGap) + cellH, cx1 + 1.5f * dp, yMid + 1.5f * dp, paint)
                c.drawRect(minOf(cx1, cx2), yMid - 1.5f * dp, maxOf(cx1, cx2), yMid + 1.5f * dp, paint)
                c.drawRect(cx2 - 1.5f * dp, yMid - 1.5f * dp, cx2 + 1.5f * dp, gridTop + rowB * (cellH + rowGap), paint)
            }
        }

        // Draw all 8 Stage Node Cards
        for (idx in OdysseyCampaign.STAGES.indices) {
            val stage = OdysseyCampaign.STAGES[idx]
            val col = idx % cols
            val row = idx / cols
            val rx = leftX + col * (cellW + colGap)
            val ry = gridTop + row * (cellH + rowGap)
            val rect = RectF(rx, ry, rx + cellW, ry + cellH)
            val unlocked = meta.isOdysseyStageUnlocked(stage.stage)
            val stars = meta.odysseyStars.getOrElse(stage.stage - 1) { 0 }.coerceIn(0, 3)
            val biome = BIOMES[stage.biomeIndex.coerceIn(0, BIOMES.lastIndex)]
            val accent = if (stars >= 3) 0xFFFFE05C.toInt() else biome.grassTop

            // Card drop shadow + bordered frame
            paint.color = 0xFF0A0C18.toInt()
            c.drawRect(rect.left, rect.top + 3.5f * dp, rect.right, rect.bottom + 3.5f * dp, paint)
            val fillColor = when {
                !unlocked -> 0xFF0E1122.toInt()
                stars >= 3 -> 0xFF211E3A.toInt()
                else -> 0xFF151C3A.toInt()
            }
            val borderColor = when {
                !unlocked -> 0xFF2C3456.toInt()
                odysseyRemixEnabled && meta.odysseyPlusUnlocked -> 0xFFFF68D8.toInt()
                else -> accent
            }
            ui.drawBorderedRect(c, rect, fillColor, borderColor, (if (unlocked) 2.2f else 1.5f) * dp)

            // Top biome accent strip
            if (unlocked) {
                paint.color = ui.withAlpha(accent, 42)
                c.drawRect(rect.left + 2f * dp, rect.top + 2f * dp, rect.right - 2f * dp, rect.top + 22f * dp, paint)
            }

            // Stage number badge
            val badgeSize = 16f * dp
            val badgeRect = RectF(rect.left + 5f * dp, rect.top + 4f * dp, rect.left + 5f * dp + badgeSize, rect.top + 4f * dp + badgeSize)
            ui.drawBorderedRect(
                c,
                badgeRect,
                if (unlocked) 0xFF0D1022.toInt() else 0xFF121526.toInt(),
                if (unlocked) accent else 0xFF3A4468.toInt(),
                1.4f * dp,
            )
            ui.drawFittedText(
                c = c,
                text = stage.stage.toString(),
                x = badgeRect.centerX(),
                y = badgeRect.centerY(),
                baseSize = 7.6f * dp,
                maxW = badgeSize - 3f * dp,
                color = if (unlocked) accent else 0xFF68769E.toInt(),
                useDisplayFont = true,
                align = Paint.Align.CENTER,
                verticalCenter = true,
                minMaxW = 8f,
            )

            // Top-right: Earned Stars (★ ★ ☆) or Lock icon
            if (unlocked) {
                val starStr = buildString(5) {
                    for (s in 1..3) {
                        if (s > 1) append(' ')
                        append(if (s <= stars) '★' else '☆')
                    }
                }
                ui.drawFittedText(
                    c = c,
                    text = starStr,
                    x = rect.right - 6f * dp,
                    y = badgeRect.centerY(),
                    baseSize = 8.4f * dp,
                    maxW = (cellW - badgeSize - 18f * dp).coerceAtLeast(24f),
                    color = if (stars > 0) 0xFFFFE05C.toInt() else 0xFF6878A4.toInt(),
                    useDisplayFont = false,
                    align = Paint.Align.RIGHT,
                    verticalCenter = true,
                    minMaxW = 16f,
                )
            } else {
                PixelSprites.drawUiIcon(
                    c,
                    PixelSprites.UiIcon.LOCK,
                    rect.right - 17f * dp,
                    rect.top + 5f * dp,
                    1.2f * dp,
                    alpha = 180,
                )
            }

            // World Name
            val textPad = 6f * dp
            val textMaxW = (cellW - textPad * 2f).coerceAtLeast(24f)
            val nameY = rect.top + (if (isLandscape) 36f else 34f) * dp
            ui.drawFittedText(
                c = c,
                text = stage.name,
                x = rect.centerX(),
                y = nameY,
                baseSize = (if (isLandscape) 7.4f else 7.8f) * dp,
                maxW = textMaxW,
                color = if (unlocked) 0xFFFFFFFF.toInt() else 0xFF68769E.toInt(),
                useDisplayFont = true,
                align = Paint.Align.CENTER,
                verticalCenter = true,
                minMaxW = 20f,
            )

            // Boss Name
            val bossY = rect.top + (if (isLandscape) 54f else 51f) * dp
            val bossLabel = if (lang == AppLang.RO) "BOSS: ${stage.boss.displayName}" else "BOSS: ${stage.boss.displayName}"
            ui.drawFittedText(
                c = c,
                text = bossLabel,
                x = rect.centerX(),
                y = bossY,
                baseSize = (if (isLandscape) 7.4f else 7.6f) * dp,
                maxW = textMaxW,
                color = if (unlocked) 0xFFFF8CA0.toInt() else 0xFF525E82.toInt(),
                useDisplayFont = false,
                align = Paint.Align.CENTER,
                verticalCenter = true,
                minMaxW = 20f,
            )

            // Bottom Mechanic Hint / Lock Notice
            val footerY = rect.bottom - (if (isLandscape) 14f else 12f) * dp
            val footerText = if (unlocked) {
                stage.mechanicHint
            } else {
                if (lang == AppLang.RO) "BLOCAT · TERMINA #${stage.stage - 1}" else "LOCKED · CLEAR #${stage.stage - 1}"
            }
            ui.drawFittedText(
                c = c,
                text = footerText,
                x = rect.centerX(),
                y = footerY,
                baseSize = (if (isLandscape) 6.8f else 7.0f) * dp,
                maxW = textMaxW,
                color = if (unlocked) 0xFF78E8FF.toInt() else 0xFF5A6890.toInt(),
                useDisplayFont = false,
                align = Paint.Align.CENTER,
                verticalCenter = true,
                minMaxW = 20f,
            )

            if (unlocked) {
                ui.buttons.add(
                    HitButton(
                        action = UiAction.START_ODYSSEY_STAGE,
                        rect = rect,
                        payload = stage.stage.toString(),
                        contentDescription = "Stage ${stage.stage}: ${stage.name}, boss ${stage.boss.displayName}, $stars of 3 stars earned, tap to start",
                    ),
                )
            }
        }
    }
}
