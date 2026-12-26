# Release Workflow

Pixel Stride uses a 3-tier release model so Web fixes ship immediately while Android APK releases stay clean and batched.

## 1. Web / PWA (Continuous)
- Every push to `main` touching Web/PWA files automatically deploys to GitHub Pages via [deploy-pages.yml](../.github/workflows/deploy-pages.yml).
- No tag or GitHub Release is required for Web-only updates.

## 2. Android Preview Builds (CI Artifact — No GitHub Release)
- Every push to `main` and every Pull Request runs [ci.yml](../.github/workflows/ci.yml), which executes Kotlin unit tests and uploads `pixel-stride-preview-apk` (retained for 14 days).
- Preview APKs use `applicationIdSuffix = ".debug"` and the label **Pixel Stride Preview**, so you can install them **side-by-side** with the stable release app without uninstalling or losing save data.
- Use Preview APKs to verify small Android fixes on device before batching them into a release.

## 3. Pre-releases (`beta` / `rc`) & Stable Releases
Cut an Android + Web GitHub Release only when you have a meaningful batch of fixes, a new feature milestone, or an urgent hotfix:

```bash
# Preview what will change without modifying files:
npm run bump -- patch --dry-run

# Bump version across Web, PWA Service Worker, Android Gradle, Run Cards, and README:
npm run bump -- patch          # 8.6.0 -> 8.6.1 (stable patch batch / hotfix)
npm run bump -- minor          # 8.6.0 -> 8.7.0 (new feature release)
npm run bump -- beta           # 8.6.0 -> 8.6.1-beta.1 (pre-release; leaves /releases/latest untouched)
npm run bump -- 8.7.0-rc.1     # explicit pre-release version
```

Then verify, commit, and push the tag:

```bash
npm run lint && npm test && npm run build
git add -A && git commit -m "chore(release): v8.6.1"
git tag v8.6.1
git push origin main --tags
```

Pushing any `v*` tag triggers [release.yml](../.github/workflows/release.yml):
- Builds and tests Web + Native Android (Android 15–18 Ready signed APK + Google Play AAB + Web ZIP).
- Automatically generates categorized release notes from commits since the previous tag (you can preview locally with `npm run release-notes -- v8.6.1`).
- Tags containing `-alpha`, `-beta`, or `-rc` are automatically published as **GitHub Pre-releases** so `/releases/latest` stays pinned to the latest stable version.
- Stable releases automatically dispatch [deploy-pages.yml](../.github/workflows/deploy-pages.yml) on `main` right after publishing the APK, rebuilding and deploying the signed F-Droid repository and Web/PWA bundle to GitHub Pages.
