import { describe, expect, it } from 'vitest';
import { PLAYER_RADIUS, START, type Obstacle } from '../sim/movement';
import { NOTICES } from '../content/notices';
import { BLOCKS, PEOPLE, PERSON_SIZE, PLACES, SHOPPERS, SHOPS, STREET_OBSTACLES, TOWN, TREES, TREE_SIZE } from './map';

const SOLIDS: Obstacle[] = [
  ...PLACES, ...SHOPS, ...STREET_OBSTACLES, ...BLOCKS,
  ...TREES.map(({ x, z }) => ({ x, z, w: TREE_SIZE, d: TREE_SIZE })),
  ...[...PEOPLE, ...SHOPPERS].map(({ x, z }) => ({ x, z, w: PERSON_SIZE, d: PERSON_SIZE })),
];

/** Flood the walkable grid from the start; returns a test for reached points. */
function flood(step = 0.5) {
  const half = { x: TOWN.width / 2 - PLAYER_RADIUS, z: TOWN.depth / 2 - PLAYER_RADIUS };
  const cols = Math.floor((2 * half.x) / step) + 1;
  const rows = Math.floor((2 * half.z) / step) + 1;
  const free = (x: number, z: number) =>
    !SOLIDS.some((o) => Math.abs(x - o.x) < o.w / 2 + PLAYER_RADIUS && Math.abs(z - o.z) < o.d / 2 + PLAYER_RADIUS);
  const seen = new Uint8Array(cols * rows);
  const at = (x: number, z: number) => Math.round((z + half.z) / step) * cols + Math.round((x + half.x) / step);
  const queue = [at(START.x, START.z)];
  seen[queue[0]!] = 1;
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]!;
    const cx = c % cols;
    const cz = Math.floor(c / cols);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
      const n = nz * cols + nx;
      if (seen[n] || !free(nx * step - half.x, nz * step - half.z)) continue;
      seen[n] = 1;
      queue.push(n);
    }
  }
  return (x: number, z: number) => seen[at(x, z)] === 1;
}

describe('the big town', () => {
  const reached = flood();
  it('lets the walker reach talking range of every story person', () => {
    for (const p of PEOPLE) {
      let ok = false;
      for (let a = 0; a < 16 && !ok; a++) {
        const r = 2.2;
        ok = reached(p.x + Math.cos((a / 16) * Math.PI * 2) * r, p.z + Math.sin((a / 16) * Math.PI * 2) * r);
      }
      expect(ok, p.id).toBe(true);
    }
  });
  it('lets the walker reach the front of every place', () => {
    for (const p of PLACES) {
      let ok = false;
      for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
        ok ||= reached(p.x + dx * (p.w / 2 + 1.6), p.z + dz * (p.d / 2 + 1.6));
      }
      expect(ok, p.id).toBe(true);
    }
  });
  it('lets the walker reach every thing to notice', () => {
    for (const n of NOTICES) {
      let ok = false;
      for (let a = 0; a < 16 && !ok; a++) ok = reached(n.x + Math.cos(a / 2.5) * 1.2, n.z + Math.sin(a / 2.5) * 1.2);
      expect(ok, n.id).toBe(true);
    }
  });
  it('builds a real town of filler blocks that never overlap', () => {
    expect(BLOCKS.length).toBeGreaterThan(100);
    for (const [i, a] of BLOCKS.entries())
      for (const b of BLOCKS.slice(i + 1))
        expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2).toBe(true);
  });
});
