<p align="center">
  <img src="assets/banner.jpg" alt="Pixel Stride — 16-Bit Parallax Endless Runner" width="100%" />
</p>

<h1 align="center">PIXEL STRIDE</h1>

<p align="center">
  <strong>A fast-paced 16-bit parallax endless runner &amp; Odyssey campaign for Android 15–18 and Web — featuring 4-plane Sharp-Bilinear pixel-art parallax with ultra-smooth staggered biome transitions, a scientific 120Hz mathematical physics engine &amp; live Physics Lab, 5 visual themes including Neon Overdrive &amp; Plastic Brick Mode, 2 native Material You Home Screen Widgets, 8 handcrafted worlds, 8 playable heroes, 8 bosses, 12 roguelite Relics, Offline Ghost Replays (<code>PS6G-</code>), and 24 Trophy Room achievements.</strong>
</p>

<p align="center">
  <a href="https://gabigtr123.github.io/Pixel-Pride-Runner-/"><img src="https://img.shields.io/badge/Play_Online-Web_App-F5C542?style=for-the-badge" alt="Play Online" /></a>
  <a href="https://gabigtr123.github.io/Pixel-Pride-Runner-/fdroid/"><img src="https://img.shields.io/badge/F--Droid-Add_Repo-1976D2?style=for-the-badge&logo=f-droid&logoColor=white" alt="F-Droid Repository" /></a>
  <a href="https://github.com/gabigtr123/Pixel-Pride-Runner-/releases/latest"><img src="https://img.shields.io/badge/Download-Android_APK-3DDC84?style=for-the-badge&logo=android&logoColor=111324" alt="Download Android APK" /></a>
  <img src="https://img.shields.io/badge/Android_15--18_Ready-3DDC84?style=for-the-badge&logo=android&logoColor=111324" alt="Android 15-18 Ready" />
  <img src="https://img.shields.io/badge/Kotlin-7F52FF?style=for-the-badge&logo=kotlin&logoColor=white" alt="Kotlin" />
  <img src="https://img.shields.io/badge/React-61DAFB?style=for-the-badge&logo=react&logoColor=111324" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-94A3B8?style=for-the-badge" alt="MIT License" /></a>
</p>

---

## Play & Download

| Platform | Download | Notes |
| :--- | :--- | :--- |
| **F-Droid (Android)** | [Add Official F-Droid Repo](https://gabigtr123.github.io/Pixel-Pride-Runner-/fdroid/) | 1-tap setup & QR code for automatic Android updates via **F-Droid**, **Droid-ify**, or **Obtainium** |
| **Android (Direct APK)** | [Download Latest APK (`v8.7.0`)](https://github.com/gabigtr123/Pixel-Pride-Runner-/releases/latest) | Ultra-lightweight **~1.0 MB** native Kotlin APK (**Android 15–18 Ready**, 3D Voxel Mode, AGSL Rain Lens, 2 Home Screen Widgets, zero ads/trackers) |
| **Web / Mobile Browser** | [Play Now](https://gabigtr123.github.io/Pixel-Pride-Runner-/) | Instant play in any browser; code-split offline PWA with full touch, keyboard & gamepad support |
| **Static Web Bundle** | [Download Web ZIP](https://github.com/gabigtr123/Pixel-Pride-Runner-/releases/latest) | Self-hostable bundle for Netlify, Vercel, or any static server |

---

## Screenshots

| Highland Meadows (4-Plane 16-Bit Parallax) | Storm Weather & Gameplay |
| :---: | :---: |
| ![Highland Meadows Title](assets/screenshots/title.png) | ![Storm Gameplay](assets/screenshots/gameplay.png) |

| Neon Overdrive Mode (Web & Android) | Winter Aurora | Command Hub & Heroes |
| :---: | :---: | :---: |
| ![Neon Overdrive](assets/screenshots/neon.png) | ![Winter Aurora](assets/screenshots/winter.png) | ![Command Hub](assets/screenshots/shop.png) |

---

## Features

- **4-Plane 16-Bit Sharp-Bilinear Parallax & Ultra-Smooth Biome Transitions** — Crisp multi-layer transparent 16-bit pixel art (`Far` 0.08×, `Mid` 0.24×, `Near` 0.52×, plus live sky, celestial bodies, Aurora Borealis & drifting pixel clouds) pre-upscaled 3× with hardware sub-pixel tiling (`CanvasPattern` on Web, `BitmapShader` on Android) and sub-step scroll extrapolation for zero-judder 60Hz–144Hz smoothness. Zones glide together using C² quintic `smootherstep`, perceptual gamma-2.0 color blending, pre-arrival horizon anticipation, and a staggered Far → Mid → Near depth wave with atmospheric bridge mist.
- **5 Visual Themes — Classic, Winter, Christmas, Neon Overdrive & Plastic Brick Mode (Web & Android)** — Switch instantly between **Classic** (10 biomes), **Winter Wonderland**, **Christmas** (*Santa's Village*, Holiday Gift Boxes & Frost Krampus), **Neon Overdrive** (synthwave skyline parallax, electric cyan ground rail, Cyber Skyway soundtrack & Neon Run Cards), and **Plastic Brick Mode** (`BRICK` — a glossy molded ABS toy-brick world with studded baseplates, interlocking brick masonry, 1×1 gold coin studs, translucent cone spikes, minifigure head studs, tumbling loose bricks & plastic click/clack audio overtones).
- **Scientific Mathematical Physics Engine & 🧪 Physics Lab** — Exact closed-form analytical damped harmonic oscillators (mathematically invariant across 30–240Hz), a 2nd-order symplectic Velocity-Verlet fluid solver with **Archimedes buoyancy** (e.g. submerged debris in *Sunken Atlantis*), **quadratic aerodynamic drag**, **Magnus spin lift**, **2D oblique rigid-body ground impacts** with Coulomb friction cones & spin coupling, swept vertical landing TOI, Von Kármán vortex cloth flutter, and 10 calibrated biome atmospheres + ABS Playroom. On Web, press **`V`** or **`F3`** (or tap the 🧪 HUD toggle) to open the live **Physics Lab HUD & Canvas Vector Overlay** showing real-time SI speed, kinetic/potential energy ($E_k, E_p$), drag force ($F_d$), G-load, Coulomb $\mu$, air density $\rho$, Reynolds number ($\text{Re}$), live force vectors, and parabolic jump arcs.
- **Tactile Movement Tech, Apex Flow Overdrive & Dynamic Weather** — Fixed-timestep 120Hz physics with surface traction (Dry, Wet Puddles, Ice Slides, Snowdrifts, Zip-Rails), 5-node Verlet cloth capes, **Slide-Jump Vaults**, **Air Dash**, **Ground Slam**, **5px Platform Edge-Catch Forgiveness**, **One-Way Drop-Through**, **Apex Flow Overdrive** (1.5× score), plus Rain, Snow, Heat Thermals, Fog, crisp 16-bit telegraphed **Storm Lightning** bolts, and optional live **Open-Meteo** weather sync (GPS or 6 preset cities).
- **Android 18 Ready & 2 Native Home Screen Widgets** — Built for Android 15–18 with `Android18Compat` desktop keyboard navigation & shortcuts (`Ctrl+/`), explicit lifecycle cache release, and two **Material You + 16-bit Home Screen Widgets**: **Hero & Run Card (4×2)** (live-rendered Hero, Pet, Best Score, Bank & Odyssey Stars) and **Daily Quest & Streak (2×2)** with 1-tap deep-link launch (`EN` / `RO`).
- **World Odyssey 8-Stage Campaign (24 Stars & Odyssey+ Remix)** — Journey across 8 handcrafted worlds (*Highland Meadows*, *Pyramid Canyon*, *Starlight City*, *Crystal Peaks*, *Cyber Skyway*, *Sunken Atlantis*, *Clockwork Skyship*, and *Astral Citadel*), collect 3 Star Coins per stage, defeat **8 Bosses** (including seasonal *Frost Krampus* & 3-phase Final Boss **Omega Eclipse**), and unlock **Odyssey+ Remix**.
- **8 Playable Heroes, Hero Creator v2, 12 Relics & 6 Pets** — Run as **Stride**, **Lily**, **Sir Pixel**, **Shadow Ninja**, **Astro Bot**, **Volt Spark**, **Terra Golem**, or build a **Custom Hero** with inherited perks and victory emotes, backed by **12 roguelite Relics**, 5 gadgets, cosmetics, boosters, permanent upgrades, and 6 pets (**Pixel Fox**, **Frost Owl**, **Cyber Cat**, **Rudolph**, **Phoenix**, **Mini Dragon**).
- **Offline Ghost Replays (`PS6G-`), Challenge Codes (`PS5C-`) & Run Cards** — Race translucent cyan PB Ghosts with live distance splits (`GHOST +14m` / `-6m`), share `PS6G-` Ghost & `PS5C-` Challenge codes cross-platform between Android and Web completely offline, and export `640×900` trading-card Run Cards.
- **5 Game Modes, 24 Trophies & Chiptune Jukebox (12 Tracks)** — Play **Odyssey**, **Endless**, **Daily Seed**, **Hardcore** (1 HP, 2× rewards), or **Boss Rush**, switch any procedural chiptune track live via the **Jukebox**, and play in English or Romanian (`EN` / `RO`).

> 📖 **Want tips, relic lists & boss strategies?** Read the [Player Guide](docs/GAME_GUIDE.md) · View the [Changelog](CHANGELOG.md) · Share your high scores in [Discussions](https://github.com/gabigtr123/Pixel-Pride-Runner-/discussions)!

---

## Controls

| Action | Keyboard / Gamepad | Touch |
| :--- | :--- | :--- |
| **Jump / Double / Triple Jump / Glide / Vault** | `Space`, `↑`, `W`, or `A` *(hold to jump higher / Astro glide / jump out of a slide to Vault)* | Tap screen, swipe up, or tap **JUMP** |
| **Air Dash** | `Shift`, `X`, `R1`, or Gamepad `X` | **Swipe Right** anywhere or tap **DASH** |
| **Duck / Slide / Fast-Fall / Ground Slam** | `↓`, `S`, or `B` *(press mid-air to Ground Slam or drop off Zip-Rails / one-way platforms)* | Swipe down or hold **DUCK** |
| **Relic Draft Selection** | `1`, `2`, `3` | Tap any Relic card |
| **Physics Lab HUD & Vectors *(Web)*** | `V` or `F3` | Tap the **🧪** HUD toggle |
| **Pause / Back** | `P`, `Esc`, or `Start` | Tap **II** or tap outside any menu |
| **Mute Audio** | `M` | Tap the sound icon |
| **Desktop Shortcuts Overlay *(Android 18)*** | `Ctrl+/` | — |

---

## Development

<details>
<summary><strong>Build & Run Locally (Android Kotlin + Web)</strong></summary>

### Android (`android-native/`)
Requires **JDK 21**, **Gradle 9.8.2**, and **Android SDK 37** (optional Android 18 preview SDK 38 via `-Pandroid18Preview=true`):

```bash
cd android-native
gradle testDebugUnitTest                       # Run 94 Kotlin JVM unit tests
gradle lintDebug assembleRelease               # Lint + build release APK (~960 KB)
gradle assembleDebug -Pandroid18Preview=true   # Optional Android 18 (API 38) preview build
```

### Web (`src/`)
Requires **Node.js 22+** (CI runs Node 24) and **npm 10+**:

```bash
npm install
npm run dev      # Start local dev server (http://localhost:3000)
npm run lint     # TypeScript type-check (strict unused checks)
npm test         # Run 81 Web/TS & release-script unit tests
npm run build    # Build code-split production bundle to dist/
```

### Project Layout
```text
Pixel-Pride-Runner-/
├── android-native/    # Android 15–18 native Kotlin app + Material You Home Screen Widgets
├── src/               # Web & PWA app (React + TypeScript + 4-plane Canvas renderer & scientific physics)
├── public/            # 31 16-bit parallax art layers, PWA icons, manifest & Service Worker
├── fdroid/            # Official F-Droid repo portal & metadata
├── fastlane/          # Bilingual (en-US / ro) F-Droid & Play Store metadata and changelogs
├── docs/              # Player Guide (GAME_GUIDE.md) & Release Workflow (RELEASING.md)
├── scripts/           # Version bumper (npm run bump), release-note generator & F-Droid repo builder
├── assets/            # README banner & gameplay screenshots
└── .github/workflows/ # CI, GitHub Pages + F-Droid deploy & Release automation
```

See [docs/RELEASING.md](docs/RELEASING.md) for the release cadence, version bumping (`npm run bump`), and automated publishing pipeline.

</details>

---

## Contributing, Security & License

- Contributions, bug reports, and ideas are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md).
- To report a security issue privately, see [SECURITY.md](SECURITY.md).
- Licensed under the [MIT License](LICENSE).
