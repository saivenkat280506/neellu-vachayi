/** Builds one person: skin, hair and layered clothes in a single smooth mesh. */
import * as THREE from 'three';
import type { HairStyle, Look, Outfit } from '../player';
import { BONES as B, HEAD_Y, Mesher, ease, headPoint, only, type Weigh } from './mesh';

export interface Person { skin: string; hair: string; shirt: string; trousers: string; accent: string; outfit: Outfit; style: HairStyle; woman: boolean; look: Look }

export function shift(hex: string, light: number, sat = 0): string {
  const c = new THREE.Color(hex), h = { h: 0, s: 0, l: 0 };
  c.getHSL(h);
  return `#${c.setHSL(h.h, Math.min(1, Math.max(0, h.s + sat)), Math.min(0.96, Math.max(0.03, h.l + light))).getHexString()}`;
}

const trunk: Weigh = (_x, y) => (y < 1.05 ? [B.spine, B.hips, ease(0.86, 1.0, y)] : [B.chest, B.spine, ease(1.05, 1.2, y)]);
const onHead = only(B.head);
const armWeigh = (side: number): Weigh => {
  const [u, f] = side > 0 ? [B.armL, B.foreL] : [B.armR, B.foreR];
  const h = side > 0 ? B.handL : B.handR;
  return (_x, y) => (y > 1.25 ? [u, B.chest, 1 - 0.55 * ease(1.3, 1.385, y)] : y > 0.97 ? [u, f, ease(1.05, 1.13, y)] : [f, h, ease(0.85, 0.89, y)]);
};
const legWeigh = (side: number): Weigh => {
  const [t, s, f] = side > 0 ? [B.thighL, B.shinL, B.footL] : [B.thighR, B.shinR, B.footR];
  return (_x, y) => (y > 0.65 ? [t, B.hips, 1 - ease(0.76, 0.92, y)] : y > 0.27 ? [t, s, ease(0.4, 0.52, y)] : [s, f, ease(0.06, 0.12, y)]);
};
/** Skirts follow whichever thigh they hang over. */
const skirtWeigh = (top: number, hem: number): Weigh => (x, y) => {
  const down = ease(top, hem, y) * 0.5, left = 0.5 + 0.5 * Math.max(-1, Math.min(1, x / 0.15));
  // Two bones only: blend hips with the nearer thigh.
  return left >= 0.5 ? [B.thighL, B.hips, down * (2 * left - 1) * 1.25] : [B.thighR, B.hips, down * (1 - 2 * left) * 1.25];
};

/** The torso's half-width and half-depth at a height. */
function torsoAt(y: number, woman: boolean): { rx: number; rz: number } {
  const rows = woman
    ? [[0.78, 0.168, 0.122], [0.86, 0.168, 0.122], [1.0, 0.126, 0.096], [1.18, 0.156, 0.122], [1.3, 0.16, 0.1], [1.36, 0.118, 0.085], [1.41, 0.06, 0.06]]
    : [[0.78, 0.162, 0.118], [0.86, 0.162, 0.118], [1.0, 0.15, 0.106], [1.2, 0.182, 0.12], [1.31, 0.182, 0.104], [1.37, 0.13, 0.09], [1.41, 0.066, 0.064]];
  for (let i = 1; i < rows.length; i++) if (y <= rows[i]![0]!) {
    const a = rows[i - 1]!, b = rows[i]!, t = ease(a[0]!, b[0]!, y);
    return { rx: a[1]! + (b[1]! - a[1]!) * t, rz: a[2]! + (b[2]! - a[2]!) * t };
  }
  return { rx: 0.062, rz: 0.062 };
}

/** A strip of cloth lying on the torso: points are (angle round the body, height, half-width). */
function drape(m: Mesher, woman: boolean, path: [number, number, number][], out: number, color: string, edge: string, widthAlongAngle: boolean): void {
  const rows = (path.length - 1) * 5 + 1;
  m.grid(rows, 7, false, trunk, (r, c) => {
    const f = (r / (rows - 1)) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)), t = f - i;
    const p = path[i]!, q = path[i + 1]!, s = t * t * (3 - 2 * t);
    const w = p[2] + (q[2] - p[2]) * s, k = (c / 6) * 2 - 1;
    const a = p[0] + (q[0] - p[0]) * s + (widthAlongAngle ? k * w : k * w * 0.8);
    const y = p[1] + (q[1] - p[1]) * s + (widthAlongAngle ? 0 : k * w * 0.1);
    const base = torsoAt(Math.max(0.8, Math.min(1.375, y)), woman);
    const o = out + 0.008 * Math.cos(k * 9);
    return { x: Math.sin(a) * (base.rx + o), y: y + (y > 1.36 ? 0.012 : 0), z: Math.cos(a) * (base.rz + o), color: c === 0 || c === 6 ? edge : color };
  });
}

function head(m: Mesher, p: Person): void {
  m.grid(17, 26, true, onHead, (r, c) => ({ ...headPoint((c / 26) * Math.PI * 2, Math.PI / 2 - (r / 16) * Math.PI), color: p.skin }));
  m.loft([{ y: 1.47, rx: 0.062, rz: 0.06, color: p.skin }, { y: 1.42, rx: 0.06, rz: 0.06, color: p.skin }, { y: 1.35, rx: 0.075, rz: 0.066, color: p.skin }],
    (_x, y) => [B.head, B.chest, ease(1.36, 1.46, y)], 14);
  // Nose and ears.
  m.egg(0, HEAD_Y - 0.052, 0.208, 0.02, 0.02, 0.022, shift(p.skin, -0.015), onHead, 6, 10);
  for (const s of [-1, 1]) {
    m.egg(s * 0.212, HEAD_Y - 0.03, -0.005, 0.02, 0.043, 0.032, shift(p.skin, -0.02), onHead, 7, 10);
    if (p.woman) m.egg(s * 0.222, HEAD_Y - 0.085, 0.004, 0.014, 0.017, 0.014, '#e8b53a', onHead, 5, 8);
  }
}

/** Lowest point of the hair at each angle round the head. */
function hairline(style: HairStyle, az: number): number {
  const a = Math.abs(az);
  const front = 0.62 + (style === 'short' || style === 'curly' ? 0.02 : 0.1 * Math.sin(az * 1.4));
  const side = style === 'short' || style === 'parted' ? -0.02 : -0.12;
  const back = style === 'short' || style === 'parted' || style === 'curly' ? -0.62 : -0.5;
  if (a < 1.12) return front + (0.24 - front) * ease(0.45, 1.12, a);
  if (a < 1.55) return 0.24 + (side - 0.24) * ease(1.12, 1.55, a);
  return side + (back - side) * ease(1.55, 2.3, a);
}

function hair(m: Mesher, p: Person): void {
  const { style } = p;
  const light = shift(p.hair, 0.025), dark = p.hair;
  const thick = style === 'short' ? 0.018 : style === 'curly' ? 0.034 : style === 'bob' ? 0.032 : 0.024;
  const cols = 36, rows = 11;
  m.grid(rows, cols, true, onHead, (r, c) => {
    let az = (c / cols) * Math.PI * 2;
    if (az > Math.PI) az -= Math.PI * 2;
    const low = hairline(style, az);
    const last = r === rows - 1, t = Math.min(1, r / (rows - 2));
    const el = Math.PI / 2 - (Math.PI / 2 - low) * t;
    let out = thick * (1 - 0.35 * t * t) + 0.004;
    if (style === 'parted' || style === 'bob') out += 0.018 * Math.max(0, Math.sin(az + 1.1)) * Math.sin(Math.PI * t);
    if (style === 'curly') out += 0.012 * Math.sin(az * 7 + r * 1.7) * Math.cos(el * 8 + az);
    if (style === 'short' && Math.abs(az) < 0.7) out += 0.026 * (1 - Math.abs(az) / 0.7) * Math.sin(Math.PI * Math.min(1, t * 0.85));
    // A thin parting from the forehead back.
    const part = style === 'bun' || style === 'plait' ? Math.abs(Math.sin(az)) * Math.cos(el) : 1;
    if (part < 0.09 && Math.cos(az) > 0 && r > 1) out *= 0.55;
    return { ...headPoint(az, el, last ? -0.006 : out), color: t > 0.25 && t < 0.5 ? light : dark };
  });
  if (style === 'bob') {
    // A soft curtain to the jaw, round the sides and back.
    m.grid(16, 25, false, onHead, (r, c) => {
      const inner = r > 8, k = inner ? 15 - r : r, t = Math.min(1, k / 7.5);
      const az = 1.02 + (c / 24) * (Math.PI * 2 - 2.04);
      const edge = Math.sin((c / 24) * Math.PI);
      const p0 = headPoint(az, 0.3 - t * 0.35, inner ? 0.004 : 0.03);
      const flare = 1.03 + 0.1 * Math.sin(Math.PI * t) - 0.1 * t;
      return { x: p0.x * flare, y: HEAD_Y + 0.07 - t * (0.23 + 0.05 * edge), z: p0.z * flare + (Math.cos(az) > 0 ? -0.012 : 0), color: t > 0.2 && t < 0.4 ? light : dark };
    });
  }
  if (style === 'bun') {
    m.egg(0, HEAD_Y + 0.04, -0.262, 0.088, 0.082, 0.075, dark, onHead, 10, 14, (v) => ({ ...v, color: v.y > HEAD_Y + 0.07 ? light : dark }));
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * Math.PI - Math.PI;
      m.egg(Math.cos(a) * 0.086, HEAD_Y + 0.02 + Math.sin(a) * 0.072, -0.235, 0.022, 0.022, 0.022, '#fff3d6', onHead, 5, 7);
    }
  }
  if (style === 'plait') {
    for (let i = 0; i < 8; i++) {
      const k = 1 - i * 0.06;
      m.egg(i % 2 ? 0.014 : -0.014, 1.47 - i * 0.068, -0.2 + 0.03 * Math.cos(i * 0.5) - i * 0.004, 0.05 * k, 0.05, 0.045 * k, i % 2 ? light : dark,
        (_x, y) => [B.head, B.chest, 0.15 + 0.75 * ease(1.1, 1.5, y)], 7, 9);
    }
    m.egg(0, 0.94, -0.2, 0.03, 0.035, 0.028, p.accent, (_x, _y) => [B.head, B.chest, 0.15], 5, 8);
  }
  if (style === 'curly') {
    for (let i = 0; i < 46; i++) {
      const el = 1.45 - i * 0.036, az = i * 2.39996, wrap = Math.atan2(Math.sin(az), Math.cos(az));
      if (el < hairline('curly', wrap) + 0.08) continue;
      const q = headPoint(az, el, 0.026), r = 0.046 + 0.008 * Math.sin(i * 5);
      m.egg(q.x, q.y, q.z, r, r, r, i % 3 ? dark : light, onHead, 5, 8);
    }
  }
}

function arms(m: Mesher, p: Person, sleeve: string, cuff: string, long: boolean): void {
  const r = p.woman ? 0.9 : 1;
  for (const s of [-1, 1]) {
    const w = armWeigh(s), cut = long ? 0.93 : p.outfit === 'sari' ? 1.17 : 1.14;
    const ring = (y: number, rad: number, color: string, big = 1) => ({ y, x: s * (0.16 + (1.36 - y) * 0.155), rx: rad * r * big, rz: rad * r * big, color });
    const cloth = 1.13;
    const rings = [ring(1.385, 0.03, sleeve), ring(1.365, 0.062, sleeve, cloth), ring(1.31, 0.076, sleeve, cloth), ring(1.23, 0.07, sleeve, cloth)];
    if (long) rings.push(ring(1.14, 0.064, sleeve, cloth), ring(1.09, 0.061, sleeve, cloth), ring(1.04, 0.058, sleeve, cloth), ring(0.96, 0.054, sleeve, cloth), ring(0.96, 0.054, cuff, cloth * 1.03), ring(cut, 0.053, cuff, cloth * 1.03));
    else rings.push(ring(cut + 0.02, 0.068, sleeve, cloth * 1.06), ring(cut + 0.02, 0.068, cuff, cloth * 1.08), ring(cut, 0.068, cuff, cloth * 1.08));
    rings.push(ring(cut, 0.053, p.skin));
    if (!long) rings.push(ring(1.09, 0.053, p.skin), ring(1.04, 0.052, p.skin), ring(0.96, 0.046, p.skin));
    rings.push(ring(0.885, 0.036, p.skin), ring(0.85, 0.034, p.skin));
    m.loft(rings, w, 12);
    const hand = only(s > 0 ? B.handL : B.handR), hx = s * 0.238;
    if (p.woman) m.loft([ring(0.915, 0.042, '#e8b53a'), ring(0.9, 0.042, '#e8b53a')], w, 12);
    m.egg(hx, 0.826, 0.006, 0.034, 0.066, 0.046, p.skin, hand, 9, 10);
    m.egg(hx - s * 0.012, 0.842, 0.048, 0.015, 0.036, 0.016, p.skin, hand, 6, 8);
  }
}

function shoe(m: Mesher, s: number, upper: string, sole: string): void {
  m.egg(s * 0.085, 0.052, 0.042, 0.062, 0.066, 0.125, upper, only(s > 0 ? B.footL : B.footR), 10, 16, (v) => ({ ...v, y: Math.max(0.004, v.y), color: v.y < 0.028 ? sole : upper }));
}

function trousers(m: Mesher, color: string, slim: number, cuff: string): void {
  for (const s of [-1, 1]) {
    const ring = (y: number, rad: number, c = color, x = 0.085) => ({ y, x: s * x, rx: rad * slim, rz: rad * slim * 1.06, color: c });
    m.loft([ring(0.9, 0.06, color, 0.07), ring(0.85, 0.094, color, 0.076), ring(0.74, 0.094), ring(0.6, 0.084), ring(0.5, 0.077), ring(0.44, 0.074), ring(0.3, 0.071), ring(0.14, 0.066), ring(0.14, 0.068, cuff), ring(0.085, 0.068, cuff)], legWeigh(s), 14);
  }
}

export function buildPerson(p: Person): THREE.BufferGeometry {
  const m = new Mesher();
  const { woman, look } = p;
  const torso = (from: number, to: number, color: string, out: number, hem?: string) => {
    const rings: { y: number; rx: number; rz: number; color: string }[] = [];
    for (let i = 0; i <= 12; i++) {
      const y = from + ((to - from) * i) / 12, t = torsoAt(y, woman);
      rings.push({ y, rx: t.rx + out, rz: t.rz + out, color });
    }
    if (hem) { const e = rings[rings.length - 1]!; rings.push({ ...e, color: hem, rx: e.rx + 0.004, rz: e.rz + 0.004 }, { ...e, y: e.y - 0.02, color: hem, rx: e.rx + 0.004, rz: e.rz + 0.004 }); }
    m.loft(rings, trunk, 22, (a, y) => (woman && y > 1.1 && y < 1.26 && Math.cos(a) > 0 ? 1 + 0.09 * Math.cos(a) * Math.sin(((y - 1.1) / 0.16) * Math.PI) : 1));
  };
  head(m, p);
  hair(m, p);
  if (p.outfit === 'sari') {
    const blouse = p.trousers;
    torso(1.405, 0.8, p.skin, 0);
    torso(1.375, 1.1, blouse, 0.01, p.accent);
    const fold = (a: number, y: number) => 1 + (y < 0.9 && Math.cos(a) > 0.55 ? 0.035 * Math.cos(a * 22) * ease(0.95, 0.6, y) : 0);
    const ring = (y: number, rx: number, rz: number, color = p.shirt) => ({ y, rx, rz, color });
    m.loft([ring(0.97, 0.14, 0.108), ring(0.9, 0.172, 0.132), ring(0.82, 0.182, 0.142), ring(0.6, 0.172, 0.142), ring(0.35, 0.172, 0.15), ring(0.15, 0.185, 0.165), ring(0.15, 0.187, 0.167, p.accent), ring(0.075, 0.19, 0.17, p.accent)],
      skirtWeigh(0.86, 0.1), 40, fold);
    drape(m, woman, [[-1.5, 0.9, 0.2], [-0.6, 1.0, 0.45], [0.15, 1.16, 0.5], [0.85, 1.33, 0.46], [1.7, 1.378, 0.4], [2.5, 1.28, 0.36], [2.7, 1.05, 0.36], [2.75, 0.8, 0.4]], 0.022, p.shirt, p.accent, true);
    arms(m, p, blouse, p.accent, false);
    for (const s of [-1, 1]) shoe(m, s, '#7a4a2c', '#4a2c1c');
  } else if (p.outfit === 'kurta') {
    torso(1.395, 0.9, p.shirt, 0.012);
    const ring = (y: number, rx: number, rz: number, color = p.shirt) => ({ y, rx, rz, color });
    const w = woman ? 1 : 0.97;
    m.loft([ring(0.98, 0.14 * (woman ? 1 : 1.13), 0.11), ring(0.88, 0.186 * w, 0.14), ring(0.74, 0.194 * w, 0.152), ring(0.6, 0.204 * w, 0.162), ring(0.53, 0.21 * w, 0.168), ring(0.53, 0.213 * w, 0.171, p.accent), ring(0.495, 0.215 * w, 0.173, p.accent)], skirtWeigh(0.9, 0.5), 28);
    drape(m, woman, [[0, 1.36, 0.14], [0, 1.15, 0.12]], 0.02, p.accent, p.accent, true);
    for (let i = 0; i < 3; i++) m.egg(0, 1.31 - i * 0.06, torsoAt(1.31 - i * 0.06, woman).rz + 0.036, 0.01, 0.01, 0.006, shift(p.shirt, -0.12), trunk, 5, 7);
    m.loft([{ y: 1.425, rx: 0.074, rz: 0.072, color: p.accent }, { y: 1.385, rx: 0.084, rz: 0.08, color: p.accent }], trunk, 16);
    trousers(m, p.trousers, 0.86, p.accent);
    arms(m, p, p.shirt, p.accent, true);
    for (const s of [-1, 1]) shoe(m, s, '#8a4f2a', '#4a2c1c');
  } else {
    torso(1.395, 0.83, p.shirt, 0.014, shift(p.shirt, -0.07));
    trousers(m, p.trousers, 1, shift(p.trousers, 0.07));
    // Collar and buttons.
    m.loft([{ y: 1.43, rx: 0.08, rz: 0.078, color: p.accent }, { y: 1.385, rx: 0.096, rz: 0.09, color: p.accent }], trunk, 16);
    drape(m, woman, [[0, 1.37, 0.045], [0, 0.85, 0.045]], 0.02, shift(p.shirt, 0.05), shift(p.shirt, -0.04), true);
    for (let i = 0; i < 4; i++) m.egg(0, 1.3 - i * 0.11, torsoAt(1.3 - i * 0.11, woman).rz + 0.033, 0.01, 0.01, 0.005, '#fff8e8', trunk, 5, 7);
    arms(m, p, p.shirt, shift(p.shirt, -0.07), false);
    for (const s of [-1, 1]) shoe(m, s, '#3d3f4a', '#f4ecd9');
  }
  if (look.dupatta && p.outfit !== 'sari') drape(m, woman, [[2.7, 0.85, 0.2], [2.2, 1.25, 0.3], [1.5, 1.378, 0.36], [0.5, 1.22, 0.34], [-0.6, 1.02, 0.28], [-1.1, 0.85, 0.2]], 0.03, look.dupatta, shift(look.dupatta, -0.14), true);
  if (look.apron) {
    drape(m, woman, [[0, 1.3, 0.55], [0, 1.1, 0.85], [0, 0.98, 1.15]], 0.026, look.apron, shift(look.apron, -0.1), true);
    m.grid(6, 11, false, skirtWeigh(0.9, 0.5), (r, c) => { const a = -1.15 + (c / 10) * 2.3, t = r / 5; return { x: Math.sin(a) * (0.18 + 0.03 * t), y: 0.99 - t * 0.36, z: Math.cos(a) * (0.15 + 0.04 * t), color: c === 0 || c === 10 || r === 5 ? shift(look.apron!, -0.1) : look.apron! }; });
  }
  if (look.bag) {
    const bag = look.bag, dark = shift(bag, -0.1);
    const box = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, color: string) =>
      m.egg(cx, cy, cz, rx, ry, rz, color, trunk, 13, 22, (v) => {
        const sq = (d: number, rad: number) => cx * 0 + Math.sign(d) * rad * Math.pow(Math.min(1, Math.abs(d) / rad), 0.5);
        return { x: cx + sq(v.x - cx, rx), y: cy + sq(v.y - cy, ry), z: cz + sq(v.z - cz, rz), color };
      });
    box(0, 1.13, -0.205, 0.135, 0.185, 0.075, bag);
    box(0, 1.06, -0.285, 0.095, 0.085, 0.03, dark);
    m.egg(0, 1.24, -0.283, 0.045, 0.012, 0.01, p.accent, trunk, 5, 8);
    for (const s of [-1, 1]) drape(m, woman, [[s * 2.6, 1.28, 0.1], [s * 2.0, 1.378, 0.13], [s * 0.85, 1.35, 0.13], [s * 0.75, 1.15, 0.13], [s * 1.5, 0.99, 0.12]], 0.024, dark, dark, true);
  }
  return m.build();
}

/** The front of the head, as a thin see-through sheet for the painted face. */
export function buildFaceSheet(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), pos: number[] = [], uv: number[] = [], si: number[] = [], sw: number[] = [], ix: number[] = [];
  const n = 22;
  for (let r = 0; r <= n; r++) for (let c = 0; c <= n; c++) {
    const u = c / n, v = r / n, q = headPoint((u * 2 - 1) * 1.05, 0.62 - v * 1.5, 0.0035);
    pos.push(q.x, q.y, q.z); uv.push(u * 0.25, 1 - v * 0.5); si.push(B.head, 0, 0, 0); sw.push(1, 0, 0, 0);
    if (r < n && c < n) { const a = r * (n + 1) + c; ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}
