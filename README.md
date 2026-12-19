# Prism Grid

Tactile 8×8 ceramic block & combo puzzle game built with TypeScript, high-DPI HTML5 Canvas, Web Audio API procedural sound effects, Capacitor Android, and unified monetization adapters (Google AdMob, CrazyGames SDK v3, Poki SDK v2).

## Quick Commands

```bash
# Run local dev server
npm run dev

# Build production web bundle (dist/)
npm run build

# Build ready-to-upload web portal ZIPs (itch.io, CrazyGames, Poki) into release/
npm run package:web

# Sync web build to Android Capacitor project & build debug APK
npm run android:debug

# Generate release keystore and compile release APK + AAB
npm run android:release
```

## Key Files
- `src/game/engine.ts` — Core 8×8 board logic, combo/streak scoring, Daily Challenge seed generator, power-ups, revive.
- `src/game/renderer.ts` — High-DPI Canvas renderer with translucent beveled tiles, hover line-clear shimmer, particles, and touch-offset drag.
- `src/services/adConfig.ts` — Single place to swap Google AdMob test IDs for your real production Ad Unit IDs.
- `src/services/monetization.ts` — Auto-detects Capacitor AdMob, CrazyGames SDK v3, Poki SDK v2, or Web Preview mode.
- `publishing/PUBLISHING_GUIDE.md` — Full step-by-step **$0 publishing roadmap** (itch.io → CrazyGames/Poki → Samsung Galaxy Store / Xiaomi GetApps → Google Play).
