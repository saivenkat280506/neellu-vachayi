import { ambienceMixInto, strideInterval, type AmbienceMix } from './ambience';

/**
 * Quiet sounds for First Rupee.
 *
 * There are no audio files: every sound is synthesized with a short noise
 * buffer, oscillators and filters, so the game ships without a download.
 *
 * The audio context is only created inside `unlock()`, which the game should
 * call from a user gesture because browsers block sound before that.
 */

/** Where the mute choice is remembered. */
export const MUTE_KEY = 'first-rupee:muted';

/** The part of localStorage this needs. */
export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The part of an AudioParam this needs. */
export interface ParamLike {
  value: number;
  setValueAtTime(value: number, time: number): void;
  linearRampToValueAtTime(value: number, time: number): void;
  exponentialRampToValueAtTime(value: number, time: number): void;
  cancelScheduledValues?(time: number): void;
}

/** The part of an audio node this needs. */
export interface NodeLike {
  connect(destination: unknown): unknown;
}

export interface OscillatorLike extends NodeLike {
  type: string;
  frequency: ParamLike;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface GainLike extends NodeLike {
  gain: ParamLike;
}

export interface FilterLike extends NodeLike {
  type: string;
  frequency: ParamLike;
  Q: ParamLike;
}

export interface BufferLike {
  getChannelData(channel: number): Float32Array;
}

export interface BufferSourceLike extends NodeLike {
  buffer: BufferLike | null;
  start(when?: number): void;
  stop(when?: number): void;
}

/** The part of an AudioContext this needs. */
export interface AudioContextLike {
  currentTime: number;
  sampleRate: number;
  state: string;
  destination: unknown;
  createOscillator(): OscillatorLike;
  createGain(): GainLike;
  createBiquadFilter(): FilterLike;
  createBufferSource(): BufferSourceLike;
  createBuffer(channels: number, length: number, sampleRate: number): BufferLike;
  resume?(): Promise<void>;
  close?(): Promise<void>;
}

export interface Sound {
  /** Create the audio context. Call this from a user gesture. */
  unlock(): void;
  /** A soft footstep. Limited to about three per second. */
  step(): void;
  /** Update spatial ambience and walking cadence. */
  setPlace(x: number, z: number, speed: number): void;
  /** Lower generated ambience while dialogue is playing. */
  duck(on: boolean): void;
  /** A short dialogue blip. */
  blip(): void;
  /** A short success chime. */
  success(): void;
  setMuted(m: boolean): void;
  readonly muted: boolean;
  dispose(): void;
}

/** Optional hooks, used by the tests and by anyone who wants another store. */
export interface SoundOptions {
  /** Where the mute flag lives. Defaults to `localStorage`. */
  store?: Store | null;
  /** Makes the audio context. Defaults to the browser's AudioContext. */
  createContext?: () => AudioContextLike | null;
}

const AMBIENCE_LEVEL = 0.018;
const AMBIENCE_KEYS = ['birds', 'market', 'traffic', 'water'] as const;

export function createSound(options: SoundOptions = {}): Sound {
  const store = options.store === undefined ? defaultStore() : options.store;
  const makeContext = options.createContext === undefined ? defaultContextFactory() : options.createContext;

  let context: AudioContextLike | null = null;
  let master: GainLike | null = null;
  let noise: BufferLike | null = null;
  let muted = readMuted(store);
  let lastStep = Number.NEGATIVE_INFINITY;
  let disposed = false;
  let speed = 2; // Preserve the former ~3 steps/second cadence until position updates arrive.
  let voiceDuck = false;
  let place = { x: 0, z: 0 };
  const currentMix: AmbienceMix = { birds: 0, market: 0, traffic: 0, water: 0 };
  let ambient: Record<'birds' | 'market' | 'traffic' | 'water', GainLike> | null = null;

  function unlock(): void {
    if (disposed || context) return;
    try {
      const ctx = makeContext?.() ?? null;
      if (!ctx) return; // No Web Audio here: stay silent instead of failing.
      context = ctx;
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', visibilityChanged);
      const out = ctx.createGain();
      out.gain.value = muted ? 0 : 1;
      out.connect(ctx.destination);
      master = out;
      // Quiet, sustained tones give each place a soft texture without looping samples.
      try {
        ambient = { birds: ctx.createGain(), market: ctx.createGain(), traffic: ctx.createGain(), water: ctx.createGain() };
        for (const [kind, gain] of Object.entries(ambient)) {
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = kind === 'birds' ? 1800 : kind === 'market' ? 500 : kind === 'traffic' ? 180 : 700;
          osc.type = kind === 'traffic' ? 'sine' : 'triangle';
          osc.frequency.value = kind === 'birds' ? 740 : kind === 'market' ? 165 : kind === 'traffic' ? 58 : 220;
          gain.gain.value = 0;
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(out);
          osc.start();
        }
        applyPlace();
      } catch { ambient = null; }
      try {
        ctx.resume?.()?.catch(() => {
          /* The browser may still hold the context closed. */
        });
      } catch {
        /* Ignore: sound simply stays off. */
      }
    } catch {
      context = null;
      master = null;
    }
  }

  function step(): void {
    if (disposed || muted || hidden()) return;
    const ctx = context;
    const out = master;
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    if (now - lastStep < strideInterval(speed)) return;
    lastStep = now;
    try {
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700 + Math.random() * 500;
      filter.Q.value = 0.7;
      const gain = ctx.createGain();
      envelope(gain.gain, now, 0.05, 0.008, 0.11);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      source.start(now);
      source.stop(now + 0.16);
    } catch {
      /* A sound that fails must never break the game. */
    }
  }

  function setPlace(x: number, z: number, nextSpeed: number): void {
    place.x = x;
    place.z = z;
    speed = Number.isFinite(nextSpeed) ? Math.max(0, nextSpeed) : 0;
    applyPlace();
  }

  function visibilityChanged(): void { applyPlace(); }

  function applyPlace(): void {
    const ctx = context;
    if (!ctx || !ambient) return;
    const mix = ambienceMixInto(place, currentMix);
    const now = ctx.currentTime;
    for (const key of AMBIENCE_KEYS) {
      const gain = ambient[key].gain;
      gain.cancelScheduledValues?.(now);
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(muted || hidden() ? 0 : AMBIENCE_LEVEL * mix[key] * (voiceDuck ? 0.22 : 1), now + 1.5);
    }
  }

  function duck(on: boolean): void {
    voiceDuck = on;
    applyPlace();
  }

  function blip(): void {
    if (disposed || muted || hidden()) return;
    const ctx = context;
    const out = master;
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    try {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(430, now);
      osc.frequency.linearRampToValueAtTime(560, now + 0.05);
      const gain = ctx.createGain();
      envelope(gain.gain, now, 0.04, 0.005, 0.07);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.1);
    } catch {
      /* Ignore. */
    }
  }

  function success(): void {
    if (disposed || muted || hidden()) return;
    const ctx = context;
    const out = master;
    if (!ctx || !out) return;
    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880];
    try {
      for (let i = 0; i < notes.length; i++) {
        const at = now + i * 0.09;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i] ?? 880, at);
        const gain = ctx.createGain();
        envelope(gain.gain, at, 0.07, 0.01, 0.28);
        osc.connect(gain);
        gain.connect(out);
        osc.start(at);
        osc.stop(at + 0.34);
      }
    } catch {
      /* Ignore. */
    }
  }

  function setMuted(m: boolean): void {
    muted = m;
    writeMuted(store, muted);
    applyMute();
  }

  function dispose(): void {
    disposed = true;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', visibilityChanged);
    const ctx = context;
    context = null;
    master = null;
    ambient = null;
    noise = null;
    lastStep = Number.NEGATIVE_INFINITY;
    if (!ctx) return;
    try {
      ctx.close?.()?.catch(() => {
        /* Already closed. */
      });
    } catch {
      /* Ignore. */
    }
  }

  function applyMute(): void {
    const ctx = context;
    const out = master;
    if (!ctx || !out) return;
    try {
      const now = ctx.currentTime;
      const target = muted ? 0 : 1;
      out.gain.cancelScheduledValues?.(now);
      out.gain.setValueAtTime(out.gain.value, now);
      out.gain.linearRampToValueAtTime(target, now + 0.03);
      applyPlace();
    } catch {
      /* Ignore. */
    }
  }

  function noiseBuffer(ctx: AudioContextLike): BufferLike | null {
    if (!noise) {
      const length = Math.max(1, Math.floor(ctx.sampleRate * 0.2));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      noise = buffer;
    }
    return noise;
  }

  return {
    unlock,
    step,
    setPlace,
    duck,
    blip,
    success,
    setMuted,
    get muted(): boolean {
      return muted;
    },
    dispose,
  };
}

/** A short soft attack and a smooth fade away. */
function envelope(param: ParamLike, now: number, peak: number, attack: number, decay: number): void {
  param.setValueAtTime(0.0001, now);
  param.linearRampToValueAtTime(peak, now + attack);
  param.exponentialRampToValueAtTime(0.0001, now + attack + decay);
}

function hidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

function readMuted(store: Store | null): boolean {
  try {
    return store?.getItem(MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeMuted(store: Store | null, muted: boolean): void {
  try {
    store?.setItem(MUTE_KEY, muted ? 'true' : 'false');
  } catch {
    /* Storage may be blocked; the game then simply forgets. */
  }
}

/** Storage may be missing or blocked. */
function defaultStore(): Store | null {
  try {
    const ls = (globalThis as { localStorage?: Storage }).localStorage;
    return ls ?? null;
  } catch {
    return null;
  }
}

/** Null when this machine has no Web Audio at all. */
function defaultContextFactory(): (() => AudioContextLike | null) | null {
  const g = globalThis as unknown as {
    AudioContext?: new (options?: { latencyHint?: number | string }) => AudioContextLike;
    webkitAudioContext?: new (options?: { latencyHint?: number | string }) => AudioContextLike;
  };
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  if (!Ctor) return null;
  return () => new Ctor({ latencyHint: 'interactive' });
}
