package com.gabigtr123.pixelstride.nativealpha

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF

class MetaModalsRenderer(
    private val paint: Paint,
    private val strokePaint: Paint,
    private val displayPaint: Paint,
    private val uiPaint: Paint,
    private val buttons: MutableList<HitButton>,
    private val onModalPanelRect: (RectF) -> Unit,
    private val drawPixelPanel: (Canvas, RectF, Float) -> Unit,
    private val drawPrimaryBtn: (Canvas, RectF, String, Float, Float, Boolean) -> Unit,
    private val drawSecondaryBtn: (Canvas, RectF, String, Float, Float, Int, PixelSprites.UiIcon?) -> Unit,
    private val drawModePill: (Canvas, RectF, String, Boolean, Float, PixelSprites.UiIcon?, Int, Boolean, Boolean) -> Unit,
    private val drawShadowTitle: (Canvas, String, Float, Float, Float, Int, Float, Paint.Align, Float) -> Unit,
) {
    private fun primaryBtn(
        c: Canvas,
        r: RectF,
        label: String,
        sz: Float,
        dp: Float,
        dimmed: Boolean = false,
    ) = drawPrimaryBtn(c, r, label, sz, dp, dimmed)

    private fun secondaryBtn(
        c: Canvas,
        r: RectF,
        label: String,
        sz: Float,
        dp: Float,
        col: Int = 0xFFF8F6EE.toInt(),
        icon: PixelSprites.UiIcon? = null,
    ) = drawSecondaryBtn(c, r, label, sz, dp, col, icon)

    private fun modePill(
        c: Canvas,
        r: RectF,
        label: String,
        sel: Boolean,
        dp: Float,
        icon: PixelSprites.UiIcon? = null,
        accent: Int = 0xFFFFE05C.toInt(),
        owned: Boolean = false,
        dimmed: Boolean = false,
    ) = drawModePill(c, r, label, sel, dp, icon, accent, owned, dimmed)

    private fun shadowTitle(
        c: Canvas,
        txt: String,
        x: Float,
        y: Float,
        sz: Float,
        col: Int,
        dp: Float,
        al: Paint.Align = Paint.Align.CENTER,
        maxW: Float = 0f,
    ) = drawShadowTitle(c, txt, x, y, sz, col, dp, al, maxW)

    private fun expandHitRect(r: RectF, minSize: Float): RectF {
        val padX = ((minSize - r.width()) / 2f).coerceAtLeast(0f)
        val padY = ((minSize - r.height()) / 2f).coerceAtLeast(0f)
        return RectF(r.left - padX, r.top - padY, r.right + padX, r.bottom + padY)
    }

    /**
     * Flat recessed non-interactive status badge (for DONE / LOCK / +RewardC) so non-clickable states
     * never visually mimic clickable 3D beveled buttons.
     */
    private fun drawStatusBadge(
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
        paint.color = bgColor
        c.drawRect(r, paint)
        strokePaint.color = borderColor
        strokePaint.strokeWidth = 1.5f * dp
        c.drawRect(r, strokePaint)

        uiPaint.textSize = textSize
        val maxContentW = (r.width() - 10f * dp).coerceAtLeast(16f)
        if (icon != null) {
            val iconScale = (textSize * 1.1f) / icon.rows
            val iconW = icon.cols * iconScale
            val iconGap = 4f * dp
            var tw = uiPaint.measureText(label)
            if (iconW + iconGap + tw > maxContentW && tw > 0f) {
                val avail = (maxContentW - iconW - iconGap).coerceAtLeast(10f)
                uiPaint.textSize *= (avail / tw).coerceAtMost(1f)
                tw = uiPaint.measureText(label)
            }
            val startX = r.centerX() - (iconW + iconGap + tw) / 2f
            val iy = r.centerY() - (icon.rows * iconScale) / 2f
            PixelSprites.drawUiIcon(c, icon, startX, iy, iconScale)
            uiPaint.textAlign = Paint.Align.LEFT
            uiPaint.color = textColor
            val baseline = r.centerY() - (uiPaint.descent() + uiPaint.ascent()) / 2f
            c.drawText(label, startX + iconW + iconGap, baseline, uiPaint)
        } else {
            val tw = uiPaint.measureText(label)
            if (tw > maxContentW && tw > 0f) {
                uiPaint.textSize *= (maxContentW / tw)
            }
            uiPaint.textAlign = Paint.Align.CENTER
            uiPaint.color = textColor
            val baseline = r.centerY() - (uiPaint.descent() + uiPaint.ascent()) / 2f
            c.drawText(label, r.centerX(), baseline, uiPaint)
        }
    }

    private fun drawFittedLeftDisplay(c: Canvas, text: String, x: Float, y: Float, baseSize: Float, maxW: Float, color: Int) {
        displayPaint.textAlign = Paint.Align.LEFT
        displayPaint.textSize = baseSize
        val safeW = maxW.coerceAtLeast(16f)
        val meas = displayPaint.measureText(text)
        if (meas > safeW && meas > 0f) {
            displayPaint.textSize *= (safeW / meas)
        }
        displayPaint.color = color
        c.drawText(text, x, y, displayPaint)
    }

    private fun drawFittedLeftUi(c: Canvas, text: String, x: Float, y: Float, baseSize: Float, maxW: Float, color: Int) {
        uiPaint.textAlign = Paint.Align.LEFT
        uiPaint.textSize = baseSize
        val safeW = maxW.coerceAtLeast(16f)
        val meas = uiPaint.measureText(text)
        if (meas > safeW && meas > 0f) {
            uiPaint.textSize *= (safeW / meas)
        }
        uiPaint.color = color
        c.drawText(text, x, y, uiPaint)
    }

    fun drawShopModal(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        engine: GameEngine,
        meta: MetaProgressionManager,
        activeTab: ShopTab,
        lang: AppLang = AppLang.EN,
    ) {
        paint.color = 0xCC0B0D1A.toInt()
        c.drawRect(0f, 0f, vw, vh, paint)
        val availW = (vw - leftSafe - rightSafe - 16f).coerceAtLeast(200f)
        val availH = (vh - topSafe - bottomSafe - 12f).coerceAtLeast(180f)
        val dp = minOf(availW / 344f, availH / 462f)
        val cx = leftSafe + (vw - leftSafe - rightSafe) / 2f
        val panelW = 344f * dp
        val panelH = 462f * dp
        val topY = topSafe + (vh - topSafe - bottomSafe - panelH) / 2f
        val panelRect = RectF(cx - panelW / 2f, topY, cx + panelW / 2f, topY + panelH)
        onModalPanelRect(panelRect)
        drawPixelPanel(c, panelRect, dp)

        // Header + Coin Bank + X (with auto-fitted title and generous 40dp touch target!)
        shadowTitle(
            c,
            Strings.shopTitle(lang),
            panelRect.left + 16f * dp,
            topY + 30f * dp,
            12f * dp,
            0xFFFFE05C.toInt(),
            dp,
            Paint.Align.LEFT,
            panelW - 76f * dp,
        )
        PixelSprites.drawUiIcon(c, PixelSprites.UiIcon.COIN, panelRect.left + 16f * dp, topY + 36f * dp, 1.1f * dp)
        drawFittedLeftUi(
            c,
            "BANK: ${engine.totalCoins} COINS",
            panelRect.left + 31f * dp,
            topY + 46f * dp,
            10f * dp,
            panelW - 88f * dp,
            0xFF78F0A8.toInt(),
        )

        val closeRect = RectF(panelRect.right - 44f * dp, topY + 12f * dp, panelRect.right - 14f * dp, topY + 40f * dp)
        secondaryBtn(c, closeRect, "X", 10f * dp, dp)
        buttons.add(HitButton(UiAction.CLOSE_MODAL, expandHitRect(closeRect, 40f * dp)))

        // 4 Tab Pills
        val innerW = panelW - 28f * dp
        val leftX = cx - innerW / 2f
        val tabY = topY + 56f * dp
        val tabW = (innerW - 12f * dp) / 4f
        for (i in ShopTab.entries.indices) {
            val tab = ShopTab.entries[i]
            val r = RectF(leftX + i * (tabW + 4f * dp), tabY, leftX + i * (tabW + 4f * dp) + tabW, tabY + 26f * dp)
            modePill(c, r, tab.label, activeTab == tab, dp)
            buttons.add(HitButton(UiAction.SHOP_TAB, r, tab.name))
        }

        val bodyY = tabY + 38f * dp
        when (activeTab) {
            ShopTab.WARDROBE -> drawShopWardrobe(c, leftX, bodyY, innerW, dp, engine, meta)
            ShopTab.GADGETS -> drawShopGadgets(c, leftX, bodyY, innerW, dp, engine, meta)
            ShopTab.BOOSTS -> drawShopBoosts(c, leftX, bodyY, innerW, dp, engine, meta)
            ShopTab.TOP5 -> drawShopTop5(c, leftX, bodyY, innerW, dp, meta)
        }
    }

    private fun drawShopWardrobe(
        c: Canvas,
        leftX: Float,
        startY: Float,
        innerW: Float,
        dp: Float,
        engine: GameEngine,
        meta: MetaProgressionManager,
    ) {
        var y = startY
        // Hats (3x2)
        drawFittedLeftDisplay(c, "HATS (TAP TO BUY / EQUIP)", leftX, y, 7.5f * dp, innerW, 0xFF78E8FF.toInt())
        y += 5f * dp
        val colW = (innerW - 10f * dp) / 3f
        for (i in HatId.entries.indices) {
            val hat = HatId.entries[i]
            val col = i % 3
            val row = i / 3
            val r = RectF(leftX + col * (colW + 5f * dp), y + row * 25f * dp, leftX + col * (colW + 5f * dp) + colW, y + row * 25f * dp + 22f * dp)
            val owned = meta.ownedHats.contains(hat)
            val eq = meta.equippedHat == hat
            val label = if (owned) hat.label else "${hat.label} ${hat.price}C"
            modePill(
                c = c,
                r = r,
                label = label,
                sel = eq,
                dp = dp,
                icon = if (eq) PixelSprites.UiIcon.CHECK else null,
                owned = owned && !eq,
                dimmed = !owned && engine.totalCoins < hat.price,
            )
            buttons.add(HitButton(UiAction.SHOP_HAT, r, hat.name))
        }

        // Capes / Back gear (2x2)
        y += 58f * dp
        drawFittedLeftDisplay(c, "CAPES & WINGS", leftX, y, 7.5f * dp, innerW, 0xFF78E8FF.toInt())
        y += 5f * dp
        val capeW = (innerW - 6f * dp) / 2f
        for (i in CapeId.entries.indices) {
            val cape = CapeId.entries[i]
            val col = i % 2
            val row = i / 2
            val r = RectF(leftX + col * (capeW + 6f * dp), y + row * 25f * dp, leftX + col * (capeW + 6f * dp) + capeW, y + row * 25f * dp + 22f * dp)
            val owned = meta.ownedCapes.contains(cape)
            val eq = meta.equippedCape == cape
            val label = if (owned) cape.label else "${cape.label} ${cape.price}C"
            modePill(
                c = c,
                r = r,
                label = label,
                sel = eq,
                dp = dp,
                icon = if (eq) PixelSprites.UiIcon.CHECK else null,
                owned = owned && !eq,
                dimmed = !owned && engine.totalCoins < cape.price,
            )
            buttons.add(HitButton(UiAction.SHOP_CAPE, r, cape.name))
        }

        // Pet Companions (5 cards: 2+2 + 1 centered/full-width festive card, showing perk!)
        y += 58f * dp
        drawFittedLeftDisplay(c, "PET COMPANIONS", leftX, y, 7.5f * dp, innerW, 0xFF78E8FF.toInt())
        y += 5f * dp
        val petCount = PetId.entries.size
        for (i in PetId.entries.indices) {
            val pet = PetId.entries[i]
            val isOddLast = (petCount % 2 == 1) && (i == petCount - 1)
            val col = i % 2
            val row = i / 2
            val rx = if (isOddLast) leftX else leftX + col * (capeW + 6f * dp)
            val rw = if (isOddLast) innerW else capeW
            val r = RectF(rx, y + row * 31f * dp, rx + rw, y + row * 31f * dp + 28f * dp)
            val owned = meta.ownedPets.contains(pet)
            val eq = engine.pet == pet
            val price = meta.petPrice(pet)
            val dimmed = !owned && engine.totalCoins < price
            paint.color = when {
                eq -> 0xFF293568.toInt()
                owned -> 0xFF16203D.toInt()
                dimmed -> 0xFF0F1222.toInt()
                else -> 0xFF12162D.toInt()
            }
            c.drawRect(r, paint)
            strokePaint.color = when {
                eq -> 0xFFFFE05C.toInt()
                owned -> 0xFF56C4A4.toInt()
                dimmed -> 0xFF283050.toInt()
                else -> 0xFF3A467A.toInt()
            }
            strokePaint.strokeWidth = 2f * dp
            c.drawRect(r, strokePaint)

            val priceStr = if (price == 0) "FREE" else "${price}C"
            val titleLabel = if (owned) pet.displayName else "${pet.displayName} · $priceStr"
            val titleX = if (eq) {
                PixelSprites.drawUiIcon(c, PixelSprites.UiIcon.CHECK, r.left + 6f * dp, r.top + 4f * dp, 0.85f * dp)
                r.left + 18f * dp
            } else {
                r.left + 7f * dp
            }
            drawFittedLeftUi(
                c,
                titleLabel,
                titleX,
                r.top + 12f * dp,
                8.2f * dp,
                r.right - titleX - 6f * dp,
                when {
                    eq -> 0xFFFFF4A8.toInt()
                    dimmed -> 0xFF667298.toInt()
                    else -> 0xFFE8F0FF.toInt()
                },
            )
            val perkStr = if (pet == PetId.NONE) "NO COMPANION" else pet.perk
            drawFittedLeftUi(
                c,
                perkStr,
                r.left + 7f * dp,
                r.bottom - 4.5f * dp,
                7f * dp,
                r.width() - 14f * dp,
                if (dimmed) 0xFF546082.toInt() else 0xFF78E8FF.toInt(),
            )
            buttons.add(HitButton(UiAction.SHOP_PET, r, pet.name))
        }

        // Runner Trails (3-col 2-row grid fits 5 trails cleanly)
        val petRows = (petCount + 1) / 2
        y += petRows * 31f * dp + 10f * dp
        drawFittedLeftDisplay(c, "RUNNER TRAILS", leftX, y, 7.5f * dp, innerW, 0xFFFFE05C.toInt())
        y += 5f * dp
        for (i in TrailId.entries.indices) {
            val trail = TrailId.entries[i]
            val col = i % 3
            val row = i / 3
            val r = RectF(leftX + col * (colW + 5f * dp), y + row * 25f * dp, leftX + col * (colW + 5f * dp) + colW, y + row * 25f * dp + 22f * dp)
            val owned = meta.ownedTrails.contains(trail)
            val eq = meta.equippedTrail == trail
            val label = if (owned) trail.label else "${trail.label} ${trail.price}C"
            modePill(
                c = c,
                r = r,
                label = label,
                sel = eq,
                dp = dp,
                icon = if (eq) PixelSprites.UiIcon.CHECK else null,
                owned = owned && !eq,
                dimmed = !owned && engine.totalCoins < trail.price,
            )
            buttons.add(HitButton(UiAction.SHOP_TRAIL, r, trail.name))
        }
    }

    private fun drawShopGadgets(
        c: Canvas,
        leftX: Float,
        startY: Float,
        innerW: Float,
        dp: Float,
        engine: GameEngine,
        meta: MetaProgressionManager,
    ) {
        var y = startY
        val slotsFull = meta.equippedGadgets.size >= meta.maxGadgetSlots()
        drawFittedLeftUi(
            c,
            "ACTIVE SLOTS: ${meta.equippedGadgets.size}/${meta.maxGadgetSlots()} (TAP ROW TO EQUIP / SWAP)",
            leftX,
            y,
            9f * dp,
            innerW,
            0xFF78E8FF.toInt(),
        )
        y += 10f * dp

        for (g in GadgetId.entries) {
            val rowRect = RectF(leftX, y, leftX + innerW, y + 42f * dp)
            val owned = meta.ownedGadgets.contains(g)
            val eq = meta.equippedGadgets.contains(g)
            val cantAfford = !owned && engine.totalCoins < g.price
            paint.color = when {
                eq -> 0xFF233060.toInt()
                cantAfford -> 0xFF0E1122.toInt()
                else -> 0xFF12162D.toInt()
            }
            c.drawRect(rowRect, paint)
            strokePaint.color = when {
                eq -> 0xFFFFE05C.toInt()
                owned -> 0xFF56C4A4.toInt()
                else -> 0xFF3A467A.toInt()
            }
            strokePaint.strokeWidth = 2f * dp
            c.drawRect(rowRect, strokePaint)

            val textMaxW = innerW - 108f * dp
            drawFittedLeftDisplay(
                c,
                g.label,
                rowRect.left + 10f * dp,
                rowRect.top + 17f * dp,
                8.3f * dp,
                textMaxW,
                if (eq) 0xFFFFF4A8.toInt() else if (cantAfford) 0xFF7C88AA.toInt() else 0xFFFFFFFF.toInt(),
            )
            drawFittedLeftUi(
                c,
                g.desc,
                rowRect.left + 10f * dp,
                rowRect.top + 33f * dp,
                8.8f * dp,
                textMaxW,
                if (cantAfford) 0xFF606D90.toInt() else 0xFF98ACDC.toInt(),
            )

            val btnRect = RectF(rowRect.right - 92f * dp, rowRect.top + 6f * dp, rowRect.right - 8f * dp, rowRect.bottom - 6f * dp)
            val btnLabel = when {
                eq -> "EQUIPPED"
                owned && slotsFull -> "SWAP"
                owned -> "EQUIP"
                else -> "${g.price}C"
            }
            if (eq) {
                primaryBtn(c, btnRect, btnLabel, 7.5f * dp, dp)
            } else if (owned) {
                secondaryBtn(c, btnRect, btnLabel, 8f * dp, dp, col = if (slotsFull) 0xFFFFE05C.toInt() else 0xFF78F0A8.toInt())
            } else {
                primaryBtn(c, btnRect, btnLabel, 8f * dp, dp, dimmed = cantAfford)
            }
            // Full row is tappable so players don't miss the right-side button on compact screens!
            buttons.add(HitButton(UiAction.SHOP_GADGET, rowRect, g.name))
            y += 47f * dp
        }

        if (!meta.thirdSlotUnlocked) {
            val slotRect = RectF(leftX, y + 4f * dp, leftX + innerW, y + 40f * dp)
            primaryBtn(c, slotRect, "UNLOCK SLOT #3 (400C)", 9.2f * dp, dp, dimmed = engine.totalCoins < 400)
            buttons.add(HitButton(UiAction.SHOP_UNLOCK_SLOT3, slotRect))
        }
    }

    private fun drawShopBoosts(
        c: Canvas,
        leftX: Float,
        startY: Float,
        innerW: Float,
        dp: Float,
        engine: GameEngine,
        meta: MetaProgressionManager,
    ) {
        var y = startY
        drawFittedLeftDisplay(c, "RUN BOOSTERS (AUTO-USED ON START)", leftX, y, 7.5f * dp, innerW, 0xFF78E8FF.toInt())
        y += 8f * dp

        for (b in BoosterId.entries) {
            val count = meta.boosters[b] ?: 0
            val cantAfford = engine.totalCoins < b.price
            val rowRect = RectF(leftX, y, leftX + innerW, y + 40f * dp)
            paint.color = 0xFF12162D.toInt()
            c.drawRect(rowRect, paint)
            strokePaint.color = if (count > 0) 0xFF78F0A8.toInt() else 0xFF3A467A.toInt()
            strokePaint.strokeWidth = 2f * dp
            c.drawRect(rowRect, strokePaint)

            val textMaxW = innerW - 100f * dp
            drawFittedLeftDisplay(c, "${b.label} (x$count)", rowRect.left + 8f * dp, rowRect.top + 16f * dp, 8.2f * dp, textMaxW, 0xFFFFF4A8.toInt())
            drawFittedLeftUi(c, b.desc, rowRect.left + 8f * dp, rowRect.top + 32f * dp, 8.5f * dp, textMaxW, 0xFF98ACDC.toInt())

            val btnRect = RectF(rowRect.right - 84f * dp, rowRect.top + 6f * dp, rowRect.right - 8f * dp, rowRect.bottom - 6f * dp)
            primaryBtn(c, btnRect, "BUY ${b.price}C", 7.6f * dp, dp, dimmed = cantAfford)
            buttons.add(HitButton(UiAction.SHOP_BOOSTER, rowRect, b.name))
            y += 44f * dp
        }

        // Permanent Upgrades (3 levels each)
        y += 10f * dp
        drawFittedLeftDisplay(c, "PERMANENT UPGRADES (LV 0–3)", leftX, y, 7.5f * dp, innerW, 0xFFFFE05C.toInt())
        y += 8f * dp

        for (u in UpgradeId.entries) {
            val lv = meta.upgradeLevel(u)
            val maxed = lv >= u.maxLevel
            val price = meta.upgradePrice(u)
            val cantAfford = !maxed && engine.totalCoins < price
            val rowRect = RectF(leftX, y, leftX + innerW, y + 40f * dp)
            paint.color = if (maxed) 0xFF1A2A34.toInt() else 0xFF12162D.toInt()
            c.drawRect(rowRect, paint)
            strokePaint.color = if (maxed) 0xFF78F0A8.toInt() else 0xFF3A467A.toInt()
            strokePaint.strokeWidth = 2f * dp
            c.drawRect(rowRect, strokePaint)

            val textMaxW = innerW - 100f * dp
            drawFittedLeftDisplay(
                c,
                "${u.label} LV $lv/${u.maxLevel}",
                rowRect.left + 8f * dp,
                rowRect.top + 16f * dp,
                8.2f * dp,
                textMaxW,
                if (maxed) 0xFF78F0A8.toInt() else 0xFFFFF4A8.toInt(),
            )
            drawFittedLeftUi(c, u.desc, rowRect.left + 8f * dp, rowRect.top + 32f * dp, 8.5f * dp, textMaxW, 0xFF98ACDC.toInt())

            val btnRect = RectF(rowRect.right - 84f * dp, rowRect.top + 6f * dp, rowRect.right - 8f * dp, rowRect.bottom - 6f * dp)
            if (maxed) {
                drawStatusBadge(c, btnRect, "MAXED", 8.2f * dp, dp, 0xFF78F0A8.toInt(), bgColor = 0xFF142A26.toInt(), borderColor = 0xFF48C878.toInt(), icon = PixelSprites.UiIcon.CHECK)
            } else {
                primaryBtn(c, btnRect, "${price}C", 8f * dp, dp, dimmed = cantAfford)
                buttons.add(HitButton(UiAction.SHOP_UPGRADE, rowRect, u.name))
            }
            y += 44f * dp
        }
    }

    private fun drawShopTop5(
        c: Canvas,
        leftX: Float,
        startY: Float,
        innerW: Float,
        dp: Float,
        meta: MetaProgressionManager,
    ) {
        var y = startY
        drawFittedLeftDisplay(c, "LOCAL TOP 5 RUNS", leftX, y, 9f * dp, innerW, 0xFF78E8FF.toInt())
        y += 14f * dp

        if (meta.topScores.isEmpty()) {
            uiPaint.textAlign = Paint.Align.CENTER
            uiPaint.textSize = 10.5f * dp
            uiPaint.color = 0xFFA2B0D8.toInt()
            c.drawText("NO RUNS YET — START RUNNING!", leftX + innerW / 2f, y + 40f * dp, uiPaint)
            return
        }

        for (i in meta.topScores.indices) {
            val e = meta.topScores[i]
            val r = RectF(leftX, y, leftX + innerW, y + 44f * dp)
            paint.color = if (i == 0) 0xFF282246.toInt() else 0xFF12162D.toInt()
            c.drawRect(r, paint)
            strokePaint.color = if (i == 0) 0xFFFFE05C.toInt() else 0xFF3A467A.toInt()
            strokePaint.strokeWidth = 2f * dp
            c.drawRect(r, strokePaint)

            drawFittedLeftDisplay(
                c,
                "#${i + 1}  ${e.score}",
                r.left + 12f * dp,
                r.top + 21f * dp,
                10.8f * dp,
                innerW - 24f * dp,
                if (i == 0) 0xFFFFE05C.toInt() else 0xFFFFFFFF.toInt(),
            )
            drawFittedLeftUi(
                c,
                "${e.hero} · ${e.mode} · ${e.date}",
                r.left + 12f * dp,
                r.top + 37f * dp,
                9f * dp,
                innerW - 24f * dp,
                0xFF78E8FF.toInt(),
            )
            y += 51f * dp
        }
    }

    fun drawCreatorModal(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        engine: GameEngine,
        meta: MetaProgressionManager,
        lang: AppLang = AppLang.EN,
    ) {
        paint.color = 0xCC0B0D1A.toInt()
        c.drawRect(0f, 0f, vw, vh, paint)
        val availW = (vw - leftSafe - rightSafe - 16f).coerceAtLeast(200f)
        val availH = (vh - topSafe - bottomSafe - 12f).coerceAtLeast(180f)
        val dp = minOf(availW / 336f, availH / 426f)
        val cx = leftSafe + (vw - leftSafe - rightSafe) / 2f
        val panelW = 336f * dp
        val panelH = 426f * dp
        val topY = topSafe + (vh - topSafe - bottomSafe - panelH) / 2f
        val panelRect = RectF(cx - panelW / 2f, topY, cx + panelW / 2f, topY + panelH)
        onModalPanelRect(panelRect)
        drawPixelPanel(c, panelRect, dp)

        shadowTitle(
            c,
            Strings.creatorTitle(lang),
            panelRect.left + 16f * dp,
            topY + 34f * dp,
            12.5f * dp,
            0xFF78F0A8.toInt(),
            dp,
            Paint.Align.LEFT,
            panelW - 76f * dp,
        )
        val closeRect = RectF(panelRect.right - 44f * dp, topY + 12f * dp, panelRect.right - 14f * dp, topY + 40f * dp)
        secondaryBtn(c, closeRect, "X", 10f * dp, dp)
        buttons.add(HitButton(UiAction.CLOSE_MODAL, expandHitRect(closeRect, 40f * dp)))

        // Live animated Custom Hero preview window (widened + clipped so WIZARD hat & WINGS cape never overflow!)
        val prevRect = RectF(cx - 84f * dp, topY + 50f * dp, cx + 84f * dp, topY + 174f * dp)
        paint.color = 0xFF10142A.toInt()
        c.drawRect(prevRect, paint)

        c.save()
        c.clipRect(prevRect)
        val spScale = 3.6f * dp
        PixelSprites.drawHero(
            canvas = c,
            hero = HeroId.CUSTOM,
            x = cx - (16f * spScale) / 2f,
            y = prevRect.top + 38f * dp,
            scale = spScale,
            onGround = true,
            ducking = false,
            animTime = engine.elapsed,
            custom = meta.customHero,
            hat = meta.equippedHat,
            cape = meta.equippedCape,
        )
        c.restore()

        strokePaint.color = 0xFFFFE05C.toInt()
        strokePaint.strokeWidth = 2f * dp
        c.drawRect(prevRect, strokePaint)

        val innerW = panelW - 32f * dp
        val leftX = cx - innerW / 2f
        val cfg = meta.customHero
        val skinIdx = cfg.skinIndex.mod(CustomHeroConfig.SKIN_COLORS.size)
        val hairIdx = cfg.hairIndex.mod(CustomHeroConfig.HAIR_COLORS.size)
        val tunicIdx = cfg.tunicIndex.mod(CustomHeroConfig.TUNIC_COLORS.size)
        val scarfIdx = cfg.scarfIndex.mod(CustomHeroConfig.SCARF_COLORS.size)
        val bootsIdx = cfg.bootsIndex.mod(CustomHeroConfig.BOOTS_COLORS.size)
        val cells = listOf(
            Triple(if (cfg.isFemale) "STYLE: F" else "STYLE: M", if (cfg.isFemale) 0xFFFF78B4.toInt() else 0xFF58A8FF.toInt(), "STYLE"),
            Triple("SKIN ${skinIdx + 1}/${CustomHeroConfig.SKIN_COLORS.size}", CustomHeroConfig.SKIN_COLORS[skinIdx], "SKIN"),
            Triple("HAIR ${hairIdx + 1}/${CustomHeroConfig.HAIR_COLORS.size}", CustomHeroConfig.HAIR_COLORS[hairIdx].second, "HAIR"),
            Triple("TUNIC ${tunicIdx + 1}/${CustomHeroConfig.TUNIC_COLORS.size}", CustomHeroConfig.TUNIC_COLORS[tunicIdx].first, "TUNIC"),
            Triple("SCARF ${scarfIdx + 1}/${CustomHeroConfig.SCARF_COLORS.size}", CustomHeroConfig.SCARF_COLORS[scarfIdx].first, "SCARF"),
            Triple("BOOTS ${bootsIdx + 1}/${CustomHeroConfig.BOOTS_COLORS.size}", CustomHeroConfig.BOOTS_COLORS[bootsIdx].first, "BOOTS"),
        )
        val colW = (innerW - 8f * dp) / 2f
        val gridY = topY + 186f * dp
        for (i in cells.indices) {
            val (label, swatchColor, key) = cells[i]
            val col = i % 2
            val row = i / 2
            val rx = leftX + col * (colW + 8f * dp)
            val ry = gridY + row * 47f * dp
            val r = RectF(rx, ry, rx + colW, ry + 39f * dp)
            paint.color = 0xFF12162D.toInt()
            c.drawRect(r, paint)
            strokePaint.color = 0xFF3A467A.toInt()
            strokePaint.strokeWidth = 2f * dp
            c.drawRect(r, strokePaint)

            paint.color = swatchColor
            c.drawRect(r.left + 8f * dp, r.top + 8f * dp, r.left + 26f * dp, r.bottom - 8f * dp, paint)

            drawFittedLeftDisplay(
                c,
                label,
                r.left + 33f * dp,
                r.centerY() + 3.5f * dp,
                7.8f * dp,
                r.width() - 40f * dp,
                0xFFFFFFFF.toInt(),
            )
            buttons.add(HitButton(UiAction.CREATOR_CYCLE, r, key))
        }

        val doneRect = RectF(leftX, panelRect.bottom - 52f * dp, leftX + innerW, panelRect.bottom - 14f * dp)
        primaryBtn(c, doneRect, Strings.useCustomHero(lang), 10f * dp, dp)
        buttons.add(HitButton(UiAction.CREATOR_USE, doneRect))
    }

    fun drawDailyModal(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        meta: MetaProgressionManager,
        lang: AppLang = AppLang.EN,
    ) {
        paint.color = 0xCC0B0D1A.toInt()
        c.drawRect(0f, 0f, vw, vh, paint)
        val availW = (vw - leftSafe - rightSafe - 16f).coerceAtLeast(200f)
        val availH = (vh - topSafe - bottomSafe - 12f).coerceAtLeast(180f)
        val dp = minOf(availW / 336f, availH / 402f)
        val cx = leftSafe + (vw - leftSafe - rightSafe) / 2f
        val panelW = 336f * dp
        val panelH = 402f * dp
        val topY = topSafe + (vh - topSafe - bottomSafe - panelH) / 2f
        val panelRect = RectF(cx - panelW / 2f, topY, cx + panelW / 2f, topY + panelH)
        onModalPanelRect(panelRect)
        drawPixelPanel(c, panelRect, dp)

        shadowTitle(
            c,
            Strings.dailyTitle(lang),
            panelRect.left + 16f * dp,
            topY + 33f * dp,
            12.5f * dp,
            0xFFFFE05C.toInt(),
            dp,
            Paint.Align.LEFT,
            panelW - 76f * dp,
        )
        val closeRect = RectF(panelRect.right - 44f * dp, topY + 12f * dp, panelRect.right - 14f * dp, topY + 40f * dp)
        secondaryBtn(c, closeRect, "X", 10f * dp, dp)
        buttons.add(HitButton(UiAction.CLOSE_MODAL, expandHitRect(closeRect, 40f * dp)))

        val innerW = panelW - 32f * dp
        val leftX = cx - innerW / 2f

        // 7-Day Streak Banner
        val streakBox = RectF(leftX, topY + 48f * dp, leftX + innerW, topY + 110f * dp)
        paint.color = 0xFF1D254A.toInt()
        c.drawRect(streakBox, paint)
        strokePaint.color = 0xFFFFE05C.toInt()
        strokePaint.strokeWidth = 2f * dp
        c.drawRect(streakBox, strokePaint)

        PixelSprites.drawUiIcon(c, PixelSprites.UiIcon.STREAK, streakBox.left + 10f * dp, streakBox.top + 8f * dp, 1.3f * dp)
        drawFittedLeftDisplay(
            c,
            "7-DAY STREAK: DAY ${meta.streakDays}/7",
            streakBox.left + 27f * dp,
            streakBox.top + 21f * dp,
            9f * dp,
            innerW - 36f * dp,
            0xFFFFE05C.toInt(),
        )
        drawFittedLeftUi(
            c,
            "D2: +150 PTS · D3: FREE SHIELD · D5: MAGNET",
            streakBox.left + 10f * dp,
            streakBox.top + 38f * dp,
            8.4f * dp,
            innerW - 20f * dp,
            0xFF78F0A8.toInt(),
        )

        // 7 day pips
        val pipW = (innerW - 20f * dp - 24f * dp) / 7f
        for (d in 1..7) {
            val px = streakBox.left + 10f * dp + (d - 1) * (pipW + 4f * dp)
            paint.color = if (d <= meta.streakDays) 0xFF78F0A8.toInt() else 0xFF0D1022.toInt()
            c.drawRect(px, streakBox.bottom - 13f * dp, px + pipW, streakBox.bottom - 6f * dp, paint)
        }

        // 3 Daily Missions
        var y = topY + 124f * dp
        for (i in meta.dailyMissions.indices) {
            val m = meta.dailyMissions[i]
            val r = RectF(leftX, y, leftX + innerW, y + 78f * dp)
            paint.color = if (m.completed) 0xFF142A26.toInt() else 0xFF12162D.toInt()
            c.drawRect(r, paint)
            strokePaint.color = if (m.completed) 0xFF48C878.toInt() else 0xFF3A467A.toInt()
            strokePaint.strokeWidth = 2f * dp
            c.drawRect(r, strokePaint)

            val textMaxW = innerW - 108f * dp
            drawFittedLeftDisplay(c, m.title, r.left + 10f * dp, r.top + 22f * dp, 8.5f * dp, textMaxW, 0xFFFFFFFF.toInt())
            drawFittedLeftUi(c, "${m.progress} / ${m.target}   (+${m.rewardCoins}C)", r.left + 10f * dp, r.top + 42f * dp, 9.5f * dp, textMaxW, 0xFF78E8FF.toInt())

            // Progress bar
            val barW = innerW - 110f * dp
            paint.color = 0xFF0A0C18.toInt()
            c.drawRect(r.left + 10f * dp, r.bottom - 18f * dp, r.left + 10f * dp + barW, r.bottom - 10f * dp, paint)
            val pct = (m.progress.toFloat() / m.target.toFloat()).coerceIn(0f, 1f)
            paint.color = if (m.completed) 0xFF78F0A8.toInt() else 0xFFFFE05C.toInt()
            c.drawRect(r.left + 10f * dp, r.bottom - 18f * dp, r.left + 10f * dp + barW * pct, r.bottom - 10f * dp, paint)

            val btn = RectF(r.right - 90f * dp, r.top + 20f * dp, r.right - 8f * dp, r.bottom - 20f * dp)
            when {
                m.claimed -> {
                    drawStatusBadge(
                        c,
                        btn,
                        "DONE",
                        8.5f * dp,
                        dp,
                        0xFF78F0A8.toInt(),
                        bgColor = 0xFF102420.toInt(),
                        borderColor = 0xFF48C878.toInt(),
                        icon = PixelSprites.UiIcon.CHECK,
                    )
                }
                m.completed -> {
                    primaryBtn(c, btn, "CLAIM", 8.5f * dp, dp)
                    buttons.add(HitButton(UiAction.CLAIM_DAILY, btn, i.toString()))
                }
                else -> {
                    drawStatusBadge(c, btn, "+${m.rewardCoins}C", 9f * dp, dp, 0xFFA2B0D8.toInt())
                }
            }
            y += 88f * dp
        }
    }

    fun drawTrophyModal(
        c: Canvas,
        vw: Float,
        vh: Float,
        topSafe: Float,
        bottomSafe: Float,
        leftSafe: Float,
        rightSafe: Float,
        meta: MetaProgressionManager,
        page: Int,
        lang: AppLang = AppLang.EN,
    ) {
        paint.color = 0xCC0B0D1A.toInt()
        c.drawRect(0f, 0f, vw, vh, paint)
        val availW = (vw - leftSafe - rightSafe - 16f).coerceAtLeast(200f)
        val availH = (vh - topSafe - bottomSafe - 12f).coerceAtLeast(180f)
        val dp = minOf(availW / 344f, availH / 462f)
        val cx = leftSafe + (vw - leftSafe - rightSafe) / 2f
        val panelW = 344f * dp
        val panelH = 462f * dp
        val topY = topSafe + (vh - topSafe - bottomSafe - panelH) / 2f
        val panelRect = RectF(cx - panelW / 2f, topY, cx + panelW / 2f, topY + panelH)
        onModalPanelRect(panelRect)
        drawPixelPanel(c, panelRect, dp)

        PixelSprites.drawUiIcon(c, PixelSprites.UiIcon.TROPHY, panelRect.left + 16f * dp, topY + 17f * dp, 1.6f * dp)
        shadowTitle(
            c,
            Strings.trophyTitle(lang),
            panelRect.left + 36f * dp,
            topY + 32f * dp,
            12f * dp,
            0xFFFFE05C.toInt(),
            dp,
            Paint.Align.LEFT,
            panelW - 96f * dp,
        )
        val closeRect = RectF(panelRect.right - 44f * dp, topY + 12f * dp, panelRect.right - 14f * dp, topY + 40f * dp)
        secondaryBtn(c, closeRect, "X", 10f * dp, dp)
        buttons.add(HitButton(UiAction.CLOSE_MODAL, expandHitRect(closeRect, 40f * dp)))

        val innerW = panelW - 28f * dp
        val leftX = cx - innerW / 2f

        // Career Stats Strip (auto-fitted so large lifetime numbers never overflow)
        val careerText = "RUNS:${meta.careerRuns} · ${meta.careerDistance}M · ${meta.careerStomps} STOMP · ${meta.careerBosses} BOSS"
        drawFittedLeftUi(c, careerText, leftX, topY + 51f * dp, 8.5f * dp, innerW, 0xFF78E8FF.toInt())

        // Paginated 6 achievements per page (12 total)
        val perPage = 6
        val startIdx = (page % 2) * perPage
        val slice = ALL_ACHIEVEMENTS.subList(startIdx, minOf(startIdx + perPage, ALL_ACHIEVEMENTS.size))
        var y = topY + 62f * dp
        for (def in slice) {
            val unlocked = meta.unlockedTrophies.contains(def.id)
            val claimed = meta.claimedTrophies.contains(def.id)
            val r = RectF(leftX, y, leftX + innerW, y + 52f * dp)
            paint.color = if (unlocked) 0xFF241F3A.toInt() else 0xFF12162D.toInt()
            c.drawRect(r, paint)
            strokePaint.color = if (unlocked) 0xFFFFE05C.toInt() else 0xFF3A467A.toInt()
            strokePaint.strokeWidth = 2f * dp
            c.drawRect(r, strokePaint)

            val textX = if (unlocked) {
                PixelSprites.drawUiIcon(c, PixelSprites.UiIcon.TROPHY, r.left + 8f * dp, r.top + 8f * dp, 1.25f * dp)
                r.left + 25f * dp
            } else {
                r.left + 10f * dp
            }

            val titleMaxW = r.right - 96f * dp - textX
            drawFittedLeftDisplay(
                c,
                def.title,
                textX,
                r.top + 19f * dp,
                8.2f * dp,
                titleMaxW,
                if (unlocked) 0xFFFFE05C.toInt() else 0xFF98ACDC.toInt(),
            )
            drawFittedLeftUi(
                c,
                def.desc,
                r.left + 10f * dp,
                r.top + 37f * dp,
                8.8f * dp,
                innerW - 106f * dp,
                if (unlocked) 0xFFE8F0FF.toInt() else 0xFF7888B0.toInt(),
            )

            val btn = RectF(r.right - 90f * dp, r.top + 9f * dp, r.right - 8f * dp, r.bottom - 9f * dp)
            when {
                claimed -> {
                    drawStatusBadge(
                        c,
                        btn,
                        "DONE",
                        8.2f * dp,
                        dp,
                        0xFF78F0A8.toInt(),
                        bgColor = 0xFF102420.toInt(),
                        borderColor = 0xFF48C878.toInt(),
                        icon = PixelSprites.UiIcon.CHECK,
                    )
                }
                unlocked -> {
                    primaryBtn(c, btn, "+${def.rewardCoins}C", 8.5f * dp, dp)
                    buttons.add(HitButton(UiAction.CLAIM_TROPHY, btn, def.id))
                }
                else -> {
                    drawStatusBadge(c, btn, "LOCK · ${def.rewardCoins}C", 8f * dp, dp, 0xFF7E8EB8.toInt())
                }
            }
            y += 57f * dp
        }

        // Page 1 / Page 2 toggle
        val navY = panelRect.bottom - 44f * dp
        val p1 = RectF(leftX, navY, cx - 4f * dp, navY + 32f * dp)
        val p2 = RectF(cx + 4f * dp, navY, leftX + innerW, navY + 32f * dp)
        modePill(c, p1, "PAGE 1 (1-6)", page % 2 == 0, dp)
        modePill(c, p2, "PAGE 2 (7-12)", page % 2 == 1, dp)
        buttons.add(HitButton(UiAction.TROPHY_PAGE, p1, "0"))
        buttons.add(HitButton(UiAction.TROPHY_PAGE, p2, "1"))
    }
}
