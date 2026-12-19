import { COLOR_IDS } from './themes.ts';
import { canFitAnywhere, generateSmartTray, rotatePieceClockwise } from './shapes.ts';
import type {
  CellValue,
  ClearResult,
  ColorId,
  DailyChallengeInfo,
  GameMode,
  Piece,
  PlacementPreview,
  Point,
  SavedClassicRun,
} from './types.ts';

export const GRID_SIZE = 8;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createEmptyGrid(): CellValue[][] {
  return Array.from({ length: GRID_SIZE }, () => Array<CellValue>(GRID_SIZE).fill(null));
}

export class PrismEngine {
  public grid: CellValue[][] = createEmptyGrid();
  public tray: Piece[] = [];
  public score = 0;
  public streak = 0;
  public movesSinceClear = 0;
  public mode: GameMode = 'classic';
  public reviveUsed = false;
  public shardsEarnedThisRun = 0;
  public dailyInfo: DailyChallengeInfo;
  private rng: () => number = Math.random;

  constructor(completedDailyDates: string[] = []) {
    const dateKey = getTodayDateKey();
    this.dailyInfo = this.buildDailyInfo(dateKey, completedDailyDates.includes(dateKey));
  }

  private buildDailyInfo(dateKey: string, completed: boolean): DailyChallengeInfo {
    const seed = hashDateKey(dateKey);
    const rng = mulberry32(seed);
    const targetScore = 450 + Math.floor(rng() * 5) * 75; // 450 to 750 target
    return {
      dateKey,
      targetScore,
      rewardShards: 60,
      completed,
    };
  }

  public startClassic(saved?: SavedClassicRun | null): void {
    this.mode = 'classic';
    this.rng = Math.random;
    if (saved && saved.grid.length === GRID_SIZE && saved.tray.length === 3) {
      this.grid = saved.grid.map((row) => [...row]);
      this.tray = saved.tray.map((p) => ({
        ...p,
        cells: p.cells.map((c) => ({ ...c })),
      }));
      this.score = saved.score;
      this.streak = saved.streak;
      this.movesSinceClear = saved.movesSinceClear;
      this.reviveUsed = saved.reviveUsed;
      this.shardsEarnedThisRun = saved.shardsEarnedThisRun;
      if (this.tray.every((p) => p.used)) {
        this.tray = generateSmartTray(this.grid, this.score, this.rng);
      }
      return;
    }

    this.grid = createEmptyGrid();
    this.score = 0;
    this.streak = 0;
    this.movesSinceClear = 0;
    this.reviveUsed = false;
    this.shardsEarnedThisRun = 0;
    this.tray = generateSmartTray(this.grid, 0, this.rng);
  }

  public startDaily(completedDailyDates: string[]): void {
    const dateKey = getTodayDateKey();
    this.dailyInfo = this.buildDailyInfo(dateKey, completedDailyDates.includes(dateKey));
    this.mode = 'daily';
    this.rng = mulberry32(hashDateKey(`${dateKey}_prism`));
    this.grid = createEmptyGrid();
    this.score = 0;
    this.streak = 0;
    this.movesSinceClear = 0;
    this.reviveUsed = false;
    this.shardsEarnedThisRun = 0;

    // Seed an artistic symmetric starter pattern (12-16 blocks) so every daily feels handcrafted
    const patternType = Math.floor(this.rng() * 3);
    const paletteA = COLOR_IDS[Math.floor(this.rng() * COLOR_IDS.length)];
    const paletteB = COLOR_IDS[(COLOR_IDS.indexOf(paletteA) + 2) % COLOR_IDS.length];

    const coords: Array<[number, number, ColorId]> = [];
    if (patternType === 0) {
      // Corner jewels + center diamond
      const pts: Array<[number, number]> = [
        [1, 1], [1, 6], [6, 1], [6, 6],
        [3, 3], [3, 4], [4, 3], [4, 4],
        [2, 3], [5, 4], [3, 2], [4, 5],
      ];
      pts.forEach(([r, c], idx) => coords.push([r, c, idx % 2 === 0 ? paletteA : paletteB]));
    } else if (patternType === 1) {
      // Diagonal steps
      for (let i = 1; i <= 6; i++) {
        coords.push([i, i, paletteA]);
        if (i < 6) coords.push([i, 7 - i, paletteB]);
      }
    } else {
      // Twin arches
      const pts: Array<[number, number]> = [
        [1, 2], [1, 3], [1, 4], [1, 5],
        [2, 2], [2, 5],
        [5, 2], [5, 5],
        [6, 2], [6, 3], [6, 4], [6, 5],
      ];
      pts.forEach(([r, c], idx) => coords.push([r, c, idx < 6 ? paletteA : paletteB]));
    }

    for (const [r, c, color] of coords) {
      this.grid[r][c] = color;
    }

    this.tray = generateSmartTray(this.grid, 0, this.rng);
  }

  public exportClassicRun(): SavedClassicRun {
    return {
      grid: this.grid.map((row) => [...row]),
      tray: this.tray.map((p) => ({ ...p, cells: p.cells.map((c) => ({ ...c })) })),
      score: this.score,
      streak: this.streak,
      movesSinceClear: this.movesSinceClear,
      reviveUsed: this.reviveUsed,
      shardsEarnedThisRun: this.shardsEarnedThisRun,
    };
  }

  public canPlace(piece: Piece, anchorRow: number, anchorCol: number): boolean {
    for (const cell of piece.cells) {
      const r = anchorRow + cell.r;
      const c = anchorCol + cell.c;
      if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return false;
      if (this.grid[r][c] !== null) return false;
    }
    return true;
  }

  public getPlacementPreview(piece: Piece, anchorRow: number, anchorCol: number): PlacementPreview {
    const valid = this.canPlace(piece, anchorRow, anchorCol);
    const cells: Point[] = piece.cells.map((p) => ({
      r: anchorRow + p.r,
      c: anchorCol + p.c,
    }));

    if (!valid) {
      return { valid: false, anchorRow, anchorCol, cells, wouldClearRows: [], wouldClearCols: [] };
    }

    // Check which rows & columns would be filled by this drop
    const placedSet = new Set(cells.map((p) => `${p.r},${p.c}`));
    const wouldClearRows: number[] = [];
    const wouldClearCols: number[] = [];

    for (let r = 0; r < GRID_SIZE; r++) {
      let full = true;
      for (let c = 0; c < GRID_SIZE; c++) {
        if (this.grid[r][c] === null && !placedSet.has(`${r},${c}`)) {
          full = false;
          break;
        }
      }
      if (full) wouldClearRows.push(r);
    }

    for (let c = 0; c < GRID_SIZE; c++) {
      let full = true;
      for (let r = 0; r < GRID_SIZE; r++) {
        if (this.grid[r][c] === null && !placedSet.has(`${r},${c}`)) {
          full = false;
          break;
        }
      }
      if (full) wouldClearCols.push(c);
    }

    return { valid: true, anchorRow, anchorCol, cells, wouldClearRows, wouldClearCols };
  }

  public placePiece(trayIndex: number, anchorRow: number, anchorCol: number): ClearResult | null {
    const piece = this.tray[trayIndex];
    if (!piece || piece.used || !this.canPlace(piece, anchorRow, anchorCol)) {
      return null;
    }

    for (const cell of piece.cells) {
      this.grid[anchorRow + cell.r][anchorCol + cell.c] = piece.color;
    }
    piece.used = true;

    const clearedRows: number[] = [];
    const clearedCols: number[] = [];

    for (let r = 0; r < GRID_SIZE; r++) {
      if (this.grid[r].every((v) => v !== null)) clearedRows.push(r);
    }
    for (let c = 0; c < GRID_SIZE; c++) {
      let full = true;
      for (let r = 0; r < GRID_SIZE; r++) {
        if (this.grid[r][c] === null) {
          full = false;
          break;
        }
      }
      if (full) clearedCols.push(c);
    }

    const totalLines = clearedRows.length + clearedCols.length;
    const clearedCells: Array<{ r: number; c: number; color: ColorId }> = [];
    const seen = new Set<string>();

    for (const r of clearedRows) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const key = `${r},${c}`;
        const color = this.grid[r][c];
        if (!seen.has(key) && color) {
          seen.add(key);
          clearedCells.push({ r, c, color });
        }
      }
    }
    for (const c of clearedCols) {
      for (let r = 0; r < GRID_SIZE; r++) {
        const key = `${r},${c}`;
        const color = this.grid[r][c];
        if (!seen.has(key) && color) {
          seen.add(key);
          clearedCells.push({ r, c, color });
        }
      }
    }

    for (const cell of clearedCells) {
      this.grid[cell.r][cell.c] = null;
    }

    const isAllClear =
      totalLines > 0 && this.grid.every((row) => row.every((cell) => cell === null));

    // Score & Streak logic
    const placementPoints = piece.cells.length * 2;
    let clearPoints = 0;
    let shardsEarned = 0;

    if (totalLines > 0) {
      this.streak += 1;
      this.movesSinceClear = 0;
      const lineMultiplier = totalLines === 1 ? 1 : totalLines === 2 ? 2.5 : totalLines === 3 ? 4.5 : 7;
      const streakBonus = 1 + Math.min(this.streak - 1, 8) * 0.35;
      clearPoints = Math.round(totalLines * 18 * lineMultiplier * streakBonus);
      shardsEarned = totalLines * 2 + (totalLines >= 2 ? totalLines * 2 : 0) + (this.streak >= 3 ? 2 : 0);
      if (isAllClear) {
        clearPoints += 300;
        shardsEarned += 15;
      }
    } else {
      this.movesSinceClear += 1;
      if (this.movesSinceClear >= 3) {
        this.streak = 0;
      }
    }

    const pointsEarned = placementPoints + clearPoints;
    this.score += pointsEarned;
    this.shardsEarnedThisRun += shardsEarned;

    // Deal fresh 3 pieces once tray is empty
    if (this.tray.every((p) => p.used)) {
      this.tray = generateSmartTray(this.grid, this.score, this.rng);
    }

    return {
      clearedRows,
      clearedCols,
      totalLines,
      pointsEarned,
      shardsEarned,
      isAllClear,
      newCombo: totalLines,
      newStreak: this.streak,
      clearedCells,
    };
  }

  public hasAnyValidMove(): boolean {
    for (const piece of this.tray) {
      if (!piece.used && canFitAnywhere(this.grid, piece.cells)) {
        return true;
      }
    }
    return false;
  }

  public rotateTrayPiece(trayIndex: number): boolean {
    const piece = this.tray[trayIndex];
    if (!piece || piece.used) return false;
    this.tray[trayIndex] = rotatePieceClockwise(piece);
    return true;
  }

  public blastArea(centerRow: number, centerCol: number): Array<{ r: number; c: number; color: ColorId }> {
    const blasted: Array<{ r: number; c: number; color: ColorId }> = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const r = centerRow + dr;
        const c = centerCol + dc;
        if (r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE) {
          const val = this.grid[r][c];
          if (val !== null) {
            blasted.push({ r, c, color: val });
            this.grid[r][c] = null;
          }
        }
      }
    }
    return blasted;
  }

  public refreshTray(): void {
    const fresh = generateSmartTray(this.grid, this.score, this.rng, true);
    this.tray = this.tray.map((existing, idx) => (existing.used ? existing : fresh[idx]));
    if (this.tray.every((p) => p.used)) {
      this.tray = fresh;
    }
  }

  /**
   * Second-chance revive clears the 4x4 center zone and refreshes unplaceable pieces.
   */
  public applyRevive(): Array<{ r: number; c: number; color: ColorId }> {
    this.reviveUsed = true;
    const cleared: Array<{ r: number; c: number; color: ColorId }> = [];
    for (let r = 2; r <= 5; r++) {
      for (let c = 2; c <= 5; c++) {
        const val = this.grid[r][c];
        if (val !== null) {
          cleared.push({ r, c, color: val });
          this.grid[r][c] = null;
        }
      }
    }
    if (!this.hasAnyValidMove()) {
      this.refreshTray();
    }
    return cleared;
  }

  public isDailyGoalMet(): boolean {
    return this.mode === 'daily' && this.score >= this.dailyInfo.targetScore;
  }

  public getFillRatio(): number {
    let filled = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (this.grid[r][c] !== null) filled++;
      }
    }
    return filled / (GRID_SIZE * GRID_SIZE);
  }

  /**
   * Finds the highest-value valid move on the board (prioritizes line clears, then tight fits).
   * Powers both the first-time guided tutorial and the tap-the-cat smart hint.
   */
  public findSmartHint(): {
    trayIndex: number;
    anchorRow: number;
    anchorCol: number;
    clearsLines: number;
  } | null {
    let best: {
      trayIndex: number;
      anchorRow: number;
      anchorCol: number;
      clearsLines: number;
      rank: number;
    } | null = null;

    for (let idx = 0; idx < this.tray.length; idx++) {
      const piece = this.tray[idx];
      if (!piece || piece.used) continue;

      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          if (!this.canPlace(piece, r, c)) continue;
          const prev = this.getPlacementPreview(piece, r, c);
          const clearsLines = prev.wouldClearRows.length + prev.wouldClearCols.length;

          // Score adjacency to walls and existing tiles so suggestions teach smart play
          let adjacency = 0;
          for (const cell of prev.cells) {
            if (cell.r === 0 || cell.r === GRID_SIZE - 1) adjacency += 1;
            if (cell.c === 0 || cell.c === GRID_SIZE - 1) adjacency += 1;
            const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
            for (const [dr, dc] of dirs) {
              const nr = cell.r + dr;
              const nc = cell.c + dc;
              if (nr >= 0 && nr < GRID_SIZE && nc >= 0 && nc < GRID_SIZE && this.grid[nr][nc] !== null) {
                adjacency += 2;
              }
            }
          }

          // On an empty starter board, prefer placing cleanly near the center for visual clarity
          const centerDist = Math.abs(r + piece.rows / 2 - 4) + Math.abs(c + piece.cols / 2 - 4);
          const emptyBonus = this.getFillRatio() === 0 ? Math.max(0, 8 - centerDist * 2) : 0;
          const rank = clearsLines * 100 + adjacency * 3 + piece.cells.length + emptyBonus;

          if (!best || rank > best.rank) {
            best = { trayIndex: idx, anchorRow: r, anchorCol: c, clearsLines, rank };
          }
        }
      }
    }

    return best
      ? {
          trayIndex: best.trayIndex,
          anchorRow: best.anchorRow,
          anchorCol: best.anchorCol,
          clearsLines: best.clearsLines,
        }
      : null;
  }
}
