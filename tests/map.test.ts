import { describe, expect, it } from 'vitest';
import { PLACES, ROADS, TOWN } from '../src/world/map';
import { parseRoute } from '../src/ui/routes';

describe('town map', () => {
  it('has the seven places once each', () => {
    expect(PLACES.map((p) => p.id).sort()).toEqual(
      ['chai', 'college', 'courier', 'home', 'investor', 'market', 'workshop'],
    );
  });
  it('keeps buildings and roads inside the town', () => {
    for (const r of [...PLACES, ...ROADS]) {
      expect(Math.abs(r.x) + r.w / 2).toBeLessThanOrEqual(TOWN.width / 2);
      expect(Math.abs(r.z) + r.d / 2).toBeLessThanOrEqual(TOWN.depth / 2);
    }
  });
  it('does not overlap buildings', () => {
    for (const [i, a] of PLACES.entries())
      for (const b of PLACES.slice(i + 1)) {
        const apart = Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2;
        expect(apart, `${a.id} overlaps ${b.id}`).toBe(true);
      }
  });
  it('routes to the town', () => {
    expect(parseRoute('#/town')).toBe('town');
  });
});
