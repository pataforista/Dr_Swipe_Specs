import { useCallback, useEffect, useRef } from 'react';
import { useCodexStore } from '../store/useCodexStore';

/**
 * Procedural audio engine (Web Audio API).
 *
 * Lightweight synthesized cues designed to give clear, non-fatiguing feedback
 * without external binary audio assets.
 */

type Dir = 'left' | 'right';

/** Major pentatonic, in semitones above the base pitch, capped at one octave. */
const PENTATONIC_STEPS = [0, 2, 4, 7, 9, 12] as const;

const UNLOCK_EVENTS = ['pointerdown', 'touchend', 'click', 'keydown'] as const;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private supported = true;
  private unlockBound = false;

  private getCtx(): AudioContext | null {
    if (!this.supported || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) { this.supported = false; return null; }
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.35; // keep it gentle
        // Soft limiter: overlapping cues (correct + milestone jingle) never clip.
        const limiter = this.ctx.createDynamicsCompressor();
        limiter.threshold.value = -14;
        limiter.knee.value = 12;
        limiter.ratio.value = 6;
        this.master.connect(limiter);
        limiter.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    } catch {
      this.supported = false;
      return null;
    }
  }

  /** Pre-unlocks AudioContext on the first user gesture (important on iOS Safari). */
  bindUnlock() {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const unlock = () => {
      this.getCtx();
      for (const ev of UNLOCK_EVENTS) window.removeEventListener(ev, unlock);
    };
    // Older iOS Safari only honours resume() from touchend/click, not pointerdown.
    for (const ev of UNLOCK_EVENTS) window.addEventListener(ev, unlock, { passive: true });
  }

  /** A pitched blip with an attack/decay envelope. */
  private tone(opts: {
    type?: OscillatorType;
    from: number;
    to?: number;
    dur: number;
    gain?: number;
    delay?: number;
    filter?: number;
  }) {
    const ctx = this.getCtx();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(opts.from, t0);
    if (opts.to !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.to), t0 + opts.dur);
    const peak = opts.gain ?? 0.6;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    let node: AudioNode = osc;
    if (opts.filter) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = opts.filter;
      osc.connect(lp); node = lp;
    }
    node.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.02);
  }

  /** A short filtered-noise burst — used for paper slides and the marker scratch. */
  private noise(opts: { dur: number; gain?: number; filter?: number; hp?: boolean; delay?: number }) {
    const ctx = this.getCtx();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const len = Math.floor(ctx.sampleRate * opts.dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len); // decaying
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = opts.hp ? 'highpass' : 'lowpass';
    filt.frequency.value = opts.filter ?? 1200;
    const g = ctx.createGain();
    g.gain.value = opts.gain ?? 0.4;
    src.connect(filt); filt.connect(g); g.connect(this.master);
    src.start(t0);
    src.stop(t0 + opts.dur + 0.02);
  }

  swipe(direction: Dir) {
    // Soft paper slide; right (keep) sweeps up, left (discard) sweeps down.
    this.noise({ dur: 0.14, gain: 0.2, filter: direction === 'right' ? 2400 : 1400 });
    this.tone({ type: 'sine', from: direction === 'right' ? 340 : 280, to: direction === 'right' ? 450 : 200, dur: 0.12, gain: 0.15, filter: 1800 });
  }

  correct(combo = 0) {
    // Delayed 45ms so the paper swipe separates cleanly from the verdict cue.
    const step = PENTATONIC_STEPS[Math.min(Math.max(combo - 1, 0), PENTATONIC_STEPS.length - 1)];
    const shift = Math.pow(2, step / 12);
    this.tone({ type: 'sine', from: 660 * shift, to: 880 * shift, dur: 0.12, gain: 0.42, delay: 0.045 });
    this.tone({ type: 'sine', from: 990 * shift, dur: 0.15, gain: 0.28, delay: 0.135, filter: 3200 });
  }

  /** Lower, rounder confirmation for a correct answer in the critical phase. */
  bossCorrect() {
    this.tone({ type: 'triangle', from: 392, to: 523.25, dur: 0.16, gain: 0.42 });
    this.tone({ type: 'sine', from: 784, dur: 0.2, gain: 0.28, delay: 0.11 });
  }

  wrong() {
    // Dry descending buzz (marker scratch), offset 45ms from swipe.
    this.tone({ type: 'sawtooth', from: 240, to: 95, dur: 0.2, gain: 0.28, delay: 0.045, filter: 850 });
    this.noise({ dur: 0.11, gain: 0.16, filter: 800, delay: 0.045 });
  }

  lethal() {
    // Heavier, lower double-hit — distinct from a normal miss, for a fatal error.
    this.tone({ type: 'sawtooth', from: 160, to: 45, dur: 0.34, gain: 0.45, delay: 0.045, filter: 500 });
    this.tone({ type: 'sine', from: 90, to: 35, dur: 0.38, gain: 0.5, delay: 0.095 });
    this.noise({ dur: 0.2, gain: 0.26, filter: 350, delay: 0.045 });
  }

  gacha() {
    // Ascending milestone arpeggio.
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      this.tone({ type: 'triangle', from: f, dur: 0.24, gain: 0.3, delay: i * 0.075 }));
  }

  /** Short reverse sweep confirming an undo/rewind. */
  undo() {
    this.tone({ type: 'triangle', from: 420, to: 260, dur: 0.11, gain: 0.26, filter: 1600 });
  }

  /** Crisp clinical ping confirming the card scanner (lifeline) activated. */
  lifeline() {
    this.tone({ type: 'sine', from: 880, dur: 0.09, gain: 0.22 });
    this.tone({ type: 'sine', from: 1320, dur: 0.12, gain: 0.2, delay: 0.06 });
  }

  /** Warm two-step resolution chord when a patient is stabilized. */
  victory() {
    this.tone({ type: 'triangle', from: 523.25, dur: 0.2, gain: 0.26 });
    this.tone({ type: 'triangle', from: 659.25, dur: 0.22, gain: 0.26, delay: 0.09 });
    this.tone({ type: 'sine', from: 783.99, dur: 0.3, gain: 0.28, delay: 0.18 });
  }

  /** Low, calm descending cue when a patient is lost (ghosted). */
  defeat() {
    // Starts after the lethal hit (~0.45 s) that usually precedes it, so the
    // two low cues do not pile up into one muddy thud.
    const d = 0.45;
    this.tone({ type: 'triangle', from: 220, to: 145, dur: 0.24, gain: 0.3, delay: d, filter: 650 });
    this.tone({ type: 'sine', from: 145, to: 98, dur: 0.34, gain: 0.32, delay: d + 0.16, filter: 500 });
  }

  /** Two-tone hospital monitor alert for the code-red transition (softened triangle). */
  siren() {
    for (let i = 0; i < 3; i++) {
      this.tone({ type: 'triangle', from: 880, dur: 0.2, gain: 0.24, filter: 1400, delay: i * 0.48 });
      this.tone({ type: 'triangle', from: 660, dur: 0.2, gain: 0.24, filter: 1400, delay: i * 0.48 + 0.24 });
    }
  }

  /** Clean monitor pulse for the final 10 seconds countdown. */
  tick() {
    this.tone({ type: 'triangle', from: 1100, to: 820, dur: 0.04, gain: 0.2, filter: 2200 });
  }
}

const engine = new AudioEngine();

const isSoundEnabled = () => useCodexStore.getState().settings?.soundEnabled ?? true;

export const useGameAudio = () => {
  const alarmRef = useRef<number | null>(null);

  useEffect(() => {
    engine.bindUnlock();
  }, []);

  const playSwipe = useCallback((direction: Dir) => {
    if (isSoundEnabled()) engine.swipe(direction);
  }, []);

  const playFeedback = useCallback((type: 'correct' | 'wrong' | 'lethal', combo = 0) => {
    if (!isSoundEnabled()) return;
    if (type === 'correct') engine.correct(combo);
    else if (type === 'lethal') engine.lethal();
    else engine.wrong();
  }, []);

  const playBossCorrect = useCallback(() => {
    if (isSoundEnabled()) engine.bossCorrect();
  }, []);

  const playGacha = useCallback(() => {
    if (isSoundEnabled()) engine.gacha();
  }, []);

  const playCodeRed = useCallback(() => {
    if (isSoundEnabled()) engine.siren();
  }, []);

  const playUndo = useCallback(() => {
    if (isSoundEnabled()) engine.undo();
  }, []);

  const playLifeline = useCallback(() => {
    if (isSoundEnabled()) engine.lifeline();
  }, []);

  const playVictory = useCallback(() => {
    if (isSoundEnabled()) engine.victory();
  }, []);

  const playDefeat = useCallback(() => {
    if (isSoundEnabled()) engine.defeat();
  }, []);

  const startTriageAlarm = useCallback(() => {
    if (alarmRef.current !== null) return;
    if (isSoundEnabled()) engine.tick();
    alarmRef.current = window.setInterval(() => {
      if (isSoundEnabled()) engine.tick();
    }, 1000);
  }, []);

  const stopTriageAlarm = useCallback(() => {
    if (alarmRef.current !== null) {
      clearInterval(alarmRef.current);
      alarmRef.current = null;
    }
  }, []);

  useEffect(() => () => stopTriageAlarm(), [stopTriageAlarm]);

  return {
    playSwipe,
    playFeedback,
    playBossCorrect,
    playGacha,
    playCodeRed,
    playUndo,
    playLifeline,
    playVictory,
    playDefeat,
    startTriageAlarm,
    stopTriageAlarm,
  };
};
