import { CAT_ASSETS } from '../assets/catMemes.ts';
import { THEME_ORDER, THEMES } from '../game/themes.ts';
import type { DailyChallengeInfo, PlayerProfile, PowerUpType, ThemeId } from '../game/types.ts';
import { monetization } from '../services/monetization.ts';

export class ModalController {
  private root: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  public close(): void {
    this.root.classList.add('hidden');
    this.root.innerHTML = '';
  }

  private open(html: string, dismissible = true): HTMLElement {
    this.root.innerHTML = `<div class="modal-card">${html}</div>`;
    this.root.classList.remove('hidden');

    this.root.onclick = (e) => {
      if (dismissible && e.target === this.root) {
        this.close();
      }
    };
    this.root.querySelectorAll<HTMLButtonElement>('[data-close-modal]').forEach((btn) => {
      btn.onclick = () => this.close();
    });
    return this.root.querySelector('.modal-card') as HTMLElement;
  }

  /** Simulated 3-second Rewarded Ad Sheet for Web Preview / itch.io testing */
  public showPreviewRewardedAd(rewardLabel: string): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const card = this.open(
        `
        <div class="modal-header">
          <div>
            <span class="tag-badge">REWARDED AD PREVIEW</span>
            <h2 class="modal-title" style="margin-top:6px;">Unlocking ${rewardLabel}</h2>
            <p class="modal-sub">Completing short sponsor clip...</p>
          </div>
        </div>
        <div class="ad-progress-track">
          <div id="ad-sim-fill" class="ad-progress-fill"></div>
        </div>
        <p id="ad-sim-countdown" class="modal-sub tabular" style="text-align:center;margin-bottom:14px;">Reward ready in 3s</p>
        <div class="ad-note">
          Live AdMob, CrazyGames, and Poki video ads automatically replace this preview screen when published to those platforms.
        </div>
        <div class="btn-stack">
          <button id="ad-sim-claim" class="btn-primary" type="button" disabled>Waiting for reward...</button>
          <button id="ad-sim-cancel" class="btn-ghost" type="button">Cancel (no reward)</button>
        </div>
        `,
        false
      );

      const fill = card.querySelector<HTMLElement>('#ad-sim-fill')!;
      const countdown = card.querySelector<HTMLElement>('#ad-sim-countdown')!;
      const claimBtn = card.querySelector<HTMLButtonElement>('#ad-sim-claim')!;
      const cancelBtn = card.querySelector<HTMLButtonElement>('#ad-sim-cancel')!;

      const durationMs = 2800;
      const start = performance.now();
      let settled = false;

      const finish = (granted: boolean) => {
        if (settled) return;
        settled = true;
        clearInterval(timer);
        this.close();
        resolve(granted);
      };

      const timer = window.setInterval(() => {
        const elapsed = performance.now() - start;
        const pct = Math.min(100, (elapsed / durationMs) * 100);
        fill.style.width = `${pct}%`;
        const secsLeft = Math.max(0, Math.ceil((durationMs - elapsed) / 1000));
        if (elapsed >= durationMs) {
          clearInterval(timer);
          countdown.textContent = 'Reward unlocked!';
          claimBtn.disabled = false;
          claimBtn.textContent = `Claim ${rewardLabel}`;
          cancelBtn.classList.add('hidden');
        } else {
          countdown.textContent = `Reward ready in ${secsLeft}s`;
        }
      }, 80);

      claimBtn.onclick = () => finish(true);
      cancelBtn.onclick = () => finish(false);
    });
  }

  public showShop(
    profile: PlayerProfile,
    handlers: {
      onSelectTheme: (themeId: ThemeId) => void;
      onUnlockTheme: (themeId: ThemeId) => void;
      onEarnFreeShards: () => Promise<void>;
      onToggleRemoveAdsDemo: () => void;
    }
  ): void {
    const themeCards = THEME_ORDER.map((id) => {
      const t = THEMES[id];
      const unlocked = profile.unlockedThemes.includes(id);
      const active = profile.activeTheme === id;
      const canAfford = profile.shards >= t.cost;

      let btnHtml = '';
      if (active) {
        btnHtml = `<button class="theme-action active" type="button" disabled>Equipped</button>`;
      } else if (unlocked) {
        btnHtml = `<button class="theme-action equip" type="button" data-equip="${id}">Use</button>`;
      } else {
        btnHtml = `<button class="theme-action buy" type="button" data-buy="${id}" ${canAfford ? '' : 'style="opacity:0.55"'}>◆ ${t.cost}</button>`;
      }

      return `
        <div class="theme-row ${active ? 'is-selected' : ''}">
          <div class="theme-swatches" style="background:${t.boardFrame};border:1px solid ${t.surfaceBorder};">
            <span style="background:${t.tiles.coral.mid}"></span>
            <span style="background:${t.tiles.amber.mid}"></span>
            <span style="background:${t.tiles.jade.mid}"></span>
            <span style="background:${t.tiles.ocean.mid}"></span>
          </div>
          <div class="theme-meta">
            <strong>${t.name}</strong>
            <span>${t.subtitle}</span>
          </div>
          ${btnHtml}
        </div>
      `;
    }).join('');

    const card = this.open(`
      <div class="modal-header">
        <div>
          <h2 class="modal-title">Prism Studio</h2>
          <p class="modal-sub">Unlock ceramic board themes with Prism Shards (◆ ${profile.shards})</p>
        </div>
        <button class="modal-close" type="button" data-close-modal aria-label="Close">×</button>
      </div>
      <div class="theme-list">${themeCards}</div>
      <div class="btn-stack">
        <button id="shop-watch-shards" class="btn-primary" type="button">
          ▶ Watch Short Ad for +40 ◆ Shards
        </button>
        <button id="shop-noads-btn" class="btn-secondary" type="button">
          ${profile.adsRemoved ? '✓ Ad-Free Pass Active' : 'Remove Banner & Interstitial Ads (IAP Hook)'}
        </button>
      </div>
    `);

    card.querySelectorAll<HTMLButtonElement>('[data-equip]').forEach((btn) => {
      btn.onclick = () => {
        handlers.onSelectTheme(btn.dataset.equip as ThemeId);
        this.close();
      };
    });

    card.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((btn) => {
      btn.onclick = () => {
        const themeId = btn.dataset.buy as ThemeId;
        handlers.onUnlockTheme(themeId);
      };
    });

    card.querySelector<HTMLButtonElement>('#shop-watch-shards')!.onclick = async () => {
      await handlers.onEarnFreeShards();
    };

    card.querySelector<HTMLButtonElement>('#shop-noads-btn')!.onclick = () => {
      handlers.onToggleRemoveAdsDemo();
    };
  }

  public showPowerUpRefill(
    type: PowerUpType,
    shardCost: number,
    playerShards: number,
    handlers: {
      onBuyWithShards: () => void;
      onWatchAd: () => Promise<void>;
    }
  ): void {
    const names: Record<PowerUpType, string> = {
      rotate: 'Rotate Piece',
      blast: '3×3 Prism Blast',
      refresh: 'Swap Tray',
    };
    const label = names[type];
    const canAfford = playerShards >= shardCost;

    const card = this.open(`
      <div class="modal-header">
        <div>
          <h2 class="modal-title">Refill ${label}</h2>
          <p class="modal-sub">Get +2 charges right away and keep your combo alive.</p>
        </div>
        <button class="modal-close" type="button" data-close-modal aria-label="Close">×</button>
      </div>
      <div class="btn-stack">
        <button id="refill-ad-btn" class="btn-primary" type="button">
          ▶ Watch Short Ad (+2 Free Charges)
        </button>
        <button id="refill-shard-btn" class="btn-secondary" type="button" ${canAfford ? '' : 'disabled'}>
          Spend ◆ ${shardCost} Shards (You have ◆ ${playerShards})
        </button>
      </div>
    `);

    card.querySelector<HTMLButtonElement>('#refill-ad-btn')!.onclick = async () => {
      await handlers.onWatchAd();
    };

    card.querySelector<HTMLButtonElement>('#refill-shard-btn')!.onclick = () => {
      handlers.onBuyWithShards();
      this.close();
    };
  }

  public showGameOver(params: {
    score: number;
    bestScore: number;
    isNewBest: boolean;
    shardsEarned: number;
    canRevive: boolean;
    playerShards: number;
    onReviveAd: () => Promise<void>;
    onReviveShards: () => void;
    onDoubleShardsAd: () => Promise<void>;
    onRestart: () => void;
  }): void {
    const reviveCost = 45;
    const canAffordRevive = params.playerShards >= reviveCost;
    const reviveBlock = params.canRevive
      ? `
        <button id="go-revive-ad" class="btn-primary" type="button">
          ▶ Clear Center &amp; Continue (Free Ad)
        </button>
        <button id="go-revive-shards" class="btn-secondary" type="button" ${canAffordRevive ? '' : 'disabled'}>
          Revive with ◆ ${reviveCost} Shards
        </button>
      `
      : '';

    const doubleShardsBlock =
      params.shardsEarned > 0
        ? `
        <button id="go-double-shards" class="btn-secondary" type="button">
          ▶ Watch Ad to Claim 2× Shards (+${params.shardsEarned} ◆ Extra)
        </button>
      `
        : '';

    const card = this.open(
      `
      <div class="modal-cat-row">
        <img class="modal-cat-photo" src="${CAT_ASSETS.cry}" alt="Crying Thumbs-Up Meme Cat" />
        <div>
          ${params.isNewBest ? '<span class="tag-badge">NEW BEST SCORE</span>' : ''}
          <h2 class="modal-title" style="margin-top:${params.isNewBest ? '4px' : '0'}">No Moves Left</h2>
          <p class="modal-sub">I'm fine... totally fine. Clear the center for a comeback?</p>
        </div>
      </div>

      <div class="summary-row">
        <div class="summary-tile">
          <span class="k">SCORE</span>
          <span class="v tabular">${params.score.toLocaleString()}</span>
        </div>
        <div class="summary-tile">
          <span class="k">BEST</span>
          <span class="v tabular">${params.bestScore.toLocaleString()}</span>
        </div>
        <div class="summary-tile">
          <span class="k">SHARDS</span>
          <span class="v tabular">+${params.shardsEarned} ◆</span>
        </div>
      </div>

      <div class="btn-stack">
        ${reviveBlock}
        ${doubleShardsBlock}
        <button id="go-restart" class="${params.canRevive ? 'btn-ghost' : 'btn-primary'}" type="button">
          Play Again
        </button>
      </div>
      `,
      false
    );

    const reviveAdBtn = card.querySelector<HTMLButtonElement>('#go-revive-ad');
    if (reviveAdBtn) {
      reviveAdBtn.onclick = async () => {
        await params.onReviveAd();
      };
    }

    const reviveShardsBtn = card.querySelector<HTMLButtonElement>('#go-revive-shards');
    if (reviveShardsBtn) {
      reviveShardsBtn.onclick = () => {
        params.onReviveShards();
        this.close();
      };
    }

    const doubleBtn = card.querySelector<HTMLButtonElement>('#go-double-shards');
    if (doubleBtn) {
      doubleBtn.onclick = async () => {
        doubleBtn.disabled = true;
        await params.onDoubleShardsAd();
      };
    }

    card.querySelector<HTMLButtonElement>('#go-restart')!.onclick = () => {
      this.close();
      params.onRestart();
    };
  }

  public showDailyVictory(
    info: DailyChallengeInfo,
    score: number,
    dailyStreak: number,
    handlers: {
      onKeepPlaying: () => void;
      onBackToClassic: () => void;
    }
  ): void {
    const card = this.open(
      `
      <div class="modal-cat-row">
        <img class="modal-cat-photo" src="${CAT_ASSETS.hype}" alt="Mind-Blown Meme Cat" />
        <div>
          <span class="tag-badge">DAILY CHALLENGE CLEARED</span>
          <h2 class="modal-title" style="margin-top:4px;">Daily Crown Earned!</h2>
          <p class="modal-sub">Conquered ${info.dateKey} · +${info.rewardShards} ◆ Shards!</p>
        </div>
      </div>

      <div class="summary-row">
        <div class="summary-tile">
          <span class="k">SCORE</span>
          <span class="v tabular">${score.toLocaleString()}</span>
        </div>
        <div class="summary-tile">
          <span class="k">REWARD</span>
          <span class="v tabular">+${info.rewardShards} ◆</span>
        </div>
        <div class="summary-tile">
          <span class="k">STREAK</span>
          <span class="v tabular">${dailyStreak}d</span>
        </div>
      </div>

      <div class="btn-stack">
        <button id="dv-keep" class="btn-primary" type="button">Keep Chasing High Score</button>
        <button id="dv-classic" class="btn-secondary" type="button">Return to Classic Mode</button>
      </div>
      `,
      false
    );

    card.querySelector<HTMLButtonElement>('#dv-keep')!.onclick = () => {
      this.close();
      handlers.onKeepPlaying();
    };
    card.querySelector<HTMLButtonElement>('#dv-classic')!.onclick = () => {
      this.close();
      handlers.onBackToClassic();
    };
  }

  public showSettings(
    profile: PlayerProfile,
    handlers: {
      onToggleSound: () => void;
      onToggleHaptics: () => void;
      onRestartGame: () => void;
      onReplayTutorial: () => void;
    }
  ): void {
    const card = this.open(`
      <div class="modal-header">
        <div>
          <h2 class="modal-title">How to Play &amp; Settings</h2>
          <p class="modal-sub">Easy to learn in 5 seconds — tap the Cat Coach anytime for a hint!</p>
        </div>
        <button class="modal-close" type="button" data-close-modal aria-label="Close">×</button>
      </div>

      <div class="guide-steps">
        <div class="guide-step">
          <strong>1. Place</strong>
          <span>Drag or tap blocks onto the 8×8 grid.</span>
        </div>
        <div class="guide-step">
          <strong>2. Blast</strong>
          <span>Fill any full row or column to clear &amp; chain combos.</span>
        </div>
        <div class="guide-step">
          <strong>3. Power-Up</strong>
          <span>Use Rotate, 3×3 Blast, or Swap Tray to survive!</span>
        </div>
      </div>

      <div class="settings-list">
        <div class="setting-row">
          <span>Sound Effects</span>
          <button id="set-sound" class="toggle-pill ${profile.soundEnabled ? 'is-on' : ''}" type="button">
            ${profile.soundEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
        <div class="setting-row">
          <span>Touch Haptics</span>
          <button id="set-haptics" class="toggle-pill ${profile.hapticsEnabled ? 'is-on' : ''}" type="button">
            ${profile.hapticsEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
        <div class="setting-row">
          <span>Lines Cleared (Lifetime)</span>
          <span class="tabular">${profile.totalLinesCleared.toLocaleString()}</span>
        </div>
        <div class="setting-row">
          <span>Ad Runtime</span>
          <span style="color:var(--pg-muted);font-size:12px;">${monetization.getPlatformLabel()}</span>
        </div>
      </div>

      <div class="btn-stack">
        <button id="set-tutorial" class="btn-secondary" type="button">Show Guided Move Tip</button>
        <button id="set-restart" class="btn-secondary" type="button">Start Fresh Board</button>
        <button class="btn-ghost" type="button" data-close-modal>Back to Game</button>
      </div>
    `);

    card.querySelector<HTMLButtonElement>('#set-sound')!.onclick = () => {
      handlers.onToggleSound();
      this.showSettings(profile, handlers);
    };
    card.querySelector<HTMLButtonElement>('#set-haptics')!.onclick = () => {
      handlers.onToggleHaptics();
      this.showSettings(profile, handlers);
    };
    card.querySelector<HTMLButtonElement>('#set-tutorial')!.onclick = () => {
      this.close();
      handlers.onReplayTutorial();
    };
    card.querySelector<HTMLButtonElement>('#set-restart')!.onclick = () => {
      this.close();
      handlers.onRestartGame();
    };
  }
}
