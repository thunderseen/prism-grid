#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"
RELEASE_DIR="$ROOT_DIR/release"

mkdir -p "$RELEASE_DIR"

# 1. Generic itch.io / Self-Hosted Web Portal ZIP
rm -f "$RELEASE_DIR/prism-grid-itch-io.zip"
(cd "$DIST_DIR" && zip -r -q "$RELEASE_DIR/prism-grid-itch-io.zip" .)

# 2. CrazyGames SDK v3 Ready ZIP (injects official CrazyGames v3 script tag into index.html)
TMP_CG="$(mktemp -d)"
cp -r "$DIST_DIR"/* "$TMP_CG"/
sed -i 's|</head>|  <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n  </head>|' "$TMP_CG/index.html"
rm -f "$RELEASE_DIR/prism-grid-crazygames.zip"
(cd "$TMP_CG" && zip -r -q "$RELEASE_DIR/prism-grid-crazygames.zip" .)
rm -rf "$TMP_CG"

# 3. Poki SDK v2 Ready ZIP (injects official Poki v2 script tag into index.html)
TMP_POKI="$(mktemp -d)"
cp -r "$DIST_DIR"/* "$TMP_POKI"/
sed -i 's|</head>|  <script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>\n  </head>|' "$TMP_POKI/index.html"
rm -f "$RELEASE_DIR/prism-grid-poki.zip"
(cd "$TMP_POKI" && zip -r -q "$RELEASE_DIR/prism-grid-poki.zip" .)
rm -rf "$TMP_POKI"

echo "Built portal packages in $RELEASE_DIR:"
ls -lh "$RELEASE_DIR"/prism-grid-*.zip
