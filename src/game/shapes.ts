import { COLOR_IDS } from './themes.ts';
import type { CellValue, ColorId, Piece, Point } from './types.ts';

interface ShapeTemplate {
  id: string;
  cells: Point[];
  weight: number;
  tier: 'easy' | 'medium' | 'hard';
}

export const SHAPE_TEMPLATES: ShapeTemplate[] = [
  // Easy & compact
  { id: 'dot', cells: [{ r: 0, c: 0 }], weight: 5, tier: 'easy' },
  { id: 'h2', cells: [{ r: 0, c: 0 }, { r: 0, c: 1 }], weight: 9, tier: 'easy' },
  { id: 'v2', cells: [{ r: 0, c: 0 }, { r: 1, c: 0 }], weight: 9, tier: 'easy' },
  { id: 'h3', cells: [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 }], weight: 10, tier: 'easy' },
  { id: 'v3', cells: [{ r: 0, c: 0 }, { r: 1, c: 0 }, { r: 2, c: 0 }], weight: 10, tier: 'easy' },
  { id: 'sq2', cells: [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 1, c: 0 }, { r: 1, c: 1 }], weight: 12, tier: 'easy' },
  { id: 'corner_tl', cells: [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 1, c: 0 }], weight: 8, tier: 'easy' },
  { id: 'corner_tr', cells: [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 1, c: 1 }], weight: 8, tier: 'easy' },
  { id: 'corner_bl', cells: [{ r: 0, c: 0 }, { r: 1, c: 0 }, { r: 1, c: 1 }], weight: 8, tier: 'easy' },
  { id: 'corner_br', cells: [{ r: 0, c: 1 }, { r: 1, c: 0 }, { r: 1, c: 1 }], weight: 8, tier: 'easy' },

  // Medium tactical pieces
  { id: 'h4', cells: [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 }, { r: 0, c: 3 }], weight: 7, tier: 'medium' },
  { id: 'v4', cells: [{ r: 0, c: 0 }, { r: 1, c: 0 }, { r: 2, c: 0 }, { r: 3, c: 0 }], weight: 7, tier: 'medium' },
  { id: 't_up', cells: [{ r: 0, c: 1 }, { r: 1, c: 0 }, { r: 1, c: 1 }, { r: 1, c: 2 }], weight: 7, tier: 'medium' },
  { id: 't_down', cells: [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 }, { r: 1, c: 1 }], weight: 7, tier: 'medium' },
  { id: 'l_tall', cells: [{ r: 0, c: 0 }, { r: 1, c: 0 }, { r: 2, c: 0 }, { r: 2, c: 1 }], weight: 7, tier: 'medium' },
  { id: 'j_tall', cells: [{ r: 0, c: 1 }, { r: 1, c: 1 }, { r: 2, c: 1 }, { r: 2, c: 0 }], weight: 7, tier: 'medium' },
  { id: 's_h', cells: [{ r: 0, c: 1 }, { r: 0, c: 2 }, { r: 1, c: 0 }, { r: 1, c: 1 }], weight: 6, tier: 'medium' },
  { id: 'z_h', cells: [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 1, c: 1 }, { r: 1, c: 2 }], weight: 6, tier: 'medium' },
  { id: 'rect_2x3', cells: [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 }, { r: 1, c: 0 }, { r: 1, c: 1 }, { r: 1, c: 2 }], weight: 5, tier: 'medium' },

  // Big high-reward pieces
  { id: 'h5', cells: [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 }, { r: 0, c: 3 }, { r: 0, c: 4 }], weight: 4, tier: 'hard' },
  { id: 'v5', cells: [{ r: 0, c: 0 }, { r: 1, c: 0 }, { r: 2, c: 0 }, { r: 3, c: 0 }, { r: 4, c: 0 }], weight: 4, tier: 'hard' },
  {
    id: 'big_l',
    cells: [
      { r: 0, c: 0 }, { r: 1, c: 0 }, { r: 2, c: 0 },
      { r: 2, c: 1 }, { r: 2, c: 2 },
    ],
    weight: 4,
    tier: 'hard',
  },
  {
    id: 'sq3',
    cells: [
      { r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 },
      { r: 1, c: 0 }, { r: 1, c: 1 }, { r: 1, c: 2 },
      { r: 2, c: 0 }, { r: 2, c: 1 }, { r: 2, c: 2 },
    ],
    weight: 4,
    tier: 'hard',
  },
];

let pieceCounter = 1;

export function normalizeCells(cells: Point[]): { cells: Point[]; rows: number; cols: number } {
  const minR = Math.min(...cells.map((p) => p.r));
  const minC = Math.min(...cells.map((p) => p.c));
  const normalized = cells.map((p) => ({ r: p.r - minR, c: p.c - minC }));
  const rows = Math.max(...normalized.map((p) => p.r)) + 1;
  const cols = Math.max(...normalized.map((p) => p.c)) + 1;
  return { cells: normalized, rows, cols };
}

export function rotatePieceClockwise(piece: Piece): Piece {
  const rotated = piece.cells.map((p) => ({
    r: p.c,
    c: piece.rows - 1 - p.r,
  }));
  const norm = normalizeCells(rotated);
  return {
    ...piece,
    cells: norm.cells,
    rows: norm.rows,
    cols: norm.cols,
  };
}

export function canFitAnywhere(grid: CellValue[][], cells: Point[]): boolean {
  const size = grid.length;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      let fits = true;
      for (const cell of cells) {
        const nr = r + cell.r;
        const nc = c + cell.c;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size || grid[nr][nc] !== null) {
          fits = false;
          break;
        }
      }
      if (fits) return true;
    }
  }
  return false;
}

function createPieceFromTemplate(template: ShapeTemplate, color: ColorId, rng: () => number): Piece {
  const norm = normalizeCells(template.cells);
  let piece: Piece = {
    id: `p_${Date.now().toString(36)}_${pieceCounter++}_${Math.floor(rng() * 9999)}`,
    shapeId: template.id,
    cells: norm.cells,
    rows: norm.rows,
    cols: norm.cols,
    color,
    used: false,
  };
  // Subtle random rotation on asymmetric pieces for freshness
  if (template.tier === 'hard' && template.id === 'big_l') {
    const turns = Math.floor(rng() * 4);
    for (let i = 0; i < turns; i++) {
      piece = rotatePieceClockwise(piece);
    }
  }
  return piece;
}

function weightedPick(pool: ShapeTemplate[], rng: () => number): ShapeTemplate {
  const total = pool.reduce((sum, item) => sum + item.weight, 0);
  let roll = rng() * total;
  for (const item of pool) {
    roll -= item.weight;
    if (roll <= 0) return item;
  }
  return pool[pool.length - 1];
}

/**
 * Generates a balanced 3-piece tray.
 * Anti-frustration fairness: when the board has room, ensures at least one piece can fit,
 * and avoids dealing duplicate shapes in the same hand.
 */
export function generateSmartTray(
  grid: CellValue[][],
  score: number,
  rng: () => number = Math.random,
  forceHelpful = false
): Piece[] {
  const emptyCount = grid.flat().filter((c) => c === null).length;
  const fillRatio = 1 - emptyCount / (grid.length * grid.length);

  // Dynamic pool weighting based on progression & board fullness
  const adjustedPool = SHAPE_TEMPLATES.map((tpl) => {
    let w = tpl.weight;
    if (score < 120 && tpl.tier === 'hard') w *= 0.35;
    if (score > 600 && tpl.tier === 'hard') w *= 1.35;
    if (fillRatio > 0.65 && tpl.tier === 'easy') w *= 1.85;
    if (fillRatio > 0.65 && tpl.tier === 'hard') w *= 0.45;
    if (forceHelpful && tpl.tier === 'easy') w *= 3;
    return { ...tpl, weight: w };
  });

  const pickedColors: ColorId[] = [];
  const usedShapeIds = new Set<string>();
  const pieces: Piece[] = [];

  for (let i = 0; i < 3; i++) {
    const candidates = adjustedPool.filter((t) => !usedShapeIds.has(t.id));
    let tpl = weightedPick(candidates.length > 0 ? candidates : adjustedPool, rng);

    // Ensure at least the first piece fits if any template fits at all
    if ((i === 0 || forceHelpful) && !canFitAnywhere(grid, tpl.cells)) {
      const fitting = adjustedPool.filter((t) => canFitAnywhere(grid, t.cells) && !usedShapeIds.has(t.id));
      if (fitting.length > 0) {
        tpl = weightedPick(fitting, rng);
      }
    }

    usedShapeIds.add(tpl.id);
    const availableColors = COLOR_IDS.filter((c) => !pickedColors.includes(c));
    const colorPool = availableColors.length > 0 ? availableColors : COLOR_IDS;
    const color = colorPool[Math.floor(rng() * colorPool.length)];
    pickedColors.push(color);
    pieces.push(createPieceFromTemplate(tpl, color, rng));
  }

  return pieces;
}
