import { describe, expect, it } from 'vitest';
import { GROUND_LAYERS } from './groundDetail';

describe('ground layers', () => {
  it('keeps every stacked layer at least 0.02 above the one it sits on', () => {
    const L = GROUND_LAYERS;
    const stacks: [number, number][] = [
      [L.road, L.grass], [L.roadMark, L.road], [L.manhole, L.road], [L.footpath, L.plate],
      [L.kerbStone, L.road], [L.drainCover, L.footpath],
    ];
    for (const [top, below] of stacks) expect(top - below).toBeGreaterThanOrEqual(0.02 - 1e-9);
  });
});
