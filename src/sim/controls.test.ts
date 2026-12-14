import { describe, expect, it } from 'vitest';
import { TALK_RANGE, nearestPlace, rotateInput, steer, stickInput } from './movement';
import { LAKSHMI_SPOT, PERSON_SIZE, PLACES, ROADS, SHOPS, TREES, TREE_SIZE } from '../world/map';

describe('controls', () => {
  it('keeps screen directions when the camera faces north', () => {
    expect(rotateInput({ x: 1, z: -1 }, 0)).toEqual({ x: 1, z: -1 });
  });
  it('turns up-screen away from a swung camera', () => {
    const a = Math.PI / 6;
    const up = rotateInput({ x: 0, z: -1 }, a);
    expect(up.x).toBeCloseTo(-Math.sin(a));
    expect(up.z).toBeCloseTo(-Math.cos(a));
  });
  it('turns with left and right and walks where it faces', () => {
    const turned = steer(0, { x: 1, z: 0 }, 0.1);
    expect(turned.heading).toBeGreaterThan(0);
    expect(Math.hypot(turned.move.x, turned.move.z)).toBe(0);
    const east = steer(Math.PI / 2, { x: 0, z: -1 }, 0.1).move;
    expect(east.x).toBeCloseTo(1);
    expect(east.z).toBeCloseTo(0);
  });
  it('keeps shops clear of places, roads, trees and Lakshmi', () => {
    for (const s of SHOPS)
      for (const o of [...PLACES, ...ROADS, ...TREES.map((t) => ({ ...t, w: TREE_SIZE, d: TREE_SIZE })), { ...LAKSHMI_SPOT, w: PERSON_SIZE, d: PERSON_SIZE }]) {
        const apart = Math.abs(s.x - o.x) >= (s.w + o.w) / 2 || Math.abs(s.z - o.z) >= (s.d + o.d) / 2;
        expect(apart, `${s.name} at ${o.x},${o.z}`).toBe(true);
      }
  });
  it('rests in the dead zone and never exceeds length 1', () => {
    expect(stickInput(3, 3, 50)).toEqual({ x: 0, z: 0 });
    const far = stickInput(300, -400, 50);
    expect(Math.hypot(far.x, far.z)).toBeCloseTo(1);
  });
  it('names the place the walker is beside', () => {
    const chai = PLACES.find((p) => p.id === 'chai')!;
    expect(nearestPlace({ x: chai.x - chai.w / 2 - 1, z: chai.z }, PLACES, 2.5)?.id).toBe('chai');
    expect(nearestPlace({ x: 39, z: -29 }, PLACES, 2.5)).toBeNull();
  });
  it('stands Lakshmi clear of buildings, within reach of the road', () => {
    for (const b of PLACES) {
      const apart =
        Math.abs(LAKSHMI_SPOT.x - b.x) >= (b.w + PERSON_SIZE) / 2 || Math.abs(LAKSHMI_SPOT.z - b.z) >= (b.d + PERSON_SIZE) / 2;
      expect(apart, b.id).toBe(true);
    }
    expect(Math.abs(LAKSHMI_SPOT.z)).toBeLessThan(TALK_RANGE);
  });
  it('keeps trees off the roads and buildings', () => {
    for (const t of TREES)
      for (const r of [...PLACES, ...ROADS]) {
        const apart =
          Math.abs(t.x - r.x) >= (r.w + TREE_SIZE) / 2 + 0.5 || Math.abs(t.z - r.z) >= (r.d + TREE_SIZE) / 2 + 0.5;
        expect(apart, `tree ${t.x},${t.z}`).toBe(true);
      }
  });
});
