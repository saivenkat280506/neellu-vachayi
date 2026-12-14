import { describe, expect, it } from 'vitest';
import { PLAYER_RADIUS as R, SPEED, START, stepPlayer } from '../src/sim/movement';
import { PLACES, TOWN } from '../src/world/map';

const open = { width: 100, depth: 100 };
const wall = [{ x: 5, z: 0, w: 2, d: 20 }];

describe('stepPlayer', () => {
  it('moves at SPEED and ignores zero input', () => {
    expect(stepPlayer({ x: 0, z: 0 }, { x: 1, z: 0 }, 0.1, [], open).x).toBeCloseTo(SPEED * 0.1);
    expect(stepPlayer({ x: 2, z: 3 }, { x: 0, z: 0 }, 0.1, [], open)).toEqual({ x: 2, z: 3 });
  });
  it('is not faster diagonally and clamps long frames', () => {
    const p = stepPlayer({ x: 0, z: 0 }, { x: 1, z: 1 }, 5, [], open);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(SPEED * 0.1);
  });
  it('stops at a wall and slides along it', () => {
    let p = { x: 0, z: 0 };
    for (let i = 0; i < 20; i++) p = stepPlayer(p, { x: 1, z: 1 }, 0.1, wall, open);
    expect(p.x).toBeLessThanOrEqual(4 - R + 1e-6);
    expect(p.x).toBeGreaterThan(4 - R - 0.6);
    expect(p.z).toBeGreaterThan(5);
  });
  it('stays inside the town', () => {
    let p = { x: 0, z: 0 };
    for (let i = 0; i < 100; i++) p = stepPlayer(p, { x: -1, z: 0 }, 0.1, [], open);
    expect(p.x).toBeCloseTo(-open.width / 2 + R);
  });
  it('starts outside every building and inside the town', () => {
    for (const b of PLACES) {
      const inside = Math.abs(START.x - b.x) < b.w / 2 + R && Math.abs(START.z - b.z) < b.d / 2 + R;
      expect(inside, b.id).toBe(false);
    }
    expect(Math.abs(START.x)).toBeLessThan(TOWN.width / 2);
    expect(Math.abs(START.z)).toBeLessThan(TOWN.depth / 2);
  });
});
