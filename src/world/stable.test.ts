import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cameraPullIn, createShadowSnap, distanceFade, projectedPlayerHeight, separateLabelRects, separateWalker, walkerTouchesSolid, within } from './stable';

describe('follow framing and walkers', () => {
  it('projects the player to about a quarter of the screen', () => {
    const fraction = projectedPlayerHeight(1.86, 6.5, 52);
    expect(fraction).toBeGreaterThanOrEqual(0.22);
    expect(fraction).toBeLessThanOrEqual(0.32);
  });
  it('keeps walkers apart and lets them step aside from the player', () => {
    const walker = { x: 0.2, z: 0 };
    separateWalker(walker, [{ x: 0, z: 0 }], { x: 0, z: 0 });
    expect(Math.hypot(walker.x, walker.z)).toBeGreaterThanOrEqual(0.9);
    const between = { x: 0.4, z: 0 };
    separateWalker(between, [{ x: 0, z: 0 }], { x: 10, z: 0 });
    expect(Math.hypot(between.x, between.z)).toBeGreaterThanOrEqual(0.7);
  });
  it('keeps an adjusted walker out of building and tree footprints', () => {
    expect(walkerTouchesSolid({ x: 0.5, z: 0 }, [{ x: 0, z: 0, w: 1, d: 1 }])).toBe(true);
    expect(walkerTouchesSolid({ x: 2, z: 0 }, [{ x: 0, z: 0, w: 1, d: 1 }])).toBe(false);
  });
});

describe('shadow snap', () => {
  const toLight = new THREE.Vector3(-48, 64, 36);
  const snap = createShadowSnap(toLight);
  const texel = 90 / 2048;
  const camera = new THREE.OrthographicCamera();
  const pixel = (focus: THREE.Vector3) => {
    const at = snap(focus, texel, new THREE.Vector3());
    camera.position.copy(at).add(toLight);
    camera.lookAt(at);
    camera.updateMatrixWorld();
    // Where a fixed spot on the ground lands in the shadow map, in texels.
    const p = new THREE.Vector3(3, 0, 5).applyMatrix4(camera.matrixWorldInverse);
    return [p.x / texel, p.y / texel];
  };

  it('moves a fixed ground point only by whole texels', () => {
    const [x0, y0] = pixel(new THREE.Vector3(0, 0, 0));
    for (let i = 1; i < 40; i++) {
      const [x, y] = pixel(new THREE.Vector3(i * 0.013, 0, i * 0.007));
      expect(Math.abs(x! - x0! - Math.round(x! - x0!))).toBeLessThan(1e-6);
      expect(Math.abs(y! - y0! - Math.round(y! - y0!))).toBeLessThan(1e-6);
    }
  });

  it('stays within a texel of the focus', () => {
    const focus = new THREE.Vector3(12.34, 0, -56.78);
    expect(snap(focus, texel, new THREE.Vector3()).distanceTo(focus)).toBeLessThan(texel);
  });
});

describe('within', () => {
  it('does not toggle at the boundary', () => {
    expect(within(false, 10.5, 10, 12)).toBe(false);
    expect(within(true, 10.5, 10, 12)).toBe(true);
    expect(within(true, 12.5, 10, 12)).toBe(false);
  });
});

describe('camera pull-in', () => {
  it('keeps the desired arm when clear and pulls it before a wall', () => {
    expect(cameraPullIn(10, 14)).toBe(10);
    expect(cameraPullIn(10, 5)).toBe(5);
    expect(cameraPullIn(10, 0.2)).toBe(0.2);
  });
});

describe('label placement', () => {
  it('lifts overlapping labels until their rectangles no longer intersect', () => {
    const boxes = [
      { x: 50, bottom: 40, w: 30, h: 12, off: false },
      { x: 52, bottom: 43, w: 30, h: 12, off: false },
    ];
    separateLabelRects(boxes);
    const [a, b] = boxes;
    expect(Math.min(a!.bottom, b!.bottom) - Math.max(a!.bottom - a!.h, b!.bottom - b!.h)).toBeLessThanOrEqual(0);
  });

  it('leaves labels that do not overlap in place', () => {
    const boxes = [
      { x: 10, bottom: 30, w: 8, h: 8, off: false },
      { x: 40, bottom: 30, w: 8, h: 8, off: false },
    ];
    separateLabelRects(boxes);
    expect(boxes.map((box) => box.bottom)).toEqual([30, 30]);
  });

  it('fades names smoothly across their distance range', () => {
    expect(distanceFade(10, 10, 20)).toBe(1);
    expect(distanceFade(15, 10, 20)).toBeCloseTo(0.5);
    expect(distanceFade(20, 10, 20)).toBe(0);
  });
});
