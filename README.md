<p align="center">
  <img src="assets/banner.jpg" alt="Pixel Stride — 8-Bit Endless Runner" width="100%" />
</p>

<h1 align="center">PIXEL STRIDE</h1>

<p align="center">
  <strong>An 8-bit retro endless runner — 100% Native Kotlin on Android 17 (Zero WebView, ~811 KB APK) &amp; installable Web/PWA — featuring 6 playable heroes, Hero Creator, Pixel Shop 2.0, 5 looping levels, 7 biomes, Winter Theme, Live Weather Sync, Mini-Bosses, Pets, and procedural chiptune audio.</strong>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-F5C542?style=for-the-badge" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Android_17-Native_Kotlin_%7C_Zero_WebView-3DDC84?style=for-the-badge&logo=android&logoColor=111324" alt="Android 17 Native Kotlin" />
  <img src="https://img.shields.io/badge/Kotlin-2.1_%7C_API_37-7F52FF?style=for-the-badge&logo=kotlin&logoColor=white" alt="Kotlin Android 17" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=111324" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 8" />
</p>

---

## ✨ Features

### 🏃 Playable Roster & 8-Bit Hero Creator
| Character | Role | Unlock | Signature Perk |
| :--- | :--- | :--- | :--- |
| **STRIDE** | Male Runner | Default | `+25%` Stomp Bonus |
| **LILY** | Female Runner | Default | Passive Coin Aura + Blossom Petals |
| **PIXEL KNIGHT** | Armored Hero | Default (Android) / 100C (Web) | Starts every run with **4 Hearts** |
| **SHADOW NINJA** | Agile Shinobi | Default (Android) | **Smoke Dash** brief invulnerability + purple aura on double jump |
| **ASTRO BOT** | Space Explorer | Default (Android) | **Low-G Glide** while holding Jump mid-air |
| **CUSTOM HERO** | Hero Creator | Default | Custom Gender, Skin Tone, Hair, Tunic, Scarf & Boots palette |

### 🛒 Pixel Shop 2.0 — Wardrobe, Gadgets, Boosters & Upgrades
- **Wardrobe (Live on Any Hero):**
  - **5 Pixel-Art Hats:** `Santa Hat`, `Gold Crown`, `Wizard Hat`, `Cyber Visor`, and floating `Gold Halo`.
  - **3 Back Accessories:** flowing `Hero Cape`, thruster `Jetpack`, and flapping `Angel Wings`.
  - **3 Pet Companions:** `🦊 Pixel Fox` (`95px` coin fetch), `🦉 Frost Owl` (`+10%` score), and `🐉 Mini Dragon` (zaps 1 visible hazard every `20s` for `+75 ZAP!`).
  - **4 Runner Trails:** `Classic`, `Rainbow`, `Blossom`, and `Ember`.
- **5 Equippable Gadgets (2 Active Slots + Unlockable 3rd Slot):** Triple Jump, Coin Magnet, Score Boost, Shield Start, and Second Wind Revive.
- **Consumable Boosters & Permanent Upgrades (LV 0–3):** Turbo Start, Heart Flask, 2X Coins, plus permanent `MAGNET+`, `GOLD LUCK`, and `AEGIS+` upgrades and local **Top 5** leaderboard.

### 🐉 Mini-Bosses, 4 Game Modes & Trophy Room
- **4 Retro Mini-Boss Encounters (Every 90s / Level Transition):** Face **Iron Beetle**, **Sand Golem**, **Neon Drone**, and **Crystal Wyrm** with a live segmented Boss HP bar, Phase 2 enraged projectiles, flashing `!` charge telegraphs, dedicated chiptune boss battle music, and **`+500 BOSS KO! +25 COINS`** + free Heart/Shield drop.
- **4 Game Modes:** `ENDLESS`, `DAILY` (deterministic daily seed `YYYY-MM-DD`), `HARDCORE` (**1 HP**, `1.25×` speed, **2× Coins & Score**), and `BOSS RUSH`.
- **🏆 Trophy Room (12 Achievements + Career Stats)** & **🃏 `640×900` Trading-Card Run Card PNG** with 1-tap native **Share PNG** or **Save to Gallery**.

### 🌍 5 Looping Landscapes, 7 Biomes, Day/Night Cycle & Live Weather
- **5 Stepped Pixel-Art Landscapes:** **Highland Meadows** → **Pyramid Canyon** → **Starlight City** → **Crystal Peaks** → **Cyber Neon Skyway** with 16px NES ground & floating platform masonry.
- **Winter Wonderland Theme & Live Weather Sync:** Toggle `WINTER` independently of game mode; sync real-world weather (`Clear`, `Rain`, `Storm`, `Snow`, `Fog`) + Day/Night via **Open-Meteo** & native Android single-shot GPS (`LocationManager.getCurrentLocation`) or 6 preset cities, complete with shimmering puddles, splash crowns, underground water trickles, and hanging icicles.
- **Procedural Chiptune Audio & Hardware Controls:** 7 biome loops + Boss Battle theme + 4-channel polyphonic SFX (`AudioTrack` on Android / Web Audio API on Web), plus Touch, Swipe, Left-Handed mode, EN/RO localization, Hardware Keyboard, and Bluetooth Gamepad support.

---

## 📦 Downloads & Releases

Pre-built **Native Android 17** and **Web/PWA** packages are published on the [Latest GitHub Release](https://github.com/gabigtr123/Pixel-Pride-Runner-/releases/latest) page:

| Platform | Latest Release | Artifact | How to Run / Install |
| :--- | :--- | :--- | :--- |
| **Android 17 Signed Native APK (Zero WebView)** | [`v4.2.7 (Latest)`](https://github.com/gabigtr123/Pixel-Pride-Runner-/releases/latest) | `pixel-stride-v4.2.7-android.apk` | **~811 KB** pure Kotlin APK (`com.gabigtr123.pixelstride`, API 37). Install directly on Android 8–17. |
| **Google Play App Bundle (Signed AAB)** | [`v4.2.7 (Latest)`](https://github.com/gabigtr123/Pixel-Pride-Runner-/releases/latest) | `pixel-stride-v4.2.7-android.aab` | Ready for Google Play Console upload. |
| **Android / Web PWA (Live)** | [Play / Install PWA](https://gabigtr123.github.io/Pixel-Pride-Runner-/) | GitHub Pages | Open in Chrome/Safari and tap **Install app** — full-screen offline play, automatic updates. |
| **Web (Static Bundle)** | [`v4.2.7 (Latest)`](https://github.com/gabigtr123/Pixel-Pride-Runner-/releases/latest) | `pixel-stride-v4.2.7-web.zip` | Unzip and serve with any static host (`npx serve .`, Netlify, Vercel, or GitHub Pages). |

---

## 🎮 Controls

| Action | Keyboard / Bluetooth Gamepad | Touch |
| :--- | :--- | :--- |
| **Start / Restart / Resume** | `Space`, `↑`, `W`, or `Button A` | Tap **START RUN / TRY AGAIN / RESUME** |
| **Jump / Double / Triple Jump** | `Space`, `↑`, `W`, or `Button A` *(hold for higher jump / Astro glide)* | Tap / hold screen, swipe up, or **▲ JUMP** button |
| **Duck / Slide / Platform Drop-Through** | `↓`, `S`, or `Button B` | Swipe down or hold **▼ DUCK** button |
| **Pause / Close Modal / Back** | `P`, `Esc`, `Start`, or Android **Predictive Back** | Tap **II** HUD icon, **X**, or tap outside modal |
| **Mute / Unmute Audio** | `M` | Tap Audio HUD icon |

---

## 🚀 Getting Started

### Native Android 17 (Kotlin / Zero WebView)

Requires **JDK 21**, **Gradle 9.8.2**, and **Android 17 SDK (API 37)**:

```bash
cd android-native

# Run 27 Kotlin JVM unit tests (GameEngineTest)
gradle testDebugUnitTest

# Build R8-minified release APK & Play AAB
gradle assembleRelease bundleRelease
```

### Web & PWA (Vite / React / TypeScript)

Requires **Node.js 24+** and **npm 10+**:

```bash
npm install
npm run dev      # Dev server on http://localhost:3000
npm run lint     # TypeScript type-check (tsc --noEmit)
npm test         # 32 deterministic unit tests (tsx --test)
npm run build    # Production bundle into dist/
```

### Automated CI & Releases (GitHub Actions)

- Every push to `main` and Pull Request runs **Web tests (32) + Kotlin JVM unit tests (27)** via [`.github/workflows/ci.yml`](.github/workflows/ci.yml).
- Pushing a stable tag `v*` (e.g., `v4.2.7`) runs all tests, signs & verifies the **100% Native Android 17 APK + AAB** and **Web/PWA zip**, and publishes a unified GitHub Release via [`.github/workflows/release.yml`](.github/workflows/release.yml).
- Every Web/PWA push to `main` deploys the live PWA to GitHub Pages via [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml).

---

## 🗂️ Project Structure

```text
Pixel-Pride-Runner-/
├── .github/
│   ├── ISSUE_TEMPLATE/             # Bug report & feature request forms
│   ├── workflows/
│   │   ├── ci.yml                  # Parallel Web + Native Kotlin JVM test suite
│   │   ├── deploy-pages.yml        # Auto-deploy live PWA to GitHub Pages
│   │   └── release.yml             # Unified signed Android 17 APK/AAB + Web release
│   └── PULL_REQUEST_TEMPLATE.md
├── android-native/                 # 100% Native Android 17 Kotlin App (Zero WebView)
│   └── app/src/
│       ├── main/kotlin/com/gabigtr123/pixelstride/nativealpha/
│       │   ├── ChiptuneSynth.kt    # Real-time 4-channel AudioTrack chiptune synth
│       │   ├── GameEngine.kt       # Physics, bosses, gadgets, pets, modes & weather
│       │   ├── GameRenderer.kt     # 120Hz hardware Canvas renderer & HUD/overlays
│       │   ├── GameTypes.kt        # Entities, 7 biomes, 5 level names & snapshots
│       │   ├── GameView.kt         # SurfaceView loop, multi-touch, swipe & gamepad
│       │   ├── MainActivity.kt     # Edge-to-edge, SplashScreen & Predictive Back
│       │   ├── MetaModalsRenderer.kt # Shop 2.0, Hero Creator, Daily & Trophy modals
│       │   ├── MetaProgression.kt  # Coins, wardrobe, gadgets, daily, trophies & saves
│       │   ├── PixelSprites.kt     # Cached pixel-art sprites & crisp 8-bit UI icons
│       │   ├── RunCardExporter.kt  # 640×900 PNG trading card share & MediaStore save
│       │   ├── Strings.kt          # Bilingual EN / RO localization
│       │   └── WeatherService.kt   # Open-Meteo sync & native single-shot GPS
│       └── test/kotlin/.../GameEngineTest.kt # 27 Kotlin JVM unit tests
├── assets/
│   └── banner.jpg                  # README pixel-art banner
├── public/
│   ├── icon-192.png                # PWA 192×192 pixel-art icon
│   ├── icon-512.png                # PWA 512×512 pixel-art icon
│   ├── icon.svg                    # Crisp SVG pixel-art favicon
│   ├── manifest.webmanifest        # Installable PWA manifest
│   └── sw.js                       # Offline-capable Service Worker
├── src/                            # Web & PWA App (React 19 + TypeScript + Canvas)
│   ├── components/
│   │   ├── CreatorModal.tsx        # 8-bit Hero Creator modal
│   │   ├── DailyModal.tsx          # Daily Quests & 7-day streak modal
│   │   ├── GameHud.tsx             # Score, LV/Boss HP bar, hearts & touch pads
│   │   ├── PixelIcons.tsx          # Crisp pixel-art SVG UI icons & title crest
│   │   ├── ShopModal.tsx           # Pixel Shop 2.0 modal
│   │   ├── StatusModal.tsx         # Pause, Game Over & Run Card modal
│   │   ├── TitleOverlay.tsx        # Title screen arcade deck
│   │   ├── TrophyModal.tsx         # 12 Achievements & Career Stats modal
│   │   └── WeatherModal.tsx        # Winter Theme, Day/Night & Open-Meteo sync
│   ├── game/
│   │   ├── achievements.ts         # Trophy definitions & unlock evaluation
│   │   ├── audio.ts                # Procedural Web Audio chiptune synth
│   │   ├── constants.ts            # Physics tuning, 5 levels & 7 biome palettes
│   │   ├── creator.ts              # Custom hero sprite composer & career unlocks
│   │   ├── daily.ts                # Deterministic Daily Missions & streak engine
│   │   ├── engine.ts               # Core game simulation & boss encounters
│   │   ├── engine.test.ts          # 32 deterministic unit tests
│   │   ├── haptics.ts              # Mobile vibration feedback helper
│   │   ├── renderer.ts             # Aspect-adaptive Canvas renderer & sprite cache
│   │   ├── runCard.ts              # 640×900 PNG trading card generator & Web Share
│   │   ├── shop.ts                 # Wardrobe, Gadgets, Boosters, Upgrades & Top 5
│   │   ├── sprites.ts              # 8-bit sprite matrices
│   │   ├── types.ts                # Core state & UI types
│   │   └── weather.ts              # Winter palette, Day/Night & Open-Meteo API
│   ├── App.tsx                     # Main game loop & modal/input coordinator
│   ├── index.css                   # Retro pixel theme, safe-area & Tailwind CSS v4
│   └── main.tsx                    # Entry point & Service Worker registration
├── CONTRIBUTING.md
├── index.html
├── LICENSE
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 🤝 Contributing

Contributions, bug reports, and feature ideas are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.
