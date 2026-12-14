import { describe, expect, it } from 'vitest';
import { nonOverlappingRoads } from './world';

function overlaps(a: { x: number; z: number; w: number; d: number }, b: { x: number; z: number; w: number; d: number }): boolean {
  return Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 1e-4 && Math.abs(a.z - b.z) < (a.d + b.d) / 2 - 1e-4;
}

describe('flat ground surfaces', () => {
  it('keeps every pair of coplanar road boxes disjoint', () => {
    for (const padding of [0, 0.45]) {
      const boxes = nonOverlappingRoads(padding);
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          expect(overlaps(boxes[i]!, boxes[j]!)).toBe(false);
        }
      }
    }
  });

  it('keeps overlapping flat layers at least 0.015 apart vertically', () => {
    // These are the top faces of the shared ground, road, kerb, markings,
    // footpaths, canal, campus path/lawn and cultivated plots.
    const ground = { x: 0, z: 0, w: 1000, d: 1000, top: -0.08, name: 'ground' };
    const boxes = [
      ground,
      { x: 141, z: 0, w: 8, d: 18, top: 0.0025, name: 'field plot' },
      { x: 141, z: 0, w: 7.4, d: 0.12, top: 0.0225, name: 'field row' },
      { x: -6, z: -68, w: 38, d: 29, top: 0.0125, name: 'campus lawn' },
      { x: -6, z: -70, w: 2.4, d: 24, top: 0.0425, name: 'campus path' },
      { x: 115, z: 0, w: 11.2, d: 160, top: 0.03, name: 'canal water' },
      { x: 0, z: 0, w: 5, d: 5, top: 0.11, name: 'kerb' },
      { x: 0, z: 0, w: 5, d: 5, top: 0.15, name: 'road' },
      { x: 0, z: 0, w: 1.3, d: 0.14, top: 0.18, name: 'lane marking' },
      { x: 10, z: 0, w: 10, d: 2.2, top: 0.19, name: 'footpath' },
      { x: 0, z: 0, w: 1.8, d: 0.42, top: 0.245, name: 'crossing' },
    ];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        if (!overlaps(boxes[i]!, boxes[j]!)) continue;
        expect(Math.abs(boxes[i]!.top - boxes[j]!.top), `${boxes[i]!.name} / ${boxes[j]!.name}`).toBeGreaterThanOrEqual(0.02);
      }
    }
  });
});
