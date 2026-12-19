# Prism Grid — $0-Upfront Publishing & Monetization Roadmap

This guide walks you through launching **Prism Grid** with **$0 upfront**, earning your first revenue on free platforms, and upgrading to Google Play once you have your $25 console fee.

---

## Phase 1: Launch on Free Web Game Portals Today ($0)

We already packaged 3 dedicated, ready-to-upload ZIP files inside `release/`:

1. **itch.io (`release/prism-grid-itch-io.zip`) — Live in 5 minutes**
   - Create a free account at https://itch.io and click **Upload new project**.
   - Set **Kind of project** → `HTML`, upload `release/prism-grid-itch-io.zip`, check **"This file will be played in the browser"**, enable **Mobile friendly**, and set viewport to `500 × 820` (or Fullscreen button enabled).
   - Upload `publishing/assets/itch-cover-630x500.png` as your Cover Image and paste descriptions from `publishing/STORE_LISTING.md`.
   - Enable **Pricing: $0 or donate** so players can tip you while you collect early feedback.

2. **CrazyGames (`release/prism-grid-crazygames.zip`) — Built-in Traffic + Ad Share**
   - Sign up free at https://developer.crazygames.com.
   - Notice `prism-grid-crazygames.zip` already includes the official CrazyGames SDK v3 script tag AND automatically wires `gameplayStart()`, `gameplayStop()`, `happytime()`, rewarded ads, and midgame ads with automatic audio muting!
   - Upload `release/prism-grid-crazygames.zip` and `publishing/assets/portal-cover-1280x720.png`.
   - Submit for QA review. Once approved, CrazyGames serves video ads automatically and shares ad revenue monthly (payout threshold €100).

3. **Poki (`release/prism-grid-poki.zip`) — Massive Casual Puzzle Audience**
   - Apply free at https://developers.poki.com and upload `release/prism-grid-poki.zip` (pre-wired with Poki SDK v2: `gameLoadingFinished()`, `gameplayStart()`, `gameplayStop()`, `commercialBreak()`, `rewardedBreak()`).

---

## Phase 2: Publish on Free Android Stores with Google AdMob ($0)

Google AdMob officially supports **Samsung Galaxy Store**, **Xiaomi GetApps**, **OPPO App Market**, and **VIVO App Store** — all of which have **$0 registration fees**.

### Step A — Host your Privacy Policy for Free
1. Edit `publishing/PRIVACY_POLICY.html` and replace `[replace-with-your-email@example.com]` with your email.
2. Push it to a free **GitHub Pages** repo (or Cloudflare Pages / Netlify Drop) so you have a public HTTPS URL (e.g., `https://yourusername.github.io/prism-grid/privacy.html`).

### Step B — Set Up Free Google AdMob Account
1. Create a free account at https://admob.google.com.
2. Add an Android app (you can link it to Samsung Galaxy Store / Xiaomi GetApps once live!).
3. Create 3 Ad Units:
   - **Banner** (Adaptive Bottom Banner)
   - **Interstitial** (Between game-overs)
   - **Rewarded** (Revive, 2× Shards, Power-up Refills, +40 Shards)
4. Paste your real IDs in two places:
   - `android/app/src/main/res/values/strings.xml` → replace `admob_app_id`
   - `src/services/adConfig.ts` → paste the 3 `PRODUCTION_IDS` and set `USE_TEST_ADS: false`

### Step C — Build Your Signed Release APK
Run:
```bash
npm run android:release
```
Follow the prompt to create your private signing keystore (keep it backed up safely!), then sign the release APK with `apksigner`.

### Step D — Upload to Free Android Stores
1. **Samsung Galaxy Store** — Register free at https://seller.samsungapps.com → Upload signed APK + `store-icon-512x512.png` + `feature-graphic-1024x500.png` + 4 screenshots + Privacy Policy URL.
2. **Xiaomi GetApps** — Register free at https://global.developer.mi.com → Upload the exact same signed APK!
3. **OPPO / VIVO** — Optional bonus reach across South & Southeast Asia (also $0 registration).
4. **Link in AdMob** — Once approved on Samsung Galaxy Store or Xiaomi GetApps, open AdMob → **Apps → App Settings → Link Store**, select your store, and enter package name `com.prismstudio.prismgrid` so AdMob unlocks full live ad serving!

---

## Phase 3: Expand to Google Play Store (Once You Earn Your First $25)

Once your web portal + Samsung/Xiaomi revenue covers the one-time $25 Google Play Console fee:
1. Open `android/app/build/outputs/bundle/release/app-release.aab` (built automatically by `npm run android:release`).
2. Sign it with the **same keystore** and upload to Google Play Console.
3. Link Google Play in your existing AdMob app — zero code changes required!

---

## Growth Tips That Cost $0
- Record 15–25 second vertical screen recordings of big **Triple Clears / All-Clears** and post them to **YouTube Shorts, TikTok, and Instagram Reels** with your itch.io / Galaxy Store link in bio.
- Encourage daily play: Prism Grid's built-in **Daily Prism Challenge** gives players a fresh seeded puzzle every 24 hours so they come back on their own!
