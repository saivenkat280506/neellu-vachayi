/** Small rules that stop things flickering from one frame to the next. */
import * as THREE from 'three';

/**
 * Move a shadow focus onto the shadow map's own pixel grid, so shadow edges
 * stay put while the walker moves. `toLight` points from the ground to the sun.
 */
export function createShadowSnap(toLight: THREE.Vector3): (focus: THREE.Vector3, texel: number, out: THREE.Vector3) => THREE.Vector3 {
  // The same axes the shadow camera gets from lookAt.
  const back = toLight.clone().normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
  const up = back.clone().cross(right);
  return (focus, texel, out) => {
    const x = Math.round(focus.dot(right) / texel) * texel;
    const y = Math.round(focus.dot(up) / texel) * texel;
    const z = focus.dot(back);
    return out.set(0, 0, 0).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(back, z);
  };
}

/** Show below `showAt`; once shown, stay until `hideAt`. */
export function within(shown: boolean, value: number, showAt: number, hideAt: number): boolean {
  return value < (shown ? hideAt : showAt);
}

/** Clamp a desired camera arm to the clear part of a wall-tested ray. */
export function cameraPullIn(desired: number, clear: number, minimum = 2.4): number {
  return clear < minimum ? Math.max(0, clear) : Math.min(desired, clear);
}

/** Approximate normalized screen height of an upright figure in a perspective view. */
export function projectedPlayerHeight(height: number, distance: number, fovDegrees: number): number {
  return height / (2 * distance * Math.tan((fovDegrees * Math.PI) / 360));
}

/** A soft distance fade, useful for labels that should not pop at a boundary. */
export function distanceFade(distance: number, start: number, end: number): number {
  if (distance <= start) return 1;
  if (distance >= end) return 0;
  const t = (distance - start) / Math.max(0.001, end - start);
  return 1 - t * t * (3 - 2 * t);
}

/** Push one moving walker out of neighbours and the player in place. */
export function separateWalker(pos: { x: number; z: number }, others: readonly { x: number; z: number }[], player: { x: number; z: number }, minimum = 0.7, playerGap = 0.9): void {
  for (let i = 0; i <= others.length; i++) {
    const other = i === others.length ? player : others[i]!;
    if (other === pos) continue;
    const gap = i === others.length ? playerGap : minimum;
    let dx = pos.x - other.x;
    let dz = pos.z - other.z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= gap * gap) continue;
    if (d2 < 1e-8) { dx = 1; dz = 0; }
    const distance = Math.sqrt(Math.max(d2, 1e-8));
    const push = (gap - distance) / distance;
    pos.x += dx * push;
    pos.z += dz * push;
  }
}

/** Test a walker's centre against axis aligned solid footprints. */
export function walkerTouchesSolid(pos: { x: number; z: number }, solids: readonly { x: number; z: number; w: number; d: number }[], radius = 0.22): boolean {
  for (let i = 0; i < solids.length; i++) {
    const solid = solids[i]!;
    if (Math.abs(pos.x - solid.x) < solid.w / 2 + radius && Math.abs(pos.z - solid.z) < solid.d / 2 + radius) return true;
  }
  return false;
}

export interface LabelRect {
  x: number;
  bottom: number;
  w: number;
  h: number;
  off: boolean;
}

/** Lift overlapping labels in place; array and boxes are caller-owned. */
export function separateLabelRects(boxes: LabelRect[], passes = 4): void {
  for (let pass = 0; pass < passes; pass++) {
    let moved = false;
    for (const a of boxes) {
      for (const b of boxes) {
        if (a === b || a.off || b.off || a.bottom > b.bottom) continue;
        const across = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
        if (across <= 0) continue;
        const down = Math.min(a.bottom, b.bottom) - Math.max(a.bottom - a.h, b.bottom - b.h);
        if (down <= 0) continue;
        a.bottom -= down + 1;
        moved = true;
      }
    }
    if (!moved) break;
  }
}
