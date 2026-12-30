package com.gabigtr123.pixelstride.nativealpha

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface

enum class UiAction {
    START_RUN,
    SELECT_HERO_STRIDE,
    SELECT_HERO_LILY,
    SELECT_HERO_KNIGHT,
    SELECT_HERO_NINJA,
    SELECT_HERO_ASTRO,
    SELECT_HERO_CUSTOM,
    OPEN_SHOP,
    OPEN_DAILY,
    OPEN_TROPHY,
    OPEN_WEATHER,
    CLOSE_MODAL,
    CLOSE_WEATHER,
    SHOP_TAB,
    SHOP_HAT,
    SHOP_CAPE,
    SHOP_PET,
    SHOP_TRAIL,
    SHOP_GADGET,
    SHOP_UNLOCK_SLOT3,
    SHOP_BOOSTER,
    SHOP_UPGRADE,
    CREATOR_CYCLE,
    CREATOR_USE,
    CLAIM_DAILY,
    CLAIM_TROPHY,
    TROPHY_PAGE,
    SET_TOD_AUTO,
    SET_TOD_DAY,
    SET_TOD_NIGHT,
    SET_WX_AUTO,
    SET_WX_CLEAR,
    SET_WX_RAIN,
    SET_WX_STORM,
    SET_WX_SNOW,
    SET_WX_FOG,
    DETECT_GPS_WEATHER,
    CITY_0,
    CITY_1,
    CITY_2,
    CITY_3,
    CITY_4,
    CITY_5,
    SELECT_MODE_ENDLESS,
    SELECT_MODE_DAILY,
    SELECT_MODE_HARDCORE,
    SELECT_MODE_BOSS_RUSH,
    SET_THEME_CLASSIC,
    SET_THEME_WINTER,
    SET_THEME_CHRISTMAS,
    SET_THEME_NEON,
    SET_THEME_PLASTIC,
    TOGGLE_3D,
    TOGGLE_PAUSE,
    TOGGLE_MUTE,
    TOGGLE_MUSIC,
    TOGGLE_SFX,
    TOGGLE_HAPTICS,
    TOGGLE_SWIPE,
    TOGGLE_LANG,
    TOGGLE_LEFT_HAND,
    TOGGLE_TOUCH_BTNS,
    EXPORT_SAVE,
    IMPORT_SAVE,
    RESUME,
    RESTART,
    TITLE,
    VIEW_RUN_CARD,
    CLOSE_RUN_CARD,
    SHARE_CARD,
    SAVE_CARD,
    JUMP_BTN,
    DUCK_BTN,
    DASH_BTN,
    PICK_RELIC,
    CREATOR_PERK,
    CREATOR_EMOTE,
    BUY_HERO,
    COPY_CHALLENGE,
    IMPORT_CHALLENGE,
    OPEN_WORLD_MAP,
    START_ODYSSEY_STAGE,
    TOGGLE_ODYSSEY_REMIX,
    NEXT_ODYSSEY_STAGE,
    CYCLE_JUKEBOX,
    COPY_GHOST,
}

data class HitButton(
    val action: UiAction,
    val rect: RectF,
    val payload: String = "",
    val contentDescription: String = "",
)

internal class ModalFrame {
    val panelRect = RectF()
    var dp: Float = 1f
    var cx: Float = 0f
    var topY: Float = 0f
    var panelW: Float = 0f
    var panelH: Float = 0f
    var innerW: Float = 0f
    var leftX: Float = 0f
}

/**
 * Shared retro pixel-UI toolkit: centralizes reusable paints, hit targets, responsive scaling,
 * beveled panels/buttons/pills/badges, fitted text measurement, and unified modal frame scaffolds.
 */
internal class PixelUiToolkit(
    displayFont: Typeface,
    uiFont: Typeface,
) {
    var displayDensity: Float = 2.5f

    val paint = Paint().apply {
        isAntiAlias = false
        style = Paint.Style.FILL
    }
    val bmpPaint = Paint().apply {
        isAntiAlias = false
        isFilterBitmap = false
    }
    val strokePaint = Paint().apply {
        isAntiAlias = false
        style = Paint.Style.STROKE
        strokeWidth = 2f
    }
    val displayPaint = Paint().apply {
        isAntiAlias = false
        typeface = displayFont
    }
    val uiPaint = Paint().apply {
        isAntiAlias = false
        typeface = uiFont
    }

    val buttons = mutableListOf<HitButton>()
    var activeModalPanelRect: RectF? = null

    private val modalFrameScratch = ModalFrame()

    fun clearHitTargets() {
        buttons.clear()
        activeModalPanelRect = null
    }

    fun safeDensity(): Float = displayDensity.coerceIn(1f, 6f)

    fun hudDp(vw: Float, vh: Float): Float =
        minOf(minOf(vw, vh) / 360f, safeDensity() * 1.25f)

    fun safeAvailSpan(total: Float, safeStart: Float, safeEnd: Float, pad: Float): Float {
        val maxSpan = (total - 8f).coerceAtLeast(1f)
        val minSpan = minOf(120f, maxSpan)
        return (total - safeStart - safeEnd - pad).coerceIn(minSpan, maxSpan)
    }

    fun expandHitRectInto(
        r: RectF,
        out: RectF,
        minSize: Float,
        maxPadX: Float = Float.MAX_VALUE,
        maxPadY: Float = Float.MAX_VALUE,
    ): RectF {
        val padX = ((minSize - r.width()) / 2f).coerceIn(0f, maxPadX)
        val padY = ((minSize - r.height()) / 2f).coerceIn(0f, maxPadY)
        out.set(r.left - padX, r.top - padY, r.right + padX, r.bottom + padY)
        return out
    }

    fun expandHitRect(
        r: RectF,
        minSize: Float,
        maxPadX: Float = Float.MAX_VALUE,
        maxPadY: Float = Float.MAX_VALUE,
    ): RectF = expandHitRectInto(r, RectF(), minSize, maxPadX, maxPadY)

    fun withAlpha(color: Int, alpha: Int): Int {
        if (alpha >= 255) return color
        val a = (Color.alpha(color) * alpha.coerceIn(0, 255)) / 255
        return (color and 0x00FFFFFF) or (a shl 24)
    }

    fun drawBorderedRect(
        c: Canvas,
        rect: RectF,
        fillColor: Int,
        borderColor: Int,
        strokeWidth: Float,
    ) {
        paint.color = fillColor
        c.drawRect(rect, paint)
        strokePaint.color = borderColor
        strokePaint.strokeWidth = strokeWidth
        c.drawRect(rect, strokePaint)
    }

    fun drawPixelPanel(c: Canvas, rect: RectF, dp: Float) {
        val b = 3f * dp
        paint.color = 0xFF0A0C18.toInt()
        c.drawRect(rect.left, rect.top + 6f * dp, rect.right, rect.bottom + 6f * dp, paint)
        paint.color = 0xFFF4EFE0.toInt()
        c.drawRect(rect, paint)
        paint.color = 0xFF2B3361.toInt()
        c.drawRect(rect.left + b, rect.top + b, rect.right - b, rect.bottom - b, paint)
        paint.color = 0xFF0D1022.toInt()
        c.drawRect(rect.left + b * 2f, rect.top + b * 2f, rect.right - b, rect.bottom - b, paint)
        paint.color = 0xFF181C36.toInt()
        c.drawRect(rect.left + b * 2f, rect.top + b * 2f, rect.right - b * 2f, rect.bottom - b * 2f, paint)
    }

    /**
     * Unified responsive modal scaffold: full-screen scrim, tiny-window-safe bounds clamping,
     * pixel panel, optional activeModalPanelRect registration, optional title + icon, and optional close X button.
     */
    fun drawModalFrame(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        designW: Float,
        designH: Float,
        scrimColor: Int = 0xCC0B0D1A.toInt(),
        innerPadH: Float = 16f,
        registerModalRect: Boolean = true,
        title: String? = null,
        titleSize: Float = 12f,
        titleColor: Int = 0xFFFFE05C.toInt(),
        titleYOffset: Float = 32f,
        titleAlign: Paint.Align = Paint.Align.LEFT,
        titleIcon: PixelSprites.UiIcon? = null,
        titleMaxW: Float? = null,
        closeAction: UiAction? = null,
        closeDescription: String = "",
        closeLeftOffset: Float = 44f,
    ): ModalFrame {
        paint.color = scrimColor
        c.drawRect(0f, 0f, vw, vh, paint)

        val availW = safeAvailSpan(vw, leftSafe, rightSafe, 16f)
        val availH = safeAvailSpan(vh, topSafe, bottomSafe, 12f)
        val dp = minOf(availW / designW, availH / designH)
        val panelW = designW * dp
        val panelH = designH * dp
        val cx = (leftSafe + (vw - leftSafe - rightSafe) / 2f).coerceIn(
            panelW / 2f,
            (vw - panelW / 2f).coerceAtLeast(panelW / 2f),
        )
        val topY = (topSafe + (vh - topSafe - bottomSafe - panelH) / 2f).coerceIn(
            0f,
            (vh - panelH).coerceAtLeast(0f),
        )
        val innerW = panelW - innerPadH * 2f * dp

        val frame = modalFrameScratch
        frame.panelRect.set(cx - panelW / 2f, topY, cx + panelW / 2f, topY + panelH)
        frame.dp = dp
        frame.cx = cx
        frame.topY = topY
        frame.panelW = panelW
        frame.panelH = panelH
        frame.innerW = innerW
        frame.leftX = cx - innerW / 2f

        if (registerModalRect) {
            activeModalPanelRect = frame.panelRect
        }
        drawPixelPanel(c, frame.panelRect, dp)

        if (title != null) {
            val resolvedMaxW = when {
                titleMaxW != null -> titleMaxW * dp
                titleAlign == Paint.Align.CENTER -> innerW
                titleIcon != null -> panelW - 96f * dp
                else -> panelW - 76f * dp
            }
            val titleX = when {
                titleAlign == Paint.Align.CENTER -> cx
                titleIcon != null -> {
                    PixelSprites.drawUiIcon(c, titleIcon, frame.panelRect.left + 16f * dp, topY + 17f * dp, 1.6f * dp)
                    frame.panelRect.left + 36f * dp
                }
                else -> frame.panelRect.left + 16f * dp
            }
            drawShadowDisplayText(
                c = c,
                text = title,
                x = titleX,
                y = topY + titleYOffset * dp,
                size = titleSize * dp,
                color = titleColor,
                dp = dp,
                align = titleAlign,
                maxW = resolvedMaxW,
            )
        }

        if (closeAction != null) {
            val closeRect = RectF(
                frame.panelRect.right - closeLeftOffset * dp,
                topY + 12f * dp,
                frame.panelRect.right - 14f * dp,
                topY + 40f * dp,
            )
            drawPixelButtonSecondary(c, closeRect, "X", 10f * dp, dp)
            buttons.add(
                HitButton(
                    action = closeAction,
                    rect = expandHitRect(closeRect, 44f * dp),
                    contentDescription = closeDescription,
                ),
            )
        }

        return frame
    }

    fun drawBevelButton(
        c: Canvas,
        rect: RectF,
        dp: Float,
        shadowColor: Int,
        outerColor: Int,
        midBevelColor: Int,
        innerShadowColor: Int,
        faceColor: Int,
        alpha: Int,
    ) {
        val b = 2.5f * dp
        val l = rect.left
        val t = rect.top
        val r = rect.right
        val bot = rect.bottom
        if (alpha >= 255 || rect.width() <= 4f * b || rect.height() <= 4f * b) {
            paint.color = withAlpha(shadowColor, alpha)
            c.drawRect(l, t + 4f * dp, r, bot + 4f * dp, paint)
            paint.color = withAlpha(outerColor, alpha)
            c.drawRect(rect, paint)
            paint.color = withAlpha(midBevelColor, alpha)
            c.drawRect(l + b, t + b, r - b, bot - b, paint)
            paint.color = withAlpha(innerShadowColor, alpha)
            c.drawRect(l + b * 2f, t + b * 2f, r - b, bot - b, paint)
            paint.color = withAlpha(faceColor, alpha)
            c.drawRect(l + b * 2f, t + b * 2f, r - b * 2f, bot - b * 2f, paint)
            return
        }
        // Disjoint bevel decomposition preserves uniform translucency with zero offscreen FBO allocation
        val b2 = b * 2f
        paint.color = withAlpha(shadowColor, alpha)
        c.drawRect(l, bot, r, bot + 4f * dp, paint)
        paint.color = withAlpha(outerColor, alpha)
        c.drawRect(l, t, r, t + b, paint)
        c.drawRect(l, bot - b, r, bot, paint)
        c.drawRect(l, t + b, l + b, bot - b, paint)
        c.drawRect(r - b, t + b, r, bot - b, paint)
        paint.color = withAlpha(midBevelColor, alpha)
        c.drawRect(l + b, t + b, r - b, t + b2, paint)
        c.drawRect(l + b, t + b2, l + b2, bot - b, paint)
        paint.color = withAlpha(innerShadowColor, alpha)
        c.drawRect(l + b2, bot - b2, r - b, bot - b, paint)
        c.drawRect(r - b2, t + b2, r - b, bot - b2, paint)
        paint.color = withAlpha(faceColor, alpha)
        c.drawRect(l + b2, t + b2, r - b2, bot - b2, paint)
    }

    fun drawPixelButtonPrimary(
        c: Canvas,
        rect: RectF,
        label: String,
        textSize: Float,
        dp: Float,
        icon: PixelSprites.UiIcon? = null,
        dimmed: Boolean = false,
        alpha: Int = 255,
    ) {
        if (dimmed) {
            drawBevelButton(
                c = c,
                rect = rect,
                dp = dp,
                shadowColor = 0xFF0D0F1D.toInt(),
                outerColor = 0xFF5A6584.toInt(),
                midBevelColor = 0xFF39425E.toInt(),
                innerShadowColor = 0xFF1A2034.toInt(),
                faceColor = 0xFF262D46.toInt(),
                alpha = alpha,
            )
            drawButtonLabelAndIcon(c, rect, label, textSize, dp, 0xFF8C98BC.toInt(), icon, alpha)
            return
        }
        drawBevelButton(
            c = c,
            rect = rect,
            dp = dp,
            shadowColor = 0xFF0D0F1D.toInt(),
            outerColor = 0xFFFFF5D6.toInt(),
            midBevelColor = 0xFFFFD872.toInt(),
            innerShadowColor = 0xFFB86C14.toInt(),
            faceColor = 0xFFF0A828.toInt(),
            alpha = alpha,
        )
        drawButtonLabelAndIcon(c, rect, label, textSize, dp, 0xFF141220.toInt(), icon, alpha)
    }

    fun drawPixelButtonSecondary(
        c: Canvas,
        rect: RectF,
        label: String,
        textSize: Float,
        dp: Float,
        textColor: Int = 0xFFF8F6EE.toInt(),
        icon: PixelSprites.UiIcon? = null,
        alpha: Int = 255,
    ) {
        drawBevelButton(
            c = c,
            rect = rect,
            dp = dp,
            shadowColor = 0xFF0D0F1D.toInt(),
            outerColor = 0xFF96A4D4.toInt(),
            midBevelColor = 0xFF3C4780.toInt(),
            innerShadowColor = 0xFF151933.toInt(),
            faceColor = 0xFF252C52.toInt(),
            alpha = alpha,
        )
        drawButtonLabelAndIcon(c, rect, label, textSize, dp, textColor, icon, alpha)
    }

    fun drawModePill(
        c: Canvas,
        rect: RectF,
        label: String,
        selected: Boolean,
        dp: Float,
        icon: PixelSprites.UiIcon? = null,
        accentColor: Int = 0xFFFFE05C.toInt(),
        owned: Boolean = false,
        dimmed: Boolean = false,
        subLabel: String? = null,
    ) {
        val fillColor = when {
            selected -> 0xFF293568.toInt()
            owned -> 0xFF16203D.toInt()
            dimmed -> 0xFF0E1122.toInt()
            else -> 0xFF12162D.toInt()
        }
        val borderColor = when {
            selected -> accentColor
            owned -> 0xFF56C4A4.toInt()
            dimmed -> 0xFF27304F.toInt()
            else -> 0xFF3A467A.toInt()
        }
        drawBorderedRect(c, rect, fillColor, borderColor, 2f * dp)

        val textColor = when {
            selected -> if (accentColor == 0xFFFFE05C.toInt()) 0xFFFFF4A8.toInt() else accentColor
            owned -> 0xFFD8F6EE.toInt()
            dimmed -> 0xFF647096.toInt()
            else -> 0xFFA2B0D8.toInt()
        }

        val baseSize = if (subLabel != null) 7.2f * dp else 8.5f * dp
        val maxW = (rect.width() - 8f * dp).coerceAtLeast(12f)
        if (icon != null) {
            drawCenteredIconLabel(
                c = c,
                rect = rect,
                label = label,
                textSize = baseSize,
                iconBaseSize = 8.5f * dp,
                dp = dp,
                textColor = textColor,
                icon = icon,
                useDisplayFont = false,
                iconScaleFactor = 1.1f,
                iconGapDp = 3.5f,
                maxContentW = maxW,
                minAvailTextW = 8f,
            )
        } else if (subLabel != null) {
            drawFittedText(
                c = c,
                text = label,
                x = rect.centerX(),
                y = rect.top + rect.height() * 0.35f,
                baseSize = baseSize,
                maxW = maxW,
                color = textColor,
                useDisplayFont = false,
                align = Paint.Align.CENTER,
                verticalCenter = true,
                minMaxW = 12f,
            )
            drawFittedText(
                c = c,
                text = subLabel,
                x = rect.centerX(),
                y = rect.top + rect.height() * 0.74f,
                baseSize = 6.2f * dp,
                maxW = maxW,
                color = 0xFFFFE05C.toInt(),
                useDisplayFont = false,
                align = Paint.Align.CENTER,
                verticalCenter = true,
                minMaxW = 12f,
            )
        } else {
            drawFittedText(
                c = c,
                text = label,
                x = rect.centerX(),
                y = rect.centerY(),
                baseSize = baseSize,
                maxW = maxW,
                color = textColor,
                useDisplayFont = false,
                align = Paint.Align.CENTER,
                verticalCenter = true,
                minMaxW = 12f,
            )
        }
    }

    /**
     * Flat recessed non-interactive status badge (for DONE / LOCK / +RewardC) so non-clickable states
     * never visually mimic clickable 3D beveled buttons.
     */
    fun drawStatusBadge(
        c: Canvas,
        r: RectF,
        label: String,
        textSize: Float,
        dp: Float,
        textColor: Int,
        bgColor: Int = 0xFF0E1226.toInt(),
        borderColor: Int = 0xFF2D3862.toInt(),
        icon: PixelSprites.UiIcon? = null,
    ) {
        drawBorderedRect(c, r, bgColor, borderColor, 1.5f * dp)

        val maxContentW = (r.width() - 10f * dp).coerceAtLeast(16f)
        if (icon != null) {
            drawCenteredIconLabel(
                c = c,
                rect = r,
                label = label,
                textSize = textSize,
                iconBaseSize = textSize,
                dp = dp,
                textColor = textColor,
                icon = icon,
                useDisplayFont = false,
                iconScaleFactor = 1.1f,
                iconGapDp = 4f,
                maxContentW = maxContentW,
                minAvailTextW = 10f,
            )
        } else {
            drawFittedText(
                c = c,
                text = label,
                x = r.centerX(),
                y = r.centerY(),
                baseSize = textSize,
                maxW = maxContentW,
                color = textColor,
                useDisplayFont = false,
                align = Paint.Align.CENTER,
                verticalCenter = true,
                minMaxW = 16f,
            )
        }
    }

    fun drawFittedText(
        c: Canvas,
        text: String,
        x: Float,
        y: Float,
        baseSize: Float,
        maxW: Float,
        color: Int,
        useDisplayFont: Boolean = false,
        align: Paint.Align = Paint.Align.CENTER,
        verticalCenter: Boolean = false,
        minMaxW: Float = 16f,
    ) {
        val tp = if (useDisplayFont) displayPaint else uiPaint
        tp.textAlign = align
        tp.textSize = baseSize
        if (maxW > 0f) {
            val safeW = maxW.coerceAtLeast(minMaxW)
            val measured = tp.measureText(text)
            if (measured > safeW && measured > 0f) {
                tp.textSize *= (safeW / measured)
            }
        }
        tp.color = color
        val drawY = if (verticalCenter) y - (tp.descent() + tp.ascent()) / 2f else y
        c.drawText(text, x, drawY, tp)
    }

    fun drawShadowDisplayText(
        c: Canvas,
        text: String,
        x: Float,
        y: Float,
        size: Float,
        color: Int,
        dp: Float,
        align: Paint.Align = Paint.Align.CENTER,
        maxW: Float = 0f,
    ) {
        displayPaint.textAlign = align
        displayPaint.textSize = size
        if (maxW > 0f) {
            val meas = displayPaint.measureText(text)
            if (meas > maxW && meas > 0f) {
                displayPaint.textSize *= (maxW / meas)
            }
        }
        displayPaint.color = 0xFF0F1120.toInt()
        c.drawText(text, x + 2.5f * dp, y + 2.5f * dp, displayPaint)
        displayPaint.color = color
        c.drawText(text, x, y, displayPaint)
    }

    private fun drawButtonLabelAndIcon(
        c: Canvas,
        rect: RectF,
        label: String,
        textSize: Float,
        dp: Float,
        textColor: Int,
        icon: PixelSprites.UiIcon?,
        alpha: Int = 255,
    ) {
        val tintedText = withAlpha(textColor, alpha)
        if (label.isEmpty()) {
            if (icon != null) {
                val iconScale = (minOf(rect.width(), rect.height()) * 0.46f) / maxOf(icon.cols, icon.rows)
                val ix = rect.centerX() - (icon.cols * iconScale) / 2f
                val iy = rect.centerY() - (icon.rows * iconScale) / 2f
                PixelSprites.drawUiIcon(c, icon, ix, iy, iconScale, alpha)
            }
            return
        }
        if (icon != null) {
            drawCenteredIconLabel(
                c = c,
                rect = rect,
                label = label,
                textSize = textSize,
                iconBaseSize = textSize,
                dp = dp,
                textColor = tintedText,
                icon = icon,
                useDisplayFont = true,
                iconScaleFactor = 1.18f,
                iconGapDp = 4.5f,
                maxContentW = (rect.width() - 10f * dp).coerceAtLeast(16f),
                minAvailTextW = 10f,
                alpha = alpha,
            )
        } else {
            drawFittedText(
                c = c,
                text = label,
                x = rect.centerX(),
                y = rect.centerY(),
                baseSize = textSize,
                maxW = (rect.width() - 10f * dp).coerceAtLeast(12f),
                color = tintedText,
                useDisplayFont = true,
                align = Paint.Align.CENTER,
                verticalCenter = true,
                minMaxW = 12f,
            )
        }
    }

    private fun drawCenteredIconLabel(
        c: Canvas,
        rect: RectF,
        label: String,
        textSize: Float,
        iconBaseSize: Float,
        dp: Float,
        textColor: Int,
        icon: PixelSprites.UiIcon,
        useDisplayFont: Boolean,
        iconScaleFactor: Float,
        iconGapDp: Float,
        maxContentW: Float,
        minAvailTextW: Float,
        alpha: Int = 255,
    ) {
        val tp = if (useDisplayFont) displayPaint else uiPaint
        val iconScale = (iconBaseSize * iconScaleFactor) / icon.rows
        val iconW = icon.cols * iconScale
        val iconGap = iconGapDp * dp
        tp.textSize = textSize
        var textW = tp.measureText(label)
        if (iconW + iconGap + textW > maxContentW && textW > 0f) {
            val availTextW = (maxContentW - iconW - iconGap).coerceAtLeast(minAvailTextW)
            tp.textSize *= (availTextW / textW).coerceAtMost(1f)
            textW = tp.measureText(label)
        }
        val startX = rect.centerX() - (iconW + iconGap + textW) / 2f
        val iy = rect.centerY() - (icon.rows * iconScale) / 2f
        PixelSprites.drawUiIcon(c, icon, startX, iy, iconScale, alpha)
        tp.textAlign = Paint.Align.LEFT
        tp.color = textColor
        val baseline = rect.centerY() - (tp.descent() + tp.ascent()) / 2f
        c.drawText(label, startX + iconW + iconGap, baseline, tp)
    }
}
