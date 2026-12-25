const MUTE_KEY = 'apurogesto_muted_v1';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private listeners = new Set<(muted: boolean) => void>();

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    this.getContext();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(value: boolean) {
    this.muted = value;
    try {
      localStorage.setItem(MUTE_KEY, String(value));
    } catch {
      // ignore storage quota errors
    }
    this.listeners.forEach((cb) => cb(value));
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public subscribe(listener: (muted: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.22,
    startOffset = 0,
    endFreq?: number
  ) {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** Crisp clock tick for last 10 seconds */
  public playTick(urgent = false) {
    this.playTone(urgent ? 1040 : 760, 0.06, 'triangle', urgent ? 0.22 : 0.14);
  }

  /** Countdown beep (3, 2, 1, GO!) */
  public playCountdown(isGo = false) {
    if (isGo) {
      this.playTone(880, 0.22, 'triangle', 0.28, 0);
      this.playTone(1318.5, 0.28, 'sine', 0.25, 0.06);
    } else {
      this.playTone(587.3, 0.14, 'triangle', 0.22);
    }
  }

  /** Joyful ascending chime for correct answer */
  public playCorrect() {
    this.playTone(523.25, 0.14, 'triangle', 0.24, 0);
    this.playTone(659.25, 0.14, 'triangle', 0.24, 0.07);
    this.playTone(783.99, 0.16, 'triangle', 0.25, 0.14);
    this.playTone(1046.5, 0.28, 'sine', 0.26, 0.21);
  }

  /** Soft descending bloop for skip */
  public playSkip() {
    this.playTone(420, 0.16, 'sine', 0.2, 0, 260);
    this.playTone(290, 0.18, 'triangle', 0.15, 0.09, 210);
  }

  /** Friendly game-show buzzer when time expires */
  public playTimeUp() {
    this.playTone(230, 0.28, 'sawtooth', 0.16, 0, 175);
    this.playTone(175, 0.45, 'sawtooth', 0.18, 0.26, 125);
  }

  /** Snappy roulette tick */
  public playRouletteTick() {
    this.playTone(660, 0.04, 'square', 0.08);
  }

  /** Roulette reveal chord */
  public playRouletteReveal() {
    this.playTone(523.25, 0.22, 'triangle', 0.2, 0);
    this.playTone(659.25, 0.22, 'triangle', 0.2, 0.05);
    this.playTone(783.99, 0.35, 'triangle', 0.24, 0.1);
  }

  /** Celebratory podium fanfare */
  public playFanfare() {
    const notes = [
      { f: 523.25, t: 0, d: 0.16 },
      { f: 659.25, t: 0.14, d: 0.16 },
      { f: 783.99, t: 0.28, d: 0.16 },
      { f: 1046.5, t: 0.44, d: 0.45 },
      { f: 783.99, t: 0.62, d: 0.18 },
      { f: 1046.5, t: 0.8, d: 0.65 },
    ];
    for (const n of notes) {
      this.playTone(n.f, n.d, 'triangle', 0.24, n.t);
      this.playTone(n.f / 2, n.d, 'sine', 0.12, n.t);
    }
  }
}

export const soundEngine = new SoundEngine();

export function vibrateDevice(pattern: number | number[]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Gracefully degrade on iOS Safari or unsupported browsers
  }
}
