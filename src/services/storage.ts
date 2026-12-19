import type { PlayerProfile, SavedClassicRun } from '../game/types.ts';

const PROFILE_KEY = 'prism_grid_profile_v1';
const RUN_KEY = 'prism_grid_classic_run_v1';

export const DEFAULT_PROFILE: PlayerProfile = {
  bestScore: 0,
  shards: 50, // Friendly starter balance so players feel immediate progress
  unlockedThemes: ['alabaster'],
  activeTheme: 'alabaster',
  powerUps: {
    rotate: 3,
    blast: 2,
    refresh: 2,
  },
  soundEnabled: true,
  hapticsEnabled: true,
  adsRemoved: false,
  gamesPlayed: 0,
  totalLinesCleared: 0,
  completedDailyDates: [],
  dailyStreak: 0,
  tutorialCompleted: false,
  unlockedMilestones: [],
  lastCatGiftDate: null,
};

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE, powerUps: { ...DEFAULT_PROFILE.powerUps } };
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      ...DEFAULT_PROFILE,
      ...parsed,
      unlockedThemes: Array.isArray(parsed.unlockedThemes) && parsed.unlockedThemes.length > 0
        ? parsed.unlockedThemes
        : ['alabaster'],
      powerUps: {
        ...DEFAULT_PROFILE.powerUps,
        ...(parsed.powerUps ?? {}),
      },
      completedDailyDates: Array.isArray(parsed.completedDailyDates)
        ? parsed.completedDailyDates
        : [],
      unlockedMilestones: Array.isArray(parsed.unlockedMilestones)
        ? parsed.unlockedMilestones
        : [],
    };
  } catch {
    return { ...DEFAULT_PROFILE, powerUps: { ...DEFAULT_PROFILE.powerUps } };
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function loadClassicRun(): SavedClassicRun | null {
  try {
    const raw = localStorage.getItem(RUN_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedClassicRun;
  } catch {
    return null;
  }
}

export function saveClassicRun(run: SavedClassicRun | null): void {
  try {
    if (!run) {
      localStorage.removeItem(RUN_KEY);
    } else {
      localStorage.setItem(RUN_KEY, JSON.stringify(run));
    }
  } catch {
    // Ignore
  }
}
