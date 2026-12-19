import { Capacitor } from '@capacitor/core';
import { soundEngine } from '../audio/soundEngine.ts';
import { AD_CONFIG, getAdUnitId } from './adConfig.ts';

export type RuntimePlatform = 'android-admob' | 'crazygames' | 'poki' | 'web-preview';

interface CrazyGamesSDK {
  init?: () => Promise<void>;
  ad?: {
    requestAd: (
      type: 'midgame' | 'rewarded',
      callbacks: {
        adStarted?: () => void;
        adFinished?: () => void;
        adError?: (error: unknown) => void;
      }
    ) => void;
  };
  game?: {
    gameplayStart?: () => void;
    gameplayStop?: () => void;
    happytime?: () => void;
  };
}

interface PokiSDK {
  init?: () => Promise<void>;
  gameLoadingFinished?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  commercialBreak?: () => Promise<void>;
  rewardedBreak?: () => Promise<boolean>;
}

declare global {
  interface Window {
    CrazyGames?: { SDK?: CrazyGamesSDK };
    PokiSDK?: PokiSDK;
  }
}

export type PreviewAdHandler = (
  kind: 'rewarded' | 'interstitial',
  rewardLabel: string
) => Promise<boolean>;

class MonetizationService {
  private platform: RuntimePlatform = 'web-preview';
  private initialized = false;
  private adsRemoved = false;
  private bannerVisible = false;
  private gamesSinceInterstitial = 0;
  private lastInterstitialAt = 0;
  private previewHandler: PreviewAdHandler | null = null;

  public getPlatform(): RuntimePlatform {
    return this.platform;
  }

  public getPlatformLabel(): string {
    switch (this.platform) {
      case 'android-admob':
        return AD_CONFIG.USE_TEST_ADS ? 'Android AdMob (Test Mode)' : 'Android AdMob Live';
      case 'crazygames':
        return 'CrazyGames SDK';
      case 'poki':
        return 'Poki SDK';
      default:
        return 'Web Portal / Preview';
    }
  }

  public setPreviewHandler(handler: PreviewAdHandler): void {
    this.previewHandler = handler;
  }

  public setAdsRemoved(removed: boolean): void {
    this.adsRemoved = removed;
    if (removed && this.bannerVisible) {
      void this.hideBanner();
    }
  }

  public async init(adsRemoved: boolean): Promise<void> {
    this.adsRemoved = adsRemoved;
    if (this.initialized) return;
    this.initialized = true;

    if (Capacitor.isNativePlatform()) {
      this.platform = 'android-admob';
      await this.initAdMob();
      return;
    }

    if (typeof window !== 'undefined' && window.CrazyGames?.SDK) {
      this.platform = 'crazygames';
      try {
        await window.CrazyGames.SDK.init?.();
      } catch {
        // SDK continues safely
      }
      return;
    }

    if (typeof window !== 'undefined' && window.PokiSDK) {
      this.platform = 'poki';
      try {
        await window.PokiSDK.init?.();
        window.PokiSDK.gameLoadingFinished?.();
      } catch {
        // SDK continues safely
      }
      return;
    }

    this.platform = 'web-preview';
  }

  private async initAdMob(): Promise<void> {
    try {
      const { AdMob } = await import('@capacitor-community/admob');
      await AdMob.initialize({
        initializeForTesting: AD_CONFIG.USE_TEST_ADS,
      });
      if (!this.adsRemoved) {
        await this.showBanner();
      }
      // Preload first interstitial & rewarded ad in background
      void this.prepareAndroidInterstitial();
      void this.prepareAndroidRewarded();
    } catch {
      // Safe fallback if plugin unavailable
    }
  }

  public async showBanner(): Promise<void> {
    if (this.adsRemoved || this.platform !== 'android-admob' || this.bannerVisible) return;
    try {
      const { AdMob, BannerAdPosition, BannerAdSize } = await import('@capacitor-community/admob');
      await AdMob.showBanner({
        adId: getAdUnitId('banner'),
        adSize: BannerAdSize.ADAPTIVE_BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: AD_CONFIG.USE_TEST_ADS,
      });
      this.bannerVisible = true;
      document.body.classList.add('has-native-banner');
    } catch {
      // Banner optional
    }
  }

  public async hideBanner(): Promise<void> {
    if (this.platform !== 'android-admob' || !this.bannerVisible) return;
    try {
      const { AdMob } = await import('@capacitor-community/admob');
      await AdMob.removeBanner();
      this.bannerVisible = false;
      document.body.classList.remove('has-native-banner');
    } catch {
      // Ignore
    }
  }

  private async prepareAndroidInterstitial(): Promise<void> {
    try {
      const { AdMob } = await import('@capacitor-community/admob');
      await AdMob.prepareInterstitial({
        adId: getAdUnitId('interstitial'),
        isTesting: AD_CONFIG.USE_TEST_ADS,
      });
    } catch {
      // Will retry on demand
    }
  }

  private async prepareAndroidRewarded(): Promise<void> {
    try {
      const { AdMob } = await import('@capacitor-community/admob');
      await AdMob.prepareRewardVideoAd({
        adId: getAdUnitId('rewarded'),
        isTesting: AD_CONFIG.USE_TEST_ADS,
      });
    } catch {
      // Will retry on demand
    }
  }

  public notifyGameplayStart(): void {
    try {
      window.CrazyGames?.SDK?.game?.gameplayStart?.();
      window.PokiSDK?.gameplayStart?.();
    } catch {
      // Ignore
    }
  }

  public notifyGameplayStop(): void {
    try {
      window.CrazyGames?.SDK?.game?.gameplayStop?.();
      window.PokiSDK?.gameplayStop?.();
    } catch {
      // Ignore
    }
  }

  public notifyHappyTime(): void {
    try {
      window.CrazyGames?.SDK?.game?.happytime?.();
    } catch {
      // Ignore
    }
  }

  /**
   * Shows a gentle interstitial between rounds only after cooldown & minimum rounds.
   */
  public async maybeShowInterstitial(): Promise<void> {
    if (this.adsRemoved) return;
    this.gamesSinceInterstitial += 1;
    const now = Date.now();
    if (
      this.gamesSinceInterstitial < AD_CONFIG.INTERSTITIAL_MIN_GAMES ||
      now - this.lastInterstitialAt < AD_CONFIG.INTERSTITIAL_COOLDOWN_MS
    ) {
      return;
    }

    this.gamesSinceInterstitial = 0;
    this.lastInterstitialAt = now;

    if (this.platform === 'android-admob') {
      soundEngine.setAdMuted(true);
      try {
        const { AdMob } = await import('@capacitor-community/admob');
        await AdMob.showInterstitial();
      } catch {
        // Ignore if ad wasn't loaded
      } finally {
        soundEngine.setAdMuted(false);
        void this.prepareAndroidInterstitial();
      }
      return;
    }

    if (this.platform === 'crazygames' && window.CrazyGames?.SDK?.ad) {
      await new Promise<void>((resolve) => {
        soundEngine.setAdMuted(true);
        window.CrazyGames?.SDK?.ad?.requestAd('midgame', {
          adFinished: () => {
            soundEngine.setAdMuted(false);
            resolve();
          },
          adError: () => {
            soundEngine.setAdMuted(false);
            resolve();
          },
        });
      });
      return;
    }

    if (this.platform === 'poki' && window.PokiSDK?.commercialBreak) {
      soundEngine.setAdMuted(true);
      try {
        await window.PokiSDK.commercialBreak();
      } finally {
        soundEngine.setAdMuted(false);
      }
    }
  }

  /**
   * Plays an opt-in Rewarded Video Ad. Returns true ONLY if the player completed it.
   */
  public async showRewardedAd(rewardLabel: string): Promise<boolean> {
    if (this.platform === 'android-admob') {
      soundEngine.setAdMuted(true);
      try {
        const { AdMob, RewardAdPluginEvents } = await import('@capacitor-community/admob');
        let rewarded = false;
        const rewardListener = await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
          rewarded = true;
        });
        try {
          await AdMob.prepareRewardVideoAd({
            adId: getAdUnitId('rewarded'),
            isTesting: AD_CONFIG.USE_TEST_ADS,
          });
          await AdMob.showRewardVideoAd();
        } finally {
          await rewardListener.remove();
          void this.prepareAndroidRewarded();
        }
        return rewarded;
      } catch {
        return false;
      } finally {
        soundEngine.setAdMuted(false);
      }
    }

    if (this.platform === 'crazygames' && window.CrazyGames?.SDK?.ad) {
      return await new Promise<boolean>((resolve) => {
        soundEngine.setAdMuted(true);
        window.CrazyGames?.SDK?.ad?.requestAd('rewarded', {
          adFinished: () => {
            soundEngine.setAdMuted(false);
            resolve(true);
          },
          adError: () => {
            soundEngine.setAdMuted(false);
            resolve(false);
          },
        });
      });
    }

    if (this.platform === 'poki' && window.PokiSDK?.rewardedBreak) {
      soundEngine.setAdMuted(true);
      try {
        return await window.PokiSDK.rewardedBreak();
      } catch {
        return false;
      } finally {
        soundEngine.setAdMuted(false);
      }
    }

    // Standalone web / itch.io / local preview mode
    if (this.previewHandler) {
      soundEngine.setAdMuted(true);
      try {
        return await this.previewHandler('rewarded', rewardLabel);
      } finally {
        soundEngine.setAdMuted(false);
      }
    }
    return true;
  }
}

export const monetization = new MonetizationService();
