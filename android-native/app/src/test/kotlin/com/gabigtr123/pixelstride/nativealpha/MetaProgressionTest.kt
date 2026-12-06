package com.gabigtr123.pixelstride.nativealpha

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.util.Base64

class MetaProgressionTest {

    private class InMemoryStore : KeyValueStore {
        val data = mutableMapOf<String, String>()
        var putCount = 0

        override fun getString(key: String, defaultValue: String?): String? =
            data[key] ?: defaultValue

        override fun putString(key: String, value: String) {
            data[key] = value
            putCount++
        }
    }

    private object JvmBase64Codec : Base64Codec {
        override fun encode(bytes: ByteArray): String =
            Base64.getEncoder().encodeToString(bytes)

        override fun decode(encoded: String): ByteArray =
            Base64.getMimeDecoder().decode(encoded)
    }

    private class NoOpFeedback : EngineFeedback {
        override fun onJump(isDouble: Boolean) = Unit
        override fun onCoin(combo: Int) = Unit
        override fun onStomp() = Unit
        override fun onPowerUp() = Unit
        override fun onZap() = Unit
        override fun onHit() = Unit
        override fun onBossKo() = Unit
        override fun onBiomeChanged(zoneIndex: Int) = Unit
        override fun onBossActiveChanged(active: Boolean) = Unit
        override fun onGameOver(snapshot: RunSnapshot) = Unit
    }

    private fun newManager(
        store: InMemoryStore = InMemoryStore(),
        dateProvider: () -> LocalDate = { LocalDate.of(2026, 6, 15) },
    ): MetaProgressionManager = MetaProgressionManager(
        store = store,
        base64 = JvmBase64Codec,
        todayProvider = dateProvider,
    )

    private fun snapshot(
        score: Int = 500,
        distance: Int = 100,
        coins: Int = 10,
        stomps: Int = 2,
        bossesDefeated: Int = 0,
        mode: GameMode = GameMode.ENDLESS,
        themeMode: ThemeMode = ThemeMode.CLASSIC,
        krampusDefeated: Boolean = false,
        hero: HeroId = HeroId.STRIDE,
        activeRelics: List<RelicId> = emptyList(),
        dashes: Int = 0,
        slamKos: Int = 0,
    ): RunSnapshot = RunSnapshot(
        score = score,
        bestScore = score,
        distance = distance,
        coins = coins,
        stomps = stomps,
        bossesDefeated = bossesDefeated,
        level = 1,
        zoneIndex = 0,
        zoneName = "SUNLIT HIGHLANDS",
        hero = hero,
        mode = mode,
        isNewBest = true,
        winterTheme = themeMode == ThemeMode.WINTER,
        themeMode = themeMode,
        krampusDefeated = krampusDefeated,
        activeRelics = activeRelics,
        dashes = dashes,
        slamKos = slamKos,
    )

    @Test
    fun shopWardrobePetsTrailsGadgetsAndThirdSlotWorkCleanly() {
        val meta = newManager()
        val engine = GameEngine(NoOpFeedback())

        // Insufficient coins rejected
        val (coinsAfterFailHat, failHatMsg) = meta.buyOrEquipHat(HatId.CROWN, 50)
        assertEquals(50, coinsAfterFailHat)
        assertTrue(failHatMsg.contains("NEED"))
        assertFalse(meta.ownedHats.contains(HatId.CROWN))

        // Buy & equip Hat, Cape, Trail, Pet (Fox is free 0C)
        val (c1, _) = meta.buyOrEquipHat(HatId.CROWN, 500)
        assertEquals(500 - HatId.CROWN.price, c1)
        assertEquals(HatId.CROWN, meta.equippedHat)
        assertTrue(meta.ownedHats.contains(HatId.CROWN))

        val (c2, _) = meta.buyOrEquipCape(CapeId.WINGS, c1)
        assertEquals(c1 - CapeId.WINGS.price, c2)
        assertEquals(CapeId.WINGS, meta.equippedCape)
        assertTrue("Owning 2+ wardrobe items unlocks wardrobe_fan", meta.unlockedTrophies.contains("wardrobe_fan"))

        // Re-equipping owned item costs 0
        val (c2ReEquip, _) = meta.buyOrEquipHat(HatId.NONE, c2)
        assertEquals(c2, c2ReEquip)
        assertEquals(HatId.NONE, meta.equippedHat)

        // Fox pet is free (0C)
        val (cFox, foxEquipped, _) = meta.buyOrEquipPet(PetId.FOX, 0)
        assertEquals(0, cFox)
        assertTrue(foxEquipped)
        assertTrue(meta.ownedPets.contains(PetId.FOX))
        assertTrue("Adopting any pet unlocks pet_lover", meta.unlockedTrophies.contains("pet_lover"))

        // Owl pet requires 380C; Cyber Cat 380C; Phoenix 480C
        val (cOwlFail, owlFailEq, _) = meta.buyOrEquipPet(PetId.OWL, 100)
        assertEquals(100, cOwlFail)
        assertFalse(owlFailEq)
        val (cOwlOk, owlOkEq, _) = meta.buyOrEquipPet(PetId.OWL, 400)
        assertEquals(20, cOwlOk)
        assertTrue(owlOkEq)
        assertEquals(380, meta.petPrice(PetId.CYBER_CAT))
        assertEquals(480, meta.petPrice(PetId.PHOENIX))
        val (cCat, catEq, _) = meta.buyOrEquipPet(PetId.CYBER_CAT, 380)
        assertEquals(0, cCat)
        assertTrue(catEq)
        val (cPhx, phxEq, _) = meta.buyOrEquipPet(PetId.PHOENIX, 500)
        assertEquals(20, cPhx)
        assertTrue(phxEq)

        // v5.0 Hero Shop unlocks: Volt (350C) & Golem (400C)
        assertTrue(meta.isHeroOwned(HeroId.STRIDE))
        assertFalse(meta.isHeroOwned(HeroId.VOLT))
        assertFalse(meta.isHeroOwned(HeroId.GOLEM))
        assertEquals(350, meta.heroPrice(HeroId.VOLT))
        assertEquals(400, meta.heroPrice(HeroId.GOLEM))
        engine.totalCoins = 300
        assertTrue(meta.buyOrEquipHero(HeroId.VOLT, engine).contains("NEED"))
        assertFalse(meta.isHeroOwned(HeroId.VOLT))
        engine.totalCoins = 800
        assertTrue(meta.buyOrEquipHero(HeroId.VOLT, engine).contains("UNLOCKED"))
        assertEquals(450, engine.totalCoins)
        assertEquals(HeroId.VOLT, engine.hero)
        assertTrue(meta.isHeroOwned(HeroId.VOLT))
        assertTrue(meta.buyOrEquipHero(HeroId.GOLEM, engine).contains("UNLOCKED"))
        assertEquals(50, engine.totalCoins)
        assertEquals(HeroId.GOLEM, engine.hero)

        // Trail buy & equip via engine
        engine.totalCoins = 200
        val trailMsg = meta.buyOrEquipTrail(TrailId.RAINBOW, engine)
        assertTrue(trailMsg.contains("UNLOCKED"))
        assertEquals(200 - TrailId.RAINBOW.price, engine.totalCoins)
        assertEquals(TrailId.RAINBOW, meta.equippedTrail)
        assertEquals(TrailId.RAINBOW, engine.trailId)

        // Gadgets: buy 3, verify 2-slot cap & FIFO swap, unequip, then unlock 3rd slot
        assertEquals(2, meta.maxGadgetSlots())
        var bank = 2000
        bank = meta.toggleOrBuyGadget(GadgetId.TRIPLE_JUMP, bank).first
        bank = meta.toggleOrBuyGadget(GadgetId.SECOND_WIND, bank).first
        assertEquals(listOf(GadgetId.TRIPLE_JUMP, GadgetId.SECOND_WIND), meta.equippedGadgets)
        assertTrue("Owning 2+ gadgets unlocks gadget_fan", meta.unlockedTrophies.contains("gadget_fan"))

        // Buying a 3rd gadget when 2 slots full owns it without auto-evicting
        bank = meta.toggleOrBuyGadget(GadgetId.COIN_MAGNET, bank).first
        assertTrue(meta.ownedGadgets.contains(GadgetId.COIN_MAGNET))
        assertEquals(listOf(GadgetId.TRIPLE_JUMP, GadgetId.SECOND_WIND), meta.equippedGadgets)

        // Equipping 3rd owned gadget swaps out oldest (index 0)
        val (bankSwap, swapMsg) = meta.toggleOrBuyGadget(GadgetId.COIN_MAGNET, bank)
        assertEquals(bank, bankSwap)
        assertTrue(swapMsg.contains("SWAPPED"))
        assertEquals(listOf(GadgetId.SECOND_WIND, GadgetId.COIN_MAGNET), meta.equippedGadgets)

        // Unequipping works
        meta.toggleOrBuyGadget(GadgetId.SECOND_WIND, bank)
        assertEquals(listOf(GadgetId.COIN_MAGNET), meta.equippedGadgets)

        // Unlock 3rd slot (400C) and equip all 3 gadgets
        val (bankFailSlot, _) = meta.unlockThirdSlot(399)
        assertEquals(399, bankFailSlot)
        assertFalse(meta.thirdSlotUnlocked)

        val (bankSlot, _) = meta.unlockThirdSlot(bank)
        assertEquals(bank - 400, bankSlot)
        assertTrue(meta.thirdSlotUnlocked)
        assertEquals(3, meta.maxGadgetSlots())

        meta.toggleOrBuyGadget(GadgetId.TRIPLE_JUMP, bankSlot)
        meta.toggleOrBuyGadget(GadgetId.SECOND_WIND, bankSlot)
        assertEquals(3, meta.equippedGadgets.size)
        assertTrue(meta.hasGadget(GadgetId.COIN_MAGNET))
        assertTrue(meta.hasGadget(GadgetId.TRIPLE_JUMP))
        assertTrue(meta.hasGadget(GadgetId.SECOND_WIND))
    }

    @Test
    fun boostersHardcoreExtraHeartSkipAndUpgradesWorkCleanly() {
        val meta = newManager()
        val engine = GameEngine(NoOpFeedback())

        // Buy 1 of each booster
        var bank = 500
        bank = meta.buyBooster(BoosterId.HEAD_START, bank).first
        bank = meta.buyBooster(BoosterId.EXTRA_HEART, bank).first
        bank = meta.buyBooster(BoosterId.DOUBLE_COINS, bank).first
        assertEquals(500 - BoosterId.HEAD_START.price - BoosterId.EXTRA_HEART.price - BoosterId.DOUBLE_COINS.price, bank)
        assertEquals(1, meta.boosters[BoosterId.HEAD_START])
        assertEquals(1, meta.boosters[BoosterId.EXTRA_HEART])
        assertEquals(1, meta.boosters[BoosterId.DOUBLE_COINS])

        // Hardcore run must NOT consume EXTRA_HEART
        val (headHc, heartHc, doubleHc) = meta.consumeRunBoosters(isHardcore = true)
        assertTrue(headHc)
        assertFalse("Hardcore must skip EXTRA_HEART booster", heartHc)
        assertTrue(doubleHc)
        assertEquals(0, meta.boosters[BoosterId.HEAD_START])
        assertEquals("EXTRA_HEART stock must remain untouched after Hardcore", 1, meta.boosters[BoosterId.EXTRA_HEART])
        assertEquals(0, meta.boosters[BoosterId.DOUBLE_COINS])

        // Normal run consumes remaining EXTRA_HEART
        engine.mode = GameMode.ENDLESS
        engine.startNewRun(meta)
        assertEquals("EXTRA_HEART should raise maxHp to 4 for Stride", 4, engine.maxHp)
        assertEquals(4, engine.hp)
        assertEquals(0, meta.boosters[BoosterId.EXTRA_HEART])

        // Upgrades: Lv 0 -> 1 -> 2 -> 3 with escalating prices, then maxed
        engine.totalCoins = 1000
        assertEquals(100, meta.upgradePrice(UpgradeId.MAGNET_DURATION))
        assertEquals("MAGNET+ LV 1!", meta.buyUpgrade(UpgradeId.MAGNET_DURATION, engine))
        assertEquals(900, engine.totalCoins)
        assertEquals(200, meta.upgradePrice(UpgradeId.MAGNET_DURATION))
        assertEquals("MAGNET+ LV 2!", meta.buyUpgrade(UpgradeId.MAGNET_DURATION, engine))
        assertEquals(700, engine.totalCoins)
        assertEquals(300, meta.upgradePrice(UpgradeId.MAGNET_DURATION))
        assertEquals("MAGNET+ LV 3!", meta.buyUpgrade(UpgradeId.MAGNET_DURATION, engine))
        assertEquals(400, engine.totalCoins)
        assertEquals("MAGNET+ MAXED!", meta.buyUpgrade(UpgradeId.MAGNET_DURATION, engine))
        assertEquals(400, engine.totalCoins)
        assertEquals(3, meta.upgradeLevel(UpgradeId.MAGNET_DURATION))

        // Verify upgrade bonuses propagate to GameEngine.startNewRun(meta)
        engine.startNewRun(meta)
        assertEquals(9f, engine.magnetBonusSec, 0.001f)
    }

    @Test
    fun dailyMissionsStreaksAndMidnightRolloverWorkCleanly() {
        val store = InMemoryStore()
        var currentDay = LocalDate.of(2026, 5, 1)
        val meta = newManager(store) { currentDay }

        assertEquals("2026-05-01", meta.lastPlayDate)
        assertEquals("2026-05-01", meta.dailyDate)
        assertEquals(1, meta.streakDays)
        assertEquals(3, meta.dailyMissions.size)
        val initialPuts = store.putCount

        // Calling ensureDailyState again on the same day should NOT rewrite store
        meta.ensureDailyState()
        assertEquals(initialPuts, store.putCount)

        // Complete a mission and verify claimDaily rewards once
        val mission0 = meta.dailyMissions[0]
        mission0.progress = mission0.target
        assertTrue(meta.hasUnclaimedDaily())
        val reward = meta.claimDaily(0)
        assertEquals(mission0.rewardCoins, reward)
        assertTrue(mission0.claimed)
        assertEquals("Double-claiming daily mission must return 0", 0, meta.claimDaily(0))

        // Advance day by day to test streak cap at 7 and midnight rollover save
        for (dayOffset in 1..8) {
            currentDay = LocalDate.of(2026, 5, 1).plusDays(dayOffset.toLong())
            val putsBefore = store.putCount
            meta.ensureDailyState()
            assertTrue("Midnight rollover must save updated dates", store.putCount > putsBefore)
            assertEquals(currentDay.toString(), meta.lastPlayDate)
            assertEquals(currentDay.toString(), meta.dailyDate)
            assertEquals(minOf(7, 1 + dayOffset), meta.streakDays)
            assertEquals(3, meta.dailyMissions.size)
            assertTrue("Rolled-over missions must reset progress to 0", meta.dailyMissions.all { it.progress == 0 && !it.claimed })
        }

        // Skipping a day resets streak back to 1 via GameEngine.startNewRun(meta)
        currentDay = currentDay.plusDays(2)
        val engine = GameEngine(NoOpFeedback())
        engine.startNewRun(meta)
        assertEquals(currentDay.toString(), meta.lastPlayDate)
        assertEquals("Missing a day must reset streakDays to 1", 1, meta.streakDays)
        assertEquals("Day 1 streak should start at 0 score", 0f, engine.score, 0.01f)
    }

    @Test
    fun allSixteenAchievementsUnlockAndClaimAndZeroScoreSkippedFromTop5() {
        assertEquals("Expected 24 achievements in ALL_ACHIEVEMENTS (16 legacy + 8 v6)", 24, ALL_ACHIEVEMENTS.size)
        val legacyAchievements = ALL_ACHIEVEMENTS.take(16)
        val meta = newManager()

        // 0-score run counts toward careerRuns/first_run, but MUST NOT enter Top-5 leaderboard
        meta.recordRunCompleted(snapshot(score = 0, distance = 5, coins = 0, stomps = 0))
        assertTrue("0-score run must not be inserted into Top-5", meta.topScores.isEmpty())
        assertTrue(meta.unlockedTrophies.contains("first_run"))

        // Unlock remaining gameplay trophies including v5 relic_hunter, air_dasher, slam_master
        meta.recordRunCompleted(
            snapshot(
                score = 10500,
                distance = 400,
                coins = 110,
                stomps = 16,
                bossesDefeated = 5,
                mode = GameMode.ENDLESS,
                activeRelics = listOf(RelicId.VAMPIRIC_BOOTS, RelicId.CHAIN_LIGHTNING, RelicId.BOUNCY_SOLE),
                dashes = 10,
                slamKos = 3,
            ),
        )
        meta.recordRunCompleted(snapshot(score = 2200, mode = GameMode.HARDCORE))
        meta.recordRunCompleted(snapshot(score = 1200, bossesDefeated = 2, mode = GameMode.BOSS_RUSH))
        meta.recordRunCompleted(snapshot(score = 1600, themeMode = ThemeMode.CHRISTMAS))

        // Unlock shop trophies (gadget_fan, wardrobe_fan, pet_lover)
        var bank = 2000
        bank = meta.toggleOrBuyGadget(GadgetId.TRIPLE_JUMP, bank).first
        bank = meta.toggleOrBuyGadget(GadgetId.COIN_MAGNET, bank).first
        bank = meta.buyOrEquipHat(HatId.CROWN, bank).first
        bank = meta.buyOrEquipCape(CapeId.HERO, bank).first
        meta.buyOrEquipPet(PetId.FOX, bank)

        // Verify all 16 legacy (pre-v6) achievements are unlocked & claimable once
        for (def in legacyAchievements) {
            assertTrue("Achievement ${def.id} should be unlocked", meta.unlockedTrophies.contains(def.id))
            val reward = meta.claimTrophy(def.id)
            assertEquals("Claiming ${def.id} should award ${def.rewardCoins}", def.rewardCoins, reward)
            assertEquals("Re-claiming ${def.id} must return 0", 0, meta.claimTrophy(def.id))
        }
        // v6 achievements are covered by the dedicated v6 test; claim any incidentally unlocked ones
        meta.unlockedTrophies.toList().forEach { meta.claimTrophy(it) }
        assertFalse(meta.hasUnclaimedTrophy())

        // Also verify holiday_hero unlocks via krampusDefeated even with score < 1500
        val krampusMeta = newManager()
        krampusMeta.recordRunCompleted(snapshot(score = 400, krampusDefeated = true))
        assertTrue(krampusMeta.unlockedTrophies.contains("holiday_hero"))

        // Verify Top-5 keeps strictly top 5 sorted descending
        meta.recordRunCompleted(snapshot(score = 300))
        meta.recordRunCompleted(snapshot(score = 5000))
        meta.recordRunCompleted(snapshot(score = 800))
        meta.recordRunCompleted(snapshot(score = 0)) // skipped!
        assertEquals(5, meta.topScores.size)
        assertEquals(listOf(10500, 5000, 2200, 1600, 1200), meta.topScores.map { it.score })
    }

    @Test
    fun jsonSaveLoadHandlesMalformedEntriesAndDeduplicatesGadgets() {
        val store = InMemoryStore()
        val day = LocalDate.of(2026, 7, 4)

        // Craft a partially malformed JSON payload: bad entries in dailyMissions/topScores + duplicate & unowned gadgets
        val corrupted = JSONObject().apply {
            put("ownedHats", JSONArray(listOf("NONE", "CROWN", "UNKNOWN_HAT")))
            put("ownedGadgets", JSONArray(listOf("TRIPLE_JUMP", "COIN_MAGNET")))
            put("equippedGadgets", JSONArray(listOf("TRIPLE_JUMP", "TRIPLE_JUMP", "SECOND_WIND", "COIN_MAGNET")))
            put("thirdSlotUnlocked", false)
            put("equippedHat", "CROWN")
            put("streakDays", 4)
            put("lastPlayDate", day.toString())
            put("dailyDate", day.toString())
            put(
                "dailyMissions",
                JSONArray().apply {
                    put("not-an-object")
                    put(JSONObject().put("id", "broken_missing_title"))
                    put(
                        JSONObject().apply {
                            put("id", "coins")
                            put("title", "COLLECT 25 COINS")
                            put("target", 25)
                            put("progress", 12)
                            put("reward", 50)
                            put("claimed", false)
                        },
                    )
                },
            )
            put("unlockedTrophies", JSONArray(listOf("first_run", "score_2500")))
            put("claimedTrophies", JSONArray(listOf("first_run", "not_unlocked_trophy")))
            put("careerRuns", 9)
            put("careerCoins", 321)
            put(
                "topScores",
                JSONArray().apply {
                    put(12345) // malformed non-object
                    put(JSONObject().put("score", 0).put("hero", "STRIDE").put("mode", "ENDLESS").put("date", "07-04"))
                    put(JSONObject().put("score", 4200).put("hero", "NINJA").put("mode", "ENDLESS").put("date", "07-04"))
                },
            )
        }
        store.data[MetaProgressionManager.META_JSON_KEY] = corrupted.toString()

        val loaded = newManager(store) { day }
        // Duplicate TRIPLE_JUMP deduplicated, unowned SECOND_WIND dropped, valid COIN_MAGNET kept
        assertEquals(listOf(GadgetId.TRIPLE_JUMP, GadgetId.COIN_MAGNET), loaded.equippedGadgets)
        assertEquals(HatId.CROWN, loaded.equippedHat)
        // Malformed dailyMissions/topScores entries skipped WITHOUT wiping trophies or career stats!
        assertEquals(1, loaded.dailyMissions.size)
        assertEquals(12, loaded.dailyMissions[0].progress)
        assertEquals(setOf("first_run", "score_2500"), loaded.unlockedTrophies)
        assertEquals(setOf("first_run"), loaded.claimedTrophies)
        assertEquals(9, loaded.careerRuns)
        assertEquals(321, loaded.careerCoins)
        assertEquals(1, loaded.topScores.size)
        assertEquals(4200, loaded.topScores[0].score)

        // Completely broken JSON falls back cleanly to defaults without crashing
        val brokenStore = InMemoryStore().apply {
            data[MetaProgressionManager.META_JSON_KEY] = "{not valid json"
        }
        val fallback = newManager(brokenStore) { day }
        assertEquals(0, fallback.careerRuns)
        assertEquals(3, fallback.dailyMissions.size)
    }

    @Test
    fun exportImportSaveCodeRoundTripsReconcilesModeBestsAndRollsBackAtomically() {
        val srcStore = InMemoryStore()
        val day = LocalDate.of(2026, 8, 10)
        val srcMeta = newManager(srcStore) { day }
        val srcEngine = GameEngine(NoOpFeedback())

        srcEngine.totalCoins = 1200
        srcEngine.bestDistance = 420
        srcEngine.recordModeBestScore(GameMode.ENDLESS, 3500)
        srcEngine.recordModeBestScore(GameMode.HARDCORE, 2400)
        srcEngine.hero = HeroId.NINJA
        srcEngine.mode = GameMode.HARDCORE
        srcMeta.buyOrEquipHat(HatId.VISOR, 1200)
        srcMeta.buyOrEquipPet(PetId.FOX, 1000)
        srcEngine.pet = PetId.FOX
        srcMeta.recordRunCompleted(snapshot(score = 3500, distance = 420, coins = 50, stomps = 6))

        val code = srcMeta.exportSaveCode(srcEngine)
        assertTrue(code.startsWith("PS4:"))

        // Import into fresh instance that had HIGHER stale scores in another mode -> modeBestScores must reset cleanly!
        val dstStore = InMemoryStore()
        val dstMeta = newManager(dstStore) { day }
        val dstEngine = GameEngine(NoOpFeedback())
        dstEngine.recordModeBestScore(GameMode.BOSS_RUSH, 99999)
        dstEngine.bestScore = 99999

        val okMsg = dstMeta.importSaveCode(code, dstEngine)
        assertTrue(okMsg.startsWith("SAVE RESTORED!"))
        assertEquals(3500, dstEngine.bestScore)
        assertEquals(3500, dstEngine.bestScoreForMode(GameMode.ENDLESS))
        assertEquals(2400, dstEngine.bestScoreForMode(GameMode.HARDCORE))
        assertEquals("Stale BOSS_RUSH best must be reset on import", 0, dstEngine.bestScoreForMode(GameMode.BOSS_RUSH))
        assertEquals(420, dstEngine.bestDistance)
        assertEquals(1200, dstEngine.totalCoins)
        assertEquals(HeroId.NINJA, dstEngine.hero)
        assertEquals(PetId.FOX, dstEngine.pet)
        assertEquals(GameMode.HARDCORE, dstEngine.mode)
        assertEquals(HatId.VISOR, dstEngine.hat)
        assertEquals(1, dstMeta.careerRuns)

        // Capture full snapshot before malformed import attempts to verify 100% atomic rollback
        val savedJsonBefore = dstStore.data[MetaProgressionManager.META_JSON_KEY]
        val putCountBefore = dstStore.putCount
        val coinsBefore = dstEngine.totalCoins
        val bestBefore = dstEngine.bestScore
        val trophiesBefore = dstMeta.unlockedTrophies.toSet()

        fun encodeRaw(payload: String): String =
            "PS4:" + JvmBase64Codec.encode(payload.toByteArray(Charsets.UTF_8))

        val badPayloads = listOf(
            "NOT_PS4:abc",
            "PS4:!!!not-valid-base64!!!",
            encodeRaw("{not-valid-outer-json"),
            encodeRaw("""{"v":425,"coins":99999,"best":88888,"meta":"{broken-inner-meta"}"""),
            encodeRaw("""{"v":425,"coins":99999,"best":88888,"meta":12345}"""),
        )
        for (bad in badPayloads) {
            val res = dstMeta.importSaveCode(bad, dstEngine)
            assertEquals("Expected INVALID SAVE CODE! for payload $bad", "INVALID SAVE CODE!", res)
            assertEquals("Store must not be modified on failed import", savedJsonBefore, dstStore.data[MetaProgressionManager.META_JSON_KEY])
            assertEquals("Store putCount must not change on failed import", putCountBefore, dstStore.putCount)
            assertEquals("Engine coins must remain unchanged on failed import", coinsBefore, dstEngine.totalCoins)
            assertEquals("Engine bestScore must remain unchanged on failed import", bestBefore, dstEngine.bestScore)
            assertEquals("Trophies must remain unchanged on failed import", trophiesBefore, dstMeta.unlockedTrophies)
            assertEquals(HatId.VISOR, dstMeta.equippedHat)
        }

        // Legacy save code without modeBest resets other modes and assigns ENDLESS = best
        val legacyCode = encodeRaw("""{"v":400,"best":1800,"coins":77}""")
        val legacyMsg = dstMeta.importSaveCode(legacyCode, dstEngine)
        assertEquals("SAVE RESTORED! (77C)", legacyMsg)
        assertEquals(1800, dstEngine.bestScore)
        assertEquals(1800, dstEngine.bestScoreForMode(GameMode.ENDLESS))
        assertEquals(0, dstEngine.bestScoreForMode(GameMode.HARDCORE))
        assertNotEquals(coinsBefore, dstEngine.totalCoins)
    }

    @Test
    fun buildRunLoadoutCapturesPerksBoostersStreakAndHardcoreSemantics() {
        val store = InMemoryStore()
        var currentDay = LocalDate.of(2026, 9, 1)
        val meta = newManager(store) { currentDay }
        val engine = GameEngine(NoOpFeedback())

        // Advance streak to Day 5 (unlocks +150 score, start shield, and 8s+ start magnet)
        for (offset in 1..4) {
            currentDay = LocalDate.of(2026, 9, 1).plusDays(offset.toLong())
            meta.ensureDailyState()
        }
        assertEquals(5, meta.streakDays)

        // Equip 3 gadgets, cosmetics, upgrades, and boosters
        var bank = 4000
        bank = meta.unlockThirdSlot(bank).first
        bank = meta.toggleOrBuyGadget(GadgetId.TRIPLE_JUMP, bank).first
        bank = meta.toggleOrBuyGadget(GadgetId.SECOND_WIND, bank).first
        bank = meta.toggleOrBuyGadget(GadgetId.SCORE_BOOST, bank).first
        bank = meta.buyOrEquipHat(HatId.HALO, bank).first
        bank = meta.buyOrEquipCape(CapeId.JETPACK, bank).first
        engine.totalCoins = bank
        meta.buyOrEquipTrail(TrailId.HOLIDAY, engine)
        meta.buyUpgrade(UpgradeId.MAGNET_DURATION, engine)
        meta.buyUpgrade(UpgradeId.COIN_VALUE, engine)
        meta.buyUpgrade(UpgradeId.SHIELD_INVULN, engine)
        meta.customHero = CustomHeroConfig(hairIndex = 1, tunicIndex = 2, scarfIndex = 3, bootsIndex = 4, isFemale = true, skinIndex = 1)
        bank = engine.totalCoins
        bank = meta.buyBooster(BoosterId.HEAD_START, bank).first
        bank = meta.buyBooster(BoosterId.EXTRA_HEART, bank).first
        meta.buyBooster(BoosterId.DOUBLE_COINS, bank)

        // Hardcore loadout skips EXTRA_HEART consumption while consuming HEAD_START & DOUBLE_COINS
        val hcLoadout = meta.buildRunLoadout(GameMode.HARDCORE)
        assertEquals(3, hcLoadout.maxJumps)
        assertEquals(0, hcLoadout.extraHearts)
        assertEquals("EXTRA_HEART stock must stay untouched in Hardcore", 1, meta.boosters[BoosterId.EXTRA_HEART])
        assertEquals(0, meta.boosters[BoosterId.HEAD_START])
        assertEquals(0, meta.boosters[BoosterId.DOUBLE_COINS])
        assertTrue(hcLoadout.startShield)
        assertTrue(hcLoadout.secondWindReady)
        assertFalse(hcLoadout.gadgetMagnetActive)
        assertTrue(hcLoadout.gadgetScoreBoostActive)
        assertTrue(hcLoadout.doubleCoins)
        assertEquals(GameEngine.TURBO_DASH_DURATION, hcLoadout.startTurboSec, 0.001f)
        assertEquals(11f, hcLoadout.startMagnetSec, 0.001f)
        assertEquals(150f, hcLoadout.startingScore, 0.001f)
        assertEquals(3f, hcLoadout.magnetBonusSec, 0.001f)
        assertEquals(1.20f, hcLoadout.coinValueMult, 0.001f)
        assertEquals(0.4f, hcLoadout.invulnBonusSec, 0.001f)
        assertEquals(HatId.HALO, hcLoadout.hat)
        assertEquals(CapeId.JETPACK, hcLoadout.cape)
        assertEquals(TrailId.HOLIDAY, hcLoadout.trailId)
        assertEquals(meta.customHero, hcLoadout.customHero)

        // Normal Endless loadout consumes the remaining EXTRA_HEART booster
        val endlessLoadout = meta.buildRunLoadout(GameMode.ENDLESS)
        assertEquals(1, endlessLoadout.extraHearts)
        assertEquals(0, meta.boosters[BoosterId.EXTRA_HEART])
        assertEquals(0f, endlessLoadout.startTurboSec, 0.001f)
        assertFalse(endlessLoadout.doubleCoins)

        // Null-meta extension call resets perks to defaults without clobbering engine cosmetics
        engine.hat = HatId.HALO
        engine.startNewRun(null)
        assertEquals(HatId.HALO, engine.hat)
        assertEquals(2, engine.maxJumps)
        assertEquals(0f, engine.score, 0.001f)
    }

    @Test
    fun v5PersistenceHeroCreatorPalettesAndV4BackwardCompatibilityWork() {
        val store = InMemoryStore()
        val day = LocalDate.of(2026, 12, 5)
        val meta = newManager(store) { day }
        val engine = GameEngine(NoOpFeedback())

        // Career-unlocked Creator v2 palettes start locked for indices 6 & 7
        assertTrue(meta.isHairColorUnlocked(5))
        assertFalse(meta.isHairColorUnlocked(6))
        assertFalse(meta.isHairColorUnlocked(7))
        assertFalse(meta.isTunicColorUnlocked(6))
        assertFalse(meta.isTunicColorUnlocked(7))

        // Unlock Volt, customize perkHeroId + emote, and accumulate career stats
        engine.totalCoins = 500
        meta.buyOrEquipHero(HeroId.VOLT, engine)
        meta.customHero = CustomHeroConfig(
            hairIndex = 7,
            tunicIndex = 6,
            scarfIndex = 2,
            bootsIndex = 1,
            isFemale = true,
            skinIndex = 2,
            perkHeroId = HeroId.VOLT,
            emote = EmoteId.CROWN_FLASH,
        )
        repeat(5) {
            meta.recordRunCompleted(snapshot(coins = 25, stomps = 4, bossesDefeated = 1, dashes = 3, slamKos = 1))
        }
        assertTrue(meta.isHairColorUnlocked(6))
        assertTrue(meta.isHairColorUnlocked(7))
        assertTrue(meta.isTunicColorUnlocked(6))
        assertTrue(meta.isTunicColorUnlocked(7))

        // Verify schemaVersion = 5 and round-trip through JSON & PS4 save code
        val json = meta.toJson()
        assertEquals(MetaProgressionManager.SCHEMA_VERSION, json.getInt("schemaVersion"))
        val reloaded = newManager(store) { day }
        assertTrue(reloaded.isHeroOwned(HeroId.VOLT))
        assertFalse(reloaded.isHeroOwned(HeroId.GOLEM))
        assertEquals(HeroId.VOLT, reloaded.customHero.perkHeroId)
        assertEquals(EmoteId.CROWN_FLASH, reloaded.customHero.emote)
        assertEquals(15, reloaded.careerDashes)
        assertEquals(5, reloaded.careerSlamKos)

        // Legacy v4 JSON without schemaVersion/ownedHeroes/cPerkHero/cEmote loads cleanly with defaults
        val v4Store = InMemoryStore()
        v4Store.data[MetaProgressionManager.META_JSON_KEY] = JSONObject().apply {
            put("cHair", 2)
            put("cTunic", 1)
            put("careerRuns", 3)
            put("lastPlayDate", day.toString())
            put("dailyDate", day.toString())
        }.toString()
        val v4Loaded = newManager(v4Store) { day }
        assertTrue(v4Loaded.isHeroOwned(HeroId.STRIDE))
        assertTrue(v4Loaded.isHeroOwned(HeroId.ASTRO))
        assertFalse(v4Loaded.isHeroOwned(HeroId.VOLT))
        assertEquals(HeroId.STRIDE, v4Loaded.customHero.perkHeroId)
        assertEquals(EmoteId.SALUTE, v4Loaded.customHero.emote)
        assertEquals(0, v4Loaded.careerDashes)
        assertEquals(0, v4Loaded.careerSlamKos)
        assertEquals(0, v4Loaded.totalOdysseyStars())
        assertFalse(v4Loaded.odysseyPlusUnlocked)
        assertEquals(MusicTrack.AUTO, v4Loaded.selectedMusicTrack)
        assertTrue(v4Loaded.pbGhosts.isEmpty())
    }

    @Test
    fun v6OdysseyStarsGhostsJukeboxAndTwentyFourAchievementsPersistAndMigrateCleanly() {
        assertEquals(24, ALL_ACHIEVEMENTS.size)
        assertEquals(6, MetaProgressionManager.SCHEMA_VERSION)

        val store = InMemoryStore()
        val day = LocalDate.of(2026, 12, 6)
        val meta = newManager(store) { day }

        // Stage 1 starts unlocked; Stages 2..8 start locked
        assertTrue(meta.isOdysseyStageUnlocked(1))
        assertFalse(meta.isOdysseyStageUnlocked(2))
        assertFalse(meta.isOdysseyStageUnlocked(8))
        assertFalse(meta.isOdysseyStageUnlocked(0))
        assertFalse(meta.isOdysseyStageUnlocked(9))

        // Clearing stages unlocks next stages and tracks max stars
        meta.recordOdysseyResult(1, 2)
        assertTrue(meta.isOdysseyStageUnlocked(2))
        assertFalse(meta.isOdysseyStageUnlocked(3))
        meta.recordOdysseyResult(1, 1) // Must NOT downgrade stars
        assertEquals(2, meta.odysseyStars[0])
        for (s in 1..6) meta.recordOdysseyResult(s, 3)
        assertEquals(18, meta.totalOdysseyStars())
        assertTrue("18+ stars must unlock odyssey_master", meta.unlockedTrophies.contains("odyssey_master"))
        assertFalse(meta.odysseyPlusUnlocked)

        meta.recordOdysseyResult(7, 2)
        meta.recordOdysseyResult(8, 2, omegaCleared = true)
        assertTrue(meta.odysseyPlusUnlocked)
        assertTrue(meta.unlockedTrophies.contains("omega_vanquisher"))
        assertEquals(22, meta.totalOdysseyStars())

        // Jukebox track selection persists
        meta.setMusicTrack(MusicTrack.ASTRAL)
        assertEquals(MusicTrack.ASTRAL, meta.selectedMusicTrack)

        // Ghost PB storage saves better ghosts, rejects worse ghosts, and prunes Daily ghosts to 3 most recent
        val g1 = GhostData(60101, GameMode.ODYSSEY, 1, HeroId.STRIDE, 120, listOf(GhostKeyframe(20, 0, false, false)))
        val g1Worse = g1.copy(finalDistance = 90)
        val g1Better = g1.copy(finalDistance = 240)
        assertTrue(meta.saveGhostIfBetter("odyssey_1", g1))
        assertFalse(meta.saveGhostIfBetter("odyssey_1", g1Worse))
        assertTrue(meta.saveGhostIfBetter("odyssey_1", g1Better))
        assertEquals(g1Better, meta.getGhost("odyssey_1"))
        assertFalse("Invalid ghost key must be rejected", meta.saveGhostIfBetter("bad_key", g1))

        val dailyDates = listOf("2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05")
        for ((idx, d) in dailyDates.withIndex()) {
            assertTrue(meta.saveGhostIfBetter("daily_$d", g1.copy(mode = GameMode.DAILY, finalDistance = 100 + idx * 10)))
        }
        val dailyStored = meta.pbGhosts.keys.filter { it.startsWith("daily_") }.sorted()
        assertEquals(listOf("daily_2026-12-03", "daily_2026-12-04", "daily_2026-12-05"), dailyStored)

        // All remaining v6 achievements unlock via recordRunCompleted
        meta.recordRunCompleted(
            RunSnapshot(
                score = 8000,
                bestScore = 8000,
                distance = 600,
                coins = 80,
                stomps = 5,
                bossesDefeated = 3,
                level = 8,
                zoneIndex = 9,
                zoneName = "ASTRAL CITADEL",
                hero = HeroId.GOLEM,
                mode = GameMode.ODYSSEY,
                isNewBest = true,
                odysseyStage = 8,
                odysseyStarsEarned = 3,
                odysseyCleared = true,
                omegaDefeated = true,
                ghostBeaten = true,
                grindMeters = 180,
                windGustsSurvived = 6,
                krakensDefeated = 1,
                automatonsDefeated = 1,
                omegasDefeated = 1,
                starCoins = 3,
                atlantisReached = true,
            ),
        )
        for (id in listOf(
            "atlantis_diver",
            "rail_grinder",
            "wind_walker",
            "kraken_slayer",
            "chrono_breaker",
            "omega_vanquisher",
            "odyssey_master",
            "ghost_racer",
        )) {
            assertTrue("Expected v6 trophy $id to be unlocked", meta.unlockedTrophies.contains(id))
        }

        // Reload from store + PS4 save code round-trip preserves all v6 fields
        val reloaded = newManager(store) { day }
        assertEquals(23, reloaded.totalOdysseyStars())
        assertTrue(reloaded.odysseyPlusUnlocked)
        assertEquals(MusicTrack.ASTRAL, reloaded.selectedMusicTrack)
        assertEquals(g1Better, reloaded.getGhost("odyssey_1"))
        assertEquals(180, reloaded.careerGrindMeters)
        assertEquals(6, reloaded.careerWindGusts)
        assertEquals(1, reloaded.careerKrakens)
        assertEquals(1, reloaded.careerAutomatons)
        assertEquals(1, reloaded.careerOmegas)
        assertEquals(1, reloaded.careerGhostWins)

        val srcEngine = GameEngine(NoOpFeedback()).apply { totalCoins = 999; bestScore = 8000 }
        val code = reloaded.exportSaveCode(srcEngine)
        val dstStore = InMemoryStore()
        val dstMeta = newManager(dstStore) { day }
        val dstEngine = GameEngine(NoOpFeedback())
        assertEquals("SAVE RESTORED! (999C)", dstMeta.importSaveCode(code, dstEngine))
        assertEquals(23, dstMeta.totalOdysseyStars())
        assertEquals(MusicTrack.ASTRAL, dstMeta.selectedMusicTrack)
        assertEquals(g1Better, dstMeta.getGhost("odyssey_1"))

        // Legacy v5 JSON (schemaVersion = 5, no v6 keys) migrates cleanly to defaults
        val v5Store = InMemoryStore()
        v5Store.data[MetaProgressionManager.META_JSON_KEY] = JSONObject().apply {
            put("schemaVersion", 5)
            put("careerRuns", 7)
            put("careerDashes", 12)
            put("lastPlayDate", day.toString())
            put("dailyDate", day.toString())
        }.toString()
        val v5Loaded = newManager(v5Store) { day }
        assertEquals(7, v5Loaded.careerRuns)
        assertEquals(12, v5Loaded.careerDashes)
        assertEquals(0, v5Loaded.totalOdysseyStars())
        assertFalse(v5Loaded.odysseyPlusUnlocked)
        assertEquals(MusicTrack.AUTO, v5Loaded.selectedMusicTrack)
        assertEquals(0, v5Loaded.careerGrindMeters)
        assertEquals(6, v5Loaded.toJson().getInt("schemaVersion"))
    }
}
