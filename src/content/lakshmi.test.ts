import { describe, expect, it } from 'vitest';
import { LAKSHMI } from './lakshmi';
import { choose, settle } from '../sim/dialogue';
import { newGame, type GameState } from '../sim/save';

const { lines } = LAKSHMI;

describe('Lakshmi conversation', () => {
  it('has no broken links or dead ends', () => {
    for (const [id, line] of Object.entries(lines)) {
      expect(line.choices.length, id).toBeGreaterThan(0);
      for (const c of line.choices) if (c.next !== null) expect(lines[c.next], `${id} -> ${c.next}`).toBeDefined();
    }
  });
  it('reaches every line and can always finish', () => {
    const seen = new Set<string>();
    const queue = ['hello', 'again'];
    while (queue.length) {
      const id = queue.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      for (const c of lines[id]!.choices) if (c.next) queue.push(c.next);
    }
    expect([...seen].sort()).toEqual(Object.keys(lines).sort());
    const ends = new Set(Object.keys(lines).filter((id) => lines[id]!.choices.some((c) => c.next === null)));
    for (let changed = true; changed; ) {
      changed = false;
      for (const [id, line] of Object.entries(lines))
        if (!ends.has(id) && line.choices.some((c) => c.next && ends.has(c.next))) { ends.add(id); changed = true; }
    }
    expect(ends.size).toBe(Object.keys(lines).length);
  });
  it('rewards asking about real behaviour and remembers it', () => {
    let state: GameState = newGame('student');
    let id: string | null = LAKSHMI.start(state);
    for (const pick of [1, 0, 0, 0]) ({ state, next: id } = choose(LAKSHMI, state, id!, pick));
    expect(id).toBeNull();
    expect(state.evidence).toBe(3);
    expect(LAKSHMI.start(state)).toBe('again');
  });
  it('keeps points only when a milestone is reached', () => {
    const before = newGame('student');
    const asked = choose(LAKSHMI, before, 'hello', 1).state;
    expect(settle(before, asked)).toBe(before);
    const done = choose(LAKSHMI, asked, 'detail', 0).state;
    expect(settle(before, done)).toBe(done);
  });
  it('gives no evidence for chasing praise, and never mutates', () => {
    const before = newGame('engineer');
    const first = choose(LAKSHMI, before, 'hello', 0);
    const second = choose(LAKSHMI, first.state, 'praise', 0);
    expect(second.state.evidence).toBe(0);
    expect(choose(LAKSHMI, before, 'hello', 2).state.trust).toBe(0);
    expect(before).toEqual(newGame('engineer'));
  });
});
