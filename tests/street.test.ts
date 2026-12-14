import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { PLAYER_RADIUS, START, type Obstacle, type Vec2 } from '../src/sim/movement';
import { createStreet } from '../src/world/street';
import {
  PEOPLE,
  PERSON_SIZE,
  PLACES,
  SHOPS,
  STREET_OBSTACLES,
  TREES,
  TREE_SIZE,
} from '../src/world/map';

/** True when a point is inside a footprint. */
function inside(point: Vec2, box: Obstacle): boolean {
  return Math.abs(point.x - box.x) < box.w / 2 && Math.abs(point.z - box.z) < box.d / 2;
}

/** True when a player standing here would touch an obstacle. */
function blocked(x: number, z: number, obstacles: Obstacle[]): boolean {
  for (const o of obstacles) {
    if (
      x > o.x - o.w / 2 - PLAYER_RADIUS &&
      x < o.x + o.w / 2 + PLAYER_RADIUS &&
      z > o.z - o.d / 2 - PLAYER_RADIUS &&
      z < o.z + o.d / 2 + PLAYER_RADIUS
    ) {
      return true;
    }
  }
  return false;
}

/** The whole town as the walker sees it. */
const TOWN_SOLIDS: Obstacle[] = [
  ...PLACES.map(({ x, z, w, d }) => ({ x, z, w, d })),
  ...TREES.map(({ x, z }) => ({ x, z, w: TREE_SIZE, d: TREE_SIZE })),
  ...PEOPLE.map(({ x, z }) => ({ x, z, w: PERSON_SIZE, d: PERSON_SIZE })),
  ...SHOPS.map(({ x, z, w, d }) => ({ x, z, w, d })),
  ...STREET_OBSTACLES,
];

/** Grid search: can the walker get from one point to the other? */
function canWalk(from: Vec2, to: Vec2, obstacles: Obstacle[]): boolean {
  const step = 0.1;
  const minX = -18.5;
  const maxX = 13;
  const minZ = -6;
  const maxZ = 2;
  const cols = Math.round((maxX - minX) / step) + 1;
  const rows = Math.round((maxZ - minZ) / step) + 1;
  const startX = Math.round((from.x - minX) / step);
  const startZ = Math.round((from.z - minZ) / step);
  const endX = Math.round((to.x - minX) / step);
  const endZ = Math.round((to.z - minZ) / step);
  const seen = new Uint8Array(cols * rows);
  const queue: number[] = [startZ * cols + startX];
  seen[queue[0]!] = 1;

  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head]!;
    const x = cell % cols;
    const z = Math.floor(cell / cols);
    if (x === endX && z === endZ) return true;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
      const next = nz * cols + nx;
      if (seen[next]) continue;
      if (blocked(minX + nx * step, minZ + nz * step, obstacles)) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return false;
}

afterEach(() => vi.unstubAllGlobals());

describe('street collision', () => {
  it('returns the prop footprints from createStreet', () => {
    vi.stubGlobal('document', {
      createElement: () => ({ width: 0, height: 0, getContext: () => null }),
    });
    const ramp = new THREE.Texture();
    const street = createStreet(ramp);
    expect(street.obstacles).toEqual(STREET_OBSTACLES);
    street.dispose();
    ramp.dispose();
  });

  it('keeps the spawn and all six talk spots clear of street props', () => {
    for (const spot of [START, ...PEOPLE]) {
      for (const prop of STREET_OBSTACLES) {
        expect(inside(spot, prop), `${spot.x},${spot.z} overlaps a street prop`).toBe(false);
      }
    }
  });

  it('keeps the main street walkable end to end', () => {
    expect(canWalk(START, { x: 12.5, z: 0 }, TOWN_SOLIDS)).toBe(true);
  });
});
