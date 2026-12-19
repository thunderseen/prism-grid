// Procedural Web Audio API synthesizer for warm ceramic/glass puzzle sound effects.
// Zero external audio files = instant load on web portals and tiny Android APK size.

const PENTATONIC_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private adMuted = false;
  private hapticsEnabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setHapticsEnabled(enabled: boolean): void {
    this.hapticsEnabled = enabled;
  }

  /** Required by Poki & CrazyGames QA: mute audio cleanly while an ad plays */
  public setAdMuted(muted: boolean): void {
    this.adMuted = muted;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || this.adMuted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public vibrate(pattern: number | number[]): void {
    if (!this.hapticsEnabled) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore on unsupported browsers
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    endFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playPickup(): void {
    this.tone(420, 0.065, 'sine', 0.11, 0, 560);
    this.vibrate(8);
  }

  public playPlace(): void {
    // Tactile porcelain thock + subtle warm harmonic
    this.tone(175, 0.09, 'triangle', 0.18, 0, 115);
    this.tone(350, 0.075, 'sine', 0.09, 0.008, 410);
    this.vibrate(14);
  }

  public playInvalid(): void {
    this.tone(180, 0.08, 'sine', 0.08, 0, 140);
  }

  public playClear(lines: number, streak: number): void {
    const baseIdx = Math.min(Math.max(0, streak - 1), 4);
    const noteCount = Math.min(2 + lines, 5);
    for (let i = 0; i < noteCount; i++) {
      const freq = PENTATONIC_HZ[Math.min(baseIdx + i, PENTATONIC_HZ.length - 1)];
      this.tone(freq, 0.28, 'sine', 0.14, i * 0.055);
      this.tone(freq * 2, 0.18, 'triangle', 0.045, i * 0.055 + 0.01);
    }
    this.vibrate(lines >= 2 ? [18, 28, 32] : [16, 20]);
  }

  public playBlast(): void {
    this.tone(140, 0.24, 'triangle', 0.24, 0, 48);
    this.tone(520, 0.16, 'sine', 0.11, 0.04, 880);
    this.vibrate([24, 30, 24]);
  }

  public playRotate(): void {
    this.tone(500, 0.07, 'sine', 0.1, 0, 680);
    this.vibrate(10);
  }

  public playFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, 0.36, 'sine', 0.14, idx * 0.075);
      this.tone(n * 1.5, 0.22, 'triangle', 0.04, idx * 0.075 + 0.02);
    });
    this.vibrate([20, 40, 30, 40, 50]);
  }

  public playGameOver(): void {
    const notes = [392.0, 349.23, 293.66, 246.94];
    notes.forEach((n, idx) => {
      this.tone(n, 0.24, 'sine', 0.1, idx * 0.095);
    });
  }

  public playUiTap(): void {
    this.tone(580, 0.045, 'sine', 0.07, 0, 640);
  }

  public playMeow(): void {
    // Playful friendly cat chirp-meow synthesized with smooth pitch glide
    this.tone(520, 0.14, 'triangle', 0.11, 0, 760);
    this.tone(760, 0.16, 'sine', 0.1, 0.11, 490);
    this.vibrate(12);
  }

  public playMilestone(): void {
    const notes = [587.33, 783.99, 1174.66];
    notes.forEach((n, idx) => {
      this.tone(n, 0.24, 'sine', 0.11, idx * 0.06);
    });
    this.vibrate([12, 22, 18]);
  }
}

export const soundEngine = new SoundEngine();
