package com.gabigtr123.pixelstride.nativealpha

import java.util.Locale

enum class AppLang(val code: String) {
    EN("EN"),
    RO("RO"),
    ;

    companion object {
        fun defaultForLocale(locale: Locale = Locale.getDefault()): AppLang {
            return if (locale.language.equals("ro", ignoreCase = true)) RO else EN
        }
    }
}

object Strings {
    fun startRun(l: AppLang) = if (l == AppLang.RO) "PORNESTE" else "START RUN"
    fun paused(l: AppLang) = if (l == AppLang.RO) "PAUZA" else "PAUSED"
    fun resume(l: AppLang) = if (l == AppLang.RO) "CONTINUA" else "RESUME"
    fun restart(l: AppLang) = if (l == AppLang.RO) "REIA RUNDA" else "RESTART"
    fun title(l: AppLang) = if (l == AppLang.RO) "MENIU" else "TITLE"
    fun runOver(l: AppLang) = if (l == AppLang.RO) "RUNDA INCHEIATA" else "RUN OVER"
    fun tryAgain(l: AppLang) = if (l == AppLang.RO) "DIN NOU" else "TRY AGAIN"
    fun viewCard(l: AppLang) = if (l == AppLang.RO) "VEZI & TRIMITE RUN CARD" else "VIEW & SHARE RUN CARD"
    fun newBest(l: AppLang) = if (l == AppLang.RO) "★ RECORD NOU! ★" else "★ NEW HIGH SCORE! ★"
    fun jumpBtn(l: AppLang) = if (l == AppLang.RO) "▲ SARI" else "▲ JUMP"
    fun duckBtn(l: AppLang) = if (l == AppLang.RO) "▼ JOS" else "▼ DUCK"
    fun score(l: AppLang) = if (l == AppLang.RO) "SCOR" else "SCORE"
    fun best(l: AppLang) = if (l == AppLang.RO) "RECORD" else "BEST"
    fun dist(l: AppLang) = if (l == AppLang.RO) "DIST" else "DIST"
    fun exportSave(l: AppLang) = if (l == AppLang.RO) "EXPORT SALVARE" else "EXPORT SAVE"
    fun importSave(l: AppLang) = if (l == AppLang.RO) "IMPORT SALVARE" else "IMPORT SAVE"
    fun shopTitle(l: AppLang) = if (l == AppLang.RO) "MAGAZIN PIXEL 2.0" else "PIXEL SHOP 2.0"
    fun creatorTitle(l: AppLang) = if (l == AppLang.RO) "CREATOR EROU" else "HERO CREATOR"
    fun useCustomHero(l: AppLang) = if (l == AppLang.RO) "ECHIPARE EROU CUSTOM" else "USE CUSTOM HERO"
    fun dailyTitle(l: AppLang) = if (l == AppLang.RO) "MISIUNI ZILNICE" else "DAILY QUESTS"
    fun trophyTitle(l: AppLang) = if (l == AppLang.RO) "CAMERA TROFEE" else "TROPHY ROOM"
    fun weatherTitle(l: AppLang) = if (l == AppLang.RO) "VREME & TEMA" else "WEATHER & THEME"
    fun sharePng(l: AppLang) = if (l == AppLang.RO) "TRIMITE PNG" else "SHARE PNG"
    fun savePng(l: AppLang) = if (l == AppLang.RO) "SALVEAZA PNG" else "SAVE PNG"
    fun backToSummary(l: AppLang) = if (l == AppLang.RO) "← INAPOI LA SCOR" else "← BACK TO SUMMARY"
    fun tapCustomEdit(l: AppLang, best: Int) = if (l == AppLang.RO) "APASA CUSTOM IAR PT EDIT · REC $best" else "TAP CUSTOM AGAIN TO EDIT HERO · BEST $best"
    fun heroPerkLine(l: AppLang, hero: HeroId, pet: PetId, best: Int): String {
        val perkLabel = if (l == AppLang.RO) {
            when (hero) {
                HeroId.STRIDE -> "+25% STOMP"
                HeroId.LILY -> "AURA MONEDE"
                HeroId.KNIGHT -> "4 INIMI MAX"
                HeroId.NINJA -> "DASH FUM"
                HeroId.ASTRO -> "PLANARE LOW-G"
                HeroId.VOLT -> "DASH ELECTRIC"
                HeroId.GOLEM -> "IZBIRE GREA"
                HeroId.CUSTOM -> "CREATOR EROU"
            }
        } else {
            hero.perk
        }
        return if (pet != PetId.NONE) {
            if (l == AppLang.RO) "ABIL: $perkLabel · PET: ${pet.displayName}" else "PERK: $perkLabel · PET: ${pet.displayName}"
        } else {
            if (l == AppLang.RO) "ABIL: $perkLabel · REC: $best" else "PERK: $perkLabel · BEST: $best"
        }
    }
    fun trophyUnlocked(l: AppLang, title: String) = if (l == AppLang.RO) "TROFEU DEBLOCAT: $title!" else "TROPHY UNLOCKED: $title!"
    fun runStatsSummary(l: AppLang, coins: Int, stomps: Int, bossKo: Int) = if (l == AppLang.RO) {
        val coinLabel = if (coins == 1) "1 MONEDA" else "$coins MONEDE"
        "$coinLabel  ·  $stomps STOMP  ·  $bossKo BOSS KO"
    } else {
        val coinLabel = if (coins == 1) "1 COIN" else "$coins COINS"
        val stompLabel = if (stomps == 1) "1 STOMP" else "$stomps STOMPS"
        "$coinLabel  ·  $stompLabel  ·  $bossKo BOSS KO"
    }
    fun themeStatus(l: AppLang, mode: ThemeMode): String = when (mode) {
        ThemeMode.CLASSIC -> if (l == AppLang.RO) "Biomuri clasice activate." else "Classic biomes restored."
        ThemeMode.WINTER -> if (l == AppLang.RO) "Tema Winter Wonderland activata!" else "Winter Wonderland theme enabled!"
        ThemeMode.CHRISTMAS -> if (l == AppLang.RO) "Tema de Craciun (Satul lui Mos Craciun) activata!" else "Christmas Village theme enabled!"
        ThemeMode.NEON -> if (l == AppLang.RO) "Tema Neon Overdrive activata!" else "Neon Overdrive theme enabled!"
        ThemeMode.PLASTIC -> if (l == AppLang.RO) "Modul Plastic Brick activat!" else "Plastic Brick mode enabled!"
    }

    fun mode3dStatus(l: AppLang, enabled: Boolean): String = if (enabled) {
        if (l == AppLang.RO) "MOD 3D VOXEL (BETA) ACTIVAT!" else "3D VOXEL MODE (BETA) ON!"
    } else {
        if (l == AppLang.RO) "MOD 2D PIXEL CLASIC ACTIVAT." else "2D PIXEL MODE RESTORED."
    }

    fun camera3dStatus(l: AppLang, mode: Camera3DMode): String = if (l == AppLang.RO) {
        "CAMERA 3D: ${mode.label}"
    } else {
        "3D CAMERA: ${mode.label}"
    }

    // Localized weather & UI toast messages
    fun weatherAutoStatus(l: AppLang) = if (l == AppLang.RO) "Vremea urmeaza biomul automat." else "Weather follows biome automatically."
    fun manualWeatherStatus(l: AppLang, conditionLabel: String) = if (l == AppLang.RO) "Vreme manuala: $conditionLabel" else "Manual weather: $conditionLabel"
    fun locationDenied(l: AppLang) = if (l == AppLang.RO) "Locatie refuzata. Alege un oras mai jos!" else "Location denied. Pick a city below!"
    fun requestingGpsPermission(l: AppLang) = if (l == AppLang.RO) "Se solicita permisiunea de locatie..." else "Requesting location permission..."
    fun gettingGpsFix(l: AppLang) = if (l == AppLang.RO) "Se cauta locatia..." else "Getting location fix..."
    fun syncingLocation(l: AppLang, label: String) = if (l == AppLang.RO) "Se sincronizeaza $label..." else "Syncing $label..."
    fun liveWeatherStatus(l: AppLang, locationLabel: String, conditionLabel: String, tempC: Int, isDay: Boolean): String {
        val period = if (l == AppLang.RO) {
            if (isDay) "ZI" else "NOAPTE"
        } else {
            if (isDay) "DAY" else "NIGHT"
        }
        return "$locationLabel: $conditionLabel ${tempC}C ($period)"
    }
    fun myLocationLabel(l: AppLang) = if (l == AppLang.RO) "LOCATIA MEA" else "MY LOCATION"

    fun customHeroReady(l: AppLang) = if (l == AppLang.RO) "EROU CUSTOM PREGATIT!" else "CUSTOM HERO READY!"
    fun claimedReward(l: AppLang, reward: Int) = if (l == AppLang.RO) "REVENDICAT +${reward}C!" else "CLAIMED +${reward}C!"
    fun trophyReward(l: AppLang, reward: Int) = if (l == AppLang.RO) "PREMIU TROFEU +${reward}C!" else "TROPHY REWARD +${reward}C!"
    fun touchButtonsAutoOn(l: AppLang) = if (l == AppLang.RO) "BUTOANE ACTIVATE PT DUCK!" else "TOUCH BUTTONS AUTO-ON (FOR DUCK!)"
    fun languageChanged(l: AppLang) = if (l == AppLang.RO) "LIMBA: ROMANA" else "LANGUAGE: ENGLISH"
    fun controlsHandedness(l: AppLang, leftHanded: Boolean) = if (l == AppLang.RO) {
        if (leftHanded) "CONTROALE PE STANGA" else "CONTROALE PE DREAPTA"
    } else {
        if (leftHanded) "LEFT-HANDED CONTROLS" else "RIGHT-HANDED CONTROLS"
    }
    fun swipeAutoOn(l: AppLang) = if (l == AppLang.RO) "SWIPE ACTIVAT AUTOMAT!" else "SWIPE AUTO-ON (SWIPE DOWN TO DUCK)"
    fun touchButtonsState(l: AppLang, shown: Boolean) = if (l == AppLang.RO) {
        if (shown) "BUTOANE TACTILE PORNITE" else "BUTOANE ASCUNSE (TAP & SWIPE)"
    } else {
        if (shown) "TOUCH BUTTONS ON" else "TOUCH BUTTONS HIDDEN (TAP & SWIPE)"
    }
    fun saveCodeCopied(l: AppLang) = if (l == AppLang.RO) "COD SALVARE COPIAT!" else "SAVE CODE COPIED!"
    fun exportFailed(l: AppLang) = if (l == AppLang.RO) "EXPORT ESUAT" else "EXPORT FAILED"
    fun importFailed(l: AppLang) = if (l == AppLang.RO) "IMPORT ESUAT" else "IMPORT FAILED"
    fun cardRenderFailed(l: AppLang) = if (l == AppLang.RO) "EROARE GENERARE CARD" else "CARD RENDER FAILED"
    fun preparingPng(l: AppLang) = if (l == AppLang.RO) "SE PREGATESTE PNG..." else "PREPARING PNG..."
    fun openingShareSheet(l: AppLang) = if (l == AppLang.RO) "TRIMITE RUN CARD..." else "OPENING SHARE SHEET..."
    fun shareFailed(l: AppLang) = if (l == AppLang.RO) "DISTRIBUIRE ESUATA" else "SHARE FAILED"
    fun savingPng(l: AppLang) = if (l == AppLang.RO) "SE SALVEAZA PNG..." else "SAVING PNG..."
    fun savedToGallery(l: AppLang) = if (l == AppLang.RO) "SALVAT IN GALERIE (PICTURES/PIXELSTRIDE)!" else "SAVED TO GALLERY (PICTURES/PIXELSTRIDE)!"
    fun saveFailed(l: AppLang) = if (l == AppLang.RO) "SALVARE ESUATA" else "SAVE FAILED"

    // v5.0 ("Relic Rush") localized labels & toasts
    fun dashBtn(l: AppLang) = if (l == AppLang.RO) "» DASH" else "» DASH"
    fun dash(l: AppLang) = if (l == AppLang.RO) "DASH" else "DASH"
    fun chooseRelic(l: AppLang) = if (l == AppLang.RO) "ALEGE O RELICVA" else "CHOOSE A RELIC"
    fun pickRelicToContinue(l: AppLang) = if (l == AppLang.RO) "ALEGE O RELICVA PT A CONTINUA" else "PICK A RELIC TO CONTINUE"
    fun relicPicked(l: AppLang, relicName: String) = if (l == AppLang.RO) "RELICVA: $relicName" else "RELIC: $relicName"
    fun challengeCodeCopied(l: AppLang) = if (l == AppLang.RO) "COD PROVOCARE COPIAT!" else "CHALLENGE CODE COPIED!"
    fun invalidChallengeCode(l: AppLang) = if (l == AppLang.RO) "COD PROVOCARE INVALID" else "INVALID CHALLENGE CODE"
    fun challengeStarted(l: AppLang) = if (l == AppLang.RO) "PROVOCARE PORNITA!" else "CHALLENGE STARTED!"
    fun challengeBeaten(l: AppLang) = if (l == AppLang.RO) "PROVOCARE INVINSA!" else "CHALLENGE BEATEN!"
    fun heroUnlocked(l: AppLang) = if (l == AppLang.RO) "EROU DEBLOCAT!" else "HERO UNLOCKED!"
    fun heroUnlocked(l: AppLang, heroName: String) = if (l == AppLang.RO) "EROU DEBLOCAT: $heroName!" else "HERO UNLOCKED: $heroName!"
    fun lockedColor(l: AppLang) = if (l == AppLang.RO) "CULOARE BLOCATA" else "LOCKED COLOR"
    fun lockedColorHint(l: AppLang, hint: String) = if (l == AppLang.RO) "CULOARE BLOCATA · $hint" else "LOCKED COLOR · $hint"
    fun perk(l: AppLang) = if (l == AppLang.RO) "ABIL" else "PERK"
    fun emote(l: AppLang) = if (l == AppLang.RO) "EMOTE" else "EMOTE"
    fun shareCode(l: AppLang) = if (l == AppLang.RO) "COD PROVOCARE" else "SHARE CODE"
    fun challenge(l: AppLang) = if (l == AppLang.RO) "PROVOCARE" else "CHALLENGE"

    // v6.0 ("World Odyssey") localized labels & toasts
    fun odysseyMap(l: AppLang) = if (l == AppLang.RO) "HARTA ODYSSEY" else "ODYSSEY MAP"
    fun odysseyRemix(l: AppLang) = if (l == AppLang.RO) "REMIX ODYSSEY+" else "ODYSSEY+ REMIX"
    fun odysseyRemixState(l: AppLang, enabled: Boolean) = if (l == AppLang.RO) {
        if (enabled) "REMIX ODYSSEY+ PORNIT!" else "REMIX ODYSSEY+ OPRIT"
    } else {
        if (enabled) "ODYSSEY+ REMIX ON!" else "ODYSSEY+ REMIX OFF"
    }
    fun stageCleared(l: AppLang) = if (l == AppLang.RO) "NIVEL COMPLETAT!" else "STAGE CLEARED!"
    fun nextStage(l: AppLang) = if (l == AppLang.RO) "NIVELUL URMATOR" else "NEXT STAGE"
    fun omegaVanquished(l: AppLang) = if (l == AppLang.RO) "OMEGA INVINS!" else "OMEGA VANQUISHED!"
    fun ghostBeaten(l: AppLang) = if (l == AppLang.RO) "FANTOMA INVINSA!" else "GHOST BEATEN!"
    fun ghostCodeCopied(l: AppLang) = if (l == AppLang.RO) "COD FANTOMA COPIAT!" else "GHOST CODE COPIED!"
    fun ghostRaceStarted(l: AppLang) = if (l == AppLang.RO) "CURSA FANTOMA PORNITA!" else "GHOST RACE STARTED!"
    fun invalidCode(l: AppLang) = if (l == AppLang.RO) "COD INVALID" else "INVALID CODE"
    fun jukebox(l: AppLang) = if (l == AppLang.RO) "TONOMAT" else "JUKEBOX"
    fun jukeboxTrack(l: AppLang, trackLabel: String) = if (l == AppLang.RO) "TONOMAT: $trackLabel" else "JUKEBOX: $trackLabel"
    fun copyGhost(l: AppLang) = if (l == AppLang.RO) "COPIA FANTOMA" else "COPY GHOST"
    fun stageLocked(l: AppLang) = if (l == AppLang.RO) "NIVEL BLOCAT" else "STAGE LOCKED"
}
