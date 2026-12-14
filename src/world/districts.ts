/**
 * District character: roofs, compounds, yards, open-ground patches and the
 * hazy hills past the town. Everything draws into the same merged kits as the
 * filler blocks, so none of it costs a draw call. View only.
 */
import * as THREE from 'three';
import type { createKit } from './kit';
import { TOWN, type Block, type Footprint, type Parked, type Patch } from './map';

type Kit = ReturnType<typeof createKit>;

/** A darker or lighter shade of a colour. */
export function shade(hex: string, by: number): string {
  return `#${new THREE.Color(hex).offsetHSL(0, 0.02, -by).getHexString()}`;
}

const pick = <T>(list: readonly T[], n: number): T => list[Math.abs(Math.floor(n)) % list.length]!;
const TERRACOTTA = ['#b5623c', '#a8553a', '#c06b43'];
const CLOTHES = ['#c23f38', '#e3a92f', '#3b8ea5', '#f1e9d2', '#c2417a'];

/** How much of a footprint a kind of building leaves to its yard: side, front, back. */
export function yardMargins(b: Block): { side: number; front: number; back: number } {
  if (b.kind === 'shop') return { side: 0, front: 0, back: 0 };
  if (b.kind === 'shed') return { side: 0.6, front: 2.6, back: 0.5 };
  if (b.kind === 'office') return { side: 0.7, front: 1.7, back: 0.6 };
  return { side: 0.55, front: b.district === 'campus' ? 2 : 1.5, back: 0.45 };
}

/** The part of a footprint the building itself stands on. */
export function buildingOf(b: Block): Block {
  const m = yardMargins(b);
  const alongX = b.faceZ !== 0;
  const f = alongX ? b.faceZ : b.faceX;
  const shift = (f * (m.back - m.front)) / 2;
  if (alongX) return { ...b, x: b.x, z: b.z + shift, w: b.w - 2 * m.side, d: b.d - m.front - m.back };
  return { ...b, x: b.x + shift, z: b.z, w: b.w - m.front - m.back, d: b.d - 2 * m.side };
}

/** A local frame on a footprint: `u` across the front, `v` out towards the road. */
function frameOf(b: Footprint & { faceX: number; faceZ: number }) {
  const alongX = b.faceZ !== 0;
  const f = alongX ? b.faceZ : b.faceX;
  return {
    across: alongX ? b.w : b.d,
    depth: alongX ? b.d : b.w,
    at: (u: number, v: number): [number, number] => (alongX ? [b.x + u, b.z + f * v] : [b.x + f * v, b.z + u]),
    box(kit: Kit, a: number, h: number, dp: number, color: string, u: number, y: number, v: number): void {
      const [px, pz] = alongX ? [b.x + u, b.z + f * v] : [b.x + f * v, b.z + u];
      if (alongX) kit.box(a, h, dp, color, px, y, pz, false);
      else kit.box(dp, h, a, color, px, y, pz, false);
    },
  };
}

/** Roofs, rooftop rooms, tanks and clothes lines, by kind and a stable index. */
export function roofOf(kit: Kit, b: Block, index: number): void {
  const { x, z, w, d, h } = b;
  const frame = frameOf(b);
  const top = h;
  if (b.kind === 'shed') {
    const along = w >= d;
    if (index % 2 === 0) {
      // Pitched tin roof: two sheets meeting at a ridge.
      const span = (along ? d : w) / 2 + 0.35;
      const tilt = 0.32;
      for (const side of [-1, 1]) {
        const sheet = along
          ? new THREE.BoxGeometry(w + 0.4, 0.12, span / Math.cos(tilt)).rotateX(side * tilt).translate(x, top + Math.tan(tilt) * span * 0.5, z + side * span * 0.5)
          : new THREE.BoxGeometry(span / Math.cos(tilt), 0.12, d + 0.4).rotateZ(-side * tilt).translate(x + side * span * 0.5, top + Math.tan(tilt) * span * 0.5, z);
        kit.add(sheet, side > 0 ? '#8f9ba3' : '#a3aeb5', false);
      }
    } else {
      // Sawtooth factory roof: a row of sloped skylights.
      kit.box(w + 0.3, 0.3, d + 0.3, '#8b97a0', x, top + 0.15, z, false);
      const teeth = Math.max(2, Math.round((along ? w : d) / 2.6));
      for (let i = 0; i < teeth; i++) {
        const off = -(along ? w : d) / 2 + ((along ? w : d) / teeth) * (i + 0.5);
        const tooth = along
          ? new THREE.BoxGeometry((w - 0.4) / teeth - 0.15, 0.1, d - 0.8).rotateZ(0.5).translate(x + off, top + 0.9, z)
          : new THREE.BoxGeometry(w - 0.8, 0.1, (d - 0.4) / teeth - 0.15).rotateX(-0.5).translate(x, top + 0.9, z + off);
        kit.add(tooth, '#7fb0c4', false);
      }
    }
    if (index % 3 === 0) kit.cyl(0.3, 0.3, 2.4, '#6b645c', x + w * 0.28, top + 1.3, z - d * 0.2, 8, false);
    return;
  }

  const variant = b.kind === 'office' ? 10 + (index % 3) : b.kind === 'shop' ? 20 + (index % 3) : index % 5;
  const parapet = shade(b.color, 0.12);
  const flat = (rw: number, rd: number, rx: number, rz: number, ry: number) => {
    kit.box(rw + 0.25, 0.4, rd + 0.25, parapet, rx, ry + 0.2, rz, false);
    kit.box(rw - 0.5, 0.06, rd - 0.5, '#d6cdbb', rx, ry + 0.42, rz, false);
    // A parapet wall round the terrace, with a pale coping on top.
    const t = 0.16, ph = 0.62, y = ry + 0.4 + ph / 2;
    for (const s of [-1, 1]) {
      kit.box(rw + 0.25, ph, t, parapet, rx, y, rz + s * ((rd + 0.25) / 2 - t / 2), false);
      kit.box(t, ph, rd + 0.25 - 2 * t, parapet, rx + s * ((rw + 0.25) / 2 - t / 2), y, rz, false);
      kit.box(rw + 0.37, 0.07, t + 0.12, '#e8e0cf', rx, ry + 0.4 + ph + 0.035, rz + s * ((rd + 0.25) / 2 - t / 2), false);
      kit.box(t + 0.12, 0.07, rd + 0.25 - 2 * t, '#e8e0cf', rx + s * ((rw + 0.25) / 2 - t / 2), ry + 0.4 + ph + 0.035, rz, false);
    }
  };
  /** A water tank on a little steel stand, with its lid and a pipe down. */
  const tank = (tx: number, tz: number, ty: number, color: string) => {
    for (const [dx, dz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]] as const) kit.box(0.07, 0.5, 0.07, '#5b6268', tx + dx, ty + 0.25, tz + dz, false);
    kit.box(1.0, 0.06, 1.0, '#5b6268', tx, ty + 0.5, tz, false);
    kit.cyl(0.55, 0.5, 1.05, color, tx, ty + 1.05, tz, 10, false);
    kit.cyl(0.32, 0.36, 0.12, color, tx, ty + 1.62, tz, 8, false);
    kit.box(0.06, 1.0, 0.06, '#8b9399', tx + 0.56, ty + 0.5, tz, false);
  };

  switch (variant) {
    case 1:
    case 4: {
      // Sloped tile roof: hipped (pyramid) or gabled (two sheets).
      const tile = pick(TERRACOTTA, index);
      if (variant === 1) {
        const rh = Math.max(1.6, Math.min(w, d) * 0.4);
        kit.add(new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).scale((w * 1.14) / Math.SQRT2, rh, (d * 1.14) / Math.SQRT2).translate(x, top + rh / 2, z), tile, false);
      } else {
        const along = w >= d;
        const span = (along ? d : w) / 2 + 0.3;
        const tilt = 0.5;
        for (const side of [-1, 1]) {
          const sheet = along
            ? new THREE.BoxGeometry(w + 0.5, 0.14, span / Math.cos(tilt)).rotateX(side * tilt).translate(x, top + Math.tan(tilt) * span * 0.5, z + side * span * 0.5)
            : new THREE.BoxGeometry(span / Math.cos(tilt), 0.14, d + 0.5).rotateZ(-side * tilt).translate(x + side * span * 0.5, top + Math.tan(tilt) * span * 0.5, z);
          kit.add(sheet, side > 0 ? tile : shade(tile, 0.06), false);
        }
      }
      break;
    }
    case 2: {
      // A stepped upper floor set back from the road, with a front terrace.
      flat(w, d, x, z, top);
      const sw = frame.across * 0.62;
      const sd = frame.depth * 0.55;
      frame.box(kit, sw, 2.9, sd, shade(b.color, -0.04), 0, top + 0.42 + 1.45, -frame.depth * 0.2);
      frame.box(kit, sw + 0.25, 0.3, sd + 0.25, parapet, 0, top + 0.42 + 2.9 + 0.15, -frame.depth * 0.2);
      frame.box(kit, sw * 0.4, 1.5, 0.06, '#3f6f82', 0, top + 1.5, -frame.depth * 0.2 + sd / 2 + 0.03);
      frame.box(kit, frame.across - 0.5, 0.08, 0.08, '#3d444c', 0, top + 1.0, frame.depth * 0.38);
      break;
    }
    case 3: {
      // A rooftop room, a tank and a clothes line.
      flat(w, d, x, z, top);
      frame.box(kit, 1.6, 1.9, 1.5, '#e9dcc4', -frame.across * 0.22, top + 0.42 + 0.95, -frame.depth * 0.2);
      frame.box(kit, 0.5, 1.2, 0.06, '#7a4d33', -frame.across * 0.22, top + 0.42 + 0.6, -frame.depth * 0.2 + 0.78);
      const [tx, tz] = frame.at(frame.across * 0.26, -frame.depth * 0.22);
      tank(tx, tz, top + 0.42, '#2b2b30');
      for (const u of [-frame.across * 0.3, frame.across * 0.3]) frame.box(kit, 0.07, 1.3, 0.07, '#6b645c', u, top + 1.05, frame.depth * 0.25);
      frame.box(kit, frame.across * 0.6, 0.03, 0.03, '#3d444c', 0, top + 1.65, frame.depth * 0.25);
      for (let i = 0; i < 4; i++) frame.box(kit, 0.4, 0.5, 0.03, pick(CLOTHES, index + i), -frame.across * 0.22 + i * 0.5, top + 1.35, frame.depth * 0.25);
      break;
    }
    case 10:
    case 11:
    case 12: {
      // Glass office: setback tiers, a plant room and an antenna.
      flat(w, d, x, z, top);
      const tier = 2.6 + (index % 3);
      kit.box(w * 0.72, tier, d * 0.72, shade(b.color, 0.05), x, top + 0.42 + tier / 2, z, false);
      kit.box(w * 0.72 + 0.2, 0.25, d * 0.72 + 0.2, '#6c7a8a', x, top + 0.42 + tier + 0.12, z, false);
      if (variant !== 10) {
        kit.box(w * 0.3, 1.5, d * 0.3, '#d9dde3', x + w * 0.1, top + 0.42 + tier + 0.25 + 0.75, z - d * 0.05, false);
      }
      kit.cyl(0.05, 0.05, 3.2, '#8d9aa5', x - w * 0.2, top + 0.42 + tier + 1.7, z + d * 0.1, 5, false);
      if (variant === 12) {
        const [sx, sz] = frame.at(frame.across * 0.18, -frame.depth * 0.1);
        for (let i = 0; i < 3; i++) kit.add(new THREE.BoxGeometry(1.6, 0.08, 1.0).rotateX(-0.4).translate(sx + i * 1.9 - 1.9, top + 0.9, sz), '#203c5c', false);
      }
      break;
    }
    case 20:
    case 21:
    case 22: {
      // Old-bazaar shop top: parapet, painted hoarding and a pair of tanks.
      flat(w, d, x, z, top);
      if (variant === 20) frame.box(kit, frame.across - 0.6, 1.1, 0.12, pick(['#c23f38', '#2f7f8c', '#e3a92f', '#3b5ba5'], index), 0, top + 0.95, frame.depth / 2 - 0.2);
      if (variant === 21) for (const dx of [-0.25, 0.25]) {
        const [tx, tz] = frame.at(frame.across * dx, -frame.depth * 0.15);
        tank(tx, tz, top + 0.42, dx < 0 ? '#2b2b30' : '#4a6d8c');
      }
      if (variant === 22) frame.box(kit, frame.across * 0.55, 2.2, frame.depth * 0.6, '#f0d7c2', 0, top + 0.42 + 1.1, -frame.depth * 0.15);
      break;
    }
    default: {
      // Flat roof with a parapet, a water tank and a stair room.
      flat(w, d, x, z, top);
      const [tx, tz] = frame.at(-frame.across * 0.2, frame.depth * 0.15);
      tank(tx, tz, top + 0.42, index % 3 ? '#2b2b30' : '#e8e3d3');
      // The stair head: a little room with a door, a slab hood and a light.
      frame.box(kit, 1.5, 2.1, 1.6, '#e9dcc4', frame.across * 0.22, top + 0.42 + 1.05, -frame.depth * 0.2);
      frame.box(kit, 1.8, 0.12, 1.9, '#cbbd9f', frame.across * 0.22, top + 0.42 + 2.16, -frame.depth * 0.2);
      frame.box(kit, 0.7, 1.6, 0.06, '#7a4d33', frame.across * 0.22, top + 0.42 + 0.8, -frame.depth * 0.2 + 0.82);
      frame.box(kit, 0.9, 0.06, 0.4, '#cbbd9f', frame.across * 0.22, top + 0.42 + 1.75, -frame.depth * 0.2 + 1.0);
    }
  }
}

/** Window bands on the side walls of the glass offices, and a sill band on homes. */
export function sideBands(kit: Kit, b: Block, _index: number): void {
  const floors = Math.max(1, Math.floor((b.h - 0.6) / 3.2));
  const frame = frameOf(b);
  for (const sideSign of [-1, 1]) {
    for (let f = b.kind === 'office' ? 0 : 1; f < floors; f++) {
      const y = 1.7 + f * 3.2;
      if (y + 0.8 > b.h) break;
      const u = sideSign * (frame.across / 2 + 0.02);
      if (b.kind === 'office') frame.box(kit, 0.07, 1.8, frame.depth - 1.0, '#3f6f82', u, y, 0);

    }
  }
}

/** The compound round a building: ground, low wall and gate, garden or yard. */
export function compoundOf(kit: Kit, b: Block, index: number): void {
  if (b.kind === 'shop') return;
  const frame = frameOf(b);
  const A = frame.across;
  const D = frame.depth;
  const m = yardMargins(b);
  const campus = b.district === 'campus';
  const ground =
    b.kind === 'shed' ? '#b7ad98' : b.kind === 'office' ? '#d4d0c4' : campus ? '#b3d98c' : pick(['#b9d98a', '#c6dd92', '#b0d28a'], index);
  frame.box(kit, A, 0.07, D, ground, 0, 0.0, 0);
  const wallColor = b.kind === 'shed' ? '#9aa4aa' : pick(['#efe3cc', '#e8cdb6', '#d9e3d4'], index);
  const wallH = b.kind === 'shed' ? 1.3 : b.kind === 'office' ? 0.5 : 1.0;
  const gate = b.kind === 'shed' ? 4.2 : 1.8;
  const t = 0.2;
  // Side and back walls, and the front wall either side of the gate.
  frame.box(kit, t, wallH, D, wallColor, -A / 2 + t / 2, wallH / 2, 0);
  frame.box(kit, t, wallH, D, wallColor, A / 2 - t / 2, wallH / 2, 0);
  frame.box(kit, A, wallH, t, wallColor, 0, wallH / 2, -D / 2 + t / 2);
  const seg = (A - gate) / 2;
  for (const s of [-1, 1]) frame.box(kit, seg, wallH, t, wallColor, s * (gate / 2 + seg / 2), wallH / 2, D / 2 - t / 2);
  for (const s of [-1, 1]) {
    frame.box(kit, 0.4, wallH + 0.45, 0.4, shade(wallColor, 0.08), s * (gate / 2), (wallH + 0.45) / 2, D / 2 - t / 2);
    frame.box(kit, 0.5, 0.1, 0.5, '#e9e2cf', s * (gate / 2), wallH + 0.5, D / 2 - t / 2);
  }
  // A path from the gate to the door.
  frame.box(kit, b.kind === 'shed' ? gate - 0.4 : 1.1, 0.09, m.front + 0.3, b.kind === 'shed' ? '#9d9585' : '#dcc9a1', 0, 0.0, D / 2 - m.front / 2);

  if (b.kind === 'house') {
    frame.box(kit, 0.9, 0.7, 0.9, '#4f9a5a', -A / 2 + 0.9, 0.38, D / 2 - 0.7);
    frame.box(kit, 0.9, 0.7, 0.9, '#4f9a5a', A / 2 - 0.9, 0.38, D / 2 - 0.7);
    if (index % 3 === 0) {
      const [tx, tz] = frame.at(A / 2 - 0.9, -D / 2 + 1.0);
      kit.cyl(0.14, 0.18, 1.5, '#7a5a3b', tx, 0.75, tz, 6, false);
      kit.add(new THREE.IcosahedronGeometry(0.85, 0).translate(tx, 2.0, tz), '#3f8a52', false);
    }
    if (index % 4 === 1) frame.box(kit, 0.8, 0.45, 1.4, pick(['#c23f38', '#3b8ea5', '#e3a92f'], index), A / 2 - 1.3, 0.35, D / 2 - 0.5);
  } else if (b.kind === 'office') {
    for (const s of [-1, 1]) {
      frame.box(kit, 1.0, 0.6, 0.6, '#4a5560', s * (A * 0.3), 0.3, D / 2 - 0.55);
      const [px, pz] = frame.at(s * A * 0.3, D / 2 - 0.55);
      kit.add(new THREE.ConeGeometry(0.4, 1.0, 7).translate(px, 1.1, pz), '#3d7a4f', false);
    }
    frame.box(kit, 2.2, 0.12, 1.2, '#4b859e', 0, 2.7, D / 2 - 0.5);
  } else {
    // Shed yard: pallets, drums and a parked lorry.
    frame.box(kit, 1.4, 0.8, 1.2, '#c99a63', -A * 0.32, 0.4, D / 2 - 0.9);
    frame.box(kit, 1.2, 0.5, 1.2, '#b88a55', -A * 0.32 + 1.5, 0.25, D / 2 - 0.9);
    for (let i = 0; i < 3; i++) {
      const [px, pz] = frame.at(A * 0.34 + i * 0.1, D / 2 - 1.0 - i * 0.5);
      kit.cyl(0.3, 0.3, 0.9, pick(['#c23f38', '#2f7f8c', '#e3a92f'], index + i), px, 0.45, pz, 8, false);
    }
    if (index % 2 === 0) {
      frame.box(kit, 2.4, 1.9, 4.2, pick(['#e3e0d6', '#c23f38', '#3b5ba5'], index), A * 0.1, 1.15, D / 2 - 1.8);
      frame.box(kit, 2.2, 1.4, 1.4, '#e3a92f', A * 0.1, 1.0, D / 2 - 0.5);
    }
  }
}

/** One patch of open ground: garden, parking, container yard or paved court. */
export function patchOf(kit: Kit, p: Patch, index: number): void {
  const flat = (w: number, d: number, color: string, x: number, z: number, y = 0.0, h = 0.06) => kit.box(w, h, d, color, x, y, z, false);
  if (p.kind === 'garden') {
    flat(p.w, p.d, pick(['#b9d98a', '#a8d078', '#c3dd94'], index), p.x, p.z);
    for (let i = 0; i < 3; i++) flat(p.w - 1.2, 0.9, pick(['#8fbf6a', '#b5623c', '#d9b24a'], index + i), p.x, p.z - p.d / 2 + 1.2 + i * 1.5, 0.0, 0.1);
    flat(1.0, p.d, '#dcc9a1', p.x + p.w / 2 - 1.2, p.z, 0.0, 0.08);
  } else if (p.kind === 'parking') {
    flat(p.w, p.d, '#8c8a86', p.x, p.z);
    const bays = Math.floor((p.w - 1) / 2.6);
    for (let i = 0; i <= bays; i++) flat(0.1, 4.4, '#f1ede4', p.x - (bays * 2.6) / 2 + i * 2.6, p.z - 0.4, 0.0, 0.09);
  } else if (p.kind === 'yard') {
    flat(p.w, p.d, '#a89f8c', p.x, p.z);
    flat(p.w - 0.8, 0.12, '#d8b34a', p.x, p.z + p.d / 2 - 0.6, 0.0, 0.09);
  } else {
    flat(p.w, p.d, '#d9cfb6', p.x, p.z);
    for (let i = -1; i <= 1; i++) flat(p.w, 0.08, '#c4b898', p.x, p.z + i * 2.2, 0.0, 0.09);
    kit.cyl(0.9, 1.0, 0.35, '#c9bfa6', p.x, 0.17, p.z, 10, false);
  }
}

/** A parked car or a stacked container, solid and matching its footprint. */
export function parkedOf(kit: Kit, v: Parked, index: number): void {
  if (v.kind === 'container') {
    kit.box(v.w, 2.4, v.d, v.color, v.x, 1.2, v.z, false);
    for (let i = -2; i <= 2; i++) kit.box(0.06, 2.3, v.d + 0.05, shade(v.color, 0.1), v.x + i * 0.9, 1.2, v.z, false);
    return;
  }
  kit.box(v.w, 0.7, v.d, v.color, v.x, 0.65, v.z, false);
  kit.box(v.w - 0.25, 0.6, v.d * 0.5, shade(v.color, -0.06), v.x, 1.25, v.z - v.d * 0.04, false);
  kit.box(v.w - 0.2, 0.3, v.d * 0.46, '#3f6f82', v.x, 1.25, v.z - v.d * 0.04, false);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.box(0.2, 0.5, 0.55, '#24242b', v.x + sx * (v.w / 2 - 0.05), 0.3, v.z + sz * v.d * 0.3, false);
  void index;
}

/**
 * The land past the edge: layered hazy hills, fields, tree groups and a few
 * small buildings. Lower and paler with distance, all in one kit.
 */
export function farLand(kit: Kit): void {
  let seed = 5;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const layers: { reach: number; count: number; tall: number; color: string }[] = [
    { reach: 190, count: 18, tall: 4, color: '#a9cd8a' },
    { reach: 235, count: 20, tall: 8, color: '#b4d1a0' },
    { reach: 290, count: 22, tall: 13, color: '#c3d8b8' },
  ];
  const hx = TOWN.width / 2;
  const hz = TOWN.depth / 2;
  layers.forEach((layer, li) => {
    for (let i = 0; i < layer.count; i++) {
      const a = (i / layer.count) * Math.PI * 2 + li * 0.4 + rand() * 0.2;
      const rx = layer.reach * (0.95 + rand() * 0.2) + (hx - hz) * 0.2;
      const rz = layer.reach * 0.78 * (0.95 + rand() * 0.2);
      const x = Math.cos(a) * rx;
      const z = Math.sin(a) * rz;
      const sx = 30 + rand() * 30;
      const sz = 16 + rand() * 14;
      const sy = layer.tall * (0.6 + rand() * 0.6);
      kit.add(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(sx, sy, sz).translate(x, -0.3, z), layer.color, false);
    }
  });
  // Fields and tree groups in the nearer ring, with a few sparse small buildings.
  const house = ['#e8c4ad', '#c4d9d4', '#e9d9a6', '#dccbe6'];
  for (let i = 0; i < 46; i++) {
    const a = rand() * Math.PI * 2;
    const reach = 1.0 + rand() * 0.28;
    const x = Math.cos(a) * (hx + 38) * reach;
    const z = Math.sin(a) * (hz + 38) * reach;
    if (Math.abs(x) < hx + 12 && Math.abs(z) < hz + 12) continue;
    const kind = i % 4;
    if (kind === 0) kit.box(14 + rand() * 10, 0.05, 10 + rand() * 8, rand() < 0.5 ? '#c6d98a' : '#b8d27c', x, 0.0, z, false);
    else if (kind === 1) {
      for (let t = 0; t < 5; t++) {
        const tx = x + (rand() - 0.5) * 9;
        const tz = z + (rand() - 0.5) * 9;
        kit.cyl(0.2, 0.28, 1.6, '#7a5a3b', tx, 0.8, tz, 5, false);
        kit.add(new THREE.IcosahedronGeometry(1.7 + rand() * 0.8, 0).translate(tx, 2.7, tz), pick(['#5d9a5a', '#6fa860', '#4f8c58'], t + i), false);
      }
    } else if (kind === 2) {
      const h = 3 + rand() * 2;
      kit.box(5, h, 4.5, pick(house, i), x, h / 2, z, false);
      kit.add(new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4).scale(3.9, 1.6, 3.6).translate(x, h + 0.8, z), pick(TERRACOTTA, i), false);
    } else {
      for (let r = 0; r < 4; r++) kit.box(12, 0.04, 0.5, '#9cc06e', x, 0.04, z - 4 + r * 2.6, false);
      kit.box(14, 0.05, 11, '#c9d98e', x, 0.0, z, false);
    }
  }
}
