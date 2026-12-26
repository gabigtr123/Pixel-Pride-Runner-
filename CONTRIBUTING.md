# Contributing to Pixel Stride

Thank you for your interest in contributing to **Pixel Stride**! Whether you're fixing a bug, tuning scientific physics, polishing Native Android (15–18) rendering, or improving documentation, your help is appreciated.

## Getting Started

1. **Fork** the repository on GitHub.
2. **Clone** your fork locally:
   ```bash
   git clone https://github.com/<your-username>/Pixel-Pride-Runner-.git
   cd Pixel-Pride-Runner-
   ```
3. **Create a feature or fix branch** from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```

### Web & PWA (`src/`)
Requires **Node.js 22+** (CI runs Node 24) and **npm 10+**:
```bash
npm install
npm run dev      # Dev server on http://localhost:3000
```

### Native Android (`android-native/`)
Requires **JDK 21**, **Gradle 9.8.2**, and **Android SDK 37** (optional Android 18 preview SDK 38 via `-Pandroid18Preview=true`):
```bash
cd android-native
gradle testDebugUnitTest
gradle lintDebug assembleRelease
```

## Development Guidelines

- **Keep simulation deterministic**: Core Web game logic lives in `src/game/engine.ts` and `src/game/scientificPhysics.ts` (injectable RNG); Native Android game logic lives in `android-native/.../GameEngine.kt` and `ScientificPhysics.kt`. Keep mechanics reproducible and covered by unit tests.
- **Maintain pixel-art fidelity & 120Hz performance**: Preserve crisp Sharp-Bilinear pixel-art rendering and avoid per-frame object allocations inside `src/game/render/` (`backdropRenderer.ts`, `hd2dWorldRenderer.ts`, etc.) and `ParallaxRenderer.kt` / `WorldRenderer.kt` / `OverlayHudRenderer.kt`.
- **Keep Android & Web in sync**: When adding gameplay features or bug fixes, check whether both `src/` and `android-native/` should receive the change.
- **TypeScript & Kotlin strictness**: Keep all code strictly typed with zero `tsc` or Kotlin compiler warnings/errors.
- **Write or update tests**: Any changes to physics, collision, bosses, UI layout math, or progression should include regression tests in `src/game/` (`engine.test.ts`, `v7.test.ts`, `v8.test.ts`, `scientificPhysics.test.ts`) and/or `android-native/app/src/test/`.

## Verification Before Opening a PR

Run checks locally before pushing:

```bash
# Web & PWA
npm run lint   # TypeScript type-checking
npm test       # 81 Web/TS & release-script unit tests
npm run build  # Production bundle verification

# Native Android (Android 15–18)
cd android-native
gradle testDebugUnitTest lintDebug   # 94 Kotlin JVM unit tests + Android Lint
```

## Commit Message Convention

We follow [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` — New feature (e.g., `feat: add volcanic biome palette`)
- `fix:` — Bug fix (e.g., `fix(android): prevent double-jump blink glitch`)
- `perf:` — Performance optimization
- `docs:` — Documentation changes
- `refactor:` — Code restructuring without behavior changes
- `test:` — Adding or updating tests
- `chore:` — Tooling, dependencies, or CI maintenance

## Submitting a Pull Request

1. Push your branch to your fork:
   ```bash
   git push origin feat/your-feature-name
   ```
2. Open a Pull Request against `main` using the repository's PR template.
3. Describe **what** changed, **why**, and include screenshots or clips for visual/gameplay tweaks.

## Reporting Bugs & Suggesting Features

Please use the GitHub Issue Templates when opening an issue:
- **Bug Report** — include platform (Native Android APK vs Web/PWA), version, reproduction steps, and expected vs. actual behavior.
- **Feature Request** — describe the gameplay or developer experience improvement and why it fits Pixel Stride.

## Releasing

See [docs/RELEASING.md](docs/RELEASING.md) for the release cadence, CI Preview APK testing, version bumping (`npm run bump`), and Pre-release vs. Stable publishing.
