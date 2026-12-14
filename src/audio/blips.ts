/**
 * Talk blips: every speaker "talks" in short sung syllables instead of words.
 *
 * Browser speech voices read the lines in a flat, often wrong accent, and they
 * differ on every machine. Blips sound the same everywhere, carry the mood of
 * a line (a question rises, an exclamation jumps) and never fight the text on
 * screen, which the player reads anyway.
 *
 * Each syllable is a tiny vowel: a sawtooth glottal source pushed through two
 * band-pass "formant" filters tuned to the vowel in the text (a, e, i, o, u).
 * The speaker's pitch, speed and timbre are fixed per name, so Priya always
 * sounds like Priya. Nothing is downloaded; the audio context is created on
 * the first line, which always follows a click or a key press.
 */

/** Vowel formants (Hz): first and second resonance. */
const FORMANTS: Record<string, [number, number]> = {
  a: [800, 1250],
  e: [450, 1900],
  i: [320, 2300],
  o: [500, 900],
  u: [350, 750],
};

/** What one speaker sounds like. */
export interface Timbre {
  /** Base pitch in Hz. */
  pitch: number;
  /** Syllables per second. */
  rate: number;
  /** How far the pitch wanders between syllables, in semitones. */
  wobble: number;
  /** Formant shift: above 1 sounds smaller and brighter. */
  size: number;
}

/** Fixed timbres for the named cast; anyone else gets one from their name. */
const CAST: Record<string, Timbre> = {
  lakshmi: { pitch: 235, rate: 11, wobble: 3, size: 1.08 },
  priya: { pitch: 275, rate: 13, wobble: 4, size: 1.14 },
  ramesh: { pitch: 125, rate: 9, wobble: 2, size: 0.92 },
  iqbal: { pitch: 140, rate: 10.5, wobble: 3, size: 0.95 },
  devi: { pitch: 215, rate: 10, wobble: 2.5, size: 1.05 },
  'mrs rao': { pitch: 200, rate: 9.5, wobble: 2, size: 1.02 },
  you: { pitch: 180, rate: 12, wobble: 2.5, size: 1 },
};

/** A stable number from a string. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The timbre of a speaker: the cast's own, or a stable one from the name. */
export function timbreOf(who: string): Timbre {
  const key = who.trim().toLowerCase();
  const known = CAST[key] ?? CAST[key.split(' ')[0] ?? ''];
  if (known) return known;
  const h = hash(key);
  const high = h % 2 === 0;
  return {
    pitch: high ? 190 + (h % 90) : 110 + (h % 60),
    rate: 9 + ((h >> 3) % 5),
    wobble: 2 + ((h >> 6) % 3),
    size: high ? 1.02 + ((h >> 9) % 10) / 100 : 0.9 + ((h >> 9) % 8) / 100,
  };
}

/** One sung syllable. */
export interface Syllable {
  vowel: keyof typeof FORMANTS;
  /** Semitones above the speaker's pitch. */
  step: number;
  /** Start time in seconds from the first syllable. */
  at: number;
  /** Length in seconds. */
  length: number;
  /** 0..1 loudness. */
  accent: number;
}

/** The longest line, in syllables: long text only talks for a moment. */
export const MAX_SYLLABLES = 26;

/**
 * Turn a line of text into syllables. Pure, so it can be tested.
 *
 * Each word gives one or two syllables using its own vowels; a question rises
 * at the end, an exclamation jumps, and commas and full stops add a breath.
 */
export function syllablesOf(text: string, timbre: Timbre): Syllable[] {
  const words = text.toLowerCase().match(/[a-zÀ-ɏ']+|[,.!?;:]/g) ?? [];
  const out: Syllable[] = [];
  const beat = 1 / timbre.rate;
  const question = /\?\s*$/.test(text);
  const shout = /!\s*$/.test(text);
  let t = 0;
  let seed = hash(text);
  const next = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507) >>> 0;
    return (seed % 1000) / 1000;
  };
  for (const word of words) {
    if (out.length >= MAX_SYLLABLES) break;
    if (/^[,;:]$/.test(word)) { t += beat * 1.6; continue; }
    if (/^[.!?]$/.test(word)) { t += beat * 2.4; continue; }
    const vowels = (word.match(/[aeiou]/g) ?? ['a']) as (keyof typeof FORMANTS)[];
    const count = Math.min(vowels.length, word.length > 5 ? 2 : 1);
    for (let i = 0; i < count && out.length < MAX_SYLLABLES; i++) {
      const vowel = vowels[Math.floor((i * vowels.length) / count)] ?? 'a';
      out.push({
        vowel,
        step: (next() - 0.5) * 2 * timbre.wobble,
        at: t,
        length: beat * (0.7 + next() * 0.25),
        accent: 0.75 + next() * 0.25,
      });
      t += beat;
    }
    t += beat * 0.25;
  }
  if (out.length > 0) {
    const last = out[out.length - 1]!;
    if (question) { last.step += 5; if (out.length > 1) out[out.length - 2]!.step += 2; }
    if (shout) { out[0]!.step += 4; out[0]!.accent = 1; }
    // A statement settles down at its end.
    if (!question && !shout) last.step -= 2;
  }
  return out;
}

export interface Blips {
  speak(text: string, who: string): void;
  setVolume(volume: number): void;
  stop(): void;
}

/** The browser AudioContext, if any. */
function audioContextClass(): (new () => AudioContext) | null {
  const w = typeof window === 'undefined' ? null : (window as unknown as { AudioContext?: new () => AudioContext; webkitAudioContext?: new () => AudioContext });
  return w?.AudioContext ?? w?.webkitAudioContext ?? null;
}

/** True when this browser can play blips. */
export function blipsAvailable(): boolean {
  return audioContextClass() !== null;
}

export function createBlips(): Blips {
  let ctx: AudioContext | null = null;
  let bus: GainNode | null = null;
  let playing: { stop(): void }[] = [];
  let volume = 0.9;

  function context(): AudioContext | null {
    if (ctx) return ctx;
    const Ctor = audioContextClass();
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
      bus = ctx.createGain();
      bus.gain.value = 0.36 * volume;
      const soften = ctx.createBiquadFilter();
      soften.type = 'lowpass';
      soften.frequency.value = 4200;
      bus.connect(soften).connect(ctx.destination);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function stop(): void {
    for (const node of playing) {
      try { node.stop(); } catch { /* already stopped */ }
    }
    playing = [];
  }

  function speak(text: string, who: string): void {
    const ac = context();
    if (!ac || !bus) return;
    if (ac.state === 'suspended') void ac.resume().catch(() => undefined);
    stop();
    const timbre = timbreOf(who);
    const start = ac.currentTime + 0.03;
    for (const s of syllablesOf(text, timbre)) {
      const at = start + s.at;
      const end = at + s.length;
      const f0 = timbre.pitch * Math.pow(2, s.step / 12);
      const osc = ac.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0 * 1.04, at);
      osc.frequency.exponentialRampToValueAtTime(f0, at + s.length * 0.4);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.95, end);
      const env = ac.createGain();
      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(s.accent, at + 0.012);
      env.gain.exponentialRampToValueAtTime(s.accent * 0.55, at + s.length * 0.6);
      env.gain.exponentialRampToValueAtTime(0.0001, end);
      const [f1, f2] = FORMANTS[s.vowel] ?? FORMANTS.a!;
      osc.connect(env);
      for (const [freq, q, level] of [[f1 * timbre.size, 6, 1], [f2 * timbre.size, 9, 0.6]] as const) {
        const band = ac.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = freq;
        band.Q.value = q;
        const g = ac.createGain();
        g.gain.value = level;
        env.connect(band).connect(g).connect(bus);
      }
      osc.start(at);
      osc.stop(end + 0.02);
      playing.push(osc);
      osc.onended = () => { playing = playing.filter((o) => o !== osc); };
    }
  }

  return {
    speak,
    stop,
    setVolume(next: number) {
      volume = Math.min(1, Math.max(0, next));
      if (bus) bus.gain.value = 0.36 * volume;
    },
  };
}
