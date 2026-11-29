# Changelog

All notable milestones and updates for **Pixel Stride** are documented here.

## [v4.3.0] — Current Stable Release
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
