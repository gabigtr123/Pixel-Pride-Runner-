<p align="center">
  <img src="assets/banner.jpg" alt="Pixel Stride — 8-Bit Endless Runner" width="100%" />
</p>

<h1 align="center">PIXEL STRIDE</h1>

<p align="center">
  <strong>A fast-paced 8-bit endless runner for Android and Web — featuring 6 playable heroes, a custom Hero Creator, pets, mini-bosses, dynamic weather, and retro chiptune music.</strong>
</p>

<p align="center">
  <a href="https://gabigtr123.github.io/Pixel-Pride-Runner-/"><img src="https://img.shields.io/badge/Play_Online-Web_App-F5C542?style=for-the-badge" alt="Play Online" /></a>
  <a href="https://gabigtr123.github.io/Pixel-Pride-Runner-/fdroid/"><img src="https://img.shields.io/badge/F--Droid-Add_Repo-1976D2?style=for-the-badge&logo=f-droid&logoColor=white" alt="F-Droid Repository" /></a>
  <a href="https://github.com/gabigtr123/Pixel-Pride-Runner-/releases/latest"><img src="https://img.shields.io/badge/Download-Android_APK-3DDC84?style=for-the-badge&logo=android&logoColor=111324" alt="Download Android APK" /></a>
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
| **Android (Direct APK)** | [Download Latest APK (`v4.5.0`)](https://github.com/gabigtr123/Pixel-Pride-Runner-/releases/latest) | Lightweight **~785 KB** native Kotlin app (Android 8–17) |
| **Web / Mobile Browser** | [Play Now](https://gabigtr123.github.io/Pixel-Pride-Runner-/) | Instant play in any browser; installable as a PWA for offline play |
| **Static Web Bundle** | [Download Web ZIP](https://github.com/gabigtr123/Pixel-Pride-Runner-/releases/latest) | Self-hostable bundle for Netlify, Vercel, or any static server |

---

## Screenshots

| Title Screen | Gameplay | Pixel Shop |
| :---: | :---: | :---: |
| ![Title Screen](assets/screenshots/title.png) | ![Gameplay](assets/screenshots/gameplay.png) | ![Pixel Shop](assets/screenshots/shop.png) |

---

## Features

- **6 Playable Heroes & Hero Creator** — Run as **Stride**, **Lily**, **Pixel Knight** (4 Hearts), **Shadow Ninja** (Smoke Dash double jump), **Astro Bot** (mid-air glide), or design your own **Custom Hero** with customizable style, skin tone, hair, tunic, scarf, and boots.
- **Pixel Shop & Companions** — Unlock hats, capes, jetpacks, angel wings, runner trails, permanent upgrades, and 3 loyal pets (**Pixel Fox**, **Frost Owl**, and **Mini Dragon**), plus equippable gadgets like Triple Jump and Second Wind.
- **4 Game Modes & Mini-Bosses** — Play **Endless**, **Daily Seed**, **Hardcore** (1 HP, 2× rewards), or **Boss Rush**, and battle 4 retro mini-bosses (**Iron Beetle**, **Sand Golem**, **Neon Drone**, **Crystal Wyrm**).
- **Dynamic Worlds & Live Weather** — Dash across 5 handcrafted pixel worlds and 7 biomes with a full Day/Night cycle, a **Winter Wonderland** theme, and optional real-time local weather sync.
- **Trophies & Shareable Run Cards** — Unlock 12 achievements, complete Daily Quests for 7-day streak bonuses, and export `640×900` trading-card Run Cards as PNGs.
- **Retro Chiptune Soundtrack** — Procedural biome music, boss themes, crisp SFX, and full English / Romanian (`EN` / `RO`) support.

> 📖 **Want tips & boss strategies?** Read the [Player Guide](docs/GAME_GUIDE.md) · View the [Changelog](CHANGELOG.md) · Share your high scores in [Discussions](https://github.com/gabigtr123/Pixel-Pride-Runner-/discussions)!

---

## Controls

| Action | Keyboard / Gamepad | Touch |
| :--- | :--- | :--- |
| **Jump / Double / Triple Jump** | `Space`, `↑`, `W`, or `A` *(hold to jump higher)* | Tap screen, swipe up, or tap **JUMP** |
| **Duck / Fast-Fall / Drop-Through** | `↓`, `S`, or `B` | Swipe down or hold **DUCK** |
| **Pause / Back** | `P`, `Esc`, or `Start` | Tap **II** or tap outside any menu |
| **Mute Audio** | `M` | Tap the sound icon |

---

## Development

<details>
<summary><strong>Build & Run Locally (Android Kotlin + Web)</strong></summary>

### Android (`android-native/`)
Requires **JDK 21**, **Gradle 9.8.2**, and **Android SDK 37**:

```bash
cd android-native
gradle testDebugUnitTest   # Run Kotlin unit tests
gradle assembleRelease     # Build release APK
```

### Web (`src/`)
Requires **Node.js 24+** and **npm 10+**:

```bash
npm install
npm run dev      # Start local dev server (http://localhost:3000)
npm run lint     # TypeScript type-check
npm test         # Run unit tests
npm run build    # Build production bundle to dist/
```

### Project Layout
```text
Pixel-Pride-Runner-/
├── android-native/    # Android app (Kotlin)
├── src/               # Web & PWA app (React + TypeScript + Canvas)
├── public/            # PWA icons, manifest & Service Worker
├── assets/            # Banner artwork
└── .github/workflows/ # CI, GitHub Pages deploy & Release automation
```

</details>

---

## Contributing & License

Contributions, bug reports, and ideas are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).
Licensed under the [MIT License](LICENSE).
