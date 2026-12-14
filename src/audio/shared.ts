/**
 * One talking engine for the whole game, so the choice is shared.
 *
 * Four modes: 'voiced' (the default: lines recorded offline with a local
 * voice model, shipped as small clips), 'blips' ( short sung syllables per character, the
 * same on every machine), 'spoken' (the browser's speech voices, which vary by
 * system and can sound wrong) and 'off'. The choice is remembered.
 */
import { blipsAvailable, createBlips } from './blips';
import { createClips } from './clips';
import { createVoice } from './voice';

export type TalkMode = 'voiced' | 'blips' | 'spoken' | 'off';
/** v2: recorded voices arrived, so every player starts on them once. */
export const TALK_KEY = 'first-rupee:talk-v2';

const spoken = createVoice({ store: null });
spoken.setEnabled(true);
const blips = createBlips();
const clips = createClips();

function readMode(): TalkMode {
  try {
    const saved = window.localStorage.getItem(TALK_KEY);
    if (saved === 'voiced' || saved === 'blips' || saved === 'spoken' || saved === 'off') return saved;
  } catch { /* blocked storage */ }
  return 'voiced';
}

let mode: TalkMode = typeof window === 'undefined' ? 'off' : readMode();
let muted = false;
/** When a line without measurable audio stops, for the mouth to rest. */
let talkingUntil = 0;

/** The modes this browser can do, in the order the button cycles. */
function modes(): TalkMode[] {
  const list: TalkMode[] = [];
  if (typeof Audio !== 'undefined') list.push('voiced');
  if (blipsAvailable()) list.push('blips');
  if (spoken.available) list.push('spoken');
  list.push('off');
  return list;
}

export const voice = {
  get mode(): TalkMode {
    return modes().includes(mode) ? mode : 'off';
  },
  get available(): boolean {
    return modes().length > 1;
  },
  get enabled(): boolean {
    return this.mode !== 'off';
  },
  /** Step to the next mode and remember it. */
  cycle(): TalkMode {
    const list = modes();
    mode = list[(list.indexOf(this.mode) + 1) % list.length]!;
    this.stop();
    try { window.localStorage.setItem(TALK_KEY, mode); } catch { /* blocked storage */ }
    return mode;
  },
  setEnabled(on: boolean): void {
    mode = on ? (modes()[0] ?? 'off') : 'off';
  },
  /** 0..1, for recorded voices and chatter. */
  setVolume(volume: number): void {
    clips.setVolume(volume);
    blips.setVolume(volume);
  },
  /** Pick a mode directly, and remember it. */
  setMode(next: TalkMode): void {
    if (!modes().includes(next)) return;
    mode = next;
    this.stop();
    try { window.localStorage.setItem(TALK_KEY, mode); } catch { /* blocked storage */ }
  },
  /** The modes this browser offers, with labels. */
  get choices(): { id: TalkMode; label: string }[] {
    const labels: Record<TalkMode, string> = { voiced: 'Recorded voices', blips: 'Chatter', spoken: 'Browser voice', off: 'Off' };
    return modes().map((id) => ({ id, label: labels[id] }));
  },
  /** The sound button silences the blips too. */
  setMuted(on: boolean): void {
    muted = on;
    if (on) this.stop();
  },
  /**
   * Say a line. Returns roughly how long it takes, in seconds, so captions
   * can type in step with it (a reading pace when nothing is heard).
   */
  speak(text: string, who: string): number {
    const now = this.mode;
    const reading = Math.max(1.2, text.length / 32);
    const started = typeof performance === 'undefined' ? 0 : performance.now();
    const until = (seconds: number) => { talkingUntil = now === 'off' || (muted && now !== 'spoken') ? 0 : started + seconds * 1000; return seconds; };
    // Sound off silences effects and chatter; voices have their own button.
    if (muted && now === 'blips') return until(reading);
    // Recorded voices first; any unrecorded line falls back to chatter.
    if (now === 'voiced') {
      const seconds = clips.play(text, who);
      if (seconds !== null) { talkingUntil = 0; return seconds; }
    }
    if (now === 'blips' || (now === 'voiced' && !muted)) blips.speak(text, who);
    else if (now === 'spoken') {
      spoken.speak(text, who);
      return until(Math.max(1.5, text.length / 15));
    }
    return until(reading);
  },
  /**
   * How loud the speaking voice is right now, 0..1. Recorded voices are
   * measured; other modes flap gently for as long as the line lasts.
   */
  level(): number {
    const heard = clips.level();
    if (heard > 0.02) return heard;
    const now = typeof performance === 'undefined' ? 0 : performance.now();
    if (now < talkingUntil) return 0.35 + 0.3 * Math.abs(Math.sin(now / 70));
    return 0;
  },
  stop(): void {
    talkingUntil = 0;
    clips.stop();
    blips.stop();
    spoken.stop();
  },
};
