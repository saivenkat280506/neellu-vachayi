import { describe, expect, it } from 'vitest';
import { DEVI } from './devi';
import { IQBAL } from './iqbal';
import { PRIYA } from './priya';
import { RAO } from './rao';
import { RAMESH } from './ramesh';
import { choose, settle, type Dialogue } from '../sim/dialogue';
import { newGame, type GameState } from '../sim/save';

interface Person {
  name: string;
  dialogue: Dialogue;
  flag: string;
}

const PEOPLE: Person[] = [
  { name: 'Priya', dialogue: PRIYA, flag: 'talked-priya' },
  { name: 'Ramesh', dialogue: RAMESH, flag: 'talked-ramesh' },
  { name: 'Iqbal', dialogue: IQBAL, flag: 'talked-iqbal' },
  { name: 'Devi', dialogue: DEVI, flag: 'talked-devi' },
  { name: 'Mrs Rao', dialogue: RAO, flag: 'talked-rao' },
];

/** Every line reachable from a start line, following choices. */
function reachable(dialogue: Dialogue, roots: string[]): Set<string> {
  const seen = new Set<string>();
  const queue = [...roots];
  while (queue.length) {
    const id = queue.pop()!;
    if (seen.has(id)) continue;
    const line = dialogue.lines[id];
    if (!line) continue;
    seen.add(id);
    for (const c of line.choices) if (c.next) queue.push(c.next);
  }
  return seen;
}

/** The most evidence a player can collect in one conversation. */
function maxEvidence(dialogue: Dialogue, lineId: string, state: GameState, seen: Set<string>): number {
  const line = dialogue.lines[lineId];
  if (!line) return state.evidence;
  let best = state.evidence;
  line.choices.forEach((c, index) => {
    const key = `${lineId}->${c.next ?? 'end'}`;
    if (seen.has(key)) return;
    const next = new Set(seen).add(key);
    const result = choose(dialogue, state, lineId, index);
    const value = c.next ? maxEvidence(dialogue, c.next, result.state, next) : result.state.evidence;
    best = Math.max(best, value);
  });
  return best;
}

describe.each(PEOPLE)('$name conversation', ({ name, dialogue, flag }) => {
  const { lines } = dialogue;

  it('has between five and seven lines', () => {
    expect(Object.keys(lines).length).toBeGreaterThanOrEqual(5);
    expect(Object.keys(lines).length).toBeLessThanOrEqual(7);
  });

  it('has no broken links or dead ends', () => {
    for (const [id, line] of Object.entries(lines)) {
      expect(line.choices.length, id).toBeGreaterThan(0);
      for (const c of line.choices) if (c.next !== null) expect(lines[c.next], `${id} -> ${c.next}`).toBeDefined();
    }
  });

  it('reaches every line and can always finish', () => {
    const seen = reachable(dialogue, ['hello', 'again']);
    expect([...seen].sort()).toEqual(Object.keys(lines).sort());
    const ends = new Set(Object.keys(lines).filter((id) => lines[id]!.choices.some((c) => c.next === null)));
    for (let changed = true; changed; ) {
      changed = false;
      for (const [id, line] of Object.entries(lines))
        if (!ends.has(id) && line.choices.some((c) => c.next && ends.has(c.next))) { ends.add(id); changed = true; }
    }
    expect(ends.size).toBe(Object.keys(lines).length);
  });

  it('has exactly one lesson and one again line', () => {
    const lessons = Object.entries(lines).filter(([, line]) => line.lesson);
    expect(lessons).toHaveLength(1);
    expect(lessons[0]![1].lesson).toBeTruthy();
    expect(lines['again']).toBeDefined();
    expect(lines['again']!.choices.every((c) => c.next === null)).toBe(true);
  });

  it('awards evidence for asking about past behaviour, capped at three', () => {
    const before = newGame('student');
    let state = before;
    let id: string | null = dialogue.start(state);
    expect(id).toBe('hello');
    // Ask how they carry lunch, what they tried, what would work, then close.
    for (const pick of [1, 0, 0, 0]) ({ state, next: id } = choose(dialogue, state, id!, pick));
    expect(id).toBeNull();
    expect(state.evidence).toBe(3);
    expect(state.flags).toContain(flag);
    expect(dialogue.start(state)).toBe('again');
  });

  it('never awards more than three evidence', () => {
    const state = newGame('student');
    expect(maxEvidence(dialogue, 'hello', state, new Set())).toBe(3);
  });

  it('gives polite praise and no evidence for "would you buy it"', () => {
    const before = newGame('engineer');
    const first = choose(dialogue, before, 'hello', 0);
    expect(first.next).toBe('praise');
    expect(first.state.evidence).toBe(0);
    const second = choose(dialogue, first.state, 'praise', 1);
    expect(second.next).toBe('end-praise');
    expect(second.state.evidence).toBe(0);
    expect(second.state.flags).not.toContain(flag);
  });

  it('keeps points only when the interview flag is reached', () => {
    const before = newGame('homemaker');
    const asked = choose(dialogue, before, 'hello', 1).state;
    expect(asked.flags).not.toContain(flag);
    expect(settle(before, asked)).toBe(before);
    const done = choose(dialogue, asked, 'habit', 0).state;
    expect(done.evidence).toBeGreaterThan(0);
    expect(done.flags).not.toContain(flag);
    expect(settle(before, done)).toBe(before);
  });

  it('never mutates the state it was given', () => {
    const before = newGame('student');
    choose(dialogue, before, 'hello', 1);
    choose(dialogue, before, 'praise', 0);
    expect(before).toEqual(newGame('student'));
  });

  it('has its own id and flag, different from the others', () => {
    expect(dialogue.id).toBe(flag.replace('talked-', ''));
    const others = PEOPLE.filter((p) => p.name !== name);
    for (const other of others) expect(other.flag).not.toBe(flag);
  });
});
