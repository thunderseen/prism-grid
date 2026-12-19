import './style.css';
import { CAT_ASSETS, pickCatQuip, type CatMood } from './assets/catMemes.ts';
import { soundEngine } from './audio/soundEngine.ts';
import { getTodayDateKey, PrismEngine } from './game/engine.ts';
import { PrismRenderer } from './game/renderer.ts';
import { THEMES } from './game/themes.ts';
import type { ClearResult, PlayerProfile, PowerUpType, ThemeId } from './game/types.ts';
import { monetization } from './services/monetization.ts';
import { loadClassicRun, loadProfile, saveClassicRun, saveProfile } from './services/storage.ts';
import { ModalController } from './ui/modals.ts';

const POWERUP_SHARD_COST: Record<PowerUpType, number> = {
  rotate: 25,
  blast: 40,
  refresh: 30,
};

interface MilestoneDef {
  id: string;
  label: string;
  shards: number;
  check: (result: ClearResult, score: number) => boolean;
}

const MILESTONES: MilestoneDef[] = [
  { id: 'first_clear', label: 'First Line Clear!', shards: 10, check: (r) => r.totalLines >= 1 },
  { id: 'double_combo', label: 'Double Combo!', shards: 15, check: (r) => r.totalLines >= 2 },
  { id: 'streak_3', label: 'Streak ×3 Fever!', shards: 20, check: (r) => r.newStreak >= 3 },
  { id: 'score_300', label: '300 Points Club!', shards: 20, check: (_r, score) => score >= 300 },
  { id: 'score_1000', label: '1,000 Point Legend!', shards: 35, check: (_r, score) => score >= 1000 },
];

class PrismGridApp {
  private profile: PlayerProfile;
  private engine: PrismEngine;
  private renderer: PrismRenderer;
  private modals: ModalController;
  private dailyVictoryShownThisRun = false;
  private toastTimer = 0;

  // DOM elements
  private brandCatIcon = document.getElementById('brand-cat-icon') as HTMLImageElement;
  private catCoachBtn = document.getElementById('cat-coach-btn') as HTMLButtonElement;
  private catAvatar = document.getElementById('cat-avatar') as HTMLImageElement;
  private catSpeech = document.getElementById('cat-speech')!;
  private catActionPill = document.getElementById('cat-action-pill')!;
  private milestoneToast = document.getElementById('milestone-toast')!;
  private milestoneToastText = document.getElementById('milestone-toast-text')!;

  private scoreEl = document.getElementById('current-score')!;
  private bestEl = document.getElementById('best-score')!;
  private leftStatLabelEl = document.getElementById('left-stat-label')!;
  private streakEl = document.getElementById('streak-val')!;
  private shardCountEl = document.getElementById('shard-count')!;
  private modeClassicBtn = document.getElementById('mode-classic-btn') as HTMLButtonElement;
  private modeDailyBtn = document.getElementById('mode-daily-btn') as HTMLButtonElement;
  private dailyDotEl = document.getElementById('daily-dot')!;
  private dailyProgressWrap = document.getElementById('daily-progress-wrap')!;
  private dailyBarFill = document.getElementById('daily-bar-fill')!;
  private dailyProgressText = document.getElementById('daily-progress-text')!;
  private soundBtn = document.getElementById('sound-btn') as HTMLButtonElement;
  private soundOnSvg = document.getElementById('sound-icon-on')!;
  private soundOffSvg = document.getElementById('sound-icon-off')!;
  private shopBtn = document.getElementById('shop-btn') as HTMLButtonElement;
  private menuBtn = document.getElementById('menu-btn') as HTMLButtonElement;
  private powerUpBanner = document.getElementById('powerup-banner')!;
  private powerUpBannerText = document.getElementById('powerup-banner-text')!;
  private powerUpCancelBtn = document.getElementById('powerup-cancel-btn') as HTMLButtonElement;

  private puBtns: Record<PowerUpType, HTMLButtonElement> = {
    rotate: document.getElementById('pu-rotate') as HTMLButtonElement,
    blast: document.getElementById('pu-blast') as HTMLButtonElement,
    refresh: document.getElementById('pu-refresh') as HTMLButtonElement,
  };

  private puBadges: Record<PowerUpType, HTMLElement> = {
    rotate: document.getElementById('pu-rotate-badge')!,
    blast: document.getElementById('pu-blast-badge')!,
    refresh: document.getElementById('pu-refresh-badge')!,
  };

  constructor() {
    this.profile = loadProfile();
    soundEngine.setEnabled(this.profile.soundEnabled);
    soundEngine.setHapticsEnabled(this.profile.hapticsEnabled);

    // Mount funny cat meme photo icons immediately (header + browser tab favicon)
    this.brandCatIcon.src = CAT_ASSETS.icon;
    const fav = document.getElementById('dynamic-favicon') as HTMLLinkElement | null;
    if (fav) fav.href = CAT_ASSETS.icon;

    this.modals = new ModalController(document.getElementById('modal-root')!);
    monetization.setPreviewHandler((_kind, rewardLabel) =>
      this.modals.showPreviewRewardedAd(rewardLabel)
    );

    this.engine = new PrismEngine(this.profile.completedDailyDates);
    const savedRun = loadClassicRun();
    this.engine.startClassic(savedRun);
    if (!this.engine.hasAnyValidMove()) {
      this.engine.startClassic(null);
      saveClassicRun(null);
    }

    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    const activeTheme = THEMES[this.profile.activeTheme] ?? THEMES.alabaster;
    this.applyThemeCss(this.profile.activeTheme);

    this.renderer = new PrismRenderer(canvas, this.engine, activeTheme, {
      onPiecePlaced: (result) => this.handlePiecePlaced(result),
      onPickup: () => {
        soundEngine.unlock();
        soundEngine.playPickup();
      },
      onInvalidDrop: () => soundEngine.playInvalid(),
      onRotatePieceTapped: (trayIndex) => this.executeRotate(trayIndex),
      onBlastTargetTapped: (row, col) => this.executeBlast(row, col),
    });

    // Enable zero-friction visual tutorial hand for brand-new players
    if (!this.profile.tutorialCompleted && this.engine.score === 0) {
      this.renderer.setTutorialActive(true);
      this.setCatReaction('smug', 'Drag the glowing block onto the board!');
    } else {
      this.setCatReaction('smug', pickCatQuip('smug'));
    }

    this.bindUi();
    this.bindKeyboard();
    this.syncHud();

    void monetization.init(this.profile.adsRemoved).then(() => {
      monetization.notifyGameplayStart();
    });
  }

  private setCatReaction(mood: CatMood, text: string): void {
    this.catAvatar.src = CAT_ASSETS[mood];
    this.catSpeech.textContent = text;
    this.catAvatar.classList.remove('pop');
    void this.catAvatar.offsetWidth;
    this.catAvatar.classList.add('pop');
  }

  private showMilestoneToast(text: string): void {
    this.milestoneToastText.textContent = text;
    this.milestoneToast.classList.remove('hidden');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.milestoneToast.classList.add('hidden');
    }, 2800);
  }

  private hasDailyCatGiftReady(): boolean {
    return this.profile.lastCatGiftDate !== getTodayDateKey();
  }

  private handleCatCoachClick(): void {
    soundEngine.unlock();
    soundEngine.playMeow();

    // Daily Free Cat Gift on first tap of the day!
    if (this.hasDailyCatGiftReady()) {
      this.profile.lastCatGiftDate = getTodayDateKey();
      this.profile.shards += 25;
      saveProfile(this.profile);
      soundEngine.playMilestone();
      this.setCatReaction('hype', 'Daily Cat Gift claimed! +25 ◆ Shards for you!');
      this.showMilestoneToast('Daily Cat Gift · +25 ◆ Shards');
      this.syncHud();
      return;
    }

    // Otherwise flash a beginner-friendly Smart Move Hint right on the board!
    const hint = this.engine.findSmartHint();
    if (hint) {
      this.renderer.showSmartHint(hint);
      if (hint.clearsLines > 0) {
        this.setCatReaction('hype', `Ooh! Drop that piece there to clear ${hint.clearsLines} line${hint.clearsLines > 1 ? 's' : ''}!`);
      } else {
        this.setCatReaction('smug', 'Try dropping the highlighted piece right there!');
      }
    } else {
      this.setCatReaction('sweat', 'Tight board! Try Rotate, Blast 3×3, or Swap Tray.');
    }
  }

  private applyThemeCss(themeId: ThemeId): void {
    const t = THEMES[themeId] ?? THEMES.alabaster;
    const root = document.documentElement;
    root.style.setProperty('--pg-bg', t.pageBg);
    root.style.setProperty('--pg-bg-end', t.pageBgEnd);
    root.style.setProperty('--pg-surface', t.surface);
    root.style.setProperty('--pg-surface-raised', t.surfaceRaised);
    root.style.setProperty('--pg-border', t.surfaceBorder);
    root.style.setProperty('--pg-text', t.textPrimary);
    root.style.setProperty('--pg-muted', t.textMuted);
    root.style.setProperty('--pg-accent', t.accent);
    root.style.setProperty('--pg-accent-text', t.accentText);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', t.pageBg);
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1') this.renderer.selectTrayIndex(0);
      if (e.key === '2') this.renderer.selectTrayIndex(1);
      if (e.key === '3') this.renderer.selectTrayIndex(2);
      if (e.key.toLowerCase() === 'r') this.handlePowerUpClick('rotate');
      if (e.key.toLowerCase() === 'b') this.handlePowerUpClick('blast');
      if (e.key.toLowerCase() === 's') this.handlePowerUpClick('refresh');
      if (e.key.toLowerCase() === 'h') this.handleCatCoachClick();
      if (e.key.toLowerCase() === 'm') this.soundBtn.click();
      if (e.key === 'Escape') this.clearPowerUpMode();
    });
  }

  private bindUi(): void {
    this.catCoachBtn.onclick = () => this.handleCatCoachClick();

    this.modeClassicBtn.onclick = () => {
      soundEngine.unlock();
      soundEngine.playUiTap();
      if (this.engine.mode === 'classic') return;
      this.clearPowerUpMode();
      this.engine.startClassic(loadClassicRun());
      if (!this.engine.hasAnyValidMove()) {
        this.engine.startClassic(null);
      }
      this.renderer.triggerTrayEntrance();
      this.setCatReaction('smug', 'Back to Classic! Beat your high score!');
      this.syncHud();
    };

    this.modeDailyBtn.onclick = () => {
      soundEngine.unlock();
      soundEngine.playUiTap();
      if (this.engine.mode === 'daily') return;
      saveClassicRun(this.engine.exportClassicRun());
      this.clearPowerUpMode();
      this.dailyVictoryShownThisRun = false;
      this.engine.startDaily(this.profile.completedDailyDates);
      this.renderer.triggerTrayEntrance();
      this.setCatReaction('hype', `Daily Challenge! Reach ${this.engine.dailyInfo.targetScore} for +60 ◆!`);
      this.syncHud();
    };

    this.soundBtn.onclick = () => {
      this.profile.soundEnabled = !this.profile.soundEnabled;
      soundEngine.setEnabled(this.profile.soundEnabled);
      if (this.profile.soundEnabled) {
        soundEngine.unlock();
        soundEngine.playUiTap();
      }
      saveProfile(this.profile);
      this.syncHud();
    };

    this.shopBtn.onclick = () => {
      soundEngine.unlock();
      soundEngine.playUiTap();
      this.openShopModal();
    };

    this.menuBtn.onclick = () => {
      soundEngine.unlock();
      soundEngine.playUiTap();
      this.modals.showSettings(this.profile, {
        onToggleSound: () => {
          this.profile.soundEnabled = !this.profile.soundEnabled;
          soundEngine.setEnabled(this.profile.soundEnabled);
          saveProfile(this.profile);
          this.syncHud();
        },
        onToggleHaptics: () => {
          this.profile.hapticsEnabled = !this.profile.hapticsEnabled;
          soundEngine.setHapticsEnabled(this.profile.hapticsEnabled);
          saveProfile(this.profile);
        },
        onRestartGame: () => this.restartCurrentMode(),
        onReplayTutorial: () => {
          const hint = this.engine.findSmartHint();
          if (hint) {
            this.renderer.showSmartHint(hint);
            this.setCatReaction('smug', 'Drop the glowing block on the dashed target!');
          }
        },
      });
    };

    this.powerUpCancelBtn.onclick = () => {
      soundEngine.playUiTap();
      this.clearPowerUpMode();
    };

    (['rotate', 'blast', 'refresh'] as PowerUpType[]).forEach((type) => {
      this.puBtns[type].onclick = () => {
        soundEngine.unlock();
        soundEngine.playUiTap();
        this.handlePowerUpClick(type);
      };
    });
  }

  private openShopModal(): void {
    this.modals.showShop(this.profile, {
      onSelectTheme: (themeId) => {
        this.profile.activeTheme = themeId;
        this.applyThemeCss(themeId);
        this.renderer.setTheme(THEMES[themeId]);
        saveProfile(this.profile);
        soundEngine.playRotate();
        this.setCatReaction('smug', `${THEMES[themeId].name} looks SO clean!`);
      },
      onUnlockTheme: (themeId) => {
        const theme = THEMES[themeId];
        if (this.profile.shards < theme.cost) {
          soundEngine.playInvalid();
          return;
        }
        this.profile.shards -= theme.cost;
        if (!this.profile.unlockedThemes.includes(themeId)) {
          this.profile.unlockedThemes.push(themeId);
        }
        this.profile.activeTheme = themeId;
        this.applyThemeCss(themeId);
        this.renderer.setTheme(theme);
        saveProfile(this.profile);
        soundEngine.playFanfare();
        this.setCatReaction('hype', `Unlocked ${theme.name}! Drip check passed!`);
        this.syncHud();
        this.openShopModal();
      },
      onEarnFreeShards: async () => {
        const granted = await monetization.showRewardedAd('+40 ◆ Shards');
        if (granted) {
          this.profile.shards += 40;
          saveProfile(this.profile);
          soundEngine.playFanfare();
          this.setCatReaction('hype', 'Rich cat energy! +40 ◆ Shards added!');
          this.syncHud();
          this.openShopModal();
        }
      },
      onToggleRemoveAdsDemo: () => {
        this.profile.adsRemoved = !this.profile.adsRemoved;
        monetization.setAdsRemoved(this.profile.adsRemoved);
        saveProfile(this.profile);
        soundEngine.playUiTap();
        this.openShopModal();
      },
    });
  }

  private handlePowerUpClick(type: PowerUpType): void {
    if (this.renderer.getActivePowerUp() === type) {
      this.clearPowerUpMode();
      return;
    }

    if (this.profile.powerUps[type] <= 0) {
      this.clearPowerUpMode();
      this.modals.showPowerUpRefill(type, POWERUP_SHARD_COST[type], this.profile.shards, {
        onBuyWithShards: () => {
          const cost = POWERUP_SHARD_COST[type];
          if (this.profile.shards < cost) return;
          this.profile.shards -= cost;
          this.profile.powerUps[type] += 2;
          saveProfile(this.profile);
          soundEngine.playFanfare();
          this.setCatReaction('hype', '+2 power-ups ready! Let’s clutch this!');
          this.syncHud();
        },
        onWatchAd: async () => {
          const ok = await monetization.showRewardedAd(`+2 ${type.toUpperCase()} Charges`);
          if (ok) {
            this.profile.powerUps[type] += 2;
            saveProfile(this.profile);
            soundEngine.playFanfare();
            this.setCatReaction('hype', '+2 free charges unlocked! Clutch time!');
            this.syncHud();
          }
        },
      });
      return;
    }

    if (type === 'refresh') {
      this.profile.powerUps.refresh -= 1;
      this.engine.refreshTray();
      this.renderer.triggerTrayEntrance();
      soundEngine.playRotate();
      saveProfile(this.profile);
      this.persistRun();
      this.setCatReaction('smug', 'Fresh pieces dealt! Much better.');
      this.syncHud();
      return;
    }

    this.renderer.setActivePowerUp(type);
    this.powerUpBanner.classList.remove('hidden');
    this.powerUpBannerText.textContent =
      type === 'rotate'
        ? 'Tap any tray piece to rotate 90°'
        : 'Tap anywhere on the board to blast 3×3';
    this.syncHud();
  }

  private clearPowerUpMode(): void {
    this.renderer.setActivePowerUp(null);
    this.powerUpBanner.classList.add('hidden');
    this.syncHud();
  }

  private executeRotate(trayIndex: number): void {
    if (this.profile.powerUps.rotate <= 0) {
      this.clearPowerUpMode();
      return;
    }
    if (this.engine.rotateTrayPiece(trayIndex)) {
      this.profile.powerUps.rotate -= 1;
      soundEngine.playRotate();
      saveProfile(this.profile);
      this.persistRun();
      this.clearPowerUpMode();
      this.setCatReaction('smug', 'Rotated 90°! Smooth fit.');
      this.checkGameOver();
    }
  }

  private executeBlast(row: number, col: number): void {
    if (this.profile.powerUps.blast <= 0) {
      this.clearPowerUpMode();
      return;
    }
    const cleared = this.engine.blastArea(row, col);
    this.profile.powerUps.blast -= 1;
    soundEngine.playBlast();
    this.renderer.spawnBlastEffect(row, col, cleared);
    saveProfile(this.profile);
    this.persistRun();
    this.clearPowerUpMode();
    this.setCatReaction('hype', 'KABOOM!! Breathing room restored!');
  }

  private checkMilestones(result: ClearResult): void {
    for (const m of MILESTONES) {
      if (this.profile.unlockedMilestones.includes(m.id)) continue;
      if (m.check(result, this.engine.score)) {
        this.profile.unlockedMilestones.push(m.id);
        this.profile.shards += m.shards;
        soundEngine.playMilestone();
        this.showMilestoneToast(`${m.label} +${m.shards} ◆`);
        break; // Show one crisp reward toast at a time
      }
    }
  }

  private handlePiecePlaced(result: ClearResult): void {
    // Complete guided first-time tutorial on first drop
    if (!this.profile.tutorialCompleted) {
      this.profile.tutorialCompleted = true;
      this.renderer.setTutorialActive(false);
      this.setCatReaction('hype', 'Nice!! Fill a whole row or column to blast it!');
    }

    if (result.totalLines > 0) {
      soundEngine.playClear(result.totalLines, result.newStreak);
      this.profile.totalLinesCleared += result.totalLines;
      if (result.totalLines >= 2 || result.isAllClear) {
        monetization.notifyHappyTime();
        this.setCatReaction('hype', pickCatQuip('hype'));
      } else {
        this.setCatReaction('hype', result.newStreak >= 2 ? `Streak ×${result.newStreak}!! Keep going!` : 'Clean line clear! So satisfying!');
      }
    } else {
      soundEngine.playPlace();
      const fill = this.engine.getFillRatio();
      if (fill >= 0.6) {
        this.setCatReaction('sweat', pickCatQuip('sweat'));
      } else if (this.engine.score > 10 && Math.random() < 0.35) {
        this.setCatReaction('smug', pickCatQuip('smug'));
      }
    }

    if (result.shardsEarned > 0) {
      this.profile.shards += result.shardsEarned;
    }

    if (this.engine.mode === 'classic' && this.engine.score > this.profile.bestScore) {
      this.profile.bestScore = this.engine.score;
    }

    this.checkMilestones(result);

    // Check Daily Challenge completion
    if (
      this.engine.mode === 'daily' &&
      !this.dailyVictoryShownThisRun &&
      this.engine.isDailyGoalMet()
    ) {
      this.dailyVictoryShownThisRun = true;
      const today = getTodayDateKey();
      const firstTimeToday = !this.profile.completedDailyDates.includes(today);
      if (firstTimeToday) {
        this.profile.completedDailyDates.push(today);
        this.profile.dailyStreak += 1;
        this.profile.shards += this.engine.dailyInfo.rewardShards;
        this.engine.dailyInfo.completed = true;
      }
      saveProfile(this.profile);
      soundEngine.playFanfare();
      monetization.notifyHappyTime();
      this.setCatReaction('hype', 'DAILY CROWN!! You crushed today’s board!');
      this.syncHud();

      window.setTimeout(() => {
        this.modals.showDailyVictory(this.engine.dailyInfo, this.engine.score, this.profile.dailyStreak, {
          onKeepPlaying: () => {},
          onBackToClassic: () => this.modeClassicBtn.click(),
        });
      }, 420);
      return;
    }

    saveProfile(this.profile);
    this.persistRun();
    this.syncHud(true);
    this.checkGameOver();
  }

  private checkGameOver(): void {
    if (this.engine.hasAnyValidMove()) return;

    monetization.notifyGameplayStop();
    soundEngine.playGameOver();
    this.setCatReaction('cry', pickCatQuip('cry'));

    const isNewBest =
      this.engine.mode === 'classic' &&
      this.engine.score > 0 &&
      this.engine.score >= this.profile.bestScore;

    this.profile.gamesPlayed += 1;
    saveProfile(this.profile);

    window.setTimeout(() => {
      this.modals.showGameOver({
        score: this.engine.score,
        bestScore: this.profile.bestScore,
        isNewBest,
        shardsEarned: this.engine.shardsEarnedThisRun,
        canRevive: !this.engine.reviveUsed,
        playerShards: this.profile.shards,
        onReviveAd: async () => {
          const ok = await monetization.showRewardedAd('Clear Center & Continue');
          if (ok) {
            this.performRevive();
          }
        },
        onReviveShards: () => {
          if (this.profile.shards < 45) return;
          this.profile.shards -= 45;
          saveProfile(this.profile);
          this.performRevive();
        },
        onDoubleShardsAd: async () => {
          const bonus = this.engine.shardsEarnedThisRun;
          const ok = await monetization.showRewardedAd(`+${bonus} ◆ Bonus Shards`);
          if (ok) {
            this.profile.shards += bonus;
            saveProfile(this.profile);
            soundEngine.playFanfare();
            this.syncHud();
          }
        },
        onRestart: () => {
          void monetization.maybeShowInterstitial().finally(() => {
            this.restartCurrentMode();
          });
        },
      });
    }, 360);
  }

  private performRevive(): void {
    const cleared = this.engine.applyRevive();
    this.renderer.spawnCellBurst(cleared, 'REVIVED!', 'CENTER CLEARED');
    this.renderer.triggerShake(6, 0.2);
    soundEngine.playFanfare();
    monetization.notifyGameplayStart();
    this.setCatReaction('hype', 'WE ARE SO BACK!! Center cleared!');
    this.persistRun();
    this.syncHud();
  }

  private restartCurrentMode(): void {
    this.clearPowerUpMode();
    if (this.engine.mode === 'daily') {
      this.dailyVictoryShownThisRun = false;
      this.engine.startDaily(this.profile.completedDailyDates);
      this.setCatReaction('smug', `Fresh Daily attempt! Target: ${this.engine.dailyInfo.targetScore}`);
    } else {
      this.engine.startClassic(null);
      saveClassicRun(null);
      this.setCatReaction('smug', 'Clean slate! Let’s beat that high score!');
    }
    this.renderer.triggerTrayEntrance();
    monetization.notifyGameplayStart();
    this.syncHud();
  }

  private persistRun(): void {
    if (this.engine.mode === 'classic') {
      saveClassicRun(this.engine.exportClassicRun());
    }
  }

  private syncHud(bumpScore = false): void {
    this.scoreEl.textContent = this.engine.score.toLocaleString();
    if (bumpScore) {
      this.scoreEl.classList.remove('bump');
      void this.scoreEl.offsetWidth;
      this.scoreEl.classList.add('bump');
      window.setTimeout(() => this.scoreEl.classList.remove('bump'), 160);
    }

    this.shardCountEl.textContent = this.profile.shards.toLocaleString();

    if (this.hasDailyCatGiftReady()) {
      this.catActionPill.textContent = 'GIFT +25◆';
      this.catActionPill.classList.add('is-gift');
    } else {
      this.catActionPill.textContent = 'HINT';
      this.catActionPill.classList.remove('is-gift');
    }

    const isDaily = this.engine.mode === 'daily';
    this.modeClassicBtn.classList.toggle('is-active', !isDaily);
    this.modeDailyBtn.classList.toggle('is-active', isDaily);
    this.dailyDotEl.classList.toggle('is-done', this.engine.dailyInfo.completed);

    if (isDaily) {
      this.leftStatLabelEl.textContent = 'GOAL';
      this.bestEl.textContent = this.engine.dailyInfo.targetScore.toLocaleString();
      this.dailyProgressWrap.classList.remove('hidden');
      const pct = Math.min(100, Math.round((this.engine.score / this.engine.dailyInfo.targetScore) * 100));
      this.dailyBarFill.style.width = `${pct}%`;
      this.dailyProgressText.textContent = `${this.engine.score} / ${this.engine.dailyInfo.targetScore}`;
    } else {
      this.leftStatLabelEl.textContent = 'BEST';
      this.bestEl.textContent = this.profile.bestScore.toLocaleString();
      this.dailyProgressWrap.classList.add('hidden');
    }

    if (this.engine.streak >= 2) {
      this.streakEl.textContent = `×${this.engine.streak}`;
      this.streakEl.classList.add('is-hot');
    } else {
      this.streakEl.textContent = '—';
      this.streakEl.classList.remove('is-hot');
    }

    this.soundOnSvg.classList.toggle('hidden', !this.profile.soundEnabled);
    this.soundOffSvg.classList.toggle('hidden', this.profile.soundEnabled);

    const activePu = this.renderer.getActivePowerUp();
    (['rotate', 'blast', 'refresh'] as PowerUpType[]).forEach((type) => {
      const count = this.profile.powerUps[type];
      const badge = this.puBadges[type];
      this.puBtns[type].classList.toggle('is-active', activePu === type);
      if (count > 0) {
        badge.textContent = String(count);
        badge.classList.remove('is-ad');
      } else {
        badge.textContent = '+AD';
        badge.classList.add('is-ad');
      }
    });
  }
}

new PrismGridApp();
