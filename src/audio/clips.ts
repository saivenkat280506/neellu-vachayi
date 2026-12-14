/**
 * Recorded voice lines: small MP3s made once, offline, with the Kokoro-82M
 * voice model (scripts/voices/record.py). They ship in public/voices with the
 * game and load from the same folder, so there is no server and no network.
 *
 * Playback goes through one Web Audio context, unlocked by the player's first
 * click or key press. Browsers (Safari above all) silently refuse a plain
 * <audio>.play() that is not inside a gesture, but an unlocked context plays
 * whenever it is asked. Where fetch is not allowed (a file:// page) it falls
 * back to an <audio> element. A line without a clip returns false, and the
 * caller falls back to chatter.
 */
import { clipKey } from './clipKey';
import recorded from './clips.json';

/** Every recorded clip and its length in seconds. */
const lengths = new Map<string, number>(Object.entries(recorded as Record<string, number>));
const known = new Set<string>(lengths.keys());
/** Bump when the clips are re-recorded, so no browser plays a cached old take. */
const VERSION = 'omni2';

export interface Clips {
  /** 0..1 */
  setVolume(volume: number): void;
  /** Play the recorded line; its length in seconds, or null when there is none. */
  play(text: string, who: string): number | null;
  /** How loud the voice is right now, 0..1, for moving mouths. */
  level(): number;
  stop(): void;
  has(text: string, who: string): boolean;
}

type Ctor = new () => AudioContext;

export function createClips(base = 'voices/'): Clips {
  const w = typeof window === 'undefined' ? null : (window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor });
  const AC = w?.AudioContext ?? w?.webkitAudioContext ?? null;
  let ctx: AudioContext | null = null;
  const buffers = new Map<string, Promise<AudioBuffer | null>>();
  let source: AudioBufferSourceNode | null = null;
  let element: HTMLAudioElement | null = null;
  /** Bumped on every play or stop, so a slow load never plays a stale line. */
  let turn = 0;
  let volume = 0.9;
  let analyser: AnalyserNode | null = null;
  let samples: Float32Array<ArrayBuffer> | null = null;

  function context(): AudioContext | null {
    if (!ctx && AC) {
      try { ctx = new AC(); } catch { ctx = null; }
    }
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    return ctx;
  }

  // Unlock on the first gesture: create and resume the context, and play one
  // silent sample, which is what iOS Safari needs.
  if (typeof window !== 'undefined') {
    const unlock = () => {
      const c = context();
      if (c) {
        const silent = c.createBufferSource();
        silent.buffer = c.createBuffer(1, 1, 22050);
        silent.connect(c.destination);
        silent.start();
      }
      if (c?.state === 'running') {
        window.removeEventListener('pointerdown', unlock, true);
        window.removeEventListener('keydown', unlock, true);
        window.removeEventListener('touchend', unlock, true);
      }
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    window.addEventListener('touchend', unlock, true);
  }

  function load(key: string): Promise<AudioBuffer | null> {
    let pending = buffers.get(key);
    if (!pending) {
      const c = context();
      pending = !c
        ? Promise.resolve(null)
        : fetch(`${base}${key}.mp3?v=${VERSION}`)
            .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
            .then((data) => c.decodeAudioData(data))
            .catch(() => null);
      buffers.set(key, pending);
    }
    return pending;
  }

  function stop(): void {
    turn++;
    try { source?.stop(); } catch { /* already stopped */ }
    source = null;
    if (element) {
      element.pause();
      element.removeAttribute('src');
      element = null;
    }
  }

  function playElement(key: string): void {
    if (typeof Audio === 'undefined') return;
    element = new Audio(`${base}${key}.mp3?v=${VERSION}`);
    element.volume = Math.min(1, volume);
    void element.play().catch(() => undefined);
  }

  return {
    has: (text, who) => known.has(clipKey(text, who)),
    setVolume(next) {
      volume = Math.min(1, Math.max(0, next));
    },
    play(text, who) {
      const key = clipKey(text, who);
      if (!known.has(key)) return null;
      stop();
      const mine = turn;
      void load(key).then((buffer) => {
        if (mine !== turn) return;
        const c = context();
        if (!buffer || !c) return playElement(key);
        const node = c.createBufferSource();
        node.buffer = buffer;
        const gain = c.createGain();
        gain.gain.value = volume * 1.1;
        if (!analyser) {
          analyser = c.createAnalyser();
          analyser.fftSize = 512;
          samples = new Float32Array(analyser.fftSize);
        }
        node.connect(analyser);
        node.connect(gain).connect(c.destination);
        node.start();
        source = node;
        node.onended = () => { if (source === node) source = null; };
      });
      return lengths.get(key) ?? null;
    },
    level() {
      if (!analyser || !samples || !source) return 0;
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const v of samples) sum += v * v;
      return Math.min(1, Math.sqrt(sum / samples.length) * 6);
    },
    stop,
  };
}
