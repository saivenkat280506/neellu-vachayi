import { describe, expect, it } from 'vitest';
import { LAKSHMI_SPOT, PEOPLE, PERSON_SIZE, PLACES, SHOPS, TOWN, TREES, TREE_SIZE } from '../src/world/map';

describe('townspeople placement', () => {
  it('has the six people once, with Lakshmi where she was', () => {
    expect(PEOPLE.map((p) => p.id).sort()).toEqual(['devi', 'iqbal', 'lakshmi', 'priya', 'ramesh', 'rao']);
    const l = PEOPLE.find((p) => p.id === 'lakshmi')!;
    expect([l.x, l.z]).toEqual([LAKSHMI_SPOT.x, LAKSHMI_SPOT.z]);
  });
  it('stands everyone on open ground, apart from each other', () => {
    const solids = [...PLACES, ...SHOPS, ...TREES.map((t) => ({ ...t, w: TREE_SIZE, d: TREE_SIZE }))];
    for (const [i, p] of PEOPLE.entries()) {
      expect(Math.abs(p.x)).toBeLessThan(TOWN.width / 2 - 1);
      expect(Math.abs(p.z)).toBeLessThan(TOWN.depth / 2 - 1);
      for (const s of solids) {
        const apart = Math.abs(p.x - s.x) >= (s.w + PERSON_SIZE) / 2 || Math.abs(p.z - s.z) >= (s.d + PERSON_SIZE) / 2;
        expect(apart, `${p.id} at ${s.x},${s.z}`).toBe(true);
      }
      for (const q of PEOPLE.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(5);
    }
  });
});
