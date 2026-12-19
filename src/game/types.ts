export type ColorId = 'coral' | 'amber' | 'jade' | 'ocean' | 'rose' | 'lagoon';

export type ThemeId = 'alabaster' | 'slate' | 'sage' | 'terracotta';

export type GameMode = 'classic' | 'daily';

export type PowerUpType = 'rotate' | 'blast' | 'refresh';

export type CellValue = ColorId | null;

export interface Point {
  r: number;
  c: number;
}

export interface Piece {
  id: string;
  shapeId: string;
  cells: Point[]; // Normalized to (0,0) top-left
  rows: number;
  cols: number;
  color: ColorId;
  used: boolean;
}

export interface ClearResult {
  clearedRows: number[];
  clearedCols: number[];
  totalLines: number;
  pointsEarned: number;
  shardsEarned: number;
  isAllClear: boolean;
  newCombo: number;
  newStreak: number;
  clearedCells: Array<{ r: number; c: number; color: ColorId }>;
}

export interface DailyChallengeInfo {
  dateKey: string; // YYYY-MM-DD
  targetScore: number;
  rewardShards: number;
  completed: boolean;
}

export interface PlayerProfile {
  bestScore: number;
  shards: number;
  unlockedThemes: ThemeId[];
  activeTheme: ThemeId;
  powerUps: Record<PowerUpType, number>;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  adsRemoved: boolean;
  gamesPlayed: number;
  totalLinesCleared: number;
  completedDailyDates: string[];
  dailyStreak: number;
  tutorialCompleted: boolean;
  unlockedMilestones: string[];
  lastCatGiftDate: string | null;
}

export interface SavedClassicRun {
  grid: CellValue[][];
  tray: Piece[];
  score: number;
  streak: number;
  movesSinceClear: number;
  reviveUsed: boolean;
  shardsEarnedThisRun: number;
}

export interface PlacementPreview {
  valid: boolean;
  anchorRow: number;
  anchorCol: number;
  cells: Point[];
  wouldClearRows: number[];
  wouldClearCols: number[];
}

export interface TilePalette {
  top: string;
  mid: string;
  bottom: string;
  specular: string;
  rim: string;
  glow: string;
  particle: string;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  subtitle: string;
  cost: number;
  isDark: boolean;
  pageBg: string;
  pageBgEnd: string;
  surface: string;
  surfaceRaised: string;
  surfaceBorder: string;
  textPrimary: string;
  textMuted: string;
  accent: string;
  accentText: string;
  boardFrame: string;
  boardFrameLight: string;
  boardFrameShadow: string;
  boardBed: string;
  cellEmpty: string;
  cellEmptyInnerShadow: string;
  cellEmptyHighlight: string;
  previewValid: string;
  clearHighlight: string;
  tiles: Record<ColorId, TilePalette>;
}
