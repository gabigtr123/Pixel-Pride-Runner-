package com.gabigtr123.pixelstride.nativealpha

import android.content.res.AssetManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.RectF
import android.graphics.Typeface

/**
 * Top-level rendering orchestrator for Pixel Stride Native.
 * Owns [PixelUiToolkit], [ParallaxRenderer], [WorldRenderer], [OverlayHudRenderer], and [MetaModalsRenderer],
 * preserving the public rendering and hit-target contract consumed by [GameView].
 */
class GameRenderer(
    displayFont: Typeface,
    uiFont: Typeface,
    assets: AssetManager? = null,
) {
    private val ui = PixelUiToolkit(displayFont, uiFont)
    private val artAssets = ArtAssetStore(assets)
    private val parallax = ParallaxRenderer(ui.paint, artAssets)
    private val world = WorldRenderer(ui, parallax)
    private val rainLens = RainLensEffect()
    private val overlays = OverlayHudRenderer(ui)
    private val metaModals = MetaModalsRenderer(ui)
    private val worldMap = WorldMapRenderer(ui)

    var displayDensity: Float
        get() = ui.displayDensity
        set(value) {
            ui.displayDensity = value
        }

    val buttons: MutableList<HitButton> = ui.buttons

    var activeModalPanelRect: RectF?
        get() = ui.activeModalPanelRect
        set(value) {
            ui.activeModalPanelRect = value
        }

    var odysseyRemixEnabled: Boolean = false
    var toastMessage: String? = null
    var toastTimer: Float = 0f

    fun clearHitTargets() {
        ui.clearHitTargets()
    }

    fun releaseTransientCaches() {
        parallax.releaseTransientCaches()
        world.releaseTransientCaches()
        rainLens.release()
    }

    fun render(
        canvas: Canvas,
        viewWidth: Int,
        viewHeight: Int,
        insetTopPx: Float,
        insetBottomPx: Float,
        engine: GameEngine,
        meta: MetaProgressionManager,
        shopTab: ShopTab,
        trophyPage: Int,
        muted: Boolean,
        runCardPreview: Bitmap?,
        musicMuted: Boolean = muted,
        sfxMuted: Boolean = muted,
        hapticsEnabled: Boolean = true,
        swipeEnabled: Boolean = true,
        lang: AppLang = AppLang.EN,
        leftHanded: Boolean = false,
        showTouchButtons: Boolean = true,
        insetLeftPx: Float = 0f,
        insetRightPx: Float = 0f,
    ) {
        clearHitTargets()
        val vw = viewWidth.toFloat().coerceAtLeast(1f)
        val vh = viewHeight.toFloat().coerceAtLeast(1f)

        rainLens.renderWithLens(canvas, viewWidth, viewHeight, engine) { worldCanvas ->
            world.renderWorldAndEdgeBorders(worldCanvas, vw, vh, engine)
        }

        val density = ui.safeDensity()
        val topSafe = insetTopPx + 10f * density
        val bottomSafe = insetBottomPx + 12f * density
        val leftSafe = insetLeftPx + 8f * density
        val rightSafe = insetRightPx + 8f * density

        when (engine.phase) {
            GamePhase.TITLE -> overlays.drawTitleOverlay(
                canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, meta, muted, lang,
            )
            GamePhase.WEATHER -> overlays.drawWeatherModal(
                canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, lang,
            )
            GamePhase.SHOP -> metaModals.drawShopModal(
                canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, meta, shopTab, lang,
            )
            GamePhase.CREATOR -> metaModals.drawCreatorModal(
                canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, meta, lang,
            )
            GamePhase.DAILY -> metaModals.drawDailyModal(
                canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, meta, lang,
            )
            GamePhase.TROPHY -> metaModals.drawTrophyModal(
                canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, meta, trophyPage, lang,
            )
            GamePhase.WORLD_MAP -> worldMap.drawWorldMapModal(
                canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, meta, odysseyRemixEnabled, lang,
            )
            GamePhase.PLAYING -> overlays.drawPlayingHud(
                canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, muted, lang, leftHanded, showTouchButtons,
            )
            GamePhase.PAUSED -> {
                overlays.drawPlayingHud(
                    canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, muted, lang, leftHanded, showTouchButtons,
                )
                ui.buttons.clear() // Prevent background HUD buttons from intercepting Pause modal taps!
                overlays.drawPauseOverlay(
                    canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe,
                    musicMuted, sfxMuted, hapticsEnabled, swipeEnabled, lang, leftHanded, showTouchButtons,
                    meta.selectedMusicTrack,
                )
            }
            GamePhase.PERK_DRAFT -> {
                overlays.drawPlayingHud(
                    canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, muted, lang, leftHanded, showTouchButtons,
                )
                ui.buttons.clear() // Prevent background HUD buttons from intercepting Relic Draft taps!
                overlays.drawRelicDraftOverlay(
                    canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, lang,
                )
            }
            GamePhase.GAME_OVER -> overlays.drawGameOverOverlay(
                canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, engine, meta, lang,
            )
            GamePhase.RUN_CARD -> overlays.drawRunCardModal(
                canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, runCardPreview, lang,
            )
        }

        val toast = toastMessage
        if (toast != null && toastTimer > 0f) {
            overlays.drawToast(canvas, vw, vh, topSafe, bottomSafe, leftSafe, rightSafe, toast)
        }
    }
}
