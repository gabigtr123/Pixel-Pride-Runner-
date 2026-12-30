#!/usr/bin/env bash
set -euo pipefail

# Builds a signed F-Droid repository (index-v1 + index-v2) from published stable GitHub Release APKs.
# Required environment variables:
#   ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD
#   GH_TOKEN (or gh authenticated session)
# Optional environment variables:
#   GITHUB_REPOSITORY (default: gabigtr123/Pixel-Pride-Runner-)
#   FDROID_REPO_URL   (default: https://gabigtr123.github.io/Pixel-Pride-Runner-/fdroid/repo)
#   FDROID_MAX_RELEASES (default: 3)
#   FDROID_MIN_VERSION  (default: 4.3.0 — first release without Google DependencyInfoBlock)
#   LOCAL_APK_PATH    (optional: build using a local APK instead of downloading from GitHub Releases)

OUT_DIR="${1:-dist/fdroid}"
REPO_SLUG="${GITHUB_REPOSITORY:-gabigtr123/Pixel-Pride-Runner-}"
REPO_URL="${FDROID_REPO_URL:-https://gabigtr123.github.io/Pixel-Pride-Runner-/fdroid/repo}"
MAX_RELEASES="${FDROID_MAX_RELEASES:-3}"
MIN_VERSION="${FDROID_MIN_VERSION:-4.3.0}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

WORK_DIR="$(mktemp -d)"
cleanup() {
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

mkdir -p "$WORK_DIR/repo" "$WORK_DIR/metadata/com.gabigtr123.pixelstride"

# Decode signing keystore
KEYSTORE_FILE="$WORK_DIR/release.keystore"
printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 -d > "$KEYSTORE_FILE"
chmod 600 "$KEYSTORE_FILE"

# Copy repo metadata & bilingual Fastlane metadata/graphics
cp "$ROOT_DIR/fdroid/metadata/com.gabigtr123.pixelstride.yml" "$WORK_DIR/metadata/"
cp -R "$ROOT_DIR/fastlane/metadata/android/." "$WORK_DIR/metadata/com.gabigtr123.pixelstride/"
cp "$ROOT_DIR/public/icon-512.png" "$WORK_DIR/repo-icon.png"

# Fetch stable Android APKs (>= MIN_VERSION) from GitHub Releases (or use LOCAL_APK_PATH for local tests)
if [[ -n "${LOCAL_APK_PATH:-}" ]]; then
  cp "$LOCAL_APK_PATH" "$WORK_DIR/repo/"
else
  RELEASES_JSON="$WORK_DIR/releases.json"
  gh release list --repo "$REPO_SLUG" --exclude-drafts --exclude-pre-releases --limit 20 --json tagName > "$RELEASES_JSON"
  mapfile -t TAGS < <(
    python3 - "$RELEASES_JSON" "$MIN_VERSION" "$MAX_RELEASES" <<'PY'
import json, re, sys

def parse_ver(tag):
    m = re.match(r"^v?(\d+)\.(\d+)\.(\d+)$", tag.strip())
    return tuple(int(x) for x in m.groups()) if m else None

releases_path = sys.argv[1]
min_ver = parse_ver(sys.argv[2])
max_count = int(sys.argv[3])
with open(releases_path, "r", encoding="utf-8") as f:
    releases = json.load(f)

selected = []
for rel in releases:
    tag = rel.get("tagName", "")
    v = parse_ver(tag)
    if v and v >= min_ver:
        selected.append((v, tag))

selected.sort(key=lambda item: item[0], reverse=True)
for _, tag in selected[:max_count]:
    print(tag)
PY
  )

  if [[ "${#TAGS[@]}" -eq 0 ]]; then
    echo "Error: No stable GitHub Releases >= v${MIN_VERSION} found in ${REPO_SLUG}." >&2
    exit 1
  fi

  for TAG in "${TAGS[@]}"; do
    echo "Downloading Android APK from release ${TAG}..."
    gh release download "$TAG" --repo "$REPO_SLUG" --pattern '*-android.apk' --dir "$WORK_DIR/repo" --clobber
  done
fi

# Auto-populate Builds and CurrentVersionCode from downloaded APKs so fdroidserver attaches
# per-version bilingual Fastlane changelogs (whatsNew) to index-v1 and index-v2.
python3 - "$WORK_DIR/repo" "$WORK_DIR/metadata/com.gabigtr123.pixelstride.yml" <<'PY'
import glob, os, sys, yaml
from androguard.core.apk import APK

repo_dir, meta_path = sys.argv[1:3]
builds = []
for apk_path in sorted(glob.glob(os.path.join(repo_dir, "*.apk"))):
    apk = APK(apk_path)
    code = int(apk.get_androidversion_code())
    name = str(apk.get_androidversion_name())
    builds.append({"versionName": name, "versionCode": code})

if builds:
    builds.sort(key=lambda b: b["versionCode"])
    with open(meta_path, "r", encoding="utf-8") as f:
        meta = yaml.safe_load(f) or {}
    meta["Builds"] = builds
    meta["CurrentVersion"] = builds[-1]["versionName"]
    meta["CurrentVersionCode"] = builds[-1]["versionCode"]
    with open(meta_path, "w", encoding="utf-8") as f:
        yaml.safe_dump(meta, f, sort_keys=False)
PY

# Write fdroidserver config.yml safely using Python YAML serialization (handles special characters in passwords)
python3 - "$WORK_DIR/config.yml" "$REPO_URL" "$KEYSTORE_FILE" <<'PY'
import os, sys, yaml

config_path, repo_url, keystore_file = sys.argv[1:4]
config = {
    "repo_url": repo_url,
    "repo_name": "Pixel Stride F-Droid Repo",
    "repo_icon": "repo-icon.png",
    "repo_description": (
        "Official F-Droid repository for Pixel Stride — an ultra-lightweight (~960 KB), open-source "
        "16-bit parallax endless runner for Android 15–18 with Neon Overdrive mode, Material You Home Screen "
        "Widgets, zero ads, and zero trackers."
    ),
    "archive_older": 0,
    "keystore": keystore_file,
    "keystorepass": os.environ["ANDROID_KEYSTORE_PASSWORD"],
    "repo_keyalias": os.environ["ANDROID_KEY_ALIAS"],
    "keypass": os.environ["ANDROID_KEY_PASSWORD"],
}
with open(config_path, "w", encoding="utf-8") as f:
    yaml.safe_dump(config, f, sort_keys=False)
PY
chmod 600 "$WORK_DIR/config.yml"

# Generate signed F-Droid index-v1 + index-v2 repository
(
  cd "$WORK_DIR"
  fdroid update --pretty --use-date-from-apk
)

# Verify generated signed index artifacts
for required in "index-v1.jar" "index-v2.json" "entry.jar"; do
  if [[ ! -f "$WORK_DIR/repo/$required" ]]; then
    echo "Error: Expected F-Droid artifact missing: repo/$required" >&2
    exit 1
  fi
done

# Publish into OUT_DIR (e.g. dist/fdroid)
rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR"
cp -R "$WORK_DIR/repo" "$OUT_DIR/repo"
cp "$ROOT_DIR/fdroid/index.html" "$OUT_DIR/index.html"
cp "$ROOT_DIR/fdroid/qr.png" "$OUT_DIR/qr.png"

echo "Successfully built F-Droid repository at ${OUT_DIR}/repo"
ls -lh "$OUT_DIR/repo"
