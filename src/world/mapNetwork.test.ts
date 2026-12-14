import { describe, expect, it } from 'vitest';
import { BLOCKS, LAMPS, LAMP_SIZE, LANDMARKS, PALMS, PARK_BENCHES, PEOPLE, PERSON_SIZE, PLACES, ROADS, SHOPPERS, STREET_OBSTACLES, TRAFFIC_LOOPS, TREES, TREE_SIZE, TOWN } from './map';
import { PLAYER_RADIUS, START } from '../sim/movement';

function touches(a: { x: number; z: number; w: number; d: number }, b: { x: number; z: number; w: number; d: number }): boolean {
  return Math.abs(a.x - b.x) <= (a.w + b.w) / 2 && Math.abs(a.z - b.z) <= (a.d + b.d) / 2;
}

function pointOnRoad(point: { x: number; z: number }): boolean {
  return ROADS.some((road) =>
    Math.abs(point.x - road.x) <= road.w / 2 && Math.abs(point.z - road.z) <= road.d / 2,
  );
}

function flood(): (x: number, z: number) => boolean {
  const step = 0.5;
  const cols = Math.round(TOWN.width / step) + 1;
  const rows = Math.round(TOWN.depth / step) + 1;
  const seen = new Uint8Array(cols * rows);
  const toIndex = (x: number, z: number) => Math.round((z + TOWN.depth / 2) / step) * cols + Math.round((x + TOWN.width / 2) / step);
  const solids = [
    ...PLACES, ...BLOCKS, ...STREET_OBSTACLES, ...PARK_BENCHES,
    ...TREES.map(({ x, z }) => ({ x, z, w: TREE_SIZE, d: TREE_SIZE })),
    ...PEOPLE.map(({ x, z }) => ({ x, z, w: PERSON_SIZE, d: PERSON_SIZE })),
    ...SHOPPERS.map(({ x, z }) => ({ x, z, w: PERSON_SIZE, d: PERSON_SIZE })),
    ...LANDMARKS.filter((landmark) => landmark.solid),
    ...LAMPS.map(({ x, z }) => ({ x, z, w: LAMP_SIZE, d: LAMP_SIZE })),
    ...PALMS.map(({ x, z }) => ({ x, z, w: TREE_SIZE, d: TREE_SIZE })),
  ];
  const clear = (x: number, z: number) =>
    Math.abs(x) <= TOWN.width / 2 - PLAYER_RADIUS && Math.abs(z) <= TOWN.depth / 2 - PLAYER_RADIUS &&
    !solids.some((o) =>
      Math.abs(x - o.x) < o.w / 2 + PLAYER_RADIUS && Math.abs(z - o.z) < o.d / 2 + PLAYER_RADIUS,
    );
  const start = toIndex(START.x, START.z);
  const queue = [start];
  seen[start] = 1;
  for (let i = 0; i < queue.length; i++) {
    const index = queue[i]!;
    const x = index % cols;
    const z = Math.floor(index / cols);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
      const next = nz * cols + nx;
      const wx = nx * step - TOWN.width / 2;
      const wz = nz * step - TOWN.depth / 2;
      if (!seen[next] && clear(wx, wz)) {
        seen[next] = 1;
        queue.push(next);
      }
    }
  }
  return (x, z) => seen[toIndex(x, z)] === 1;
}

describe('town road and reachability layout', () => {
  it('connects every road segment to the town network', () => {
    const visited = new Set<number>([0]);
    const queue = [0];
    for (let i = 0; i < queue.length; i++) {
      const from = queue[i]!;
      ROADS.forEach((road, to) => {
        if (!visited.has(to) && touches(ROADS[from]!, road)) {
          visited.add(to);
          queue.push(to);
        }
      });
    }
    expect(visited.size).toBe(ROADS.length);
  });

  it('keeps filler building footprints clear of every road', () => {
    for (const block of BLOCKS) {
      expect(ROADS.some((road) => touches(block, road)), `${block.kind} at ${block.x},${block.z}`).toBe(false);
    }
  });

  it('keeps every traffic route point on asphalt', () => {
    expect(TRAFFIC_LOOPS.length).toBeGreaterThan(0);
    for (const [i, loop] of TRAFFIC_LOOPS.entries()) {
      expect(loop.length, `loop ${i} has at least four corners`).toBeGreaterThanOrEqual(4);
      for (const point of loop) expect(pointOnRoad(point), `loop ${i} at ${point.x},${point.z}`).toBe(true);
      for (let n = 0; n < loop.length; n++) {
        const a = loop[n]!;
        const b = loop[(n + 1) % loop.length]!;
        expect(ROADS.some((road) => pointOnRoad(a) && pointOnRoad(b) &&
          (road.w > road.d ? Math.abs(a.z - b.z) <= road.d / 2 && Math.abs(a.x - b.x) <= road.w : Math.abs(a.x - b.x) <= road.w / 2 && Math.abs(a.z - b.z) <= road.d)),
        `loop ${i} edge ${n} connects along a road`).toBe(true);
      }
    }
  });

  it('keeps all story places and people reachable on foot', () => {
    const reached = flood();
    for (const place of PLACES) {
      const sides = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;
      expect(sides.some(([dx, dz]) => reached(place.x + dx * (place.w / 2 + 1.6), place.z + dz * (place.d / 2 + 1.6))), place.id).toBe(true);
    }
    for (const person of PEOPLE) {
      let canReach = false;
      for (let angle = 0; angle < 16 && !canReach; angle++) {
        const a = (angle / 16) * Math.PI * 2;
        canReach = reached(person.x + Math.cos(a) * 2.2, person.z + Math.sin(a) * 2.2);
      }
      expect(canReach, person.id).toBe(true);
    }
  });
});
