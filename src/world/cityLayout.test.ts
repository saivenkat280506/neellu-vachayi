import { describe, expect, it } from 'vitest';
import { BLOCKS, CANAL, CANAL_BRIDGES, BRIDGE_HALF, PATCHES, PARKED, PLACES, ROADS, SHOPS, STREET_OBSTACLES, TRAFFIC_LOOPS, LANDMARKS, type Footprint } from './map';
import { buildSmoothLoop, sampleSmoothLoop } from './anim/traffic';

const overlap = (a: Footprint, b: Footprint, gap = 0) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && Math.abs(a.z - b.z) < (a.d + b.d) / 2 + gap;
const onRoadOf = (r: Footprint, x: number, z: number) => Math.abs(x - r.x) <= r.w / 2 + 0.01 && Math.abs(z - r.z) <= r.d / 2 + 0.01;
const onRoad = (x: number, z: number, slack = 0) =>
  ROADS.some((r) => Math.abs(x - r.x) <= r.w / 2 + slack && Math.abs(z - r.z) <= r.d / 2 + slack);

describe('city layout: chowk, traffic and roads', () => {
  const buildings: Footprint[] = [...PLACES, ...BLOCKS, ...SHOPS, ...LANDMARKS.filter((l) => l.solid)];

  it('keeps every traffic path, with a car body either side of it, clear of places and blocks', () => {
    const bad: string[] = [];
    const solids = [...buildings, ...PARKED];
    const probeAt = (i: number, x: number, z: number, size: number) => {
      const probe = { x, z, w: size, d: size };
      if (solids.some((o) => overlap(probe, o))) bad.push(`loop ${i} hits a building at ${x.toFixed(1)},${z.toFixed(1)}`);
    };
    for (const [i, loop] of TRAFFIC_LOOPS.entries()) {
      // Straight segments between the corner points.
      for (let n = 0; n < loop.length; n++) {
        const a = loop[n]!;
        const b = loop[(n + 1) % loop.length]!;
        for (let t = 0; t <= 1; t += 0.01) probeAt(i, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 3.4);
      }
      // The rounded driving line, with a car body either side.
      const smooth = buildSmoothLoop(loop);
      for (let s = 0; s < smooth.total; s += 0.75) {
        const p = sampleSmoothLoop(smooth, s);
        for (const lane of [-0.9, 0, 0.9]) {
          const x = p.x - p.dz * lane;
          const z = p.z + p.dx * lane;
          probeAt(i, x, z, 0.2);
          if (!onRoad(x, z, 0.05)) bad.push(`loop ${i} leaves the asphalt at ${x.toFixed(1)},${z.toFixed(1)}`);
        }
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('puts the chai stall on a corner plot, clear of every carriageway and every other building', () => {
    const chai = PLACES.find((p) => p.id === 'chai')!;
    for (const r of ROADS) expect(overlap(chai, r, 0.5), `road ${r.x},${r.z}`).toBe(false);
    for (const o of [...BLOCKS, ...SHOPS, ...PLACES.filter((p) => p !== chai)]) expect(overlap(chai, o), 'building').toBe(false);
    // The old crossing stays open for the walker.
    expect(onRoad(-6, 0)).toBe(true);
    expect(overlap({ x: -6, z: 0, w: 5, d: 5 }, chai)).toBe(false);
  });

  it('has no road stub: every end lies inside the carriageway of a crossing road', () => {
    for (const r of ROADS) {
      const alongX = r.w > r.d;
      for (const end of [-1, 1]) {
        const x = alongX ? r.x + (end * r.w) / 2 : r.x;
        const z = alongX ? r.z : r.z + (end * r.d) / 2;
        const meets = ROADS.some((o) => o !== r && o.w > o.d !== alongX && onRoadOf(o, x, z));
        expect(meets, `road ${r.x},${r.z} end ${end}`).toBe(true);
      }
    }
  });

  it('draws trunk roads wider than lanes', () => {
    const widths = ROADS.map((r) => Math.min(r.w, r.d));
    expect(Math.max(...widths)).toBeGreaterThan(Math.min(...widths) + 2);
  });

  it('keeps the canal bridges on roads, with only the deck open to walkers', () => {
    for (const z of CANAL_BRIDGES) {
      expect(onRoad(CANAL.x, z)).toBe(true);
      const blocked = STREET_OBSTACLES.some((o) => o.x === CANAL.x && Math.abs(o.z - z) < o.d / 2 && o.w >= CANAL.w);
      expect(blocked, `bridge at ${z} is open`).toBe(false);
      for (const dz of [-BRIDGE_HALF - 0.5, BRIDGE_HALF + 0.5]) {
        expect(STREET_OBSTACLES.some((o) => Math.abs(CANAL.x - o.x) < o.w / 2 && Math.abs(z + dz - o.z) < o.d / 2), `water beside bridge ${z}`).toBe(true);
      }
    }
  });

  it('keeps patches and parked vehicles off roads and out of buildings', () => {
    expect(PATCHES.length).toBeGreaterThan(10);
    for (const p of PATCHES) {
      for (const r of ROADS) expect(overlap(p, r), `patch ${p.x},${p.z}`).toBe(false);
      for (const o of [...BLOCKS, ...PLACES, ...SHOPS]) expect(overlap(p, o), `patch ${p.x},${p.z}`).toBe(false);
    }
  });
});

describe('clock tower', () => {
  it('stands at the end of the main street, clear of roads, blocks and water', async () => {
    const { CLOCK_TOWER } = await import('./map');
    for (const o of [...ROADS, ...BLOCKS, ...PLACES]) expect(overlap(CLOCK_TOWER, o)).toBe(false);
    expect(Math.abs(CLOCK_TOWER.x - CANAL.x) - CANAL.w / 2).toBeGreaterThan(CLOCK_TOWER.w / 2);
  });
});
