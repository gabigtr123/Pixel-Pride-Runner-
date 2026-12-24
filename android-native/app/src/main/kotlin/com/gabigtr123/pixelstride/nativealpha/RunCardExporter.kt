package com.gabigtr123.pixelstride.nativealpha

import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.graphics.Typeface
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.core.content.FileProvider
import androidx.core.content.res.ResourcesCompat
import java.io.File
import java.io.FileOutputStream
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object RunCardExporter {
    private fun resolveVersionName(context: Context): String {
        return runCatching {
            context.packageManager.getPackageInfo(
                context.packageName,
                PackageManager.PackageInfoFlags.of(0),
            ).versionName?.takeIf { it.isNotBlank() }
        }.getOrNull() ?: "1.0"
    }

    fun renderCardBitmap(context: Context, snapshot: RunSnapshot, fontOverride: Typeface? = null): Bitmap {
        val w = 640
        val h = 900
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val paint = Paint().apply { isAntiAlias = false }
        val strokePaint = Paint().apply {
            isAntiAlias = false
            style = Paint.Style.STROKE
        }
        val displayFont = fontOverride
            ?: ResourcesCompat.getFont(context, R.font.press_start_2p)
            ?: Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        val textPaint = Paint().apply {
            isAntiAlias = true
            typeface = displayFont
        }

        val (rarity, borderOuter, borderInner, accent) = when {
            snapshot.omegaDefeated || snapshot.score >= 10000 || snapshot.bossesDefeated >= 2 || (snapshot.mode == GameMode.HARDCORE && snapshot.score >= 2500) ->
                Quad("LEGENDARY", 0xFFFFE05C.toInt(), 0xFFFF9828.toInt(), 0xFFFFE878.toInt())
            snapshot.score >= 4000 || snapshot.bossesDefeated >= 1 || snapshot.isNewBest ->
                Quad("EPIC", 0xFFC878FF.toInt(), 0xFF7848E8.toInt(), 0xFFE8A8FF.toInt())
            snapshot.score >= 1200 || snapshot.level >= 2 ->
                Quad("RARE", 0xFF58E8FF.toInt(), 0xFF2888D8.toInt(), 0xFF98F4FF.toInt())
            else ->
                Quad("COMMON", 0xFF98A8D8.toInt(), 0xFF485888.toInt(), 0xFFD8E2FF.toInt())
        }

        val biome = when {
            snapshot.themeMode == ThemeMode.CHRISTMAS -> CHRISTMAS_BIOME_PALETTE
            snapshot.winterTheme || snapshot.themeMode == ThemeMode.WINTER -> WINTER_BIOME_PALETTE
            snapshot.themeMode == ThemeMode.NEON -> BIOMES[6]
            snapshot.themeMode == ThemeMode.PLASTIC -> PLASTIC_BIOME_PALETTE
            else -> BIOMES[kotlin.math.abs(snapshot.zoneIndex) % BIOMES.size]
        }
        val nf = NumberFormat.getIntegerInstance(Locale.US)

        // 1. Trading card outer frame & corner rivets
        paint.color = 0xFF0D1022.toInt()
        c.drawRect(0f, 0f, w.toFloat(), h.toFloat(), paint)
        paint.color = borderOuter
        c.drawRect(12f, 12f, w - 12f, h - 12f, paint)
        paint.color = 0xFF111428.toInt()
        c.drawRect(22f, 22f, w - 22f, h - 22f, paint)
        paint.color = borderInner
        c.drawRect(28f, 28f, w - 28f, h - 28f, paint)
        paint.color = 0xFF141932.toInt()
        c.drawRect(34f, 34f, w - 34f, h - 34f, paint)

        val corners = listOf(18f to 18f, (w - 34f) to 18f, 18f to (h - 34f), (w - 34f) to (h - 34f))
        for ((cx, cy) in corners) {
            paint.color = 0xFF111428.toInt()
            c.drawRect(cx, cy, cx + 16f, cy + 16f, paint)
            paint.color = accent
            c.drawRect(cx + 4f, cy + 4f, cx + 12f, cy + 12f, paint)
        }

        // 2. Top Header
        textPaint.textAlign = Paint.Align.LEFT
        textPaint.textSize = 24f
        textPaint.color = 0xFF0B0D1A.toInt()
        c.drawText("PIXEL STRIDE", 54f, 88f, textPaint)
        textPaint.color = 0xFFFFE05C.toInt()
        c.drawText("PIXEL STRIDE", 50f, 84f, textPaint)

        // Rarity badge
        paint.color = borderInner
        c.drawRect(w - 210f, 56f, w - 52f, 90f, paint)
        strokePaint.color = borderOuter
        strokePaint.strokeWidth = 3f
        c.drawRect(w - 210f, 56f, w - 52f, 90f, strokePaint)
        textPaint.textAlign = Paint.Align.CENTER
        textPaint.textSize = 12f
        textPaint.color = 0xFFFFFFFF.toInt()
        c.drawText(rarity, w - 131f, 79f, textPaint)

        // Mode + New Best
        textPaint.textAlign = Paint.Align.LEFT
        textPaint.textSize = 11f
        textPaint.color = if (snapshot.mode == GameMode.HARDCORE) 0xFFFF6880.toInt() else 0xFF78E8FF.toInt()
        c.drawText(snapshot.mode.label, 52f, 114f, textPaint)
        if (snapshot.isNewBest) {
            textPaint.textAlign = Paint.Align.RIGHT
            textPaint.color = 0xFF78F0A8.toInt()
            c.drawText("★ NEW HIGH SCORE ★", w - 52f, 114f, textPaint)
        }

        // 3. Central Pixel-Art Illustration Window (slightly tighter when Relics or Challenge badges are displayed)
        val hasRelics = snapshot.activeRelics.isNotEmpty()
        val hasChallengeCode = !snapshot.challengeCode.isNullOrBlank()
        val hasExtraBand = hasRelics || hasChallengeCode
        val artX = 50f
        val artY = 132f
        val artW = w - 100f
        val artH = if (hasRelics && hasChallengeCode) 278f else if (hasExtraBand) 298f else 340f
        paint.color = 0xFF0A0C1A.toInt()
        c.drawRect(artX - 4f, artY - 4f, artX + artW + 4f, artY + artH + 4f, paint)

        paint.shader = LinearGradient(
            0f, artY, 0f, artY + artH - 64f,
            intArrayOf(biome.skyTop, biome.skyMid, biome.skyHorizon),
            floatArrayOf(0f, 0.55f, 1f),
            Shader.TileMode.CLAMP,
        )
        c.drawRect(artX, artY, artX + artW, artY + artH, paint)
        paint.shader = null

        // Stars + Celestial body (authentic crescent moon on night biome)
        paint.color = 0xC0FFFADC.toInt()
        val stars = listOf(82f to 162f, 148f to 190f, 220f to 158f, 310f to 178f, 412f to 155f, 510f to 185f, 548f to 160f)
        for ((sx, sy) in stars) c.drawRect(sx, sy, sx + 4f, sy + 4f, paint)
        val celLeft = artX + artW - 96f
        val celTop = artY + 32f
        paint.color = biome.celestialColor
        c.drawRect(celLeft, celTop, celLeft + 48f, celTop + 48f, paint)
        if (biome.celestialType == CelestialType.MOON) {
            paint.color = biome.skyTop
            c.drawRect(celLeft + 16f, celTop + 4f, celLeft + 46f, celTop + 34f, paint)
        } else {
            paint.color = 0x66FFFFFF
            c.drawRect(celLeft + 6f, celTop + 6f, celLeft + 22f, celTop + 22f, paint)
        }

        // Ground masonry
        val groundTop = artY + artH - 58f
        paint.color = biome.grassTop
        c.drawRect(artX, groundTop, artX + artW, groundTop + 14f, paint)
        paint.color = biome.grassTrim
        c.drawRect(artX, groundTop + 14f, artX + artW, groundTop + 20f, paint)
        paint.color = biome.dirtMain
        c.drawRect(artX, groundTop + 20f, artX + artW, artY + artH, paint)
        paint.color = biome.dirtDark
        var gx = artX + 12f
        while (gx < artX + artW - 12f) {
            c.drawRect(gx, groundTop + 30f, gx + 18f, groundTop + 38f, paint)
            c.drawRect(gx + 14f, groundTop + 44f, gx + 28f, groundTop + 52f, paint)
            gx += 36f
        }

        // Exact 16x19 Hero sprite at crisp 6.5x-7x pixel scale + equipped Pet Companion!
        val heroScale = if (hasExtraBand) 6.5f else 7f
        val heroCenterX = w / 2f + (if (snapshot.pet != PetId.NONE) 28f else 0f)
        paint.color = 0x730A0C18
        c.drawRect(heroCenterX - 42f, groundTop - 4f, heroCenterX + 42f, groundTop + 6f, paint)
        PixelSprites.drawHero(
            canvas = c,
            hero = snapshot.hero,
            x = heroCenterX - 8f * heroScale,
            y = groundTop - 18.7f * heroScale,
            scale = heroScale,
            onGround = true,
            ducking = false,
            animTime = 0f,
            custom = snapshot.customHero,
            hat = snapshot.hat,
            cape = snapshot.cape,
        )
        if (snapshot.pet != PetId.NONE) {
            val petX = heroCenterX - 134f
            val petY = when (snapshot.pet) {
                PetId.FOX -> groundTop - 54f
                PetId.CYBER_CAT -> groundTop - 62f
                PetId.OWL -> groundTop - 126f
                PetId.DRAGON -> groundTop - 118f
                PetId.REINDEER -> groundTop - 122f
                PetId.PHOENIX -> groundTop - 128f
                PetId.NONE -> groundTop - 54f
            }
            if (snapshot.pet == PetId.FOX || snapshot.pet == PetId.CYBER_CAT) {
                paint.color = 0x590A0C18
                c.drawRect(petX + 6f, groundTop - 4f, petX + 54f, groundTop + 4f, paint)
            }
            PixelSprites.drawPet(c, snapshot.pet, petX, petY, 6f)
        }

        // Hero nameplate (tightly fitted to hero name width, accommodating VOLT SPARK & TERRA GOLEM)
        textPaint.textAlign = Paint.Align.LEFT
        textPaint.textSize = 14f
        val heroName = snapshot.hero.displayName
        val rawNameW = textPaint.measureText(heroName)
        if (rawNameW > 228f && rawNameW > 0f) {
            textPaint.textSize *= (228f / rawNameW)
        }
        val nameBoxW = (textPaint.measureText(heroName) + 32f).coerceIn(136f, 268f)
        paint.color = 0xE00C1024.toInt()
        c.drawRect(artX + 12f, artY + 12f, artX + 12f + nameBoxW, artY + 54f, paint)
        strokePaint.color = borderOuter
        strokePaint.strokeWidth = 2f
        c.drawRect(artX + 12f, artY + 12f, artX + 12f + nameBoxW, artY + 54f, strokePaint)
        textPaint.color = 0xFFFFFFFF.toInt()
        c.drawText(heroName, artX + 28f, artY + 39f, textPaint)

        // Top-right Stamps inside Illustration Window: Golden ODYSSEY CROWN / Challenge Beaten / Ghost Beaten
        var stampTop = artY + 12f
        if (snapshot.omegaDefeated) {
            val stampLabel = "ODYSSEY CROWN"
            textPaint.textAlign = Paint.Align.LEFT
            textPaint.textSize = 10f
            val stampW = (textPaint.measureText(stampLabel) + 46f).coerceIn(186f, 240f)
            val stampR = artX + artW - 12f
            val stampL = stampR - stampW
            val stampB = stampTop + 34f
            paint.color = 0xEE261844.toInt()
            c.drawRect(stampL, stampTop, stampR, stampB, paint)
            strokePaint.color = 0xFFFFE05C.toInt()
            strokePaint.strokeWidth = 2.5f
            c.drawRect(stampL, stampTop, stampR, stampB, strokePaint)
            PixelSprites.drawUiIcon(c, PixelSprites.UiIcon.CROWN, stampL + 8f, stampTop + 7f, 2.0f)
            textPaint.color = 0xFFFFE05C.toInt()
            c.drawText(stampLabel, stampL + 34f, stampTop + 22f, textPaint)
            stampTop = stampB + 6f
        } else if (snapshot.challengeBeaten) {
            val stampLabel = "★ CHALLENGE BEATEN"
            textPaint.textAlign = Paint.Align.CENTER
            textPaint.textSize = 10f
            val stampW = (textPaint.measureText(stampLabel) + 24f).coerceIn(180f, 240f)
            val stampR = artX + artW - 12f
            val stampL = stampR - stampW
            val stampB = stampTop + 32f
            paint.color = 0xE8102A20.toInt()
            c.drawRect(stampL, stampTop, stampR, stampB, paint)
            strokePaint.color = 0xFF78F0A8.toInt()
            strokePaint.strokeWidth = 2.5f
            c.drawRect(stampL, stampTop, stampR, stampB, strokePaint)
            textPaint.color = 0xFF78F0A8.toInt()
            c.drawText(stampLabel, (stampL + stampR) / 2f, stampTop + 21f, textPaint)
            stampTop = stampB + 6f
        }
        if (snapshot.ghostBeaten) {
            val ghostLabel = "★ GHOST BEATEN"
            textPaint.textAlign = Paint.Align.CENTER
            textPaint.textSize = 9.5f
            val gW = (textPaint.measureText(ghostLabel) + 22f).coerceIn(158f, 224f)
            val gR = artX + artW - 12f
            val gL = gR - gW
            val gB = stampTop + 28f
            paint.color = 0xE80E2236.toInt()
            c.drawRect(gL, stampTop, gR, gB, paint)
            strokePaint.color = 0xFF78F4FF.toInt()
            strokePaint.strokeWidth = 2f
            c.drawRect(gL, stampTop, gR, gB, strokePaint)
            textPaint.color = 0xFF78F4FF.toInt()
            c.drawText(ghostLabel, (gL + gR) / 2f, stampTop + 18f, textPaint)
        }

        // Odyssey Stage + Stars badge pinned cleanly below Hero Nameplate inside Illustration Window
        if (snapshot.odysseyStage > 0) {
            val earned = snapshot.odysseyStarsEarned.coerceIn(0, 3)
            val starGlyphs = buildString(5) {
                for (s in 1..3) {
                    if (s > 1) append(' ')
                    append(if (s <= earned) '★' else '☆')
                }
            }
            val odBadge = "ODYSSEY STG ${snapshot.odysseyStage} · $starGlyphs"
            textPaint.textAlign = Paint.Align.LEFT
            textPaint.textSize = 9.5f
            val bW = (textPaint.measureText(odBadge) + 22f).coerceIn(160f, 260f)
            val bL = artX + 12f
            val bT = artY + 60f
            val bB = bT + 28f
            paint.color = 0xE4141834.toInt()
            c.drawRect(bL, bT, bL + bW, bB, paint)
            strokePaint.color = 0xFFFFE05C.toInt()
            strokePaint.strokeWidth = 2f
            c.drawRect(bL, bT, bL + bW, bB, strokePaint)
            textPaint.color = 0xFFFFE05C.toInt()
            c.drawText(odBadge, bL + 11f, bT + 18f, textPaint)
        }

        // Holographic sparkles for EPIC / LEGENDARY (kept cleanly outside Hero Nameplate)
        if (rarity == "EPIC" || rarity == "LEGENDARY") {
            val botSparkY = artY + artH - 30f
            val sparkles = listOf(
                (w - 86f) to (artY + 28f),
                (w - 148f) to (artY + 46f),
                84f to (artY + 82f),
                84f to botSparkY,
                (w - 92f) to (botSparkY - 6f),
                (w / 2f + 116f) to (artY + 74f),
            )
            for ((sx, sy) in sparkles) {
                paint.color = accent
                c.drawRect(sx - 4f, sy, sx + 5f, sy + 2f, paint)
                c.drawRect(sx, sy - 4f, sx + 2f, sy + 5f, paint)
                paint.color = 0xFFFFFFFF.toInt()
                c.drawRect(sx, sy, sx + 2f, sy + 2f, paint)
            }
        }

        // 4. Level & Biome Banner (auto-fitted to banner width)
        var curY = artY + artH + 12f
        val bannerH = if (hasExtraBand) 36f else 42f
        paint.color = 0xFF1D254A.toInt()
        c.drawRect(50f, curY, w - 50f, curY + bannerH, paint)
        strokePaint.color = 0xFF3B4A84.toInt()
        strokePaint.strokeWidth = 2f
        c.drawRect(50f, curY, w - 50f, curY + bannerH, strokePaint)
        textPaint.textAlign = Paint.Align.CENTER
        textPaint.textSize = 11f
        textPaint.color = 0xFF78F0A8.toInt()
        val levelName = LEVEL_NAMES[(snapshot.level - 1).coerceAtLeast(0) % LEVEL_NAMES.size]
        val bannerLabel = if (snapshot.odysseyStage > 0) {
            "STAGE ${snapshot.odysseyStage} $levelName · ${snapshot.zoneName}"
        } else {
            "LV ${snapshot.level} $levelName · ${snapshot.zoneName}"
        }
        val bannerMeas = textPaint.measureText(bannerLabel)
        if (bannerMeas > (w - 124f) && bannerMeas > 0f) {
            textPaint.textSize *= (w - 124f) / bannerMeas
        }
        c.drawText(bannerLabel, w / 2f, curY + bannerH * 0.64f, textPaint)

        // 5. Primary Score Box
        curY += bannerH + (if (hasExtraBand) 10f else 14f)
        val scoreBoxH = if (hasExtraBand) 84f else 96f
        paint.color = 0xFF10142A.toInt()
        c.drawRect(50f, curY, w - 50f, curY + scoreBoxH, paint)
        strokePaint.color = borderOuter
        strokePaint.strokeWidth = 3f
        c.drawRect(50f, curY, w - 50f, curY + scoreBoxH, strokePaint)
        textPaint.textSize = 11f
        textPaint.color = 0xFFA8B8E8.toInt()
        c.drawText("FINAL SCORE", w / 2f, curY + 24f, textPaint)
        val scoreStr = nf.format(snapshot.score)
        textPaint.textSize = if (hasExtraBand) 30f else 34f
        val scoreMeas = textPaint.measureText(scoreStr)
        if (scoreMeas > (w - 130f) && scoreMeas > 0f) {
            textPaint.textSize *= (w - 130f) / scoreMeas
        }
        textPaint.color = 0xFFFFE05C.toInt()
        c.drawText(scoreStr, w / 2f, curY + scoreBoxH - 18f, textPaint)

        // 6. 4-Cell Stat Grid
        curY += scoreBoxH + (if (hasExtraBand) 10f else 16f)
        val stats = listOf(
            Triple("BEST SCORE", nf.format(snapshot.bestScore), 0xFFFFFFFF.toInt()),
            Triple("DISTANCE", "${nf.format(snapshot.distance)}M", 0xFF78E8FF.toInt()),
            Triple("COINS", "${nf.format(snapshot.coins)} C", 0xFFFFE05C.toInt()),
            if (snapshot.bossesDefeated > 0) {
                Triple("BOSSES KO", "${snapshot.bossesDefeated} KO", 0xFFFF6888.toInt())
            } else {
                Triple("STOMPS", snapshot.stomps.toString(), 0xFF78F0A8.toInt())
            },
        )
        val cellW = (w - 100f - 16f) / 2f
        val cellH = if (hasExtraBand) 64f else 74f
        val cellGap = if (hasExtraBand) 10f else 14f
        for (i in stats.indices) {
            val col = i % 2
            val row = i / 2
            val cx = 50f + col * (cellW + 16f)
            val cy = curY + row * (cellH + cellGap)
            paint.color = 0xFF182042.toInt()
            c.drawRect(cx, cy, cx + cellW, cy + cellH, paint)
            strokePaint.color = 0xFF38467C.toInt()
            strokePaint.strokeWidth = 2f
            c.drawRect(cx, cy, cx + cellW, cy + cellH, strokePaint)
            textPaint.textAlign = Paint.Align.CENTER
            textPaint.textSize = 10f
            textPaint.color = 0xFF98ACDC.toInt()
            c.drawText(stats[i].first, cx + cellW / 2f, cy + (if (hasExtraBand) 22f else 26f), textPaint)
            textPaint.textSize = if (hasExtraBand) 16f else 18f
            val valMeas = textPaint.measureText(stats[i].second)
            if (valMeas > (cellW - 20f) && valMeas > 0f) {
                textPaint.textSize *= (cellW - 20f) / valMeas
            }
            textPaint.color = stats[i].third
            c.drawText(stats[i].second, cx + cellW / 2f, cy + cellH - 16f, textPaint)
        }
        curY += cellH * 2f + cellGap

        // 6b. Collected Relics colored pixel pill band (up to 6 shown cleanly, +N badge if more!)
        if (hasRelics) {
            curY += 12f
            val totalRelics = snapshot.activeRelics.size
            val showCount = minOf(totalRelics, 6)
            val extraCount = (totalRelics - showCount).coerceAtLeast(0)
            val cols = 3
            val pillGapX = 8f
            val pillGapY = 6f
            val pillH = 22f
            val bandW = w - 100f
            val pillW = (bandW - pillGapX * (cols - 1)) / cols
            val rowsUsed = (showCount + cols - 1) / cols
            for (i in 0 until showCount) {
                val relic = snapshot.activeRelics[i]
                val col = i % cols
                val row = i / cols
                val px = 50f + col * (pillW + pillGapX)
                val py = curY + row * (pillH + pillGapY)
                paint.color = 0xFF10152C.toInt()
                c.drawRect(px, py, px + pillW, py + pillH, paint)
                strokePaint.color = relic.accentColor
                strokePaint.strokeWidth = 2f
                c.drawRect(px, py, px + pillW, py + pillH, strokePaint)
                paint.color = relic.accentColor
                c.drawRect(px + 5f, py + 5f, px + 13f, py + pillH - 5f, paint)
                textPaint.textAlign = Paint.Align.LEFT
                textPaint.textSize = 8.5f
                val maxLabelW = pillW - 24f
                val label = if (extraCount > 0 && i == showCount - 1) {
                    "${relic.displayName} (+$extraCount)"
                } else {
                    relic.displayName
                }
                val meas = textPaint.measureText(label)
                if (meas > maxLabelW && meas > 0f) {
                    textPaint.textSize *= (maxLabelW / meas)
                }
                textPaint.color = 0xFFF4F6FF.toInt()
                c.drawText(label, px + 18f, py + 15f, textPaint)
            }
            curY += rowsUsed * pillH + (rowsUsed - 1) * pillGapY
        }

        // 6c. Challenge Code badge (PS5C-...) when present
        if (hasChallengeCode) {
            curY += 10f
            val codeH = 24f
            val codeBorder = if (snapshot.challengeBeaten) 0xFF78F0A8.toInt() else 0xFF58E8FF.toInt()
            paint.color = if (snapshot.challengeBeaten) 0xFF102420.toInt() else 0xFF121A34.toInt()
            c.drawRect(50f, curY, w - 50f, curY + codeH, paint)
            strokePaint.color = codeBorder
            strokePaint.strokeWidth = 2f
            c.drawRect(50f, curY, w - 50f, curY + codeH, strokePaint)
            val badgeText = if (snapshot.challengeBeaten) {
                "CHALLENGE BEATEN · ${snapshot.challengeCode}"
            } else {
                "CHALLENGE CODE · ${snapshot.challengeCode}"
            }
            textPaint.textAlign = Paint.Align.CENTER
            textPaint.textSize = 9.5f
            val meas = textPaint.measureText(badgeText)
            if (meas > (w - 124f) && meas > 0f) {
                textPaint.textSize *= (w - 124f) / meas
            }
            textPaint.color = codeBorder
            c.drawText(badgeText, w / 2f, curY + 16f, textPaint)
        }

        // 7. Footer (dynamic app version & Android OS version)
        val dateStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        val appVersion = resolveVersionName(context)
        textPaint.textSize = 9f
        textPaint.textAlign = Paint.Align.LEFT
        textPaint.color = 0xFF8898C8.toInt()
        c.drawText("PIXEL STRIDE v$appVersion · $dateStr", 52f, h - 46f, textPaint)
        textPaint.textAlign = Paint.Align.RIGHT
        textPaint.color = accent
        c.drawText("100% NATIVE ANDROID ${Build.VERSION.RELEASE}", w - 52f, h - 46f, textPaint)

        return bmp
    }

    /**
     * Renders and compresses the PNG Run Card on a background thread and returns the ready-to-launch chooser Intent.
     */
    fun prepareShareIntent(context: Context, snapshot: RunSnapshot, fontOverride: Typeface? = null): Intent? {
        val bmp = try {
            renderCardBitmap(context, snapshot, fontOverride)
        } catch (_: Throwable) {
            return null
        }
        var createdFile: File? = null
        return try {
            val dir = File(context.cacheDir, "runcards").apply { mkdirs() }
            // Prune older cached PNGs so app cache never grows unbounded
            dir.listFiles()?.sortedByDescending { it.lastModified() }?.drop(4)?.forEach {
                runCatching { it.delete() }
            }
            val stamp = System.currentTimeMillis() % 100000L
            val file = File(dir, "pixel-stride-card-${snapshot.score}-$stamp.png")
            createdFile = file
            val compressed = FileOutputStream(file).use { out ->
                bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
            }
            if (!compressed) {
                runCatching { file.delete() }
                return null
            }
            val uri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                file,
            )
            val clipData = ClipData.newUri(context.contentResolver, "Pixel Stride Run Card", uri)
            val send = Intent(Intent.ACTION_SEND).apply {
                type = "image/png"
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(
                    Intent.EXTRA_TEXT,
                    "🏃 Pixel Stride Native — Score ${snapshot.score} · LV ${snapshot.level} (${snapshot.distance}m)!",
                )
                this.clipData = clipData
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            Intent.createChooser(send, "Share Run Card").apply {
                this.clipData = clipData
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
        } catch (_: Throwable) {
            createdFile?.let { runCatching { it.delete() } }
            null
        } finally {
            bmp.recycle()
        }
    }

    fun shareCard(context: Context, snapshot: RunSnapshot, fontOverride: Typeface? = null): Boolean {
        val chooser = prepareShareIntent(context, snapshot, fontOverride) ?: return false
        return try {
            context.startActivity(chooser)
            true
        } catch (_: Throwable) {
            false
        }
    }

    fun saveCardToGallery(context: Context, snapshot: RunSnapshot, fontOverride: Typeface? = null): Boolean {
        val bmp = try {
            renderCardBitmap(context, snapshot, fontOverride)
        } catch (_: Throwable) {
            return false
        }
        val resolver = context.contentResolver
        var insertedUri: android.net.Uri? = null
        return try {
            val stamp = System.currentTimeMillis() % 100000L
            val fileName = "pixel-stride-card-${snapshot.score}-$stamp.png"
            val values = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
                put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                put(
                    MediaStore.Images.Media.RELATIVE_PATH,
                    "${Environment.DIRECTORY_PICTURES}/PixelStride",
                )
                put(MediaStore.Images.Media.IS_PENDING, 1)
            }
            val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                ?: return false
            insertedUri = uri
            val wroteOk = resolver.openOutputStream(uri)?.use { out ->
                bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
            } ?: false
            if (!wroteOk) {
                runCatching { resolver.delete(uri, null, null) }
                return false
            }
            values.clear()
            values.put(MediaStore.Images.Media.IS_PENDING, 0)
            resolver.update(uri, values, null, null)
            true
        } catch (_: Throwable) {
            insertedUri?.let { runCatching { resolver.delete(it, null, null) } }
            false
        } finally {
            bmp.recycle()
        }
    }

    private data class Quad(val a: String, val b: Int, val c: Int, val d: Int)
}
