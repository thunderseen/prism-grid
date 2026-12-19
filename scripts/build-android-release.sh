#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
KEYSTORE_PATH="$ANDROID_DIR/prism-grid-release.keystore"
KEY_ALIAS="prismgrid"

echo "=== Prism Grid Android Release Builder ==="

if [ ! -f "$KEYSTORE_PATH" ]; then
  echo "No release keystore found. Generating one at $KEYSTORE_PATH..."
  echo "KEEP THIS FILE AND PASSWORD SAFE — Samsung Galaxy Store, Xiaomi GetApps & Google Play require the same key for future app updates."
  keytool -genkeypair -v \
    -keystore "$KEYSTORE_PATH" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000
fi

echo "Building web bundle and syncing Capacitor..."
npm --prefix "$ROOT_DIR" run build
npx --prefix "$ROOT_DIR" cap sync android

echo "Building release APK (for Samsung Galaxy Store / Xiaomi GetApps / OPPO / vivo) and AAB (for Google Play)..."
cd "$ANDROID_DIR"
./gradlew assembleRelease bundleRelease

echo ""
echo "Done! Unsigned outputs are located at:"
echo "  APK: $ANDROID_DIR/app/build/outputs/apk/release/app-release-unsigned.apk"
echo "  AAB: $ANDROID_DIR/app/build/outputs/bundle/release/app-release.aab"
echo ""
echo "Sign with apksigner (for APK) or jarsigner (for AAB) using $KEYSTORE_PATH before store upload."
