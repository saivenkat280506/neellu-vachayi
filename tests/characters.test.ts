import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../src/sim/characters';

describe('characters', () => {
  it('has the three starting people with agreed values', () => {
    const rows = CHARACTERS.map((c) => [c.id, c.savings, c.freeHours]);
    expect(rows).toEqual([
      ['student', 15000, 6],
      ['engineer', 200000, 3],
      ['homemaker', 50000, 4],
    ]);
    for (const c of CHARACTERS) expect(c.name && c.strength).toBeTruthy();
  });
});
