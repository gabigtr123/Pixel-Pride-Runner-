# Changelog

All notable milestones and updates for **Pixel Stride** are documented here.

## [v7.0.2] — Current Stable Release (HD-2D Web Visual Parity Overhaul)
- **Crisp 16-Bit HD-2D Sprites & Masonry on Web (`hd2dWorldRenderer.ts`):** Restored all hand-crafted 16-bit heroes, custom hero outfits, hats/wings/jetpacks, pets, enemies, 8 bosses, brick-masonry terrain, and detailed platforms rendered razor-sharp (`imageSmoothingEnabled = false`) over the high-DPI painted WebP backdrops — achieving full visual parity with Android.
- **Clean Atmosphere & Recessed Surface Patches:** Removed blurry oval sky clouds and spiky horizon triangles from `backdropRenderer.ts`, recessed interactive rain puddles and ice patches cleanly into the top ground lip, and moved radial glow halos beneath sprites in `lightingRenderer.ts` so coins, pickups, and heroes stay crystal-clear.

## [v7.0.1] — Android Verlet Scarf & Lighting Alignment Hotfix
- **Android Hero Effects Alignment:** Fixed `playerY` (top-edge vs feet-edge) coordinate conversion in `GameEngine.kt` and `IllustratedEffectsRenderer.kt`, and enabled Verlet cloth stepping on the Title screen so the hero's scarf/cape, contact shadow, and lantern halo anchor cleanly at the hero's shoulders and feet instead of floating above the head.

## [v7.0.0] — "Horizons Overhaul" (Web + Android Parity)
- **Full High-Res Illustrated 2D & Modern 2D Lighting Engine (Web + Android):** Replaced the legacy 2,945-line low-res pixel-grid renderer with a modular high-DPI illustrated 2D pipeline (`src/game/render/` + `IllustratedEffectsRenderer.kt`) featuring anti-aliased articulated hero/boss/hazard/pickup rigs, flowing Verlet capes & scarves, directional sunbeams/god-rays, soft contact shadows, real-time wet-ground reflections, additive bloom halos, and cinematic foreground silhouettes.
- **120 Hz Fixed-Timestep Tactile Physics Engine (`physics.ts` + `PhysicsEngine.kt`):** Sub-stepped deterministic physics with surface traction & momentum (`Normal`, `Wet`, `Ice`, `Snow`, `Rail`), spring-damper squash/stretch & dynamic tilt, 5-node Verlet cloth simulation, and bouncing rigid-body debris particles.
- **Gameplay-Interactive Weather Engine (`weatherEngine.ts` + `WeatherEngine.kt`):** Smooth intensity transitions across 6 regimes (`Clear`, `Rain`, `Storm`, `Snow`, `Fog`, `Heat`) synced with live Open-Meteo wind speed & precipitation telemetry — featuring puddle Hydroplane boosts, telegraphed storm lightning strikes, wind gusts, low-friction ice glides, fog lantern beacons, thermal updrafts, and a `Physics ON / Visual Only` toggle.
- **3-Tab Command Hub & Architectural Simplification:** Collapsed 5 scattered modals into one streamlined **Command Hub** (`Play`, `Heroes & Gear`, `World & Weather`), slimmed `renderer.ts` by >93% (2,945 → 198 LOC), and expanded automated test coverage to 59 Web tests + new `PhysicsAndWeatherV7Test` Android JUnit suite.

## [v6.2.0] — 16-Bit Pixel-Art Visual Overhaul
- **7 Bespoke 16-Bit Pixel-Art World Backdrops (Web):** Added lightweight WebP pixel-art backdrops (`public/art/bg-*.webp`, 34–63 KB each) covering **Sunlit Highlands**, **Amber Canyon**, **Starlight / Astral Citadel**, **Winter Wonderland / Christmas**, **Neon Overdrive / Cyber Skyway**, **Sunken Atlantis**, and **Clockwork Skyship**.
- **Seamless Ping-Pong Parallax & Atmospheric Blending:** Added [`artAssets.ts`](src/game/artAssets.ts) and seamless mirrored parallax rendering with Day/Night atmospheric tinting, horizon contrast scrim for sharp foreground readability, instant procedural fallback, and background preloading.
- **Refreshed App Icons & Key Art Banner:** Updated PWA app icons (`icon-192.png`, `icon-512.png`), repository banner (`assets/banner.jpg`), and OpenGraph/Twitter social preview metadata (`index.html`), backed by 56 automated Web tests.

## [v6.1.0] — Neon Overdrive Theme
- **Neon Overdrive Theme (`⚡ NEON`, Web):** Added a new selectable **Neon** visual theme in the **Theme & Weather** modal with persistent `localStorage` state, featuring a synthwave striped neon sun, pulsing horizon equalizer beams, cyan/magenta twinkling stars, cyberpunk neon skyline spires, scrolling synthwave grid, electric cyan ground rails with sub-earth circuit traces, and cyber-obsidian platforms with pulsing neon diodes.
- **Neon Hazard Reskins & Arcade UI Chrome:** Reskinned spikes, hoppers, swoopers, and flame braziers (converted into magenta/cyan plasma emitters) with electric neon palettes, and added `[data-theme="neon"]` arcade HUD panel, button, and text-shadow styling.
- **Synthwave Audio Routing & Tests:** Automatically routes `AUTO` Jukebox music to the **Cyber Skyway** synthwave chiptune track while Neon Theme is active (preserving boss themes and manual Jukebox overrides), backed by 55 automated Web tests.

## [v6.0.0] — World Odyssey (Android + Web Lockstep)
- **3 New Worlds & Traversal Mechanics (Android + Web):** Added **Sunken Atlantis**, **Clockwork Skyship**, and **Astral Citadel** (identical palettes on both platforms) with Moving Platforms, Zip-Rails, Bubble Geysers, Wind Gusts, and Returning Gear-Saws — all procedurally drawn with zero binary assets.
- **Odyssey Campaign & Omega Eclipse (Android + Web):** A world-map campaign across 8 handcrafted stages with 3 Star Coins each, 1–3 star ratings, an unlockable **Odyssey+ Remix** (seed offset `+10000`, identical cross-platform), and the 3-phase final boss **Omega Eclipse**.
- **Offline Ghost Replays (`PS6G-`) (Android + Web):** 5Hz ghost recording with live silhouette playback, split meters, and checksummed Base64URL ghost codes verified byte-for-byte between Kotlin and TypeScript (including Odyssey+ Remix ghosts).
- **Chiptune Jukebox, 24 Achievements & Tests:** 4 new procedural chiptune tracks with an in-game Jukebox, Trophy Room expanded to 24 achievements (4 pages), new `OdysseyCampaignTest`/`GhostReplayTest` Android suites (76 JVM tests) and 54 Web tests.

## [v5.0.0] — Relic Rush (Android + Web Lockstep)
- **Roguelike Mid-Run Relic Draft (Android + Web):** Defeating any Mini-Boss now opens a deterministic 3-card **Relic Draft** (`12` unique run-only Relics including *Vampiric Boots*, *Chain Lightning*, *Zero-G Thrusters*, *Midas Magnet*, *Glass Cannon*, *Chrono Shield*, *Shockwave Slam*, and more), displayed live in the HUD and stamped onto exported `640×900` Run Card PNGs.
- **New Movement Tech — Air Dash & Ground Slam (Android + Web):** Trigger **Air Dash** via Swipe-Right, optional `DASH` touch button, `Shift` / `X`, or Gamepad `R1`/`X` for a zero-gravity burst with custom chiptune SFX & haptics; fast-fall from height to unleash a **Ground Slam** shockwave that auto-stomps nearby Hoppers, shatters crumbling platforms, and deals `2×` damage to grounded bosses.
- **8 Playable Heroes, 6 Pets & Hero Creator v2 (Android + Web):** Brought **Shadow Ninja**, **Astro Bot**, and **Level 5: Cyber Neon Skyway** to Web for full cross-platform parity, added **Volt Spark** (`Shock Dash`) and **Terra Golem** (`Heavy Slam`, 4 HP), added **Cyber Cat** (parries boss orbs every 14s) and **Solar Phoenix** (spawns Flame Orbs every 18s), upgraded **Hero Creator v2** with selectable passive perks, 4 victory emotes, and 4 new career-unlocked palettes, and expanded the Trophy Room to **16 Achievements**.
- **Offline Cross-Platform Challenge Codes (`PS5C-`) & APK Size Guardrail:** Share 24-character Base64URL Challenge Codes between Android and Web (100% offline, zero-backend) to race identical seeds against a live Target Score bar, backed by an automated `< 650 KB` release APK budget check in CI.

## [v4.6.0] — Android 15 Optimization, Audit Fixes & Modular Architecture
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
