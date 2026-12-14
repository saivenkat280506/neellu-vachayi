/**
 * Spoken voices for First Rupee.
 *
 * The browser does the talking: `speechSynthesis` is built in, so the game
 * ships no audio files, downloads nothing and makes no network calls.
 *
 * Every speaker keeps a stable voice, pitch and rate, so Priya always sounds
 * like Priya. A new line cancels the line before it. Voices are off until the
 * player turns them on, and that choice is remembered in `first-rupee:voices`.
 */

/** Where the voices-on choice is remembered. */
export const VOICES_KEY = 'first-rupee:voices';

/** The part of localStorage this needs. */
export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** One installed system voice. */
export interface VoiceLike {
  name: string;
  lang: string;
  voiceURI?: string;
  localService?: boolean;
  default?: boolean;
}

/** The part of a speech utterance this needs. */
export interface UtteranceLike {
  text: string;
  lang: string;
  pitch: number;
  rate: number;
  volume: number;
  voice?: VoiceLike | null;
}

/** The part of the browser speech engine this needs. */
export interface SynthesisLike {
  speak(utterance: UtteranceLike): void;
  cancel(): void;
  getVoices(): VoiceLike[];
}

export interface Voice {
  /** Say a line in the voice of `who`. A new line cancels the previous one. */
  speak(text: string, who: string): void;
  /** Stop whatever is being said. */
  stop(): void;
  /** Turn voices on or off. Voices are off by default. */
  setEnabled(on: boolean): void;
  readonly enabled: boolean;
  /** True when this browser has speech synthesis at all. */
  readonly available: boolean;
}

/** Optional hooks, used by the tests and by anyone who wants another store. */
export interface VoiceOptions {
  /** Where the voices flag lives. Defaults to `localStorage`. */
  store?: Store | null;
  /** The speech engine. Defaults to the browser's `speechSynthesis`. */
  synthesis?: SynthesisLike | null;
  /** Makes an utterance. Defaults to the browser's `SpeechSynthesisUtterance`. */
  createUtterance?: ((text: string) => UtteranceLike) | null;
}

/** What a speaker sounds like. Kept for the whole session. */
interface Assignment {
  voice: VoiceLike | null;
  voiceKey: string;
  lang: string;
  pitch: number;
  rate: number;
}

export function createVoice(options: VoiceOptions = {}): Voice {
  const store = options.store === undefined ? defaultStore() : options.store;
  const synthesis = options.synthesis === undefined ? defaultSynthesis() : options.synthesis;
  const makeUtterance =
    options.createUtterance === undefined ? defaultUtteranceFactory() : options.createUtterance;

  let enabled = readEnabled(store);
  const assignments = new Map<string, Assignment>();

  function speak(text: string, who: string): void {
    if (!enabled) return;
    const synth = synthesis;
    if (!synth) return;
    const line = text.trim();
    if (!line) return;
    try {
      const assignment = assignmentFor(who);
      const utterance = makeUtterance?.(line);
      if (!utterance) return;
      utterance.text = line;
      utterance.lang = assignment.lang;
      utterance.pitch = assignment.pitch;
      utterance.rate = assignment.rate;
      if (assignment.voice) utterance.voice = assignment.voice;
      synth.cancel();
      synth.speak(utterance);
    } catch {
      /* A voice that fails must never break the game. */
    }
  }

  function stop(): void {
    const synth = synthesis;
    if (!synth) return;
    try {
      synth.cancel();
    } catch {
      /* Ignore. */
    }
  }

  function setEnabled(on: boolean): void {
    enabled = on;
    writeEnabled(store, enabled);
    if (!enabled) stop();
  }

  /** The voice of one speaker, remembered so it never changes mid-session. */
  function assignmentFor(who: string): Assignment {
    const key = who.trim().toLowerCase() || 'unknown';
    const candidates = candidatesFor(synthesis);
    const cached = assignments.get(key);
    if (cached) {
      if (!cached.voice) return cached; // No installed voices: keep pitch and rate.
      const still = candidates.find((v) => voiceKey(v) === cached.voiceKey);
      if (still) {
        const refreshed: Assignment = { ...cached, voice: still };
        assignments.set(key, refreshed);
        return refreshed;
      }
    }
    const fresh = buildAssignment(key, candidates);
    assignments.set(key, fresh);
    return fresh;
  }

  return {
    speak,
    stop,
    setEnabled,
    get enabled(): boolean {
      return enabled;
    },
    get available(): boolean {
      return synthesis !== null;
    },
  };
}

/** Picks the installed voice for a speaker from the hash of their name. */
function buildAssignment(key: string, candidates: VoiceLike[]): Assignment {
  const hash = hashName(key);
  const pitch = pitchFor(hash);
  const rate = rateFor(hash);
  const voice = candidates.length ? candidates[hash % candidates.length] ?? null : null;
  if (!voice) {
    return { voice: null, voiceKey: '', lang: 'en-IN', pitch, rate };
  }
  return {
    voice,
    voiceKey: voiceKey(voice),
    lang: voice.lang || 'en-IN',
    pitch,
    rate,
  };
}

/** Novelty and robot voices that ship with some systems: never for people. */
const NOVELTY = /bells|bubbles|boing|bad news|good news|cellos|organ|trinoids|whisper|zarvox|wobble|jester|superstar|albert|bahh|hysterical|deranged|pipe organ|junior|ralph|fred|kathy/i;
/** Names that usually mean a higher quality, natural sounding voice. */
const NATURAL = /enhanced|premium|natural|neural|online|google|siri/i;
const langOf = (v: VoiceLike) => (v.lang || '').toLowerCase().replace('_', '-');

/**
 * Indian English first, then other English, British before US. Natural voices come before plain ones; novelty voices are dropped.
 */
function preferredVoices(voices: VoiceLike[]): VoiceLike[] {
  const usable = voices.filter((v) => !NOVELTY.test(v.name || ''));
  const rank = (list: VoiceLike[]) => {
    const natural = list.filter((v) => NATURAL.test(v.name || ''));
    return natural.length >= 2 ? natural : list;
  };
  const enIN = usable.filter((v) => langOf(v).startsWith('en-in'));
  const hiIN = usable.filter((v) => langOf(v).startsWith('hi-in'));
  // Two or more Indian English voices give the cast enough variety alone;
  // with just one, Hindi voices (which speak English with an Indian accent)
  // join so not everyone shares one voice.
  if (enIN.length >= 2) return rank(enIN);
  if (enIN.length) return [...enIN, ...hiIN];
  const english = usable.filter((v) => langOf(v).startsWith('en'));
  const commonwealth = english.filter((v) => /-(gb|uk|au|ie|za)/.test(langOf(v)));
  if (commonwealth.length) return rank(commonwealth);
  if (english.length) return rank(english);
  if (hiIN.length) return hiIN;
  return usable.length ? usable : voices;
}

function candidatesFor(synthesis: SynthesisLike | null): VoiceLike[] {
  if (!synthesis) return [];
  try {
    return preferredVoices(synthesis.getVoices() ?? []);
  } catch {
    return [];
  }
}

/** A stable name for a voice, so it can be found again later. */
function voiceKey(voice: VoiceLike): string {
  return voice.voiceURI || voice.name;
}

/** Same name, same voice: FNV-1a, so nothing is random between sessions. */
function hashName(name: string): number {
  let hash = 2166136261;
  for (let i = 0; i < name.length; i++) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** A little above or below the default pitch. */
function pitchFor(hash: number): number {
  return round2(0.94 + (hash % 13) / 100);
}

/** A little slower or faster than the default speed. */
function rateFor(hash: number): number {
  return round2(0.95 + ((hash >>> 8) % 9) / 100);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function readEnabled(store: Store | null): boolean {
  try {
    return store?.getItem(VOICES_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeEnabled(store: Store | null, enabled: boolean): void {
  try {
    store?.setItem(VOICES_KEY, enabled ? 'true' : 'false');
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

/** Null when this machine cannot speak at all. */
function defaultSynthesis(): SynthesisLike | null {
  try {
    const g = globalThis as unknown as { speechSynthesis?: SynthesisLike };
    return g.speechSynthesis ?? null;
  } catch {
    return null;
  }
}

/** The browser's utterance class, or a plain stand-in when it is missing. */
function defaultUtteranceFactory(): (text: string) => UtteranceLike {
  try {
    const g = globalThis as unknown as {
      SpeechSynthesisUtterance?: new (text: string) => UtteranceLike;
    };
    const Ctor = g.SpeechSynthesisUtterance;
    if (Ctor) return (text) => new Ctor(text);
  } catch {
    /* Fall through to the plain stand-in. */
  }
  return (text) => ({ text, lang: '', pitch: 1, rate: 1, volume: 1, voice: null });
}
