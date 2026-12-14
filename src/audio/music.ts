/**
 * Calm background music, generated live with Web Audio: no files, nothing to
 * license, and never the same twice.
 *
 * - Soft pad chords (D major: Dmaj9, Bm9, Gmaj9, A6sus) every four bars.
 * - A low tanpura-like drone on D and A that breathes slowly.
 * - A sparse plucked melody (a bright, quickly fading tone, like a small
 *   santoor or kalimba) on the D major pentatonic scale, with a soft echo.
 * - A quiet bass note at the start of each bar.
 *
 * Tempo 70 BPM. The music ducks while someone is talking.
 */

const BPM = 70;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
/** MIDI notes of each chord: bass, then the pad voicing. */
const CHORDS: [number, number[]][] = [
  [38, [62, 66, 69, 73, 76]], // Dmaj9
  [35, [62, 66, 69, 71, 73]], // Bm9
  [31, [59, 62, 66, 69, 71]], // Gmaj9
  [33, [61, 64, 66, 69, 71]], // A6sus
];
/** D major pentatonic, two octaves, for the melody. */
const SCALE = [74, 76, 78, 81, 83, 86, 88, 90, 93];

/** A rotating voicing pattern; a full signature takes over three minutes. */
export function sectionPattern(section: number): { chord: number; transpose: number } {
  const n = Math.max(0, Math.floor(section));
  return { chord: (n * 3) % CHORDS.length, transpose: [-2, 0, 2, 4][Math.floor(n / 4) % 4]! };
}

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

export interface Music {
  /** Start (from a click or key press) or keep playing. */
  start(): void;
  stop(): void;
  setEnabled(on: boolean): void;
  readonly enabled: boolean;
  /** 0..1 */
  setVolume(volume: number): void;
  /** Lower the music while someone speaks. */
  duck(on: boolean): void;
}

export const MUSIC_KEY = 'first-rupee:music';

export function createMusic(): Music {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let duckGain: GainNode | null = null;
  let echoIn: GainNode | null = null;
  let drone: { stop(): void } | null = null;
  let timer = 0;
  let nextBar = 0;
  let bar = 0;
  let volume = 0.45;
  let enabled = readEnabled();
  let lastNote = 3;

  function readEnabled(): boolean {
    try {
      return window.localStorage.getItem(MUSIC_KEY) !== 'off';
    } catch {
      return true;
    }
  }

  function setup(): AudioContext | null {
    if (ctx) return ctx;
    const w = window as unknown as { AudioContext?: new () => AudioContext; webkitAudioContext?: new () => AudioContext };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0;
    duckGain = ctx.createGain();
    duckGain.gain.value = 1;
    const warm = ctx.createBiquadFilter();
    warm.type = 'lowpass';
    warm.frequency.value = 5200;
    master.connect(duckGain).connect(warm).connect(ctx.destination);
    // A soft echo for the melody: delay with feedback, darkened each pass.
    echoIn = ctx.createGain();
    const delay = ctx.createDelay(2);
    delay.delayTime.value = BEAT * 0.75;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.38;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2400;
    echoIn.connect(delay).connect(tone).connect(feedback).connect(delay);
    tone.connect(master);
    return ctx;
  }

  function pad(at: number, notes: number[]): void {
    const c = ctx!;
    for (const [i, note] of notes.entries()) {
      for (const detune of [-6, 6]) {
        const osc = c.createOscillator();
        osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.value = hz(note);
        osc.detune.value = detune;
        const g = c.createGain();
        const peak = 0.028;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(peak, at + 1.6);
        g.gain.setValueAtTime(peak, at + BAR * 4 - 1.2);
        g.gain.linearRampToValueAtTime(0.0001, at + BAR * 4 + 0.8);
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1400;
        osc.connect(lp).connect(g).connect(master!);
        osc.start(at);
        osc.stop(at + BAR * 4 + 1);
      }
    }
  }

  function bass(at: number, note: number): void {
    const c = ctx!;
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = hz(note + 12);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(0.16, at + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, at + BEAT * 3.5);
    osc.connect(g).connect(master!);
    osc.start(at);
    osc.stop(at + BEAT * 3.6);
  }

  /** A plucked note: a bright attack that fades fast, with a shimmer above. */
  function pluck(at: number, note: number, loud: number): void {
    const c = ctx!;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(0.09 * loud, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 1.6);
    for (const [mult, level] of [[1, 1], [2, 0.32], [3.01, 0.12]] as const) {
      const osc = c.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = hz(note) * mult;
      const h = c.createGain();
      h.gain.value = level;
      osc.connect(h).connect(g);
      osc.start(at);
      osc.stop(at + 1.7);
    }
    g.connect(master!);
    g.connect(echoIn!);
  }

  function startDrone(): void {
    const c = ctx!;
    const out = c.createGain();
    out.gain.value = 0.0001;
    out.gain.linearRampToValueAtTime(0.05, c.currentTime + 6);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    lp.Q.value = 2;
    // The filter breathes slowly, like a tanpura's buzz opening and closing.
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.07;
    const depth = c.createGain();
    depth.gain.value = 260;
    lfo.connect(depth).connect(lp.frequency);
    const oscs = [38, 45, 50].map((note, i) => {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz(note);
      o.detune.value = i * 3 - 3;
      const g = c.createGain();
      g.gain.value = i === 1 ? 0.6 : 1;
      o.connect(g).connect(lp);
      o.start();
      return o;
    });
    lp.connect(out).connect(master!);
    lfo.start();
    drone = {
      stop() {
        const t = c.currentTime;
        out.gain.cancelScheduledValues(t);
        out.gain.setValueAtTime(out.gain.value, t);
        out.gain.linearRampToValueAtTime(0.0001, t + 1.5);
        for (const o of [...oscs, lfo]) o.stop(t + 1.6);
      },
    };
  }

  /** Schedule whatever bars start in the next little while. */
  function schedule(): void {
    const c = ctx!;
    while (nextBar < c.currentTime + 0.6) {
      const section = sectionPattern(Math.floor(bar / 4));
      const chord = CHORDS[section.chord]!;
      if (bar % 4 === 0) pad(nextBar, chord[1].map((note) => note + section.transpose));
      bass(nextBar, chord[0] + section.transpose);
      // A wandering melody: mostly steps, sometimes rests, gentle on the beat.
      for (let eighth = 0; eighth < 8; eighth++) {
        const play = Math.random() < (eighth % 2 === 0 ? 0.42 : 0.18);
        if (!play || (bar % 8 === 7 && eighth > 3)) continue;
        lastNote = Math.max(0, Math.min(SCALE.length - 1, lastNote + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]!));
        pluck(nextBar + eighth * (BEAT / 2) + (Math.random() - 0.5) * 0.02, SCALE[lastNote]!, eighth % 4 === 0 ? 1 : 0.7);
      }
      nextBar += BAR;
      bar++;
    }
  }

  function fadeTo(value: number, seconds: number): void {
    if (!ctx || !master) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(value, t + seconds);
  }

  function start(): void {
    if (!enabled || timer) return;
    const c = setup();
    if (!c) return;
    void c.resume().catch(() => undefined);
    nextBar = c.currentTime + 0.2;
    startDrone();
    fadeTo(volume, 3);
    timer = window.setInterval(schedule, 150);
    schedule();
  }

  function stop(): void {
    if (!timer) return;
    window.clearInterval(timer);
    timer = 0;
    fadeTo(0.0001, 1.2);
    drone?.stop();
    drone = null;
  }

  return {
    start,
    stop,
    get enabled() { return enabled; },
    setEnabled(on: boolean) {
      enabled = on;
      try { window.localStorage.setItem(MUSIC_KEY, on ? 'on' : 'off'); } catch { /* blocked storage */ }
      if (on) start();
      else stop();
    },
    setVolume(next: number) {
      volume = Math.min(1, Math.max(0, next));
      if (timer) fadeTo(volume, 0.3);
    },
    duck(on: boolean) {
      if (!ctx || !duckGain) return;
      const t = ctx.currentTime;
      duckGain.gain.cancelScheduledValues(t);
      duckGain.gain.setValueAtTime(duckGain.gain.value, t);
      duckGain.gain.linearRampToValueAtTime(on ? 0.35 : 1, t + (on ? 0.3 : 1.2));
    },
  };
}
