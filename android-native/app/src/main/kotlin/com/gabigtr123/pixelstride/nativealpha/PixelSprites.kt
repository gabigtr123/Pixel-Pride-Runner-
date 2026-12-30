package com.gabigtr123.pixelstride.nativealpha

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import java.util.IdentityHashMap
import java.util.LinkedHashMap

/**
 * Exact 1:1 port of Pixel Stride's hand-crafted 8-bit NES/Famicom sprite renderer.
 * Raw sprite matrices and color palettes live in [SpriteMatrices]; sprites are pre-baked
 * on first draw into tiny nearest-neighbor ARGB_8888 Bitmaps to cut per-frame JNI draw
 * calls by >90% while preserving 100% crisp pixel art.
 */
object PixelSprites {
    private val DEFAULT_CUSTOM_HERO = CustomHeroConfig()
    private const val MAX_CUSTOM_HERO_CONFIGS = 16
    private const val MAX_STATIC_CACHE_ENTRIES = 256

    private val fillPaintTl = object : ThreadLocal<Paint>() {
        override fun initialValue(): Paint = Paint().apply {
            isAntiAlias = false
            style = Paint.Style.FILL
        }
    }
    private val bmpPaintTl = object : ThreadLocal<Paint>() {
        override fun initialValue(): Paint = Paint().apply {
            isAntiAlias = false
            isFilterBitmap = false
        }
    }
    private val dstRectTl = object : ThreadLocal<RectF>() {
        override fun initialValue(): RectF = RectF()
    }

    // Zero-allocation pointer-identity cache for static sprites: grid -> palette -> [normalBmp, whiteFlashBmp]
    private val spriteCache = IdentityHashMap<List<String>, IdentityHashMap<Map<Char, Int>, Array<Bitmap?>>>(64)
    private var spriteCacheEntries = 0

    // Separate bounded LRU cache for custom hero configs (keyed by value) to prevent full-cache eviction cliffs
    private val customHeroCache = object : LinkedHashMap<CustomHeroConfig, Array<Bitmap?>>(MAX_CUSTOM_HERO_CONFIGS + 2, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<CustomHeroConfig, Array<Bitmap?>>?): Boolean =
            size > MAX_CUSTOM_HERO_CONFIGS
    }
    private var lastCustomConfig: CustomHeroConfig? = null
    private var lastCustomFrames: Array<Bitmap?>? = null

    enum class UiIcon(val cols: Int, val rows: Int) {
        TROPHY(10, 10),
        COIN(10, 10),
        STREAK(10, 10),
        SUN(10, 10),
        MOON(10, 10),
        RAIN(10, 10),
        STORM(10, 10),
        SNOW(10, 10),
        FOG(10, 10),
        TREE(10, 10),
        SOUND_ON(11, 10),
        SOUND_OFF(11, 10),
        PAUSE(10, 10),
        PLAY_DARK(9, 10),
        RESTART(10, 10),
        HOME(10, 10),
        CHECK(9, 9),
        HEART_EMPTY(10, 8),
        BOLT(10, 10),
        RELIC(10, 10),
        CHALLENGE(10, 10),
        LOCK(10, 10),
        STAR(10, 10),
        MAP(10, 10),
        CROWN(10, 10),
    }

    // -------------------------------------------------------------------------
    // Hero rendering
    // -------------------------------------------------------------------------

    fun paletteFor(hero: HeroId, custom: CustomHeroConfig = DEFAULT_CUSTOM_HERO): Map<Char, Int> = when (hero) {
        HeroId.STRIDE -> SpriteMatrices.STRIDE_PALETTE
        HeroId.LILY -> SpriteMatrices.LILY_PALETTE
        HeroId.KNIGHT -> SpriteMatrices.KNIGHT_PALETTE
        HeroId.NINJA -> SpriteMatrices.NINJA_PALETTE
        HeroId.ASTRO -> SpriteMatrices.ASTRO_PALETTE
        HeroId.VOLT -> SpriteMatrices.VOLT_PALETTE
        HeroId.GOLEM -> SpriteMatrices.GOLEM_PALETTE
        HeroId.CUSTOM -> custom.toPalette()
    }

    private fun heroFrameId(onGround: Boolean, ducking: Boolean, animTime: Float): Int {
        if (ducking) return 4
        if (!onGround) return 3
        return when ((animTime * 11f).toInt().mod(4)) {
            0 -> 0
            2 -> 2
            else -> 1
        }
    }

    private fun heroFrameForId(isLily: Boolean, frameId: Int): List<String> = if (isLily) {
        when (frameId) {
            0 -> SpriteMatrices.LILY_RUN_0
            2 -> SpriteMatrices.LILY_RUN_2
            3 -> SpriteMatrices.LILY_JUMP
            4 -> SpriteMatrices.LILY_DUCK
            else -> SpriteMatrices.LILY_RUN_1
        }
    } else {
        when (frameId) {
            0 -> SpriteMatrices.RUNNER_RUN_0
            2 -> SpriteMatrices.RUNNER_RUN_2
            3 -> SpriteMatrices.RUNNER_JUMP
            4 -> SpriteMatrices.RUNNER_DUCK
            else -> SpriteMatrices.RUNNER_RUN_1
        }
    }

    fun heroFrame(
        hero: HeroId,
        onGround: Boolean,
        ducking: Boolean,
        animTime: Float,
        custom: CustomHeroConfig = DEFAULT_CUSTOM_HERO,
    ): List<String> {
        val isLily = hero == HeroId.LILY || (hero == HeroId.CUSTOM && custom.isFemale)
        return heroFrameForId(isLily, heroFrameId(onGround, ducking, animTime))
    }

    private fun setColorWithAlpha(paint: Paint, argb: Int, alpha: Int) {
        if (alpha >= 255) {
            paint.color = argb
        } else {
            val a = ((argb ushr 24) * alpha.coerceIn(0, 255)) / 255
            paint.color = (argb and 0x00FFFFFF) or (a shl 24)
        }
    }

    fun drawHero(
        canvas: Canvas,
        hero: HeroId,
        x: Float,
        y: Float,
        scale: Float,
        onGround: Boolean,
        ducking: Boolean,
        animTime: Float,
        whiteFlash: Boolean = false,
        custom: CustomHeroConfig = DEFAULT_CUSTOM_HERO,
        hat: HatId = HatId.NONE,
        cape: CapeId = CapeId.NONE,
        alpha: Int = 255,
    ) {
        val isLily = hero == HeroId.LILY || (hero == HeroId.CUSTOM && custom.isFemale)
        val frameId = heroFrameId(onGround, ducking, animTime)
        val frame = heroFrameForId(isLily, frameId)
        val anchorX = x + (frame[0].length * scale) / 2f
        val feetY = y + frame.size * scale
        if (cape != CapeId.NONE) {
            drawHeroExtras(canvas, HatId.NONE, cape, anchorX, feetY, frame[0].length, frame.size, scale, alpha)
        }
        if (hero == HeroId.CUSTOM) {
            drawCustomHeroGrid(canvas, frame, frameId, custom, x, y, scale, whiteFlash, alpha)
        } else {
            drawPixelGrid(canvas, frame, paletteFor(hero, custom), x, y, scale, whiteFlash, alpha)
        }
        if (hat != HatId.NONE) {
            drawHeroExtras(canvas, hat, CapeId.NONE, anchorX, feetY, frame[0].length, frame.size, scale, alpha)
        }
    }

    fun drawGhostHero(
        canvas: Canvas,
        hero: HeroId,
        x: Float,
        y: Float,
        scale: Float,
        onGround: Boolean,
        ducking: Boolean,
        animTime: Float,
        custom: CustomHeroConfig = DEFAULT_CUSTOM_HERO,
        alpha: Int = 115,
    ) {
        val isLily = hero == HeroId.LILY || (hero == HeroId.CUSTOM && custom.isFemale)
        val frameId = heroFrameId(onGround, ducking, animTime)
        val frame = heroFrameForId(isLily, frameId)
        drawPixelGrid(canvas, frame, SpriteMatrices.GHOST_HERO_PALETTE, x, y, scale, whiteFlash = false, alpha = alpha)
    }

    fun drawHeroExtras(
        c: Canvas,
        hat: HatId,
        cape: CapeId,
        anchorX: Float,
        feetY: Float,
        spriteW: Int,
        spriteH: Int,
        s: Float,
        alpha: Int = 255,
    ) {
        val paint = fillPaintTl.get()!!
        val backX = anchorX - (spriteW * s) / 2f - s
        val bodyY = feetY - spriteH * s + 6f * s

        when (cape) {
            CapeId.HERO -> {
                setColorWithAlpha(paint, SpriteMatrices.COSMETIC_OUTLINE, alpha)
                c.drawRect(backX - 6f * s, bodyY - s, backX + 2f * s, bodyY + 8f * s, paint)
                setColorWithAlpha(paint, SpriteMatrices.CAPE_HERO_FILL, alpha)
                c.drawRect(backX - 5f * s, bodyY, backX + s, bodyY + 7f * s, paint)
                setColorWithAlpha(paint, SpriteMatrices.CAPE_HERO_HIGHLIGHT, alpha)
                c.drawRect(backX - 4f * s, bodyY, backX, bodyY + 2f * s, paint)
            }
            CapeId.JETPACK -> {
                setColorWithAlpha(paint, SpriteMatrices.COSMETIC_OUTLINE, alpha)
                c.drawRect(backX - 4f * s, bodyY, backX + 2f * s, bodyY + 9f * s, paint)
                setColorWithAlpha(paint, SpriteMatrices.CAPE_JETPACK_BODY, alpha)
                c.drawRect(backX - 3f * s, bodyY + s, backX + s, bodyY + 8f * s, paint)
                setColorWithAlpha(paint, SpriteMatrices.CAPE_JETPACK_STRIPE, alpha)
                c.drawRect(backX - 3f * s, bodyY + 2f * s, backX + s, bodyY + 4f * s, paint)
                setColorWithAlpha(paint, SpriteMatrices.CAPE_JETPACK_FLAME_OUTER, alpha)
                c.drawRect(backX - 3f * s, bodyY + 9f * s, backX + s, bodyY + 13f * s, paint)
                setColorWithAlpha(paint, SpriteMatrices.CAPE_JETPACK_FLAME_CORE, alpha)
                c.drawRect(backX - 2f * s, bodyY + 9f * s, backX, bodyY + 11f * s, paint)
            }
            CapeId.WINGS -> {
                setColorWithAlpha(paint, SpriteMatrices.COSMETIC_OUTLINE, alpha)
                c.drawRect(backX - 7f * s, bodyY - 3f * s, backX + 2f * s, bodyY + 5f * s, paint)
                setColorWithAlpha(paint, SpriteMatrices.CAPE_WINGS_FEATHER, alpha)
                c.drawRect(backX - 6f * s, bodyY - 2f * s, backX + s, bodyY + 4f * s, paint)
                setColorWithAlpha(paint, SpriteMatrices.CAPE_WINGS_GOLD, alpha)
                c.drawRect(backX - 5f * s, bodyY - s, backX, bodyY + s, paint)
            }
            CapeId.NONE -> Unit
        }

        val headTopY = feetY - spriteH * s
        when (hat) {
            HatId.CROWN -> {
                setColorWithAlpha(paint, SpriteMatrices.COSMETIC_OUTLINE, alpha)
                c.drawRect(anchorX - 5f * s, headTopY - 4f * s, anchorX + 5f * s, headTopY + s, paint)
                setColorWithAlpha(paint, SpriteMatrices.HAT_CROWN_GOLD, alpha)
                c.drawRect(anchorX - 4f * s, headTopY - 3f * s, anchorX - 2f * s, headTopY, paint)
                c.drawRect(anchorX - s, headTopY - 4f * s, anchorX + s, headTopY, paint)
                c.drawRect(anchorX + 2f * s, headTopY - 3f * s, anchorX + 4f * s, headTopY, paint)
                c.drawRect(anchorX - 4f * s, headTopY - s, anchorX + 4f * s, headTopY + s, paint)
                setColorWithAlpha(paint, SpriteMatrices.HAT_CROWN_GEM, alpha)
                c.drawRect(anchorX - s, headTopY - s, anchorX + s, headTopY, paint)
            }
            HatId.WIZARD -> {
                setColorWithAlpha(paint, SpriteMatrices.COSMETIC_OUTLINE, alpha)
                c.drawRect(anchorX - 6f * s, headTopY - s, anchorX + 6f * s, headTopY + 2f * s, paint)
                c.drawRect(anchorX - 4f * s, headTopY - 4f * s, anchorX + 4f * s, headTopY, paint)
                c.drawRect(anchorX - 2f * s, headTopY - 7f * s, anchorX + 2f * s, headTopY - 4f * s, paint)
                setColorWithAlpha(paint, SpriteMatrices.HAT_WIZARD_CLOTH, alpha)
                c.drawRect(anchorX - 5f * s, headTopY, anchorX + 5f * s, headTopY + s, paint)
                c.drawRect(anchorX - 3f * s, headTopY - 3f * s, anchorX + 3f * s, headTopY, paint)
                c.drawRect(anchorX - s, headTopY - 6f * s, anchorX + s, headTopY - 3f * s, paint)
                setColorWithAlpha(paint, SpriteMatrices.HAT_WIZARD_BAND, alpha)
                c.drawRect(anchorX - 3f * s, headTopY - s, anchorX + 3f * s, headTopY, paint)
            }
            HatId.SANTA -> {
                setColorWithAlpha(paint, SpriteMatrices.COSMETIC_OUTLINE, alpha)
                c.drawRect(anchorX - 5f * s, headTopY - 4f * s, anchorX + 5f * s, headTopY + s, paint)
                setColorWithAlpha(paint, SpriteMatrices.HAT_SANTA_RED, alpha)
                c.drawRect(anchorX - 4f * s, headTopY - 3f * s, anchorX + 3f * s, headTopY, paint)
                c.drawRect(anchorX - 2f * s, headTopY - 4f * s, anchorX + 2f * s, headTopY - 3f * s, paint)
                setColorWithAlpha(paint, SpriteMatrices.COSMETIC_WHITE, alpha)
                c.drawRect(anchorX - 4f * s, headTopY - s, anchorX + 4f * s, headTopY + s, paint)
                c.drawRect(anchorX + 3f * s, headTopY - 2f * s, anchorX + 5f * s, headTopY, paint)
            }
            HatId.VISOR -> {
                val eyeY = headTopY + 4f * s
                setColorWithAlpha(paint, SpriteMatrices.COSMETIC_VISOR_OUTLINE, alpha)
                c.drawRect(anchorX - 2f * s, eyeY - s, anchorX + 6f * s, eyeY + 3f * s, paint)
                setColorWithAlpha(paint, SpriteMatrices.HAT_VISOR_GLOW, alpha)
                c.drawRect(anchorX - s, eyeY, anchorX + 5f * s, eyeY + 2f * s, paint)
                setColorWithAlpha(paint, SpriteMatrices.COSMETIC_WHITE, alpha)
                c.drawRect(anchorX + 3f * s, eyeY, anchorX + 5f * s, eyeY + s, paint)
            }
            HatId.HALO -> {
                setColorWithAlpha(paint, SpriteMatrices.HAT_HALO_GOLD, alpha)
                c.drawRect(anchorX - 4f * s, headTopY - 5f * s, anchorX + 4f * s, headTopY - 3f * s, paint)
                setColorWithAlpha(paint, SpriteMatrices.COSMETIC_WHITE, alpha)
                c.drawRect(anchorX - 2f * s, headTopY - 5f * s, anchorX + 2f * s, headTopY - 4f * s, paint)
            }
            HatId.NONE -> Unit
        }
    }

    // -------------------------------------------------------------------------
    // Hazards, collectibles, pets & bosses
    // -------------------------------------------------------------------------

    fun drawHopper(canvas: Canvas, x: Float, y: Float, scale: Float, animPhase: Float, xmas: Boolean = false) {
        val grid = if (((animPhase * 1.4f).toInt() % 2) == 0) {
            if (xmas) SpriteMatrices.XMAS_HOPPER_IDLE else SpriteMatrices.HOPPER_IDLE
        } else {
            if (xmas) SpriteMatrices.XMAS_HOPPER_CROUCH else SpriteMatrices.HOPPER_CROUCH
        }
        val palette = if (xmas) SpriteMatrices.XMAS_HOPPER_PALETTE else SpriteMatrices.HOPPER_PALETTE
        drawPixelGrid(canvas, grid, palette, x, y, scale)
    }

    fun drawSwooper(canvas: Canvas, x: Float, y: Float, scale: Float, animPhase: Float, xmas: Boolean = false) {
        val grid = if (((animPhase * 2f).toInt() % 2) == 0) {
            if (xmas) SpriteMatrices.XMAS_SWOOPER_UP else SpriteMatrices.SWOOPER_UP
        } else {
            if (xmas) SpriteMatrices.XMAS_SWOOPER_DOWN else SpriteMatrices.SWOOPER_DOWN
        }
        val palette = if (xmas) SpriteMatrices.XMAS_SWOOPER_PALETTE else SpriteMatrices.SWOOPER_PALETTE
        drawPixelGrid(canvas, grid, palette, x, y, scale)
    }

    fun drawSpike(canvas: Canvas, x: Float, y: Float, scale: Float, xmas: Boolean = false) {
        if (xmas) {
            drawPixelGrid(canvas, SpriteMatrices.XMAS_SPIKE_SPRITE, SpriteMatrices.XMAS_SPIKE_PALETTE, x, y, scale)
        } else {
            drawPixelGrid(canvas, SpriteMatrices.SPIKE_SPRITE, SpriteMatrices.SPIKE_PALETTE, x, y, scale)
        }
    }

    fun drawCoin(canvas: Canvas, x: Float, y: Float, scale: Float, bobPhase: Float) {
        val frames = SpriteMatrices.COIN_FRAMES
        val idx = (bobPhase * 2f).toInt().coerceAtLeast(0) % frames.size
        drawPixelGrid(canvas, frames[idx], SpriteMatrices.COIN_PALETTE, x, y, scale)
    }

    fun drawCollectible(canvas: Canvas, type: CollectibleType, x: Float, y: Float, scale: Float, bobPhase: Float) {
        when (type) {
            CollectibleType.COIN -> drawCoin(canvas, x, y, scale, bobPhase)
            CollectibleType.GIFT -> drawPixelGrid(canvas, SpriteMatrices.GIFT_SPRITE, SpriteMatrices.GIFT_PALETTE, x, y, scale)
            CollectibleType.SHIELD -> drawPixelGrid(canvas, SpriteMatrices.SHIELD_SPRITE, SpriteMatrices.SHIELD_PALETTE, x, y, scale)
            CollectibleType.HEART -> drawPixelGrid(canvas, SpriteMatrices.HEART_SPRITE, SpriteMatrices.HEART_PALETTE, x, y, scale)
            CollectibleType.MAGNET -> drawPixelGrid(canvas, SpriteMatrices.MAGNET_SPRITE, SpriteMatrices.MAGNET_PALETTE, x, y, scale)
            CollectibleType.DOUBLE_SCORE -> drawPixelGrid(canvas, SpriteMatrices.DOUBLE_SPRITE, SpriteMatrices.DOUBLE_PALETTE, x, y, scale)
            CollectibleType.SLOW_MO -> drawPixelGrid(canvas, SpriteMatrices.SLOWMO_SPRITE, SpriteMatrices.SLOWMO_PALETTE, x, y, scale)
            CollectibleType.TURBO_DASH -> drawPixelGrid(canvas, SpriteMatrices.TURBO_SPRITE, SpriteMatrices.TURBO_PALETTE, x, y, scale)
            CollectibleType.STAR_COIN -> drawPixelGrid(canvas, SpriteMatrices.STAR_COIN_SPRITE, SpriteMatrices.STAR_COIN_PALETTE, x, y, scale)
            CollectibleType.BOOST_RING -> drawPixelGrid(canvas, SpriteMatrices.STAR_COIN_SPRITE, SpriteMatrices.STAR_COIN_PALETTE, x, y, scale)
        }
    }

    fun drawPet(canvas: Canvas, pet: PetId, x: Float, y: Float, scale: Float) {
        when (pet) {
            PetId.FOX -> drawPixelGrid(canvas, SpriteMatrices.PET_FOX_SPRITE, SpriteMatrices.PET_FOX_PALETTE, x, y, scale)
            PetId.OWL -> drawPixelGrid(canvas, SpriteMatrices.PET_OWL_SPRITE, SpriteMatrices.PET_OWL_PALETTE, x, y, scale)
            PetId.DRAGON -> drawPixelGrid(canvas, SpriteMatrices.PET_DRAGON_SPRITE, SpriteMatrices.PET_DRAGON_PALETTE, x, y, scale)
            PetId.REINDEER -> drawPixelGrid(canvas, SpriteMatrices.PET_REINDEER_SPRITE, SpriteMatrices.PET_REINDEER_PALETTE, x, y, scale)
            PetId.CYBER_CAT -> drawPixelGrid(canvas, SpriteMatrices.PET_CYBER_CAT_SPRITE, SpriteMatrices.PET_CYBER_CAT_PALETTE, x, y, scale)
            PetId.PHOENIX -> drawPixelGrid(canvas, SpriteMatrices.PET_PHOENIX_SPRITE, SpriteMatrices.PET_PHOENIX_PALETTE, x, y, scale)
            PetId.NONE -> Unit
        }
    }

    fun bossSpriteY(kind: BossKind, bossY: Float, groundY: Float, scale: Float): Float = when (kind) {
        BossKind.IRON_BEETLE -> groundY - SpriteMatrices.BOSS_BEETLE_SPRITE.size * scale
        BossKind.SAND_GOLEM -> groundY - SpriteMatrices.BOSS_GOLEM_SPRITE.size * scale
        BossKind.NEON_DRONE, BossKind.CRYSTAL_WYRM -> bossY + 2f
        BossKind.FROST_KRAMPUS -> bossY + 2f
        BossKind.ABYSS_KRAKEN -> bossY + 1f
        BossKind.CHRONO_AUTOMATON -> groundY - SpriteMatrices.BOSS_AUTOMATON_SPRITE.size * scale
        BossKind.OMEGA_ECLIPSE -> bossY - 1f
    }

    fun drawBoss(canvas: Canvas, kind: BossKind, x: Float, y: Float, scale: Float, whiteFlash: Boolean) {
        when (kind) {
            BossKind.IRON_BEETLE -> drawPixelGrid(canvas, SpriteMatrices.BOSS_BEETLE_SPRITE, SpriteMatrices.BOSS_BEETLE_PALETTE, x, y, scale, whiteFlash)
            BossKind.SAND_GOLEM -> drawPixelGrid(canvas, SpriteMatrices.BOSS_GOLEM_SPRITE, SpriteMatrices.BOSS_GOLEM_PALETTE, x, y, scale, whiteFlash)
            BossKind.NEON_DRONE -> drawPixelGrid(canvas, SpriteMatrices.BOSS_DRONE_SPRITE, SpriteMatrices.BOSS_DRONE_PALETTE, x, y, scale, whiteFlash)
            BossKind.CRYSTAL_WYRM -> drawPixelGrid(canvas, SpriteMatrices.BOSS_WYRM_SPRITE, SpriteMatrices.BOSS_WYRM_PALETTE, x, y, scale, whiteFlash)
            BossKind.FROST_KRAMPUS -> drawPixelGrid(canvas, SpriteMatrices.BOSS_KRAMPUS_SPRITE, SpriteMatrices.BOSS_KRAMPUS_PALETTE, x, y, scale, whiteFlash)
            BossKind.ABYSS_KRAKEN -> drawPixelGrid(canvas, SpriteMatrices.BOSS_KRAKEN_SPRITE, SpriteMatrices.BOSS_KRAKEN_PALETTE, x, y, scale, whiteFlash)
            BossKind.CHRONO_AUTOMATON -> drawPixelGrid(canvas, SpriteMatrices.BOSS_AUTOMATON_SPRITE, SpriteMatrices.BOSS_AUTOMATON_PALETTE, x, y, scale, whiteFlash)
            BossKind.OMEGA_ECLIPSE -> drawPixelGrid(canvas, SpriteMatrices.BOSS_OMEGA_SPRITE, SpriteMatrices.BOSS_OMEGA_PALETTE, x, y, scale, whiteFlash)
        }
    }

    // -------------------------------------------------------------------------
    // UI icons
    // -------------------------------------------------------------------------

    fun weatherUiIcon(cond: WeatherCondition, isNight: Boolean): UiIcon = when (cond) {
        WeatherCondition.CLEAR -> if (isNight) UiIcon.MOON else UiIcon.SUN
        WeatherCondition.RAIN -> UiIcon.RAIN
        WeatherCondition.STORM -> UiIcon.STORM
        WeatherCondition.SNOW -> UiIcon.SNOW
        WeatherCondition.FOG -> UiIcon.FOG
        WeatherCondition.HEAT -> UiIcon.SUN
    }

    fun drawUiIcon(canvas: Canvas, icon: UiIcon, x: Float, y: Float, scale: Float, alpha: Int = 255) {
        val grid = when (icon) {
            UiIcon.TROPHY -> SpriteMatrices.ICON_TROPHY
            UiIcon.COIN -> SpriteMatrices.ICON_COIN
            UiIcon.STREAK -> SpriteMatrices.ICON_STREAK
            UiIcon.SUN -> SpriteMatrices.ICON_SUN
            UiIcon.MOON -> SpriteMatrices.ICON_MOON
            UiIcon.RAIN -> SpriteMatrices.ICON_RAIN
            UiIcon.STORM -> SpriteMatrices.ICON_STORM
            UiIcon.SNOW -> SpriteMatrices.ICON_SNOW
            UiIcon.FOG -> SpriteMatrices.ICON_FOG
            UiIcon.TREE -> SpriteMatrices.ICON_TREE
            UiIcon.SOUND_ON -> SpriteMatrices.ICON_SOUND_ON
            UiIcon.SOUND_OFF -> SpriteMatrices.ICON_SOUND_OFF
            UiIcon.PAUSE -> SpriteMatrices.ICON_PAUSE
            UiIcon.PLAY_DARK -> SpriteMatrices.ICON_PLAY_DARK
            UiIcon.RESTART -> SpriteMatrices.ICON_RESTART
            UiIcon.HOME -> SpriteMatrices.ICON_HOME
            UiIcon.CHECK -> SpriteMatrices.ICON_CHECK
            UiIcon.HEART_EMPTY -> SpriteMatrices.ICON_HEART_EMPTY
            UiIcon.BOLT -> SpriteMatrices.ICON_BOLT
            UiIcon.RELIC -> SpriteMatrices.ICON_RELIC
            UiIcon.CHALLENGE -> SpriteMatrices.ICON_CHALLENGE
            UiIcon.LOCK -> SpriteMatrices.ICON_LOCK
            UiIcon.STAR -> SpriteMatrices.ICON_STAR
            UiIcon.MAP -> SpriteMatrices.ICON_MAP
            UiIcon.CROWN -> SpriteMatrices.ICON_CROWN
        }
        drawPixelGrid(canvas, grid, SpriteMatrices.UI_ICON_PALETTE, x, y, scale, alpha = alpha)
    }

    // -------------------------------------------------------------------------
    // Bitmap baking & caching
    // -------------------------------------------------------------------------

    private fun bakePixelGrid(
        grid: List<String>,
        palette: Map<Char, Int>,
        whiteFlash: Boolean,
    ): Bitmap {
        val rows = grid.size
        val cols = grid[0].length
        val pixels = IntArray(cols * rows)
        for (r in 0 until rows) {
            val line = grid[r]
            val limit = minOf(cols, line.length)
            val rowOffset = r * cols
            for (c in 0 until limit) {
                val ch = line[c]
                if (ch == '.' || ch == ' ') continue
                pixels[rowOffset + c] = if (whiteFlash) 0xFFFFFFFF.toInt() else (palette[ch] ?: continue)
            }
        }
        val baked = Bitmap.createBitmap(cols, rows, Bitmap.Config.ARGB_8888)
        baked.setPixels(pixels, 0, cols, 0, 0, cols, rows)
        return baked
    }

    private fun drawBakedBitmap(
        canvas: Canvas,
        bmp: Bitmap,
        startX: Float,
        startY: Float,
        cols: Int,
        rows: Int,
        scale: Float,
        alpha: Int,
    ) {
        val rect = dstRectTl.get()!!
        rect.set(startX, startY, startX + cols * scale, startY + rows * scale)
        val bmpPaint = bmpPaintTl.get()!!
        val clampedAlpha = alpha.coerceIn(0, 255)
        if (clampedAlpha != 255) {
            bmpPaint.alpha = clampedAlpha
            canvas.drawBitmap(bmp, null, rect, bmpPaint)
            bmpPaint.alpha = 255
        } else {
            canvas.drawBitmap(bmp, null, rect, bmpPaint)
        }
    }

    private fun drawCustomHeroGrid(
        canvas: Canvas,
        grid: List<String>,
        frameId: Int,
        custom: CustomHeroConfig,
        startX: Float,
        startY: Float,
        scale: Float,
        whiteFlash: Boolean,
        alpha: Int,
    ) {
        val rows = grid.size
        if (rows == 0) return
        val cols = grid[0].length
        if (cols == 0) return

        val slotIdx = frameId * 2 + (if (whiteFlash) 1 else 0)
        val bmp = synchronized(customHeroCache) {
            val frames = if (custom == lastCustomConfig && lastCustomFrames != null) {
                lastCustomFrames!!
            } else {
                val entry = customHeroCache.getOrPut(custom) { arrayOfNulls(10) }
                lastCustomConfig = custom
                lastCustomFrames = entry
                entry
            }
            var cached = frames[slotIdx]
            if (cached == null) {
                cached = bakePixelGrid(grid, custom.toPalette(), whiteFlash)
                frames[slotIdx] = cached
            }
            cached
        }

        drawBakedBitmap(canvas, bmp, startX, startY, cols, rows, scale, alpha)
    }

    fun drawPixelGrid(
        canvas: Canvas,
        grid: List<String>,
        palette: Map<Char, Int>,
        startX: Float,
        startY: Float,
        scale: Float,
        whiteFlash: Boolean = false,
        alpha: Int = 255,
    ) {
        val rows = grid.size
        if (rows == 0) return
        val cols = grid[0].length
        if (cols == 0) return

        val flashIdx = if (whiteFlash) 1 else 0
        val bmp = synchronized(spriteCache) {
            var byPalette = spriteCache[grid]
            var pair = byPalette?.get(palette)
            var cached = pair?.get(flashIdx)
            if (cached == null) {
                if (spriteCacheEntries >= MAX_STATIC_CACHE_ENTRIES) {
                    // Safety cap for unexpected external dynamic palettes (static sprites never exceed ~60 entries)
                    spriteCache.clear()
                    spriteCacheEntries = 0
                    byPalette = null
                    pair = null
                }
                if (byPalette == null) {
                    byPalette = IdentityHashMap(4)
                    spriteCache[grid] = byPalette
                }
                if (pair == null) {
                    pair = arrayOfNulls(2)
                    byPalette[palette] = pair
                }
                val baked = bakePixelGrid(grid, palette, whiteFlash)
                pair[flashIdx] = baked
                spriteCacheEntries++
                cached = baked
            }
            cached
        }

        drawBakedBitmap(canvas, bmp, startX, startY, cols, rows, scale, alpha)
    }
}
