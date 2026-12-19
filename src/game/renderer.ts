import { GRID_SIZE, PrismEngine } from './engine.ts';
import type {
  ClearResult,
  ColorId,
  Piece,
  PlacementPreview,
  PowerUpType,
  ThemeDefinition,
  TilePalette,
} from './types.ts';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  rotation: number;
  vRot: number;
}

interface FloatingCallout {
  x: number;
  y: number;
  text: string;
  subtext?: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface PopAnim {
  r: number;
  c: number;
  progress: number;
}

interface LineFlash {
  type: 'row' | 'col';
  index: number;
  progress: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

export interface BoardLayout {
  width: number;
  height: number;
  boardX: number;
  boardY: number;
  boardSize: number;
  pad: number;
  cellSize: number;
  cellGap: number;
  trayY: number;
  trayHeight: number;
  slotWidth: number;
  slotCenters: Array<{ x: number; y: number }>;
}

export interface RendererCallbacks {
  onPiecePlaced: (result: ClearResult) => void;
  onPickup: () => void;
  onInvalidDrop: () => void;
  onRotatePieceTapped: (trayIndex: number) => void;
  onBlastTargetTapped: (row: number, col: number) => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export class PrismRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private engine: PrismEngine;
  private theme: ThemeDefinition;
  private callbacks: RendererCallbacks;

  private layout: BoardLayout;
  private dpr = 1;
  private rafId = 0;
  private lastTime = 0;

  // Interactive drag / tap state
  private activePointerId: number | null = null;
  private draggingIndex: number | null = null;
  private selectedIndex: number | null = null; // Tap-to-select fallback
  private dragX = 0;
  private dragY = 0;
  private dragOffsetY = 0;
  private dragScale = 0.6;
  private preview: PlacementPreview | null = null;

  // Active power-up targeting mode
  private activePowerUp: PowerUpType | null = null;
  private hoverBoardCell: { r: number; c: number } | null = null;

  // Beginner-friendly guidance (first-time tutorial & tap-the-cat smart hint)
  private tutorialActive = false;
  private tutorialPhase = 0;
  private smartHint: { trayIndex: number; anchorRow: number; anchorCol: number; timer: number } | null = null;

  // Smooth spring fly-back when releasing a piece off-board
  private returnAnim: {
    trayIndex: number;
    fromX: number;
    fromY: number;
    fromScale: number;
    progress: number;
  } | null = null;

  // Juice & animation pools
  private particles: Particle[] = [];
  private callouts: FloatingCallout[] = [];
  private popAnims: PopAnim[] = [];
  private lineFlashes: LineFlash[] = [];
  private shockwaves: Shockwave[] = [];
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private traySpawnAnim = 1;
  private shimmerPhase = 0;

  constructor(
    canvas: HTMLCanvasElement,
    engine: PrismEngine,
    theme: ThemeDefinition,
    callbacks: RendererCallbacks
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D context for Prism Grid');
    }
    this.ctx = ctx;
    this.engine = engine;
    this.theme = theme;
    this.callbacks = callbacks;
    this.layout = this.computeLayout(360, 520);

    this.resize();
    this.bindEvents();
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public setTheme(theme: ThemeDefinition): void {
    this.theme = theme;
  }

  public setTutorialActive(active: boolean): void {
    this.tutorialActive = active;
    if (!active) this.tutorialPhase = 0;
  }

  public showSmartHint(hint: { trayIndex: number; anchorRow: number; anchorCol: number }): void {
    this.smartHint = { ...hint, timer: 2.8 };
    this.selectedIndex = hint.trayIndex;
  }

  public selectTrayIndex(idx: number): void {
    const piece = this.engine.tray[idx];
    if (!piece || piece.used) return;
    this.selectedIndex = idx;
  }

  public setActivePowerUp(mode: PowerUpType | null): void {
    this.activePowerUp = mode;
    this.selectedIndex = null;
    this.draggingIndex = null;
    this.preview = null;
  }

  public getActivePowerUp(): PowerUpType | null {
    return this.activePowerUp;
  }

  public triggerTrayEntrance(): void {
    this.traySpawnAnim = 0;
    this.smartHint = null;
  }

  public spawnCellBurst(
    cells: Array<{ r: number; c: number; color: ColorId }>,
    calloutText?: string,
    subtext?: string
  ): void {
    if (cells.length === 0) return;
    let sumX = 0;
    let sumY = 0;

    for (const cell of cells) {
      const pos = this.cellToCenter(cell.r, cell.c);
      sumX += pos.x;
      sumY += pos.y;
      const tilePalette = this.theme.tiles[cell.color];
      const count = cells.length > 12 ? 6 : 9;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const speed = 75 + Math.random() * 190;
        this.particles.push({
          x: pos.x + (Math.random() - 0.5) * 10,
          y: pos.y + (Math.random() - 0.5) * 10,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 45,
          size: 4 + Math.random() * 6,
          color: tilePalette.particle,
          alpha: 1,
          life: 0,
          maxLife: 0.48 + Math.random() * 0.28,
          rotation: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 10,
        });
      }
    }

    if (calloutText) {
      this.callouts.push({
        x: sumX / cells.length,
        y: sumY / cells.length,
        text: calloutText,
        subtext,
        color: this.theme.isDark ? '#F7C257' : '#C94B2D',
        life: 0,
        maxLife: 1.05,
        scale: 1,
      });
    }
  }

  public spawnBlastEffect(centerRow: number, centerCol: number, cleared: Array<{ r: number; c: number; color: ColorId }>): void {
    const center = this.cellToCenter(centerRow, centerCol);
    this.shockwaves.push({
      x: center.x,
      y: center.y,
      radius: this.layout.cellSize * 0.3,
      maxRadius: this.layout.cellSize * 2.35,
      alpha: 0.9,
      color: this.theme.accent,
    });
    this.triggerShake(7, 0.22);
    this.spawnCellBurst(cleared, 'BLAST!', cleared.length > 0 ? `${cleared.length} CLEARED` : undefined);
  }

  public triggerShake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(280, Math.floor(rect.width));
    const height = Math.max(380, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    this.canvas.width = Math.floor(width * this.dpr);
    this.canvas.height = Math.floor(height * this.dpr);
    this.layout = this.computeLayout(width, height);
  }

  private computeLayout(width: number, height: number): BoardLayout {
    const horizontalMargin = width < 400 ? 10 : 16;
    const trayRatio = 0.265;
    const maxBoardW = width - horizontalMargin * 2;
    const maxBoardH = height * (1 - trayRatio) - 14;
    const boardSize = Math.floor(Math.min(maxBoardW, maxBoardH, 460));

    const pad = Math.max(10, Math.round(boardSize * 0.032));
    const inner = boardSize - pad * 2;
    const cellGap = Math.max(4, Math.round(inner * 0.015));
    const cellSize = (inner - cellGap * (GRID_SIZE - 1)) / GRID_SIZE;

    const boardX = Math.floor((width - boardSize) / 2);
    const totalContentHeight = boardSize + 14 + Math.max(108, Math.min(152, height - boardSize - 20));
    const topOffset = Math.max(4, Math.floor((height - totalContentHeight) / 2));
    const boardY = topOffset;

    const trayY = boardY + boardSize + 14;
    const trayHeight = Math.max(104, height - trayY - 4);
    const slotWidth = boardSize / 3;

    const slotCenters = [0, 1, 2].map((idx) => ({
      x: boardX + slotWidth * idx + slotWidth / 2,
      y: trayY + trayHeight * 0.5,
    }));

    return {
      width,
      height,
      boardX,
      boardY,
      boardSize,
      pad,
      cellSize,
      cellGap,
      trayY,
      trayHeight,
      slotWidth,
      slotCenters,
    };
  }

  private cellToRect(r: number, c: number): { x: number; y: number; size: number } {
    const { boardX, boardY, pad, cellSize, cellGap } = this.layout;
    return {
      x: boardX + pad + c * (cellSize + cellGap),
      y: boardY + pad + r * (cellSize + cellGap),
      size: cellSize,
    };
  }

  private cellToCenter(r: number, c: number): { x: number; y: number } {
    const rect = this.cellToRect(r, c);
    return { x: rect.x + rect.size / 2, y: rect.y + rect.size / 2 };
  }

  private getCanvasPoint(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  private findTraySlotAt(x: number, y: number): number | null {
    const { boardX, boardSize, trayY, trayHeight, slotWidth } = this.layout;
    if (y < trayY - 12 || y > trayY + trayHeight + 16) return null;
    if (x < boardX - 12 || x > boardX + boardSize + 12) return null;
    const idx = Math.floor((x - boardX) / slotWidth);
    if (idx < 0 || idx > 2) return null;
    const piece = this.engine.tray[idx];
    if (!piece || piece.used) return null;
    return idx;
  }

  private pointToBoardCell(x: number, y: number): { r: number; c: number } | null {
    const { boardX, boardY, pad, cellSize, cellGap } = this.layout;
    const step = cellSize + cellGap;
    const c = Math.floor((x - (boardX + pad)) / step);
    const r = Math.floor((y - (boardY + pad)) / step);
    if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return null;
    return { r, c };
  }

  private computeAnchorForDraggedPiece(piece: Piece, centerX: number, centerY: number): { r: number; c: number } | null {
    const { boardX, boardY, pad, cellSize, cellGap } = this.layout;
    const step = cellSize + cellGap;
    const pieceW = piece.cols * cellSize + (piece.cols - 1) * cellGap;
    const pieceH = piece.rows * cellSize + (piece.rows - 1) * cellGap;
    const topLeftX = centerX - pieceW / 2;
    const topLeftY = centerY - pieceH / 2;

    const rawC = (topLeftX - (boardX + pad)) / step;
    const rawR = (topLeftY - (boardY + pad)) / step;
    const nearestC = Math.round(rawC);
    const nearestR = Math.round(rawR);

    // Check primary snapped anchor first
    if (this.engine.canPlace(piece, nearestR, nearestC)) {
      return { r: nearestR, c: nearestC };
    }

    // Forgiving micro-snap within 0.45 cells so drops feel buttery & responsive
    let best: { r: number; c: number; dist: number } | null = null;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const candR = nearestR + dr;
        const candC = nearestC + dc;
        if (!this.engine.canPlace(piece, candR, candC)) continue;
        const dist = Math.hypot(candR - rawR, candC - rawC);
        if (dist <= 0.65 && (!best || dist < best.dist)) {
          best = { r: candR, c: candC, dist };
        }
      }
    }

    return best ? { r: best.r, c: best.c } : null;
  }

  private bindEvents(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    this.resize();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    e.preventDefault();
    const pt = this.getCanvasPoint(e);

    // Special power-up targeting modes
    if (this.activePowerUp === 'blast') {
      const cell = this.pointToBoardCell(pt.x, pt.y);
      if (cell) {
        this.callbacks.onBlastTargetTapped(cell.r, cell.c);
      }
      return;
    }

    if (this.activePowerUp === 'rotate') {
      const slot = this.findTraySlotAt(pt.x, pt.y);
      if (slot !== null) {
        this.callbacks.onRotatePieceTapped(slot);
      }
      return;
    }

    // Check if tapping a tray piece to drag
    const slot = this.findTraySlotAt(pt.x, pt.y);
    if (slot !== null) {
      this.activePointerId = e.pointerId;
      this.draggingIndex = slot;
      this.selectedIndex = slot;
      this.dragX = pt.x;
      this.dragY = pt.y;
      // Lift piece above finger on touch screens so thumb never blocks visibility
      this.dragOffsetY = e.pointerType === 'touch' ? -Math.max(66, this.layout.cellSize * 1.65) : -8;
      this.dragScale = 0.62;
      this.callbacks.onPickup();
      this.updatePreview();
      return;
    }

    // Tap-to-place accessibility fallback if a piece was previously selected
    if (this.selectedIndex !== null) {
      const piece = this.engine.tray[this.selectedIndex];
      if (piece && !piece.used) {
        const anchor = this.computeAnchorForDraggedPiece(piece, pt.x, pt.y);
        if (anchor) {
          this.commitPlacement(this.selectedIndex, anchor.r, anchor.c);
          this.selectedIndex = null;
          return;
        }
      }
      this.selectedIndex = null;
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const pt = this.getCanvasPoint(e);

    if (this.activePowerUp === 'blast') {
      this.hoverBoardCell = this.pointToBoardCell(pt.x, pt.y);
      return;
    }

    if (this.draggingIndex === null || e.pointerId !== this.activePointerId) return;
    e.preventDefault();
    this.dragX = pt.x;
    this.dragY = pt.y;
    this.updatePreview();
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.draggingIndex === null || e.pointerId !== this.activePointerId) return;
    const idx = this.draggingIndex;
    const prev = this.preview;
    const releaseX = this.dragX;
    const releaseY = this.dragY + this.dragOffsetY;
    const releaseScale = this.dragScale;

    this.activePointerId = null;
    this.draggingIndex = null;
    this.preview = null;

    if (prev && prev.valid) {
      this.selectedIndex = null;
      this.smartHint = null;
      this.commitPlacement(idx, prev.anchorRow, prev.anchorCol);
    } else {
      // Smooth spring fly-back to tray slot
      this.returnAnim = {
        trayIndex: idx,
        fromX: releaseX,
        fromY: releaseY,
        fromScale: releaseScale,
        progress: 0,
      };
      // Only trigger invalid sound if dragged near board
      if (releaseY < this.layout.trayY) {
        this.callbacks.onInvalidDrop();
      }
    }
  };

  private updatePreview(): void {
    if (this.draggingIndex === null) {
      this.preview = null;
      return;
    }
    const piece = this.engine.tray[this.draggingIndex];
    if (!piece || piece.used) {
      this.preview = null;
      return;
    }

    const visualY = this.dragY + this.dragOffsetY;
    const anchor = this.computeAnchorForDraggedPiece(piece, this.dragX, visualY);
    if (!anchor) {
      this.preview = null;
      return;
    }
    this.preview = this.engine.getPlacementPreview(piece, anchor.r, anchor.c);
  }

  private commitPlacement(trayIndex: number, anchorRow: number, anchorCol: number): void {
    const piece = this.engine.tray[trayIndex];
    const placedCells = piece
      ? piece.cells.map((p) => ({ r: anchorRow + p.r, c: anchorCol + p.c }))
      : [];
    const wasLastInTray = this.engine.tray.filter((p) => !p.used).length === 1;

    const result = this.engine.placePiece(trayIndex, anchorRow, anchorCol);
    if (!result) return;

    this.smartHint = null;

    for (const c of placedCells) {
      this.popAnims.push({ r: c.r, c: c.c, progress: 0 });
    }

    if (wasLastInTray) {
      this.triggerTrayEntrance();
    }

    if (result.totalLines > 0) {
      for (const r of result.clearedRows) {
        this.lineFlashes.push({ type: 'row', index: r, progress: 0 });
      }
      for (const c of result.clearedCols) {
        this.lineFlashes.push({ type: 'col', index: c, progress: 0 });
      }

      let label = `+${result.pointsEarned}`;
      let subtext: string | undefined;
      if (result.isAllClear) {
        label = 'ALL CLEAR!';
        subtext = `+${result.pointsEarned} · +${result.shardsEarned} ◆`;
        this.triggerShake(9, 0.3);
      } else if (result.totalLines >= 4) {
        label = 'PRISM BLAST!';
        subtext = `+${result.pointsEarned}`;
        this.triggerShake(8, 0.25);
      } else if (result.totalLines === 3) {
        label = 'TRIPLE CLEAR!';
        subtext = `+${result.pointsEarned}`;
        this.triggerShake(6, 0.2);
      } else if (result.totalLines === 2) {
        label = 'DOUBLE!';
        subtext = `+${result.pointsEarned}`;
        this.triggerShake(4, 0.16);
      } else if (result.newStreak >= 2) {
        label = `STREAK ×${result.newStreak}`;
        subtext = `+${result.pointsEarned}`;
      }

      this.spawnCellBurst(result.clearedCells, label, subtext);
    }

    this.callbacks.onPiecePlaced(result);
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.update(dt);
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    this.shimmerPhase += dt * 4.5;

    if (this.tutorialActive) {
      this.tutorialPhase = (this.tutorialPhase + dt * 0.55) % 1;
    }

    if (this.smartHint) {
      this.smartHint.timer -= dt;
      if (this.smartHint.timer <= 0) this.smartHint = null;
    }

    if (this.returnAnim) {
      this.returnAnim.progress += dt * 5.2;
      if (this.returnAnim.progress >= 1) this.returnAnim = null;
    }

    if (this.draggingIndex !== null) {
      this.dragScale += (1.0 - this.dragScale) * Math.min(1, dt * 18);
    }

    if (this.traySpawnAnim < 1) {
      this.traySpawnAnim = Math.min(1, this.traySpawnAnim + dt * 4.2);
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }

    // Pop animations
    for (let i = this.popAnims.length - 1; i >= 0; i--) {
      this.popAnims[i].progress += dt * 6.5;
      if (this.popAnims[i].progress >= 1) this.popAnims.splice(i, 1);
    }

    // Line flashes
    for (let i = this.lineFlashes.length - 1; i >= 0; i--) {
      this.lineFlashes[i].progress += dt * 3.4;
      if (this.lineFlashes[i].progress >= 1) this.lineFlashes.splice(i, 1);
    }

    // Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.radius += (s.maxRadius - s.radius) * Math.min(1, dt * 10);
      s.alpha -= dt * 2.4;
      if (s.alpha <= 0) this.shockwaves.splice(i, 1);
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }

    // Floating callouts
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life += dt;
      c.y -= 42 * dt;
      if (c.life >= c.maxLife) this.callouts.splice(i, 1);
    }
  }

  private render(): void {
    const ctx = this.ctx;
    const { width, height } = this.layout;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, width, height);

    // Optional camera shake on multi-line clears
    if (this.shakeTimer > 0) {
      const mag = this.shakeIntensity * (this.shakeTimer / 0.25);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    this.drawBoardFrame(ctx);
    this.drawBoardCells(ctx);
    this.drawGuidanceOverlay(ctx);
    this.drawPlacementPreview(ctx);
    this.drawBlastHover(ctx);
    this.drawLineFlashes(ctx);
    this.drawShockwaves(ctx);
    this.drawTray(ctx);
    this.drawReturningPiece(ctx);
    this.drawDraggedPiece(ctx);
    this.drawParticles(ctx);
    this.drawCallouts(ctx);

    ctx.restore();
  }

  private drawBoardFrame(ctx: CanvasRenderingContext2D): void {
    const { boardX, boardY, boardSize, pad } = this.layout;
    const outerR = Math.round(boardSize * 0.058);
    const fever = this.engine.streak >= 3;
    const pulse = 0.5 + 0.5 * Math.sin(this.shimmerPhase * 1.1);

    // Soft studio ambient shadow (warms to sunlit gold during Streak x3+ Fever!)
    ctx.save();
    ctx.shadowColor = fever
      ? `rgba(232, 157, 36, ${0.28 + pulse * 0.16})`
      : this.theme.boardFrameShadow;
    ctx.shadowBlur = fever ? 32 : 26;
    ctx.shadowOffsetY = 10;
    const frameGrad = ctx.createLinearGradient(boardX, boardY, boardX, boardY + boardSize);
    frameGrad.addColorStop(0, this.theme.boardFrameLight);
    frameGrad.addColorStop(1, this.theme.boardFrame);
    drawRoundedRect(ctx, boardX, boardY, boardSize, boardSize, outerR);
    ctx.fillStyle = frameGrad;
    ctx.fill();
    ctx.restore();

    // Subtle crisp top rim sheen (or warm gold shimmer in Combo Fever)
    ctx.save();
    drawRoundedRect(ctx, boardX + 0.5, boardY + 0.5, boardSize - 1, boardSize - 1, outerR);
    ctx.strokeStyle = fever
      ? `rgba(232, 157, 36, ${0.45 + pulse * 0.35})`
      : this.theme.cellEmptyHighlight;
    ctx.lineWidth = fever ? 2.2 : 1.2;
    ctx.stroke();
    ctx.restore();

    // Recessed inner porcelain bed
    const inset = pad - 4;
    drawRoundedRect(
      ctx,
      boardX + inset,
      boardY + inset,
      boardSize - inset * 2,
      boardSize - inset * 2,
      Math.max(10, outerR - 6)
    );
    ctx.fillStyle = this.theme.boardBed;
    ctx.fill();
  }

  private drawBoardCells(ctx: CanvasRenderingContext2D): void {
    const { cellSize } = this.layout;
    const cellRadius = Math.max(6, Math.round(cellSize * 0.21));
    const clearRowSet = new Set(this.preview?.valid ? this.preview.wouldClearRows : []);
    const clearColSet = new Set(this.preview?.valid ? this.preview.wouldClearCols : []);
    const pulse = 0.5 + 0.5 * Math.sin(this.shimmerPhase);

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const rect = this.cellToRect(r, c);

        // Recessed empty well
        drawRoundedRect(ctx, rect.x, rect.y, rect.size, rect.size, cellRadius);
        ctx.fillStyle = this.theme.cellEmpty;
        ctx.fill();

        // Subtle inner top bevel shadow for tactile carved look
        ctx.save();
        drawRoundedRect(ctx, rect.x, rect.y, rect.size, rect.size, cellRadius);
        ctx.clip();
        ctx.strokeStyle = this.theme.cellEmptyInnerShadow;
        ctx.lineWidth = 2;
        drawRoundedRect(ctx, rect.x, rect.y + 1, rect.size, rect.size, cellRadius);
        ctx.stroke();
        ctx.restore();

        // Occupied jewel tile
        const colorId = this.engine.grid[r][c];
        if (colorId) {
          let scale = 1;
          const anim = this.popAnims.find((a) => a.r === r && a.c === c);
          if (anim) {
            // Smooth spring overshoot bounce on placement
            scale = 0.78 + Math.sin(anim.progress * Math.PI) * 0.14 + anim.progress * 0.22;
          }
          const isAboutToClear = clearRowSet.has(r) || clearColSet.has(c);
          this.drawJewelTile(
            ctx,
            rect.x,
            rect.y,
            rect.size,
            this.theme.tiles[colorId],
            scale,
            isAboutToClear ? 0.35 + pulse * 0.35 : 0
          );
        }
      }
    }
  }

  private drawJewelTile(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    palette: TilePalette,
    scale = 1,
    shimmerAmount = 0,
    alpha = 1
  ): void {
    const cx = x + size / 2;
    const cy = y + size / 2;
    const drawSize = size * scale;
    const dx = cx - drawSize / 2;
    const dy = cy - drawSize / 2;
    const radius = Math.max(5, Math.round(drawSize * 0.22));

    ctx.save();
    ctx.globalAlpha = alpha;

    // Grounded soft glass drop shadow
    ctx.shadowColor = palette.glow;
    ctx.shadowBlur = Math.max(4, drawSize * 0.16);
    ctx.shadowOffsetY = Math.max(1.5, drawSize * 0.05);

    // Base rich translucent ceramic-glass body
    const bodyGrad = ctx.createLinearGradient(dx, dy, dx + drawSize * 0.3, dy + drawSize);
    bodyGrad.addColorStop(0, palette.top);
    bodyGrad.addColorStop(0.52, palette.mid);
    bodyGrad.addColorStop(1, palette.bottom);

    drawRoundedRect(ctx, dx, dy, drawSize, drawSize, radius);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Turn off outer shadow for inner facets
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Inner recessed translucent jewel cushion
    const inset = Math.max(2.5, drawSize * 0.1);
    const innerGrad = ctx.createRadialGradient(
      dx + drawSize * 0.34,
      dy + drawSize * 0.3,
      drawSize * 0.04,
      dx + drawSize * 0.5,
      dy + drawSize * 0.55,
      drawSize * 0.6
    );
    innerGrad.addColorStop(0, palette.specular);
    innerGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.06)');
    innerGrad.addColorStop(1, 'rgba(0, 0, 0, 0.08)');
    drawRoundedRect(ctx, dx + inset, dy + inset, drawSize - inset * 2, drawSize - inset * 2, Math.max(3, radius - 3));
    ctx.fillStyle = innerGrad;
    ctx.fill();

    // Crisp glossy top-left specular crescent highlight (like real glass tiles!)
    const specH = Math.max(4, drawSize * 0.22);
    const specGrad = ctx.createLinearGradient(dx, dy + 2, dx, dy + 2 + specH);
    specGrad.addColorStop(0, palette.specular);
    specGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    drawRoundedRect(ctx, dx + drawSize * 0.12, dy + drawSize * 0.07, drawSize * 0.76, specH, radius * 0.6);
    ctx.fillStyle = specGrad;
    ctx.fill();

    // Fine luminous glass rim
    drawRoundedRect(ctx, dx + 0.75, dy + 0.75, drawSize - 1.5, drawSize - 1.5, radius);
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Golden clear-preview shimmer overlay when this line is about to score!
    if (shimmerAmount > 0) {
      drawRoundedRect(ctx, dx, dy, drawSize, drawSize, radius);
      ctx.fillStyle = `rgba(255, 240, 185, ${shimmerAmount})`;
      ctx.fill();
    }

    ctx.restore();
  }

  private drawPlacementPreview(ctx: CanvasRenderingContext2D): void {
    if (!this.preview || !this.preview.valid || this.draggingIndex === null) return;
    const piece = this.engine.tray[this.draggingIndex];
    if (!piece) return;

    const palette = this.theme.tiles[piece.color];
    const pulse = 0.5 + 0.5 * Math.sin(this.shimmerPhase);

    // Highlight rows & columns that will clear on drop
    if (this.preview.wouldClearRows.length > 0 || this.preview.wouldClearCols.length > 0) {
      ctx.save();
      ctx.fillStyle = this.theme.clearHighlight;
      for (const r of this.preview.wouldClearRows) {
        const first = this.cellToRect(r, 0);
        const last = this.cellToRect(r, GRID_SIZE - 1);
        drawRoundedRect(
          ctx,
          first.x - 2,
          first.y - 2,
          last.x + last.size - first.x + 4,
          first.size + 4,
          10
        );
        ctx.fill();
      }
      for (const c of this.preview.wouldClearCols) {
        const first = this.cellToRect(0, c);
        const last = this.cellToRect(GRID_SIZE - 1, c);
        drawRoundedRect(
          ctx,
          first.x - 2,
          first.y - 2,
          first.size + 4,
          last.y + last.size - first.y + 4,
          10
        );
        ctx.fill();
      }
      ctx.restore();
    }

    // Translucent ghost preview tiles
    for (const cell of this.preview.cells) {
      const rect = this.cellToRect(cell.r, cell.c);
      this.drawJewelTile(ctx, rect.x, rect.y, rect.size, palette, 0.96, pulse * 0.12, 0.48);
    }
  }

  private drawBlastHover(ctx: CanvasRenderingContext2D): void {
    if (this.activePowerUp !== 'blast') return;
    const target = this.hoverBoardCell ?? { r: 3, c: 3 };
    const rMin = Math.max(0, target.r - 1);
    const rMax = Math.min(GRID_SIZE - 1, target.r + 1);
    const cMin = Math.max(0, target.c - 1);
    const cMax = Math.min(GRID_SIZE - 1, target.c + 1);

    const topLeft = this.cellToRect(rMin, cMin);
    const bottomRight = this.cellToRect(rMax, cMax);
    const w = bottomRight.x + bottomRight.size - topLeft.x;
    const h = bottomRight.y + bottomRight.size - topLeft.y;
    const pulse = 0.5 + 0.5 * Math.sin(this.shimmerPhase * 1.4);

    ctx.save();
    drawRoundedRect(ctx, topLeft.x - 4, topLeft.y - 4, w + 8, h + 8, 14);
    ctx.fillStyle = `rgba(217, 84, 63, ${0.14 + pulse * 0.12})`;
    ctx.fill();
    ctx.strokeStyle = this.theme.accent;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.restore();
  }

  private drawLineFlashes(ctx: CanvasRenderingContext2D): void {
    for (const flash of this.lineFlashes) {
      const alpha = Math.max(0, 1 - flash.progress);
      ctx.save();
      ctx.fillStyle = `rgba(255, 244, 200, ${alpha * 0.78})`;
      if (flash.type === 'row') {
        const first = this.cellToRect(flash.index, 0);
        const last = this.cellToRect(flash.index, GRID_SIZE - 1);
        drawRoundedRect(
          ctx,
          first.x,
          first.y,
          last.x + last.size - first.x,
          first.size,
          10
        );
        ctx.fill();
      } else {
        const first = this.cellToRect(0, flash.index);
        const last = this.cellToRect(GRID_SIZE - 1, flash.index);
        drawRoundedRect(
          ctx,
          first.x,
          first.y,
          first.size,
          last.y + last.size - first.y,
          10
        );
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D): void {
    for (const s of this.shockwaves) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = Math.max(0, s.alpha);
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawGuidanceOverlay(ctx: CanvasRenderingContext2D): void {
    if (this.draggingIndex !== null || this.activePowerUp !== null) return;

    const hint = this.smartHint ?? (this.tutorialActive ? this.engine.findSmartHint() : null);
    if (!hint) return;
    const piece = this.engine.tray[hint.trayIndex];
    if (!piece || piece.used || !this.engine.canPlace(piece, hint.anchorRow, hint.anchorCol)) return;

    const pulse = 0.5 + 0.5 * Math.sin(this.shimmerPhase * 1.3);
    const palette = this.theme.tiles[piece.color];
    let sumX = 0;
    let sumY = 0;

    // Soft pulsing target footprint on the board
    for (const cell of piece.cells) {
      const rect = this.cellToRect(hint.anchorRow + cell.r, hint.anchorCol + cell.c);
      sumX += rect.x + rect.size / 2;
      sumY += rect.y + rect.size / 2;
      this.drawJewelTile(ctx, rect.x, rect.y, rect.size, palette, 0.94, pulse * 0.25, 0.24 + pulse * 0.18);

      ctx.save();
      drawRoundedRect(ctx, rect.x + 1, rect.y + 1, rect.size - 2, rect.size - 2, Math.max(5, rect.size * 0.2));
      ctx.strokeStyle = this.theme.accent;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.globalAlpha = 0.6 + pulse * 0.35;
      ctx.stroke();
      ctx.restore();
    }

    // Gliding pointer beacon from tray slot -> target cells during first-time tutorial
    if (this.tutorialActive) {
      const from = this.layout.slotCenters[hint.trayIndex];
      const toX = sumX / piece.cells.length;
      const toY = sumY / piece.cells.length;

      // Smooth ease-in-out glide with brief hold at start and end
      const rawT = this.tutorialPhase;
      const moveT = rawT < 0.15 ? 0 : rawT > 0.8 ? 1 : (rawT - 0.15) / 0.65;
      const eased = moveT * moveT * (3 - 2 * moveT);
      const px = from.x + (toX - from.x) * eased;
      const py = from.y + (toY - from.y) * eased;
      const fade = rawT < 0.1 ? rawT / 0.1 : rawT > 0.88 ? (1 - rawT) / 0.12 : 1;

      ctx.save();
      ctx.globalAlpha = fade * 0.9;

      // Soft trajectory arc hint
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo((from.x + toX) / 2 - 18, (from.y + toY) / 2, toX, toY);
      ctx.strokeStyle = this.theme.accent;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 6]);
      ctx.globalAlpha = fade * 0.32;
      ctx.stroke();

      // Glowing touch ripple circle
      ctx.setLineDash([]);
      ctx.globalAlpha = fade * 0.26;
      ctx.beginPath();
      ctx.arc(px, py, 20 + pulse * 5, 0, Math.PI * 2);
      ctx.fillStyle = this.theme.accent;
      ctx.fill();

      ctx.globalAlpha = fade * 0.96;
      ctx.beginPath();
      ctx.arc(px, py, 11, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = this.theme.accent;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawTray(ctx: CanvasRenderingContext2D): void {
    const { slotCenters, slotWidth, trayHeight, cellSize } = this.layout;
    const ease = 1 - Math.pow(1 - this.traySpawnAnim, 3);
    const pulse = 0.5 + 0.5 * Math.sin(this.shimmerPhase * 1.2);

    this.engine.tray.forEach((piece, idx) => {
      if (piece.used || idx === this.draggingIndex) return;
      if (this.returnAnim && this.returnAnim.trayIndex === idx) return;
      const center = slotCenters[idx];

      // Subtle pill highlight when Rotate mode is active, smart-hinted, or tap-selected
      const isHinted = this.smartHint?.trayIndex === idx;
      if (this.activePowerUp === 'rotate' || this.selectedIndex === idx || isHinted) {
        ctx.save();
        const boxW = slotWidth - 12;
        const boxH = trayHeight - 10;
        drawRoundedRect(ctx, center.x - boxW / 2, center.y - boxH / 2, boxW, boxH, 16);
        ctx.fillStyle =
          this.activePowerUp === 'rotate' || isHinted
            ? `rgba(217, 84, 63, ${0.1 + pulse * 0.09})`
            : this.theme.previewValid;
        ctx.fill();
        ctx.strokeStyle = this.theme.accent;
        ctx.lineWidth = 1.6;
        ctx.setLineDash(this.activePowerUp === 'rotate' || isHinted ? [5, 4] : []);
        ctx.stroke();
        ctx.restore();
      }

      // Compute miniature tile size so even 5x1 or 3x3 fits nicely in slot
      const maxDim = Math.max(piece.rows, piece.cols, 3);
      const maxSlotSpan = Math.min(slotWidth - 22, trayHeight - 20);
      const miniCell = Math.min(cellSize * 0.56, maxSlotSpan / maxDim) * (0.75 + 0.25 * ease);
      const miniGap = Math.max(2, miniCell * 0.12);

      const pieceW = piece.cols * miniCell + (piece.cols - 1) * miniGap;
      const pieceH = piece.rows * miniCell + (piece.rows - 1) * miniGap;
      const startX = center.x - pieceW / 2;
      const startY = center.y - pieceH / 2 + (1 - ease) * 14;

      const palette = this.theme.tiles[piece.color];
      for (const cell of piece.cells) {
        const tx = startX + cell.c * (miniCell + miniGap);
        const ty = startY + cell.r * (miniCell + miniGap);
        this.drawJewelTile(ctx, tx, ty, miniCell, palette, 1, 0, ease);
      }
    });
  }

  private drawReturningPiece(ctx: CanvasRenderingContext2D): void {
    if (!this.returnAnim) return;
    const piece = this.engine.tray[this.returnAnim.trayIndex];
    if (!piece || piece.used) return;

    const { slotCenters, slotWidth, trayHeight, cellSize, cellGap } = this.layout;
    const target = slotCenters[this.returnAnim.trayIndex];
    const t = 1 - Math.pow(1 - this.returnAnim.progress, 3);

    const maxDim = Math.max(piece.rows, piece.cols, 3);
    const maxSlotSpan = Math.min(slotWidth - 22, trayHeight - 20);
    const miniCell = Math.min(cellSize * 0.56, maxSlotSpan / maxDim);
    const startCell = cellSize * this.returnAnim.fromScale;

    const curCell = startCell + (miniCell - startCell) * t;
    const curGap = cellGap * (curCell / cellSize);
    const cx = this.returnAnim.fromX + (target.x - this.returnAnim.fromX) * t;
    const cy = this.returnAnim.fromY + (target.y - this.returnAnim.fromY) * t;

    const pieceW = piece.cols * curCell + (piece.cols - 1) * curGap;
    const pieceH = piece.rows * curCell + (piece.rows - 1) * curGap;
    const startX = cx - pieceW / 2;
    const startY = cy - pieceH / 2;
    const palette = this.theme.tiles[piece.color];

    for (const cell of piece.cells) {
      const tx = startX + cell.c * (curCell + curGap);
      const ty = startY + cell.r * (curCell + curGap);
      this.drawJewelTile(ctx, tx, ty, curCell, palette, 1, 0, 0.96);
    }
  }

  private drawDraggedPiece(ctx: CanvasRenderingContext2D): void {
    if (this.draggingIndex === null) return;
    const piece = this.engine.tray[this.draggingIndex];
    if (!piece || piece.used) return;

    const { cellSize, cellGap } = this.layout;
    const activeCell = cellSize * this.dragScale;
    const activeGap = cellGap * this.dragScale;
    const pieceW = piece.cols * activeCell + (piece.cols - 1) * activeGap;
    const pieceH = piece.rows * activeCell + (piece.rows - 1) * activeGap;

    const startX = this.dragX - pieceW / 2;
    const startY = this.dragY + this.dragOffsetY - pieceH / 2;
    const palette = this.theme.tiles[piece.color];

    // Elevated floating drop shadow under lifted piece
    ctx.save();
    ctx.fillStyle = this.theme.isDark ? 'rgba(0, 0, 0, 0.38)' : 'rgba(54, 42, 28, 0.16)';
    for (const cell of piece.cells) {
      const tx = startX + cell.c * (activeCell + activeGap);
      const ty = startY + cell.r * (activeCell + activeGap) + 9;
      drawRoundedRect(ctx, tx + 2, ty, activeCell - 4, activeCell - 2, Math.max(5, activeCell * 0.22));
      ctx.fill();
    }
    ctx.restore();

    for (const cell of piece.cells) {
      const tx = startX + cell.c * (activeCell + activeGap);
      const ty = startY + cell.r * (activeCell + activeGap);
      this.drawJewelTile(ctx, tx, ty, activeCell, palette, 1.03, 0, 0.97);
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      drawRoundedRect(ctx, -p.size / 2, -p.size / 2, p.size, p.size, p.size * 0.3);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawCallouts(ctx: CanvasRenderingContext2D): void {
    for (const c of this.callouts) {
      const t = c.life / c.maxLife;
      const alpha = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 0.8);
      const scale = t < 0.18 ? 0.72 + (t / 0.18) * 0.38 : 1.02;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y);
      ctx.scale(scale, scale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeStyle = this.theme.isDark ? 'rgba(12, 17, 23, 0.85)' : 'rgba(255, 252, 246, 0.92)';
      ctx.strokeText(c.text, 0, 0);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, 0, 0);

      if (c.subtext) {
        ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.lineWidth = 3;
        ctx.strokeText(c.subtext, 0, 22);
        ctx.fillStyle = this.theme.textPrimary;
        ctx.fillText(c.subtext, 0, 22);
      }

      ctx.restore();
    }
  }
}
