package com.gabigtr123.pixelstride.nativealpha

import android.content.ClipData
import android.content.ClipboardManager
import android.view.MotionEvent
import java.util.concurrent.RejectedExecutionException

/**
 * Modular UI button action dispatch extracted from [GameView].
 *
 * All functions ending in `Locked` MUST be invoked while holding `synchronized(engine)`.
 */
internal fun GameView.handleButtonPressLocked(hit: HitButton, pointerId: Int) {
    renderDirty = true
    when (hit.action) {
        UiAction.START_RUN, UiAction.RESTART -> {
            beginRunLocked()
            vibrate(14, 70)
        }
        UiAction.SELECT_HERO_STRIDE -> selectHeroLocked(HeroId.STRIDE)
        UiAction.SELECT_HERO_LILY -> selectHeroLocked(HeroId.LILY)
        UiAction.SELECT_HERO_KNIGHT -> selectHeroLocked(HeroId.KNIGHT)
        UiAction.SELECT_HERO_NINJA -> selectHeroLocked(HeroId.NINJA)
        UiAction.SELECT_HERO_ASTRO -> selectHeroLocked(HeroId.ASTRO)
        UiAction.SELECT_HERO_CUSTOM -> {
            if (engine.hero == HeroId.CUSTOM) {
                engine.phase = GamePhase.CREATOR
                syncPhaseTransitionLocked()
                vibrate(10, 50)
            } else {
                selectHeroLocked(HeroId.CUSTOM)
            }
        }
        UiAction.OPEN_SHOP -> openPhaseLocked(GamePhase.SHOP)
        UiAction.OPEN_DAILY -> {
            meta.ensureDailyState()
            openPhaseLocked(GamePhase.DAILY)
        }
        UiAction.OPEN_TROPHY -> openPhaseLocked(GamePhase.TROPHY)
        UiAction.OPEN_WEATHER -> openPhaseLocked(GamePhase.WEATHER)
        UiAction.OPEN_WORLD_MAP -> openPhaseLocked(GamePhase.WORLD_MAP)
        UiAction.CLOSE_MODAL, UiAction.CLOSE_WEATHER -> {
            engine.phase = GamePhase.TITLE
            syncPhaseTransitionLocked()
            vibrate(8, 40)
        }
        UiAction.SHOP_TAB,
        UiAction.SHOP_HAT,
        UiAction.SHOP_CAPE,
        UiAction.SHOP_PET,
        UiAction.SHOP_TRAIL,
        UiAction.SHOP_GADGET,
        UiAction.SHOP_UNLOCK_SLOT3,
        UiAction.SHOP_BOOSTER,
        UiAction.SHOP_UPGRADE,
        UiAction.BUY_HERO -> handleShopActionLocked(hit)

        UiAction.CREATOR_CYCLE,
        UiAction.CREATOR_PERK,
        UiAction.CREATOR_EMOTE,
        UiAction.CREATOR_USE -> handleCreatorActionLocked(hit)

        UiAction.CLAIM_DAILY -> {
            val idx = hit.payload.toIntOrNull() ?: return
            val reward = meta.claimDaily(idx)
            if (reward > 0) {
                engine.totalCoins += reward
                persistSave(saveMeta = false)
                synth.playPowerUp()
                showToastLocked(Strings.claimedReward(lang, reward))
                vibrate(14, 70)
            }
        }
        UiAction.CLAIM_TROPHY -> {
            val reward = meta.claimTrophy(hit.payload)
            if (reward > 0) {
                engine.totalCoins += reward
                persistSave(saveMeta = false)
                synth.playPowerUp()
                showToastLocked(Strings.trophyReward(lang, reward))
                vibrate(14, 70)
            }
        }
        UiAction.TROPHY_PAGE -> {
            trophyPage = hit.payload.toIntOrNull() ?: 0
            invalidateAccessibilityRoot()
            vibrate(8, 40)
        }

        UiAction.SET_TOD_AUTO,
        UiAction.SET_TOD_DAY,
        UiAction.SET_TOD_NIGHT,
        UiAction.SET_WX_AUTO,
        UiAction.SET_WX_CLEAR,
        UiAction.SET_WX_RAIN,
        UiAction.SET_WX_STORM,
        UiAction.SET_WX_SNOW,
        UiAction.SET_WX_FOG,
        UiAction.DETECT_GPS_WEATHER,
        UiAction.CITY_0,
        UiAction.CITY_1,
        UiAction.CITY_2,
        UiAction.CITY_3,
        UiAction.CITY_4,
        UiAction.CITY_5,
        UiAction.SET_THEME_CLASSIC,
        UiAction.SET_THEME_WINTER,
        UiAction.SET_THEME_CHRISTMAS,
        UiAction.SET_THEME_NEON,
        UiAction.SET_THEME_PLASTIC,
        UiAction.TOGGLE_3D -> handleWeatherAndThemeActionLocked(hit)

        UiAction.SELECT_MODE_ENDLESS -> selectModeLocked(GameMode.ENDLESS)
        UiAction.SELECT_MODE_DAILY -> selectModeLocked(GameMode.DAILY)
        UiAction.SELECT_MODE_HARDCORE -> selectModeLocked(GameMode.HARDCORE)
        UiAction.SELECT_MODE_BOSS_RUSH -> selectModeLocked(GameMode.BOSS_RUSH)
        UiAction.TOGGLE_ODYSSEY_REMIX -> {
            if (meta.odysseyPlusUnlocked) {
                renderer.odysseyRemixEnabled = !renderer.odysseyRemixEnabled
                showToastLocked(Strings.odysseyRemixState(lang, renderer.odysseyRemixEnabled))
                vibrate(12, 65)
            } else {
                showToastLocked(Strings.stageLocked(lang))
                vibrate(10, 50)
            }
        }
        UiAction.START_ODYSSEY_STAGE, UiAction.NEXT_ODYSSEY_STAGE -> {
            val stage = hit.payload.toIntOrNull() ?: return
            startOdysseyStageLocked(stage)
            if (engine.phase == GamePhase.PLAYING) {
                vibrate(14, 70)
            }
        }

        UiAction.TOGGLE_PAUSE -> {
            resetTouchPointersLocked()
            engine.togglePause()
            syncPhaseTransitionLocked()
            if (engine.phase == GamePhase.PAUSED) synth.stopMusic() else synth.startMusic()
            vibrate(8, 40)
        }
        UiAction.RESUME -> {
            engine.phase = GamePhase.PLAYING
            syncPhaseTransitionLocked()
            synth.startMusic()
            vibrate(8, 40)
        }
        UiAction.TITLE -> {
            runCardPreview = null
            synth.stopMusic()
            val wasPaused = engine.phase == GamePhase.PAUSED
            engine.returnToTitle()
            syncPhaseTransitionLocked()
            if (wasPaused) {
                persistSave(saveMeta = false)
            }
            vibrate(8, 40)
        }

        UiAction.TOGGLE_MUTE,
        UiAction.TOGGLE_MUSIC,
        UiAction.TOGGLE_SFX,
        UiAction.TOGGLE_HAPTICS,
        UiAction.TOGGLE_SWIPE,
        UiAction.TOGGLE_LANG,
        UiAction.TOGGLE_LEFT_HAND,
        UiAction.TOGGLE_TOUCH_BTNS,
        UiAction.CYCLE_JUKEBOX -> handleSettingsAndAudioActionLocked(hit)

        UiAction.JUMP_BTN -> {
            if (pointerId != MotionEvent.INVALID_POINTER_ID && jumpPointerId == MotionEvent.INVALID_POINTER_ID) {
                jumpPointerId = pointerId
            }
            engine.pressJump()
        }
        UiAction.DUCK_BTN -> {
            if (pointerId != MotionEvent.INVALID_POINTER_ID && duckPointerId == MotionEvent.INVALID_POINTER_ID) {
                duckPointerId = pointerId
            }
            engine.setDuck(true)
        }
        UiAction.DASH_BTN -> engine.tryAirDash()
        UiAction.PICK_RELIC -> {
            val idx = hit.payload.toIntOrNull() ?: return
            pickRelicLocked(idx)
        }

        UiAction.EXPORT_SAVE,
        UiAction.IMPORT_SAVE,
        UiAction.COPY_CHALLENGE,
        UiAction.IMPORT_CHALLENGE,
        UiAction.COPY_GHOST,
        UiAction.VIEW_RUN_CARD,
        UiAction.CLOSE_RUN_CARD,
        UiAction.SHARE_CARD,
        UiAction.SAVE_CARD -> handleClipboardAndShareActionLocked(hit)
    }
}

private fun GameView.openPhaseLocked(phase: GamePhase) {
    engine.phase = phase
    syncPhaseTransitionLocked()
    vibrate(10, 50)
}

private fun GameView.handleShopActionLocked(hit: HitButton) {
    when (hit.action) {
        UiAction.SHOP_TAB -> {
            runCatching { shopTab = ShopTab.valueOf(hit.payload) }
            invalidateAccessibilityRoot()
            vibrate(8, 40)
        }
        UiAction.SHOP_HAT -> {
            runCatching {
                val hat = HatId.valueOf(hit.payload)
                val (coins, msg) = meta.buyOrEquipHat(hat, engine.totalCoins)
                engine.totalCoins = coins
                engine.hat = meta.equippedHat
                persistSave(saveMeta = false)
                showToastLocked(msg)
                vibrate(12, 60)
            }
        }
        UiAction.SHOP_CAPE -> {
            runCatching {
                val cape = CapeId.valueOf(hit.payload)
                val (coins, msg) = meta.buyOrEquipCape(cape, engine.totalCoins)
                engine.totalCoins = coins
                engine.cape = meta.equippedCape
                persistSave(saveMeta = false)
                showToastLocked(msg)
                vibrate(12, 60)
            }
        }
        UiAction.SHOP_PET -> {
            runCatching {
                val pet = PetId.valueOf(hit.payload)
                val (coins, equipped, msg) = meta.buyOrEquipPet(pet, engine.totalCoins)
                engine.totalCoins = coins
                if (equipped) engine.pet = pet
                persistSave(saveMeta = false)
                showToastLocked(msg)
                vibrate(12, 60)
            }
        }
        UiAction.SHOP_TRAIL -> {
            runCatching {
                val t = TrailId.valueOf(hit.payload)
                val msg = meta.buyOrEquipTrail(t, engine)
                persistSave(saveMeta = false)
                showToastLocked(msg)
                vibrate(12, 60)
            }
        }
        UiAction.SHOP_GADGET -> {
            runCatching {
                val g = GadgetId.valueOf(hit.payload)
                val (coins, msg) = meta.toggleOrBuyGadget(g, engine.totalCoins)
                engine.totalCoins = coins
                persistSave(saveMeta = false)
                showToastLocked(msg)
                vibrate(12, 60)
            }
        }
        UiAction.SHOP_UNLOCK_SLOT3 -> {
            val (coins, msg) = meta.unlockThirdSlot(engine.totalCoins)
            engine.totalCoins = coins
            persistSave(saveMeta = false)
            showToastLocked(msg)
            vibrate(15, 80)
        }
        UiAction.SHOP_BOOSTER -> {
            runCatching {
                val b = BoosterId.valueOf(hit.payload)
                val (coins, msg) = meta.buyBooster(b, engine.totalCoins)
                engine.totalCoins = coins
                persistSave(saveMeta = false)
                showToastLocked(msg)
                vibrate(12, 60)
            }
        }
        UiAction.SHOP_UPGRADE -> {
            runCatching {
                val u = UpgradeId.valueOf(hit.payload)
                val msg = meta.buyUpgrade(u, engine)
                persistSave(saveMeta = false)
                showToastLocked(msg)
                vibrate(14, 70)
            }
        }
        UiAction.BUY_HERO -> {
            runCatching {
                val h = HeroId.valueOf(hit.payload)
                if (meta.isHeroOwned(h)) {
                    engine.hero = h
                    persistSave(saveMeta = false)
                    showToastLocked("HERO: ${h.displayName}")
                    vibrate(10, 50)
                } else {
                    val msg = meta.buyOrEquipHero(h, engine)
                    persistSave(saveMeta = false)
                    if (meta.isHeroOwned(h)) {
                        synth.playPowerUp()
                        showToastLocked(Strings.heroUnlocked(lang, h.displayName))
                        vibrate(18, 95)
                    } else {
                        showToastLocked(msg)
                        vibrate(12, 60)
                    }
                }
            }
        }
        else -> Unit
    }
}

private fun GameView.cycleUnlockedColorLocked(
    current: Int,
    size: Int,
    isUnlocked: (Int) -> Boolean,
    unlockHint: (Int) -> String?,
): Int {
    var next = (current + 1).mod(size)
    if (!isUnlocked(next)) {
        val hint = unlockHint(next)
        showToastLocked(if (hint != null) Strings.lockedColorHint(lang, hint) else Strings.lockedColor(lang))
        for (step in 1 until size) {
            val probe = (next + step).mod(size)
            if (isUnlocked(probe)) {
                next = probe
                break
            }
        }
    }
    return next
}

private fun GameView.handleCreatorActionLocked(hit: HitButton) {
    when (hit.action) {
        UiAction.CREATOR_CYCLE -> {
            val c = meta.customHero
            meta.customHero = when (hit.payload) {
                "STYLE" -> c.copy(isFemale = !c.isFemale)
                "SKIN" -> c.copy(skinIndex = (c.skinIndex + 1) % CustomHeroConfig.SKIN_COLORS.size)
                "HAIR" -> c.copy(
                    hairIndex = cycleUnlockedColorLocked(
                        current = c.hairIndex,
                        size = CustomHeroConfig.HAIR_COLORS.size,
                        isUnlocked = meta::isHairColorUnlocked,
                        unlockHint = meta::hairColorUnlockHint,
                    ),
                )
                "TUNIC" -> c.copy(
                    tunicIndex = cycleUnlockedColorLocked(
                        current = c.tunicIndex,
                        size = CustomHeroConfig.TUNIC_COLORS.size,
                        isUnlocked = meta::isTunicColorUnlocked,
                        unlockHint = meta::tunicColorUnlockHint,
                    ),
                )
                "SCARF" -> c.copy(scarfIndex = (c.scarfIndex + 1) % CustomHeroConfig.SCARF_COLORS.size)
                "BOOTS" -> c.copy(bootsIndex = (c.bootsIndex + 1) % CustomHeroConfig.BOOTS_COLORS.size)
                else -> c
            }
            engine.customHero = meta.customHero
            persistSave(saveMeta = true)
            vibrate(10, 50)
        }
        UiAction.CREATOR_PERK -> {
            val delta = hit.payload.toIntOrNull()?.let { if (it < 0) -1 else 1 } ?: 1
            val unlocked = CustomHeroConfig.PERK_HERO_OPTIONS.filter { meta.isHeroOwned(it) }
            if (unlocked.isNotEmpty()) {
                val curIdx = unlocked.indexOf(meta.customHero.perkHeroId).let { if (it < 0) 0 else it }
                val nextHero = unlocked[(curIdx + delta).mod(unlocked.size)]
                meta.customHero = meta.customHero.copy(perkHeroId = nextHero)
                engine.customHero = meta.customHero
                persistSave(saveMeta = true)
                vibrate(10, 50)
            }
        }
        UiAction.CREATOR_EMOTE -> {
            val delta = hit.payload.toIntOrNull()?.let { if (it < 0) -1 else 1 } ?: 1
            val emotes = EmoteId.entries
            val curIdx = emotes.indexOf(meta.customHero.emote).let { if (it < 0) 0 else it }
            val nextEmote = emotes[(curIdx + delta).mod(emotes.size)]
            meta.customHero = meta.customHero.copy(emote = nextEmote)
            engine.customHero = meta.customHero
            engine.triggerEmote(nextEmote)
            persistSave(saveMeta = true)
            vibrate(10, 50)
        }
        UiAction.CREATOR_USE -> {
            engine.hero = HeroId.CUSTOM
            engine.customHero = meta.customHero
            engine.phase = GamePhase.TITLE
            syncPhaseTransitionLocked()
            persistSave(saveMeta = true)
            showToastLocked(Strings.customHeroReady(lang))
            vibrate(12, 60)
        }
        else -> Unit
    }
}

private fun GameView.handleWeatherAndThemeActionLocked(hit: HitButton) {
    when (hit.action) {
        UiAction.SET_TOD_AUTO -> setTimeOfDayLocked(TimeOfDayMode.AUTO)
        UiAction.SET_TOD_DAY -> setTimeOfDayLocked(TimeOfDayMode.DAY)
        UiAction.SET_TOD_NIGHT -> setTimeOfDayLocked(TimeOfDayMode.NIGHT)
        UiAction.SET_WX_AUTO -> {
            engine.weatherSource = WeatherSource.AUTO
            engine.weatherEngine.liveWindKmh = null
            engine.weatherEngine.livePrecipMm = null
            engine.weatherStatusMsg = Strings.weatherAutoStatus(lang)
            persistSave(saveMeta = false)
            vibrate(8, 40)
        }
        UiAction.SET_WX_CLEAR -> setManualWeatherLocked(WeatherCondition.CLEAR)
        UiAction.SET_WX_RAIN -> setManualWeatherLocked(WeatherCondition.RAIN)
        UiAction.SET_WX_STORM -> setManualWeatherLocked(WeatherCondition.STORM)
        UiAction.SET_WX_SNOW -> setManualWeatherLocked(WeatherCondition.SNOW)
        UiAction.SET_WX_FOG -> setManualWeatherLocked(WeatherCondition.FOG)
        UiAction.DETECT_GPS_WEATHER -> {
            engine.weatherStatusMsg = Strings.requestingGpsPermission(lang)
            vibrate(10, 50)
            mainHandler.post {
                if (!destroyed) onRequestGpsLocation?.invoke()
            }
        }
        UiAction.CITY_0 -> syncPresetCityLocked(0)
        UiAction.CITY_1 -> syncPresetCityLocked(1)
        UiAction.CITY_2 -> syncPresetCityLocked(2)
        UiAction.CITY_3 -> syncPresetCityLocked(3)
        UiAction.CITY_4 -> syncPresetCityLocked(4)
        UiAction.CITY_5 -> syncPresetCityLocked(5)
        UiAction.SET_THEME_CLASSIC -> setThemeModeLocked(ThemeMode.CLASSIC)
        UiAction.SET_THEME_WINTER -> setThemeModeLocked(ThemeMode.WINTER)
        UiAction.SET_THEME_CHRISTMAS -> setThemeModeLocked(ThemeMode.CHRISTMAS)
        UiAction.SET_THEME_NEON -> setThemeModeLocked(ThemeMode.NEON)
        UiAction.SET_THEME_PLASTIC -> setThemeModeLocked(ThemeMode.PLASTIC)
        UiAction.TOGGLE_3D -> {
            engine.render3D = !engine.render3D
            showToastLocked(Strings.mode3dStatus(lang, engine.render3D))
            persistSave(saveMeta = false)
            synth.playCoin(if (engine.render3D) 4 else 2)
            vibrate(10, 48)
        }
        else -> Unit
    }
}

private fun GameView.handleSettingsAndAudioActionLocked(hit: HitButton) {
    when (hit.action) {
        UiAction.TOGGLE_MUTE -> {
            synth.muted = !synth.muted
            if (!synth.muted && engine.phase == GamePhase.PLAYING) {
                synth.startMusic()
            }
            persistSave(saveMeta = false)
            vibrate(8, 40)
        }
        UiAction.TOGGLE_MUSIC -> {
            synth.musicMuted = !synth.musicMuted
            if (!synth.musicMuted && engine.phase == GamePhase.PLAYING) {
                synth.startMusic()
            }
            persistSave(saveMeta = false)
            vibrate(10, 50)
        }
        UiAction.TOGGLE_SFX -> {
            synth.sfxMuted = !synth.sfxMuted
            persistSave(saveMeta = false)
            vibrate(10, 50)
        }
        UiAction.TOGGLE_HAPTICS -> {
            hapticsEnabled = !hapticsEnabled
            persistSave(saveMeta = false)
            if (hapticsEnabled) vibrate(14, 70)
        }
        UiAction.TOGGLE_SWIPE -> {
            swipeEnabled = !swipeEnabled
            if (!swipeEnabled && !showTouchButtons) {
                showTouchButtons = true
                showToastLocked(Strings.touchButtonsAutoOn(lang))
            }
            persistSave(saveMeta = false)
            vibrate(10, 50)
        }
        UiAction.TOGGLE_LANG -> {
            lang = if (lang == AppLang.EN) AppLang.RO else AppLang.EN
            persistSave(saveMeta = false)
            vibrate(10, 50)
            showToastLocked(Strings.languageChanged(lang))
        }
        UiAction.TOGGLE_LEFT_HAND -> {
            leftHanded = !leftHanded
            persistSave(saveMeta = false)
            vibrate(10, 50)
            showToastLocked(Strings.controlsHandedness(lang, leftHanded))
        }
        UiAction.TOGGLE_TOUCH_BTNS -> {
            showTouchButtons = !showTouchButtons
            if (!showTouchButtons && !swipeEnabled) {
                swipeEnabled = true
                showToastLocked(Strings.swipeAutoOn(lang))
            } else {
                showToastLocked(Strings.touchButtonsState(lang, showTouchButtons))
            }
            persistSave(saveMeta = false)
            vibrate(10, 50)
        }
        UiAction.CYCLE_JUKEBOX -> {
            val delta = hit.payload.toIntOrNull()?.let { if (it < 0) -1 else 1 } ?: 1
            val tracks = MusicTrack.entries
            val curIdx = tracks.indexOf(meta.selectedMusicTrack).let { if (it < 0) 0 else it }
            val nextTrack = tracks[(curIdx + delta).mod(tracks.size)]
            meta.setMusicTrack(nextTrack)
            synth.jukeboxOverride = nextTrack
            showToastLocked(Strings.jukeboxTrack(lang, nextTrack.label))
            persistSave(saveMeta = false)
            vibrate(10, 50)
        }
        else -> Unit
    }
}

private fun GameView.copyToClipboardAsync(
    label: String,
    text: String,
    successToast: String,
    failureToast: String,
) {
    mainHandler.post {
        if (destroyed) return@post
        runCatching {
            val cm = context.getSystemService(ClipboardManager::class.java)
            if (cm != null) {
                cm.setPrimaryClip(ClipData.newPlainText(label, text))
                showToast(successToast)
            } else {
                showToast(failureToast)
            }
        }.onFailure {
            showToast(failureToast)
        }
    }
    vibrate(12, 65)
}

private fun GameView.handleClipboardAndShareActionLocked(hit: HitButton) {
    when (hit.action) {
        UiAction.EXPORT_SAVE -> {
            val code = meta.exportSaveCode(engine)
            copyToClipboardAsync(
                label = "Pixel Stride Save",
                text = code,
                successToast = Strings.saveCodeCopied(lang),
                failureToast = Strings.exportFailed(lang),
            )
        }
        UiAction.IMPORT_SAVE -> {
            mainHandler.post {
                if (destroyed) return@post
                val currentLang = synchronized(engine) { lang }
                runCatching {
                    val cm = context.getSystemService(ClipboardManager::class.java)
                    val clip = cm?.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(context)?.toString() ?: ""
                    var updated = false
                    synchronized(engine) {
                        // Guard against importing if destroyed or gameplay already resumed
                        if (!destroyed && engine.phase != GamePhase.PLAYING) {
                            val wasPaused = engine.phase == GamePhase.PAUSED
                            val msg = meta.importSaveCode(clip, engine)
                            val restored = msg.startsWith("SAVE RESTORED")
                            if (restored) {
                                synth.jukeboxOverride = meta.selectedMusicTrack
                                if (wasPaused) {
                                    synth.stopMusic()
                                    engine.returnToTitle()
                                    syncPhaseTransitionLocked()
                                }
                            }
                            renderDirty = true
                            persistSave(saveMeta = true)
                            showToastLocked(msg)
                            updated = true
                        }
                    }
                    if (updated) requestRender()
                }.onFailure {
                    showToast(Strings.importFailed(currentLang))
                }
            }
            vibrate(12, 65)
        }
        UiAction.COPY_CHALLENGE -> {
            val spec = buildShareChallengeSpecLocked()
            val code = ChallengeCodec.encode(spec)
            copyToClipboardAsync(
                label = "Pixel Stride Challenge",
                text = code,
                successToast = Strings.challengeCodeCopied(lang),
                failureToast = Strings.exportFailed(lang),
            )
        }
        UiAction.COPY_GHOST -> {
            val code = lastGhostCode
                ?: engine.lastRun?.ghostCode
                ?: GhostReplayCodec.encode(engine.buildRecordedGhost())
            copyToClipboardAsync(
                label = "Pixel Stride Ghost",
                text = code,
                successToast = Strings.ghostCodeCopied(lang),
                failureToast = Strings.exportFailed(lang),
            )
        }
        UiAction.IMPORT_CHALLENGE -> {
            mainHandler.post {
                if (destroyed) return@post
                val currentLang = synchronized(engine) { lang }
                val clip = runCatching {
                    val cm = context.getSystemService(ClipboardManager::class.java)
                    cm?.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(context)?.toString() ?: ""
                }.getOrDefault("")
                val decodedGhost = GhostReplayCodec.decode(clip)
                val spec = if (decodedGhost == null) ChallengeCodec.decode(clip) else null
                if (decodedGhost == null && spec == null) {
                    showToast(Strings.invalidCode(currentLang))
                    return@post
                }
                var started = false
                synchronized(engine) {
                    if (!destroyed && engine.phase != GamePhase.PLAYING) {
                        resetTouchPointersLocked()
                        runCardPreview = null
                        engine.activeGhost = null
                        if (decodedGhost != null) {
                            val loadout = meta.buildRunLoadout(decodedGhost.mode).copy(
                                ghost = decodedGhost,
                                seedOverride = decodedGhost.seed.takeIf { it != 0 },
                            )
                            when (decodedGhost.mode) {
                                GameMode.ODYSSEY -> {
                                    val stageSpec = OdysseyCampaign.getStage(decodedGhost.stageOrLevel)
                                    val isRemixSeed = decodedGhost.seed == stageSpec.seed + 10000
                                    engine.startOdysseyStage(stageSpec.stage, loadout, remix = isRemixSeed)
                                }
                                else -> {
                                    engine.mode = decodedGhost.mode
                                    engine.startNewRun(loadout)
                                }
                            }
                            syncPhaseTransitionLocked()
                            renderDirty = true
                            persistSave(saveMeta = false)
                            syncMusicForActiveRunLocked()
                            showToastLocked(Strings.ghostRaceStarted(lang))
                            started = true
                        } else if (spec != null) {
                            val loadout = meta.buildRunLoadout(spec.mode)
                            engine.startChallengeRun(spec, loadout)
                            syncPhaseTransitionLocked()
                            renderDirty = true
                            persistSave(saveMeta = false)
                            syncMusicForActiveRunLocked()
                            showToastLocked(Strings.challengeStarted(lang))
                            started = true
                        }
                    }
                }
                if (started) {
                    vibrateNow(16, 80)
                    requestRender()
                }
            }
            vibrate(10, 50)
        }
        UiAction.VIEW_RUN_CARD -> {
            val snap = engine.lastRun ?: return
            if (cardExportBusy || destroyed) return
            cardExportBusy = true
            vibrate(10, 50)
            val appCtx = context.applicationContext
            val font = displayFont
            try {
                runCardExecutor.execute {
                    if (destroyed) {
                        cardExportBusy = false
                        return@execute
                    }
                    val bmp = runCatching { RunCardExporter.renderCardBitmap(appCtx, snap, font) }.getOrNull()
                    if (destroyed) {
                        bmp?.recycle()
                        cardExportBusy = false
                        return@execute
                    }
                    val posted = mainHandler.post {
                        if (destroyed) {
                            bmp?.recycle()
                            cardExportBusy = false
                            return@post
                        }
                        synchronized(engine) {
                            cardExportBusy = false
                            if (bmp != null && engine.phase == GamePhase.GAME_OVER && engine.lastRun === snap) {
                                runCardPreview = bmp
                                engine.phase = GamePhase.RUN_CARD
                                syncPhaseTransitionLocked()
                                renderDirty = true
                            } else {
                                bmp?.recycle()
                                if (bmp == null && engine.phase == GamePhase.GAME_OVER && engine.lastRun === snap) {
                                    showToastLocked(Strings.cardRenderFailed(lang))
                                }
                            }
                        }
                        requestRender()
                    }
                    if (!posted) {
                        bmp?.recycle()
                        cardExportBusy = false
                    }
                }
            } catch (_: RejectedExecutionException) {
                cardExportBusy = false
            }
        }
        UiAction.CLOSE_RUN_CARD -> {
            engine.phase = GamePhase.GAME_OVER
            syncPhaseTransitionLocked()
            renderDirty = true
            vibrate(8, 40)
        }
        UiAction.SHARE_CARD -> {
            val snap = engine.lastRun ?: return
            if (cardExportBusy || destroyed) return
            cardExportBusy = true
            showToastLocked(Strings.preparingPng(lang))
            val appCtx = context.applicationContext
            val font = displayFont
            try {
                runCardExecutor.execute {
                    val chooser = if (!destroyed) {
                        RunCardExporter.prepareShareIntent(appCtx, snap, font)
                    } else {
                        null
                    }
                    cardExportBusy = false
                    if (destroyed) return@execute
                    mainHandler.post {
                        if (destroyed) return@post
                        val currentLang = synchronized(engine) { lang }
                        if (chooser != null) {
                            val ok = runCatching { context.startActivity(chooser) }.isSuccess
                            showToast(
                                if (ok) Strings.openingShareSheet(currentLang) else Strings.shareFailed(currentLang),
                            )
                        } else {
                            showToast(Strings.shareFailed(currentLang))
                        }
                    }
                }
            } catch (_: RejectedExecutionException) {
                cardExportBusy = false
            }
        }
        UiAction.SAVE_CARD -> {
            val snap = engine.lastRun ?: return
            if (cardExportBusy || destroyed) return
            cardExportBusy = true
            showToastLocked(Strings.savingPng(lang))
            val appCtx = context.applicationContext
            val font = displayFont
            try {
                runCardExecutor.execute {
                    val ok = if (!destroyed) {
                        RunCardExporter.saveCardToGallery(appCtx, snap, font)
                    } else {
                        false
                    }
                    cardExportBusy = false
                    if (destroyed) return@execute
                    mainHandler.post {
                        if (destroyed) return@post
                        val currentLang = synchronized(engine) { lang }
                        showToast(
                            if (ok) Strings.savedToGallery(currentLang) else Strings.saveFailed(currentLang),
                        )
                    }
                }
            } catch (_: RejectedExecutionException) {
                cardExportBusy = false
            }
        }
        else -> Unit
    }
}
