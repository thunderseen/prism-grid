/**
 * Prism Grid — Monetization & Ad Configuration
 *
 * By default, this file uses Google's official AdMob TEST Ad Unit IDs so you can safely
 * build, run, and test on real Android phones without risking an AdMob policy strike.
 *
 * BEFORE PUBLISHING TO SAMSUNG GALAXY STORE / XIAOMI GETAPPS / GOOGLE PLAY:
 * 1. Create a free account at https://admob.google.com
 * 2. Add your Android app and create 3 Ad Units (Banner, Interstitial, Rewarded).
 * 3. Replace the 3 unit IDs below AND set USE_TEST_ADS = false.
 * 4. Replace the Android App ID in android/app/src/main/AndroidManifest.xml.
 */

export const AD_CONFIG = {
  /** Switch to false ONLY when releasing your final production APK/AAB with your real IDs */
  USE_TEST_ADS: true,

  /** Google Official Test IDs (safe for development & QA) */
  TEST_IDS: {
    androidBanner: 'ca-app-pub-3940256099942544/6300978111',
    androidInterstitial: 'ca-app-pub-3940256099942544/1033173712',
    androidRewarded: 'ca-app-pub-3940256099942544/5224354917',
  },

  /** Paste your REAL Google AdMob Unit IDs here before store release */
  PRODUCTION_IDS: {
    androidBanner: 'ca-app-pub-XXXXXXXXXXXXXXXX/1111111111',
    androidInterstitial: 'ca-app-pub-XXXXXXXXXXXXXXXX/2222222222',
    androidRewarded: 'ca-app-pub-XXXXXXXXXXXXXXXX/3333333333',
  },

  /** Player-friendly ad pacing (compliant with CrazyGames, Poki & Google Play) */
  INTERSTITIAL_MIN_GAMES: 2,
  INTERSTITIAL_COOLDOWN_MS: 120_000, // At least 2 minutes between interstitials
} as const;

export function getAdUnitId(kind: 'banner' | 'interstitial' | 'rewarded'): string {
  const source = AD_CONFIG.USE_TEST_ADS ? AD_CONFIG.TEST_IDS : AD_CONFIG.PRODUCTION_IDS;
  if (kind === 'banner') return source.androidBanner;
  if (kind === 'interstitial') return source.androidInterstitial;
  return source.androidRewarded;
}
