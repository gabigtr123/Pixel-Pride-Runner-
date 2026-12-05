package com.gabigtr123.pixelstride.nativealpha

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF

/**
 * Renders the 4 Meta Progression modals (Shop, Custom Hero Creator, Daily Missions, Trophy Room),
 * sharing paints, fitted text, buttons, status badges, and modal frame scaffolds from [PixelUiToolkit].
 */
internal class MetaModalsRenderer(
    private val ui: PixelUiToolkit,
) {
    private fun drawFittedLeftDisplay(
        c: Canvas,
        text: String,
        x: Float,
        y: Float,
        baseSize: Float,
        maxW: Float,
        color: Int,
    ) = ui.drawFittedText(
        c = c,
        text = text,
        x = x,
        y = y,
        baseSize = baseSize,
        maxW = maxW,
        color = color,
        useDisplayFont = true,
        align = Paint.Align.LEFT,
    )

    private fun drawFittedLeftUi(
        c: Canvas,
        text: String,
        x: Float,
        y: Float,
        baseSize: Float,
        maxW: Float,
        color: Int,
    ) = ui.drawFittedText(
        c = c,
        text = text,
        x = x,
        y = y,
        baseSize = baseSize,
        maxW = maxW,
        color = color,
        useDisplayFont = false,
        align = Paint.Align.LEFT,
    )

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
        val frame = ui.drawModalFrame(
            c = c,
            vw = vw,
            vh = vh,
            topSafe = topSafe,
            bottomSafe = bottomSafe,
            leftSafe = leftSafe,
            rightSafe = rightSafe,
            designW = 344f,
            designH = 462f,
            scrimColor = 0xCC0B0D1A.toInt(),
            innerPadH = 14f,
            registerModalRect = true,
            title = Strings.shopTitle(lang),
            titleSize = 12f,
            titleColor = 0xFFFFE05C.toInt(),
            titleYOffset = 30f,
            closeAction = UiAction.CLOSE_MODAL,
            closeDescription = "Close shop",
        )
        val dp = frame.dp
        val topY = frame.topY
        val panelW = frame.panelW
        val panelRect = frame.panelRect
        val innerW = frame.innerW
        val leftX = frame.leftX

        // Coin Bank readout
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

        // 4 Tab Pills
        val tabY = topY + 55f * dp
        val tabW = (innerW - 12f * dp) / 4f
        for (i in ShopTab.entries.indices) {
            val tab = ShopTab.entries[i]
            val r = RectF(leftX + i * (tabW + 4f * dp), tabY, leftX + i * (tabW + 4f * dp) + tabW, tabY + 28f * dp)
            ui.drawModePill(c, r, tab.label, activeTab == tab, dp)
            ui.buttons.add(
                HitButton(
                    action = UiAction.SHOP_TAB,
                    rect = ui.expandHitRect(r, 38f * dp, maxPadX = 2f * dp, maxPadY = 4f * dp),
                    payload = tab.name,
                    contentDescription = "${tab.label} tab${if (activeTab == tab) ", selected" else ""}",
                ),
            )
        }

        val bodyY = tabY + 40f * dp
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
            val r = RectF(leftX + col * (colW + 5f * dp), y + row * 29f * dp, leftX + col * (colW + 5f * dp) + colW, y + row * 29f * dp + 26f * dp)
            val owned = meta.ownedHats.contains(hat)
            val eq = meta.equippedHat == hat
            val label = if (owned) hat.label else "${hat.label} ${hat.price}C"
            ui.drawModePill(
                c = c,
                rect = r,
                label = label,
                selected = eq,
                dp = dp,
                icon = if (eq) PixelSprites.UiIcon.CHECK else null,
                owned = owned && !eq,
                dimmed = !owned && engine.totalCoins < hat.price,
            )
            val statusDesc = when {
                eq -> "equipped"
                owned -> "owned"
                else -> "${hat.price} coins"
            }
            ui.buttons.add(
                HitButton(
                    action = UiAction.SHOP_HAT,
                    rect = ui.expandHitRect(r, 36f * dp, maxPadX = 2f * dp, maxPadY = 1.5f * dp),
                    payload = hat.name,
                    contentDescription = "Hat ${hat.label}, $statusDesc",
                ),
            )
        }

        // Capes / Back gear (2x2)
        y += 66f * dp
        drawFittedLeftDisplay(c, "CAPES & WINGS", leftX, y, 7.5f * dp, innerW, 0xFF78E8FF.toInt())
        y += 5f * dp
        val capeW = (innerW - 6f * dp) / 2f
        for (i in CapeId.entries.indices) {
            val cape = CapeId.entries[i]
            val col = i % 2
            val row = i / 2
            val r = RectF(leftX + col * (capeW + 6f * dp), y + row * 29f * dp, leftX + col * (capeW + 6f * dp) + capeW, y + row * 29f * dp + 26f * dp)
            val owned = meta.ownedCapes.contains(cape)
            val eq = meta.equippedCape == cape
            val label = if (owned) cape.label else "${cape.label} ${cape.price}C"
            ui.drawModePill(
                c = c,
                rect = r,
                label = label,
                selected = eq,
                dp = dp,
                icon = if (eq) PixelSprites.UiIcon.CHECK else null,
                owned = owned && !eq,
                dimmed = !owned && engine.totalCoins < cape.price,
            )
            val statusDesc = when {
                eq -> "equipped"
                owned -> "owned"
                else -> "${cape.price} coins"
            }
            ui.buttons.add(
                HitButton(
                    action = UiAction.SHOP_CAPE,
                    rect = ui.expandHitRect(r, 36f * dp, maxPadX = 2.5f * dp, maxPadY = 1.5f * dp),
                    payload = cape.name,
                    contentDescription = "Cape ${cape.label}, $statusDesc",
                ),
            )
        }

        // Pet Companions (5 cards: 2+2 + 1 centered/full-width festive card, showing perk!)
        y += 66f * dp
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
            val r = RectF(rx, y + row * 35f * dp, rx + rw, y + row * 35f * dp + 32f * dp)
            val owned = meta.ownedPets.contains(pet)
            val eq = engine.pet == pet
            val price = meta.petPrice(pet)
            val dimmed = !owned && engine.totalCoins < price
            val bgColor = when {
                eq -> 0xFF293568.toInt()
                owned -> 0xFF16203D.toInt()
                dimmed -> 0xFF0F1222.toInt()
                else -> 0xFF12162D.toInt()
            }
            val borderColor = when {
                eq -> 0xFFFFE05C.toInt()
                owned -> 0xFF56C4A4.toInt()
                dimmed -> 0xFF283050.toInt()
                else -> 0xFF3A467A.toInt()
            }
            ui.drawBorderedRect(c, r, bgColor, borderColor, 2f * dp)

            val priceStr = if (price == 0) "FREE" else "${price}C"
            val titleLabel = if (owned) pet.displayName else "${pet.displayName} · $priceStr"
            val titleX = if (eq) {
                PixelSprites.drawUiIcon(c, PixelSprites.UiIcon.CHECK, r.left + 6f * dp, r.top + 5f * dp, 0.85f * dp)
                r.left + 18f * dp
            } else {
                r.left + 7f * dp
            }
            drawFittedLeftUi(
                c,
                titleLabel,
                titleX,
                r.top + 13.5f * dp,
                8.4f * dp,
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
                r.bottom - 5.5f * dp,
                7.2f * dp,
                r.width() - 14f * dp,
                if (dimmed) 0xFF546082.toInt() else 0xFF78E8FF.toInt(),
            )
            val petStatus = when {
                eq -> "equipped"
                owned -> "owned"
                price == 0 -> "free"
                else -> "$price coins"
            }
            ui.buttons.add(
                HitButton(
                    action = UiAction.SHOP_PET,
                    rect = ui.expandHitRect(r, 38f * dp, maxPadX = 2.5f * dp, maxPadY = 1.5f * dp),
                    payload = pet.name,
                    contentDescription = "Pet ${pet.displayName}, $perkStr, $petStatus",
                ),
            )
        }

        // Runner Trails (3-col 2-row grid fits 5 trails cleanly)
        val petRows = (petCount + 1) / 2
        y += petRows * 35f * dp + 9f * dp
        drawFittedLeftDisplay(c, "RUNNER TRAILS", leftX, y, 7.5f * dp, innerW, 0xFFFFE05C.toInt())
        y += 5f * dp
        for (i in TrailId.entries.indices) {
            val trail = TrailId.entries[i]
            val col = i % 3
            val row = i / 3
            val r = RectF(leftX + col * (colW + 5f * dp), y + row * 29f * dp, leftX + col * (colW + 5f * dp) + colW, y + row * 29f * dp + 26f * dp)
            val owned = meta.ownedTrails.contains(trail)
            val eq = meta.equippedTrail == trail
            val label = if (owned) trail.label else "${trail.label} ${trail.price}C"
            ui.drawModePill(
                c = c,
                rect = r,
                label = label,
                selected = eq,
                dp = dp,
                icon = if (eq) PixelSprites.UiIcon.CHECK else null,
                owned = owned && !eq,
                dimmed = !owned && engine.totalCoins < trail.price,
            )
            val trailStatus = when {
                eq -> "equipped"
                owned -> "owned"
                else -> "${trail.price} coins"
            }
            ui.buttons.add(
                HitButton(
                    action = UiAction.SHOP_TRAIL,
                    rect = ui.expandHitRect(r, 36f * dp, maxPadX = 2f * dp, maxPadY = 1.5f * dp),
                    payload = trail.name,
                    contentDescription = "Trail ${trail.label}, $trailStatus",
                ),
            )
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
            val rowBg = when {
                eq -> 0xFF233060.toInt()
                cantAfford -> 0xFF0E1122.toInt()
                else -> 0xFF12162D.toInt()
            }
            val rowBorder = when {
                eq -> 0xFFFFE05C.toInt()
                owned -> 0xFF56C4A4.toInt()
                else -> 0xFF3A467A.toInt()
            }
            ui.drawBorderedRect(c, rowRect, rowBg, rowBorder, 2f * dp)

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
                ui.drawPixelButtonPrimary(c, btnRect, btnLabel, 7.5f * dp, dp)
            } else if (owned) {
                ui.drawPixelButtonSecondary(c, btnRect, btnLabel, 8f * dp, dp, textColor = if (slotsFull) 0xFFFFE05C.toInt() else 0xFF78F0A8.toInt())
            } else {
                ui.drawPixelButtonPrimary(c, btnRect, btnLabel, 8f * dp, dp, dimmed = cantAfford)
            }
            // Full row is tappable so players don't miss the right-side button on compact screens!
            ui.buttons.add(
                HitButton(
                    action = UiAction.SHOP_GADGET,
                    rect = rowRect,
                    payload = g.name,
                    contentDescription = "Gadget ${g.label}, ${g.desc}, $btnLabel",
                ),
            )
            y += 47f * dp
        }

        if (!meta.thirdSlotUnlocked) {
            val slotRect = RectF(leftX, y + 4f * dp, leftX + innerW, y + 40f * dp)
            ui.drawPixelButtonPrimary(c, slotRect, "UNLOCK SLOT #3 (400C)", 9.2f * dp, dp, dimmed = engine.totalCoins < 400)
            ui.buttons.add(
                HitButton(
                    action = UiAction.SHOP_UNLOCK_SLOT3,
                    rect = slotRect,
                    contentDescription = "Unlock gadget slot 3 for 400 coins",
                ),
            )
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
            ui.drawBorderedRect(
                c,
                rowRect,
                0xFF12162D.toInt(),
                if (count > 0) 0xFF78F0A8.toInt() else 0xFF3A467A.toInt(),
                2f * dp,
            )

            val textMaxW = innerW - 100f * dp
            drawFittedLeftDisplay(c, "${b.label} (x$count)", rowRect.left + 8f * dp, rowRect.top + 16f * dp, 8.2f * dp, textMaxW, 0xFFFFF4A8.toInt())
            drawFittedLeftUi(c, b.desc, rowRect.left + 8f * dp, rowRect.top + 32f * dp, 8.5f * dp, textMaxW, 0xFF98ACDC.toInt())

            val btnRect = RectF(rowRect.right - 84f * dp, rowRect.top + 6f * dp, rowRect.right - 8f * dp, rowRect.bottom - 6f * dp)
            ui.drawPixelButtonPrimary(c, btnRect, "BUY ${b.price}C", 7.6f * dp, dp, dimmed = cantAfford)
            ui.buttons.add(
                HitButton(
                    action = UiAction.SHOP_BOOSTER,
                    rect = rowRect,
                    payload = b.name,
                    contentDescription = "Buy ${b.label} booster, ${b.desc}, ${b.price} coins, owned $count",
                ),
            )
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
            ui.drawBorderedRect(
                c,
                rowRect,
                if (maxed) 0xFF1A2A34.toInt() else 0xFF12162D.toInt(),
                if (maxed) 0xFF78F0A8.toInt() else 0xFF3A467A.toInt(),
                2f * dp,
            )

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
                ui.drawStatusBadge(
                    c,
                    btnRect,
                    "MAXED",
                    8.2f * dp,
                    dp,
                    0xFF78F0A8.toInt(),
                    bgColor = 0xFF142A26.toInt(),
                    borderColor = 0xFF48C878.toInt(),
                    icon = PixelSprites.UiIcon.CHECK,
                )
            } else {
                ui.drawPixelButtonPrimary(c, btnRect, "${price}C", 8f * dp, dp, dimmed = cantAfford)
                ui.buttons.add(
                    HitButton(
                        action = UiAction.SHOP_UPGRADE,
                        rect = rowRect,
                        payload = u.name,
                        contentDescription = "Upgrade ${u.label} level $lv of ${u.maxLevel}, ${u.desc}, $price coins",
                    ),
                )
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
            val uiPaint = ui.uiPaint
            uiPaint.textAlign = Paint.Align.CENTER
            uiPaint.textSize = 10.5f * dp
            uiPaint.color = 0xFFA2B0D8.toInt()
            c.drawText("NO RUNS YET — START RUNNING!", leftX + innerW / 2f, y + 40f * dp, uiPaint)
            return
        }

        for (i in meta.topScores.indices) {
            val e = meta.topScores[i]
            val r = RectF(leftX, y, leftX + innerW, y + 44f * dp)
            ui.drawBorderedRect(
                c,
                r,
                if (i == 0) 0xFF282246.toInt() else 0xFF12162D.toInt(),
                if (i == 0) 0xFFFFE05C.toInt() else 0xFF3A467A.toInt(),
                2f * dp,
            )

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
        val frame = ui.drawModalFrame(
            c = c,
            vw = vw,
            vh = vh,
            topSafe = topSafe,
            bottomSafe = bottomSafe,
            leftSafe = leftSafe,
            rightSafe = rightSafe,
            designW = 336f,
            designH = 426f,
            scrimColor = 0xCC0B0D1A.toInt(),
            innerPadH = 16f,
            registerModalRect = true,
            title = Strings.creatorTitle(lang),
            titleSize = 12.5f,
            titleColor = 0xFF78F0A8.toInt(),
            titleYOffset = 34f,
            closeAction = UiAction.CLOSE_MODAL,
            closeDescription = "Close hero creator",
        )
        val dp = frame.dp
        val cx = frame.cx
        val topY = frame.topY
        val innerW = frame.innerW
        val leftX = frame.leftX
        val panelRect = frame.panelRect
        val paint = ui.paint
        val strokePaint = ui.strokePaint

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
            ui.drawBorderedRect(c, r, 0xFF12162D.toInt(), 0xFF3A467A.toInt(), 2f * dp)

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
            ui.buttons.add(
                HitButton(
                    action = UiAction.CREATOR_CYCLE,
                    rect = ui.expandHitRect(r, 44f * dp, maxPadX = 3f * dp, maxPadY = 3f * dp),
                    payload = key,
                    contentDescription = "Cycle $label",
                ),
            )
        }

        val doneRect = RectF(leftX, panelRect.bottom - 52f * dp, leftX + innerW, panelRect.bottom - 14f * dp)
        val useLabel = Strings.useCustomHero(lang)
        ui.drawPixelButtonPrimary(c, doneRect, useLabel, 10f * dp, dp)
        ui.buttons.add(HitButton(UiAction.CREATOR_USE, doneRect, contentDescription = useLabel))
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
        val frame = ui.drawModalFrame(
            c = c,
            vw = vw,
            vh = vh,
            topSafe = topSafe,
            bottomSafe = bottomSafe,
            leftSafe = leftSafe,
            rightSafe = rightSafe,
            designW = 336f,
            designH = 402f,
            scrimColor = 0xCC0B0D1A.toInt(),
            innerPadH = 16f,
            registerModalRect = true,
            title = Strings.dailyTitle(lang),
            titleSize = 12.5f,
            titleColor = 0xFFFFE05C.toInt(),
            titleYOffset = 33f,
            closeAction = UiAction.CLOSE_MODAL,
            closeDescription = "Close daily missions",
        )
        val dp = frame.dp
        val topY = frame.topY
        val innerW = frame.innerW
        val leftX = frame.leftX
        val paint = ui.paint

        // 7-Day Streak Banner
        val streakBox = RectF(leftX, topY + 48f * dp, leftX + innerW, topY + 110f * dp)
        ui.drawBorderedRect(c, streakBox, 0xFF1D254A.toInt(), 0xFFFFE05C.toInt(), 2f * dp)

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
            ui.drawBorderedRect(
                c,
                r,
                if (m.completed) 0xFF142A26.toInt() else 0xFF12162D.toInt(),
                if (m.completed) 0xFF48C878.toInt() else 0xFF3A467A.toInt(),
                2f * dp,
            )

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
                    ui.drawStatusBadge(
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
                    ui.drawPixelButtonPrimary(c, btn, "CLAIM", 8.5f * dp, dp)
                    // Register full row as tappable (matching Shop Gadgets/Boosts/Upgrades)
                    ui.buttons.add(
                        HitButton(
                            action = UiAction.CLAIM_DAILY,
                            rect = r,
                            payload = i.toString(),
                            contentDescription = "Claim daily mission ${m.title}, reward ${m.rewardCoins} coins",
                        ),
                    )
                }
                else -> {
                    ui.drawStatusBadge(c, btn, "+${m.rewardCoins}C", 9f * dp, dp, 0xFFA2B0D8.toInt())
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
        val frame = ui.drawModalFrame(
            c = c,
            vw = vw,
            vh = vh,
            topSafe = topSafe,
            bottomSafe = bottomSafe,
            leftSafe = leftSafe,
            rightSafe = rightSafe,
            designW = 344f,
            designH = 462f,
            scrimColor = 0xCC0B0D1A.toInt(),
            innerPadH = 14f,
            registerModalRect = true,
            title = Strings.trophyTitle(lang),
            titleSize = 12f,
            titleColor = 0xFFFFE05C.toInt(),
            titleYOffset = 32f,
            titleIcon = PixelSprites.UiIcon.TROPHY,
            closeAction = UiAction.CLOSE_MODAL,
            closeDescription = "Close trophy room",
        )
        val dp = frame.dp
        val topY = frame.topY
        val innerW = frame.innerW
        val leftX = frame.leftX
        val panelRect = frame.panelRect

        // Career Stats Strip (auto-fitted so large lifetime numbers never overflow)
        val careerText = "RUNS:${meta.careerRuns} · ${meta.careerDistance}M · ${meta.careerStomps} STOMP · ${meta.careerBosses} BOSS"
        drawFittedLeftUi(c, careerText, leftX, topY + 51f * dp, 8.5f * dp, innerW, 0xFF78E8FF.toInt())

        // Dynamic pagination: 6 achievements per page across all achievements (supports 13+ trophies)
        val perPage = 6
        val totalAchievements = ALL_ACHIEVEMENTS.size
        val pageCount = ((totalAchievements + perPage - 1) / perPage).coerceAtLeast(1)
        val safePage = page.mod(pageCount)
        val startIdx = safePage * perPage
        val endIdx = minOf(startIdx + perPage, totalAchievements)
        var y = topY + 62f * dp
        for (idx in startIdx until endIdx) {
            val def = ALL_ACHIEVEMENTS[idx]
            val unlocked = meta.unlockedTrophies.contains(def.id)
            val claimed = meta.claimedTrophies.contains(def.id)
            val r = RectF(leftX, y, leftX + innerW, y + 52f * dp)
            ui.drawBorderedRect(
                c,
                r,
                if (unlocked) 0xFF241F3A.toInt() else 0xFF12162D.toInt(),
                if (unlocked) 0xFFFFE05C.toInt() else 0xFF3A467A.toInt(),
                2f * dp,
            )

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
                    ui.drawStatusBadge(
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
                    ui.drawPixelButtonPrimary(c, btn, "+${def.rewardCoins}C", 8.5f * dp, dp)
                    // Register full row as tappable (matching Shop Gadgets/Boosts/Upgrades)
                    ui.buttons.add(
                        HitButton(
                            action = UiAction.CLAIM_TROPHY,
                            rect = r,
                            payload = def.id,
                            contentDescription = "Claim trophy ${def.title}, reward ${def.rewardCoins} coins",
                        ),
                    )
                }
                else -> {
                    ui.drawStatusBadge(c, btn, "LOCK · ${def.rewardCoins}C", 8f * dp, dp, 0xFF7E8EB8.toInt())
                }
            }
            y += 57f * dp
        }

        // Dynamic page selector pills (e.g. P1 (1-6) | P2 (7-12) | P3 (13))
        val navY = panelRect.bottom - 44f * dp
        val navGap = 5f * dp
        val pageBtnW = (innerW - navGap * (pageCount - 1)) / pageCount
        for (p in 0 until pageCount) {
            val rangeStart = p * perPage + 1
            val rangeEnd = minOf((p + 1) * perPage, totalAchievements)
            val rangeStr = if (rangeStart == rangeEnd) "$rangeStart" else "$rangeStart-$rangeEnd"
            val label = if (pageCount <= 2) "PAGE ${p + 1} ($rangeStr)" else "P${p + 1} ($rangeStr)"
            val px = leftX + p * (pageBtnW + navGap)
            val pRect = RectF(px, navY, px + pageBtnW, navY + 32f * dp)
            ui.drawModePill(c, pRect, label, p == safePage, dp)
            ui.buttons.add(
                HitButton(
                    action = UiAction.TROPHY_PAGE,
                    rect = ui.expandHitRect(pRect, 42f * dp, maxPadX = 2.5f * dp, maxPadY = 5f * dp),
                    payload = p.toString(),
                    contentDescription = "Trophy page ${p + 1} of $pageCount, achievements $rangeStr${if (p == safePage) ", selected" else ""}",
                ),
            )
        }
    }
}
