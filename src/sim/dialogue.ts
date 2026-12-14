/** Conversations as small graphs: a line, some replies, and what each changes. */
import type { CharacterId } from './characters';
import type { GameState } from './save';

export interface Choice {
  text: string;
  /** The next line, or null to end the conversation. */
  next: string | null;
  trust?: number;
  evidence?: number;
  flag?: string;
}

export interface Line {
  speaker: string;
  text: string;
  /** A different wording for one character. */
  as?: Partial<Record<CharacterId, string>>;
  /** What the player should take away, shown under the line. */
  lesson?: string;
  choices: Choice[];
}

export interface Dialogue {
  id: string;
  /** The first line, picked from what has already happened. */
  start(state: GameState): string;
  lines: Record<string, Line>;
}

export function lineText(line: Line, character: CharacterId): string {
  return line.as?.[character] ?? line.text;
}

/** Apply one reply. The given state is not changed. */
export function choose(
  dialogue: Dialogue,
  state: GameState,
  lineId: string,
  index: number,
): { state: GameState; next: string | null } {
  const choice = dialogue.lines[lineId]?.choices[index];
  if (!choice) return { state, next: lineId };
  const flags =
    choice.flag && !state.flags.includes(choice.flag) ? [...state.flags, choice.flag] : state.flags;
  return {
    state: {
      ...state,
      flags,
      trust: Math.max(0, state.trust + (choice.trust ?? 0)),
      evidence: Math.max(0, state.evidence + (choice.evidence ?? 0)),
    },
    next: choice.next,
  };
}

/**
 * What a finished or abandoned conversation leaves behind. Only reaching a new
 * milestone keeps the changes, so retrying cannot be used to collect points.
 */
export function settle(before: GameState, after: GameState): GameState {
  return after.flags.length > before.flags.length ? after : before;
}
