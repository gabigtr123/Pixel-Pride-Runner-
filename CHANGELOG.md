# Changelog

All notable milestones and updates for **Pixel Stride** are documented here.

## [v4.6.0] — Current Stable Release (Android 15 Optimization, Audit Fixes & Modular Architecture)
- **Android 15+ Native Optimization & Leaner APK:** Raised `minSdk` to Android 15 (API 35), migrated `MainActivity` from `AppCompatActivity` to `ComponentActivity` (dropping `appcompat` for a significantly smaller APK and fewer cold-start initializers), enabled `localeFilters` (`en`, `ro`), reproducible APK excludes, v3 signing, scoped backup rules, and coarse-only location permission.
- **Gameplay, Progression & Trophy Room Fixes (Android):** Fixed jump-from-duck cancellation at ≥37.8 FPS (60/90/120Hz), pre-clamp enemy/boss stomp detection, jump-cancel/Ninja Smoke Dash invulnerability exploit, enraged boss high-shot hitbox, atomic `importSaveCode()`/`load()` recovery, midnight daily mission rollover, viewport rotation entity shifting, and 3-page Trophy Room pagination so the 13th achievement (`HOLIDAY HERO`) is viewable and claimable.
- **GPU Performance, Battery & Platform Polish (Android):** Eliminated per-frame `BitmapShader` churn (`ALPHA_8` dither mask + 16-slot quantized brick cache) and `saveLayerAlpha` offscreen FBOs, parked Choreographer at 0Hz on static screens, fixed canonical `minOf` viewport scaling (4:3 tablets, foldables, 21:9) and `DisplayMetrics.density` HUD/toast scaling, hardened `ChiptuneSynth` with Audio Focus and `ACTION_AUDIO_BECOMING_NOISY`, added dynamic Predictive Back, `ExploreByTouchHelper` accessibility, off-main-thread `WeatherService`, and `ClipData`/dynamic version in `RunCardExporter`.
- **Modular Kotlin Architecture & Expanded Tests:** Split `GameRenderer` (3,358 → 123 lines) into `PixelUiToolkit`, `ParallaxRenderer`, `WorldRenderer`, and `OverlayHudRenderer`, extracted `SpriteMatrices` from `PixelSprites`, decoupled `GameEngine` from `MetaProgressionManager` via `RunLoadout`, and expanded Android unit tests (45 `GameEngineTest` + new `MetaProgressionTest` suite) with `lintDebug` and R8 `assembleRelease` in CI.

## [v4.5.0] — Christmas Update
- **Christmas Seasonal Level — Santa's Village (Android + Web):** Added a new **`XMAS`** theme in the **Weather & Theme** modal featuring animated **Aurora Borealis**, **Santa's Sleigh & 2 Reindeer** (with blinking Rudolph nose) flying across the starry sky, snow-capped North Pole peaks & candy-striped beacon, twinkling decorated Christmas trees, Santa-hat snowmen, **Santa's Workshop** cabins with rising chimney smoke, and candy-cane floating platforms with holiday bulbs.
- **Holiday Gift Boxes & Festive Hazard Reskins (Android + Web):** Collect **Holiday Gift Boxes** (`+3` coins, `+75` base score, festive confetti, magnet-attracted) across platforms and coin arcs, while facing festive reskins with identical hitboxes (candy-cane spikes, gingerbread/elf hoppers, winged holiday ornaments, snowy red-brick chimney hearths).
- **New Mini-Boss — Frost Krampus (`5 HP`):** Prioritized in Christmas Theme with icy-crimson sprite, golden horns, candy-cane staff, frost-ornament Enraged projectiles, and **2 celebratory Gift Boxes** dropped on KO.
- **8-Bit Christmas Chiptune & Holiday Rewards:** Added a procedural 32-step C-major *Jingle Bells*-inspired chiptune loop, new Pet Companion **`RUDOLPH` (`420C`)** (drops a Holiday Gift Box every `15s` in any theme), **`HOLIDAY` (`FESTIVE LIGHTS`, `140C`)** runner trail, and **`HOLIDAY HERO` (`+150C`)** trophy.

## [v4.4.0] — Physics Pt. 2, Close Call, Spring Pads & Per-Mode Best Scores
- **Physics Pt. 2 — Stomp High-Bounce, Air-Stomp Chains, Dynamic Landing & Speed Easing (Android + Web):** Hold Jump while stomping enemies or mini-bosses for a Mario-style high bounce, chain consecutive mid-air stomps for escalating `CHAIN xN!` bonus points, feel velocity-scaled landing squash/dust/slam micro-shake, and enjoy smooth speed easing entering and exiting Turbo Dash and Slow-Mo.
- **Close Call / Near-Miss System & Best Distance Flag (Android + Web):** Earn **`CLOSE CALL! +50`** + combo boosts when clearing active hazards by a hair or ducking cleanly under Swoopers, and race past an animated pixel-art **`BEST` flagpole** planted at your personal distance record (turns emerald with confetti when beaten!).
- **Spring Pads & Crumbling Platforms (Android + Web):** Added crimson/gold **Spring Pads** that launch you sky-high into 5-coin bonus arcs and cracked **Crumbling Platforms** that tremble for `0.42s` before breaking apart.
- **Per-Mode Personal Best Scores (Android + Web):** Track and display separate best scores for **Endless**, **Daily Seed**, **Hardcore**, and **Boss Rush** right on the Title screen (with automatic migration from legacy best score and Save Code support).

## [v4.3.0] — Unified 3-Phase Jump Physics & F-Droid Repo
- **Unified 3-Phase Jump Physics (Android + Web):** Implemented a Celeste/Mario-inspired 3-phase jump arc (crisp ascent, apex hang-time, faster gravity on descent) with responsive short-hop release damping, jump buffering, and coyote time across both platforms.
- **F-Droid & IzzyOnDroid Readiness:** Disabled Google's encrypted `DependencyInfoBlock` in release APKs/AABs, added `android-native/gradle/wrapper/gradle-wrapper.properties`, added automated CI verification for clean APK signing blocks, and added bilingual (`en-US` / `ro`) Fastlane store metadata with screenshots and feature graphic.
- **Release Pipeline Improvements:** Added CI preview APK artifacts, automated version bumping (`npm run bump`), pre-release channel support, and automated release note generation.

## [v4.2.7] — UI/UX Polish & 120Hz Stability
- **Android Double-Jump Visual Polish:** Replaced Shadow Ninja's double-jump blink with a smooth purple Smoke Dash aura + trailing speed streaks, added an upper ceiling clamp so platform multi-jumps never clip off-screen, and refined damage feedback into a soft translucent flash.
- **Exhaustive UI/UX Overhaul (Android + Web):**
  - **Android:** Tap-outside-modal dismissal across all menus, live weather persistence across restarts, top-center segmented Boss HP bar, translucent Landscape touch pads, 2-column Landscape Run Card preview with `X` button, 6 preset weather cities (added Paris), clipped Hero Creator preview with full swatch counters, Pet perks displayed on Shop cards, and anti-lockout guard for Swipe + Touch Buttons toggles.
  - **Web / PWA:** Aspect-adaptive viewport framing with zero cropping across Desktop, Mobile Portrait, and Mobile Landscape, pinned modal headers & Hero Creator preview while scrolling, desktop auto-hide for touch buttons (+ Pause toggle), multi-touch pointer tracking, and full keyboard accessibility.
- **120Hz Rendering & Stability:** Cached ground/sky shaders and sprite caches on both Android and Web, idle-frame throttling on static overlays, pre-baked chiptune SFX, and 59 automated unit tests (32 Web + 27 Kotlin).

## [v4.1 – v4.2] — Content Expansion & Localization
- Added **Shadow Ninja** (Smoke Dash) and **Astro Bot** (Low-G Glide) to the Android playable roster.
- Added **Level 5: Cyber Neon Skyway**, Phase 2 enraged mini-boss attacks, Runner Trails, Permanent Upgrades (LV 0–3), Left-Handed controls, toggleable touch buttons, clipboard Save Code Export/Import, and **English / Romanian (`EN` / `RO`)** localization.

## [v4.0] — Native Kotlin Android Rewrite
- Rebuilt the Android edition from scratch in pure **Kotlin** (~811 KB signed APK + Google Play AAB) with hardware-accelerated rendering, real-time procedural chiptune audio, Predictive Back, edge-to-edge display-cutout support, and native Bluetooth Gamepad / Keyboard support.

## [v3.0] — Mini-Bosses, Game Modes, Pets & Run Cards
- Introduced 4 retro Mini-Boss encounters (**Iron Beetle**, **Sand Golem**, **Neon Drone**, **Crystal Wyrm**), 4 Game Modes (**Endless**, **Daily Seed**, **Hardcore**, **Boss Rush**), 3 Pet Companions (**Pixel Fox**, **Frost Owl**, **Mini Dragon**), **Trophy Room** (12 achievements), and shareable `640×900` PNG **Run Cards**.

## [v2.0] — Hero Creator, Pixel Shop 2.0 & Live Weather
- Added the 8-bit **Hero Creator**, **Pixel Shop 2.0** (Wardrobe hats/capes/wings, Gadgets, Boosters, Top 5 leaderboard), **Winter Wonderland** theme, Day/Night cycle, and **Open-Meteo Live Weather Sync**.

## [v1.0] — Initial Launch
- Core 8-bit endless runner engine, double jump, duck/fast-fall, stompable enemies, biomes, procedural chiptune soundtrack, and installable PWA.
