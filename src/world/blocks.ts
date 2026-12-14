/**
 * The rest of the town: filler buildings along every road, footpaths, and a
 * low skyline past the edge of the walkable town.
 *
 * Everything is static, so it is merged per chunk of ground (CHUNK units a
 * side): one toon mesh and one ink outline mesh per chunk. Three's frustum
 * culling then skips whole chunks behind the camera, and the fog hides the
 * far ones, so a much bigger town costs about the same to draw.
 *
 * View only: the layout comes from src/world/map.ts.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createKit, mergeClean, INK } from './kit';
import { GROUND_LAYERS, KERB_STONE, WALK_COLOR, addGroundWear } from './groundDetail';
import { BLOCKS, BRIDGE_HALF, CANAL, CANAL_BRIDGES, CLOCK_TOWER, LANDMARKS, PARKED, PATCHES, PLACES, ROADS, districtAt, type Block } from './map';
import { buildingOf, compoundOf, farLand, parkedOf, patchOf, roofOf, shade, sideBands } from './districts';

/** Side of one merged chunk. */
export const CHUNK = 90;

type Kit = ReturnType<typeof createKit>;

/** Stable per-block variety. */
function pick<T>(list: readonly T[], n: number): T {
  return list[Math.abs(Math.floor(n)) % list.length]!;
}

const AWNINGS = ['#c23f38', '#2f7f8c', '#e3a92f', '#5b8c5a', '#c2417a', '#3b5ba5'];
const GLASS = '#3f6f82';
const SHUTTERS = ['#4f7f74', '#8a5a44', '#5b7896', '#a7804a'];

/** A rectangular window frame facing +z: front ring plus its inner and outer reveals, open at the back. */
function frameRing(w: number, h: number, t: number, depth: number): THREE.BufferGeometry {
  const out: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
  const X = w / 2, Y = h / 2, x = X - t, y = Y - t;
  // Front ring as four strips.
  quad([-X, -Y, depth], [X, -Y, depth], [x, -y, depth], [-x, -y, depth]);
  quad([X, -Y, depth], [X, Y, depth], [x, y, depth], [x, -y, depth]);
  quad([X, Y, depth], [-X, Y, depth], [-x, y, depth], [x, y, depth]);
  quad([-X, Y, depth], [-X, -Y, depth], [-x, -y, depth], [-x, y, depth]);
  // Outer reveals.
  quad([-X, -Y, 0], [X, -Y, 0], [X, -Y, depth], [-X, -Y, depth]);
  quad([X, -Y, 0], [X, Y, 0], [X, Y, depth], [X, -Y, depth]);
  quad([X, Y, 0], [-X, Y, 0], [-X, Y, depth], [X, Y, depth]);
  quad([-X, Y, 0], [-X, -Y, 0], [-X, -Y, depth], [-X, Y, depth]);
  // Inner reveals, facing into the opening.
  quad([-x, -y, depth], [x, -y, depth], [x, -y, 0], [-x, -y, 0]);
  quad([x, -y, depth], [x, y, depth], [x, y, 0], [x, -y, 0]);
  quad([x, y, depth], [-x, y, depth], [-x, y, 0], [x, y, 0]);
  quad([-x, y, depth], [-x, -y, depth], [-x, -y, 0], [-x, y, 0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return g;
}

/**
 * One filler building, painted into the chunk's kit.
 *
 * `fx, fz` is the direction its front faces (towards the road); the front
 * gets the door, the windows and, for shops, an awning.
 */
/** Generic shop names for the painted sign boards. */
const SIGNS: { text: string; bg: string; fg: string }[] = [
  { text: 'KIRANA STORE', bg: '#c23f38', fg: '#fff3d6' },
  { text: 'TEA & SNACKS', bg: '#2f7f8c', fg: '#fff3d6' },
  { text: 'MOBILE RECHARGE', bg: '#f3c230', fg: '#1b2740' },
  { text: 'MEDICAL STORE', bg: '#2f8c4f', fg: '#ffffff' },
  { text: 'NEW TAILORS', bg: '#7a4fa0', fg: '#fff3d6' },
  { text: 'SWEETS', bg: '#e07a2f', fg: '#fff3d6' },
  { text: 'HARDWARE', bg: '#3b5ba5', fg: '#fff3d6' },
  { text: 'FANCY STORE', bg: '#c2417a', fg: '#fff3d6' },
  { text: 'XEROX & PRINT', bg: '#f1ede4', fg: '#1b2740' },
  { text: 'BAKERY', bg: '#8a5a3b', fg: '#fff3d6' },
  { text: 'FRESH FRUITS', bg: '#5b8c5a', fg: '#fff3d6' },
  { text: 'SAREE CENTRE', bg: '#b0306a', fg: '#ffe9a8' },
];
const SIGN_ROW = 64;

/** One canvas holding every sign, so all signs share one texture. */
function signAtlas(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = SIGN_ROW * SIGNS.length;
  const g = canvas.getContext('2d');
  if (!g) return null;
  SIGNS.forEach((sign, i) => {
    const y = i * SIGN_ROW;
    g.fillStyle = sign.bg;
    g.fillRect(0, y, 512, SIGN_ROW);
    g.strokeStyle = sign.fg;
    g.lineWidth = 3;
    g.strokeRect(6, y + 6, 500, SIGN_ROW - 12);
    g.fillStyle = sign.fg;
    g.font = 'bold 34px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(sign.text, 256, y + SIGN_ROW / 2 + 1, 470);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function building(kit: Kit, full: Block, outline: THREE.BufferGeometry[], index: number, signs: THREE.BufferGeometry[]): void {
  const b = buildingOf(full);
  const { x, z, w, d, h } = b;
  // Width across the front, and which axis the front lies along.
  const frontAlongX = b.faceZ !== 0;
  const across = frontAlongX ? w : d;
  const half = frontAlongX ? d / 2 : w / 2;
  const fx = b.faceX;
  const fz = b.faceZ;
  /** A point on the front wall, `u` along it and `out` in front of it. */
  const onFront = (u: number, out: number): [number, number] =>
    frontAlongX ? [x + u, z + fz * (half + out)] : [x + fx * (half + out), z + u];
  /** A slab on the front wall, `u` along, size `size` along and `thick` out. */
  const front = (u: number, y: number, size: number, tall: number, thick: number, out: number, color: string) => {
    const [px, pz] = onFront(u, out);
    if (frontAlongX) kit.box(size, tall, thick, color, px, y, pz, false);
    else kit.box(thick, tall, size, color, px, y, pz, false);
  };

  const body = new THREE.BoxGeometry(w, h, d).translate(x, h / 2, z);
  outline.push(new THREE.BoxGeometry(w, h, d).scale(1.03, 1.005, 1.03).translate(x, h / 2 - 0.05, z));
  kit.add(body, b.color, false);

  const floors = Math.max(1, Math.floor((h - 0.6) / 3.2));
  const columns = Math.max(1, Math.floor((across - 1) / 2.2));
  const firstFloor = b.kind === 'shop' ? 1 : 0;
  const trim = shade(b.color, 0.14);
  const plinthH = b.kind === 'shop' ? 0.25 : 0.42;

  // A plinth all round, and a string course at every floor line.
  kit.box(w + 0.24, plinthH, d + 0.24, shade(b.color, 0.28), x, plinthH / 2, z, false);
  for (let f = 1; f < floors; f++) {
    if (f * 3.2 > h - 0.6) break;
    kit.box(w + 0.14, 0.2, d + 0.14, trim, x, f * 3.2, z, false);
  }

  /** A framed window on any wall: a raised frame round dark glass, a sill and a sunshade. */
  const windowAt = (nx: number, nz: number, u: number, y: number, ww: number, wh: number, glass: string, shutters: boolean) => {
    const g = frameRing(ww, wh, 0.1, 0.13);
    const yaw = Math.atan2(nx, nz);
    const hx = nx !== 0 ? w / 2 : 0;
    const hz = nz !== 0 ? d / 2 : 0;
    const px = x + nx * hx + (nz !== 0 ? u : 0);
    const pz = z + nz * hz + (nx !== 0 ? u : 0);
    const place = (geo: THREE.BufferGeometry, color: string) => kit.add(geo.rotateY(yaw).translate(px, y, pz), color, false);
    place(g, '#efe6d2');
    place(new THREE.PlaneGeometry(ww - 0.2, wh - 0.2).translate(0, 0, 0.02), glass);
    place(new THREE.PlaneGeometry(0.05, wh - 0.2).translate(0, 0, 0.03), '#e3d8c2');
    place(new THREE.BoxGeometry(ww + 0.2, 0.08, 0.22).translate(0, -wh / 2 - 0.04, 0.11), trim);
    place(new THREE.BoxGeometry(ww + 0.4, 0.07, 0.5).rotateX(0.18).translate(0, wh / 2 + 0.16, 0.25), shade(b.color, 0.2));
    if (shutters) for (const s of [-1, 1]) place(new THREE.PlaneGeometry(ww * 0.42, wh - 0.1).translate(s * (ww / 2 + ww * 0.23), 0, 0.03), pick(SHUTTERS, index));
  };
  const frontN: [number, number] = [fx, fz];

  // Windows on every floor above the street, on the front wall.
  for (let f = firstFloor; f < floors; f++) {
    const y = 1.7 + f * 3.2;
    if (y + 0.8 > h) break;
    for (let c = 0; c < columns; c++) {
      const u = -across / 2 + (across / columns) * (c + 0.5);
      if (f === 0 && c === Math.floor(columns / 2)) continue; // the door goes here
      if (b.kind === 'office') {
        front(u, y, across / columns - 0.35, 2.1, 0.08, 0.02, GLASS);
        front(u - (across / columns) / 2 + 0.05, y, 0.16, 2.6, 0.3, 0.15, '#c9ced3');
      } else {
        windowAt(frontN[0], frontN[1], u, y, 1.05, 1.3, b.kind === 'shed' ? '#4a5560' : GLASS, b.kind === 'house' && (c + f + index) % 3 === 0);
      }
    }
  }

  // Balconies with posts and rails, by floor.
  if (b.kind === 'house') {
    const balconyFloors = floors >= 3 ? floors - 1 : floors >= 2 ? 1 : 0;
    for (let f = 1; f <= balconyFloors; f++) {
      const y = f * 3.2;
      if (y + 1.2 > h) break;
      const bw = across * 0.7;
      front(0, y, bw, 0.14, 1.0, 0.5, '#d9cfbd');
      front(0, y + 0.95, bw, 0.07, 0.07, 0.98, '#3d444c');
      front(0, y + 0.5, bw, 0.05, 0.05, 0.98, '#3d444c');
      for (let i = 0; i <= 5; i++) front(-bw / 2 + (bw * i) / 5, y + 0.52, 0.06, 0.9, 0.06, 0.98, '#3d444c');
      for (const s of [-1, 1]) front(s * bw / 2, y + 0.95, 0.06, 0.06, 1.0, 0.5, '#3d444c');
      if ((index + f) % 2 === 0) {
        for (let i = 0; i < 3; i++) front(-across * 0.2 + i * 0.6, y + 0.7, 0.45, 0.55, 0.03, 0.9, pick(AWNINGS, index + f + i));
      }
    }
  }
  // An AC box with its grille and bracket, and a drain pipe down the front corner.
  if (b.kind !== 'shed' && index % 2 === 1 && h > 5) {
    const u = across / 2 - 0.8;
    front(u, h - 1.4, 0.9, 0.6, 0.5, 0.25, '#e8e6e0');
    for (let i = 0; i < 3; i++) front(u, h - 1.58 + i * 0.16, 0.7, 0.04, 0.02, 0.51, '#8b9399');
    front(u, h - 1.74, 0.9, 0.05, 0.5, 0.25, '#5b6268');
    front(u - 0.5, h - 2.2, 0.05, 1.6, 0.05, 0.08, '#8b9399');
  }
  front(-across / 2 + 0.18, h / 2, 0.11, h, 0.11, 0.08, '#6c7577');
  front(-across / 2 + 0.18, h - 0.15, 0.24, 0.22, 0.24, 0.12, '#6c7577');

  // The door, raised over the plinth, with two steps in front.
  const doorU = b.kind === 'shed' ? 0 : -across / 2 + (across / columns) * (Math.floor(columns / 2) + 0.5);
  const doorW = b.kind === 'shed' ? across * 0.5 : 1.2;
  if (b.kind !== 'shop') {
    front(doorU, plinthH + 1.15, doorW + 0.24, 2.42, 0.1, 0.05, trim);
    front(doorU, plinthH + 1.1, doorW, 2.2, 0.12, 0.08, b.kind === 'shed' ? '#6d7880' : shade(b.color, 0.35));
    if (b.kind === 'shed') for (let i = 0; i < 7; i++) front(doorU, plinthH + 0.2 + i * 0.3, doorW - 0.04, 0.04, 0.05, 0.15, '#56616a');
    front(doorU, plinthH + 2.42, doorW + 0.7, 0.08, 0.7, 0.35, trim);
    front(doorU, plinthH * 0.75, doorW + 0.4, plinthH * 0.5, 0.4, 0.32, '#cfc6b4');
    front(doorU, plinthH * 0.25, doorW + 0.8, plinthH * 0.5, 0.7, 0.47, '#c4bba8');
  }
  // Side walls: a window per floor, a poster on one, and a pipe at the back corner.
  const sideN: [number, number][] = frontAlongX ? [[-1, 0], [1, 0]] : [[0, -1], [0, 1]];
  const sideSpan = frontAlongX ? d : w;
  for (const [nx, nz] of sideN) {
    if (b.kind !== 'office') {
      for (let f = 0; f < floors; f++) {
        const y = 1.7 + f * 3.2;
        if (y + 0.8 > h) break;
        windowAt(nx, nz, 0, y, Math.min(0.95, sideSpan * 0.3), 1.1, b.kind === 'shed' ? '#4a5560' : '#47778a', false);
      }
    }
    const back = -(frontAlongX ? fz : fx) * (sideSpan / 2 - 0.2);
    const px = nx !== 0 ? x + nx * (w / 2 + 0.07) : x + back;
    const pz = nz !== 0 ? z + nz * (d / 2 + 0.07) : z + back;
    kit.box(0.1, h - 0.2, 0.1, '#687578', px, h / 2, pz, false);
    if (nx + nz > 0) {
      const at = (frontAlongX ? fz : fx) * sideSpan * 0.28;
      kit.box(nx !== 0 ? 0.04 : 0.8, 1.0, nx !== 0 ? 0.8 : 0.04, '#e9c46a', nx !== 0 ? x + nx * (w / 2 + 0.03) : x + at, 1.75, nz !== 0 ? z + nz * (d / 2 + 0.03) : z + at, false);
    }
  }

  if (b.kind === 'shop') {
    // An open shop front, a striped awning and a coloured sign board.
    const awning = pick(AWNINGS, index * 7 + 3);
    front(0, 1.4, across - 0.8, 2.4, 0.1, 0.02, '#3a2e2a');
    // A rolled-up shutter in its box, and plain pillars either side.
    front(0, 2.72, across - 0.7, 0.32, 0.34, 0.17, '#8d969c');
    for (let i = 0; i < 3; i++) front(0, 2.6 + i * 0.1, across - 0.72, 0.025, 0.02, 0.35, '#6f787e');
    for (const s of [-1, 1]) front(s * (across / 2 - 0.2), 1.5, 0.36, 3.0, 0.24, 0.12, trim);
    front(0, 3.25, across - 0.4, 0.8, 0.14, 0.06, pick(AWNINGS, index * 3 + 1));
    // A painted board with the shop's name, from the shared sign atlas.
    const row = index % SIGNS.length;
    const board = new THREE.PlaneGeometry(across - 0.7, 0.62);
    const uv = board.getAttribute('uv') as THREE.BufferAttribute;
    const top = 1 - row / SIGNS.length;
    const bottom = 1 - (row + 1) / SIGNS.length;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) > 0.5 ? top - 0.004 : bottom + 0.004);
    const [px, pz] = onFront(0, 0.15);
    if (frontAlongX) board.rotateY(fz > 0 ? 0 : Math.PI);
    else board.rotateY(fx > 0 ? Math.PI / 2 : -Math.PI / 2);
    signs.push(board.translate(px, 3.25, pz));
    const stripes = Math.max(3, Math.round(across / 1.1));
    for (let i = 0; i < stripes; i++) {
      const u = -across / 2 + (across / stripes) * (i + 0.5);
      const [px, pz] = onFront(u, 0.75);
      const slab = frontAlongX
        ? new THREE.BoxGeometry(across / stripes, 0.1, 1.5).rotateX(fz * 0.3)
        : new THREE.BoxGeometry(1.5, 0.1, across / stripes).rotateZ(-fx * 0.3);
      kit.add(slab.translate(px, 2.65, pz), i % 2 ? '#f7efdc' : awning, false);
    }
    // Goods on a low counter.
    front(-across * 0.2, 0.5, across * 0.45, 1, 0.6, 0.45, '#8a5a3b');
    for (let i = 0; i < 4; i++) front(-across * 0.38 + i * 0.5, 1.15, 0.36, 0.3, 0.36, 0.45, pick(AWNINGS, i + index));
  }

  // Roofs, side windows and the compound round the building.
  roofOf(kit, b, index);
  sideBands(kit, b, index);
  compoundOf(kit, full, index);
}

type Rect = { x: number; z: number; w: number; d: number };

/** What is left of `source` once `cut` is taken out of it. */
function subtract(source: Rect, cut: Rect): Rect[] {
  const x0 = source.x - source.w / 2;
  const x1 = source.x + source.w / 2;
  const z0 = source.z - source.d / 2;
  const z1 = source.z + source.d / 2;
  const left = Math.max(x0, cut.x - cut.w / 2);
  const right = Math.min(x1, cut.x + cut.w / 2);
  const top = Math.max(z0, cut.z - cut.d / 2);
  const bottom = Math.min(z1, cut.z + cut.d / 2);
  if (left >= right || top >= bottom) return [source];
  const out: Rect[] = [];
  const add = (a: number, b: number, c: number, d: number) => {
    if (b - a > 1e-4 && d - c > 1e-4) out.push({ x: (a + b) / 2, z: (c + d) / 2, w: b - a, d: d - c });
  };
  add(x0, left, z0, z1);
  add(right, x1, z0, z1);
  add(left, right, z0, top);
  add(left, right, bottom, z1);
  return out;
}

const inside = (r: Rect, x: number, z: number) => Math.abs(x - r.x) <= r.w / 2 && Math.abs(z - r.z) <= r.d / 2;
/** The old bazaar has its own paving and lines. */
const inBazaarZone = (x: number, z: number) => Math.abs(x + 5) < 19 && Math.abs(z) < 7;
/** The canal and its banks, which no footpath may float over. */
const CANAL_ZONE: Rect = { x: CANAL.x, z: CANAL.z, w: CANAL.w + 3, d: CANAL.d };
/** Width of every footpath, and the radius of the rounded junction kerbs. */
const WALK = 2.2;
const ROAD_TOP = 0.15;
const ROAD_COLOR = '#6b655c';
const KERB_W = 0.26;
/** The widest roads carry a double centre line and edge lines; lanes a dashed one. */
const isTrunk = (r: Rect) => Math.min(r.w, r.d) >= 6.5;
const isMajor = (r: Rect) => isTrunk(r) || r === ROADS[0] || r === ROADS[1] || r === ROADS[4];

/** The inside corners of every junction, where the kerb is rounded. */
function junctionCorners(): { px: number; pz: number; sx: number; sz: number }[] {
  const out: { px: number; pz: number; sx: number; sz: number }[] = [];
  for (const h of ROADS.filter((r) => r.w > r.d)) {
    for (const v of ROADS.filter((r) => r.d >= r.w)) {
      if (!inside(h, v.x, h.z) || !inside(v, v.x, h.z)) continue;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const px = v.x + (sx * v.w) / 2;
          const pz = h.z + (sz * h.d) / 2;
          if (inBazaarZone(px, pz) || Math.abs(px + 5) < 24 && Math.abs(pz) < 14) continue;
          const room = { x: px + sx * (WALK / 2), z: pz + sz * (WALK / 2), w: WALK, d: WALK };
          if (!inside(h, px + sx * 0.3, pz - sz * 0.3) || !inside(v, px - sx * 0.3, pz + sz * 0.3)) continue;
          if (ROADS.some((r) => Math.abs(r.x - room.x) < (r.w + WALK) / 2 - 0.05 && Math.abs(r.z - room.z) < (r.d + WALK) / 2 - 0.05)) continue;
          if (Math.abs(room.x - CANAL_ZONE.x) < CANAL_ZONE.w / 2 + WALK) continue;
          out.push({ px, pz, sx, sz });
        }
      }
    }
  }
  return out;
}

/** A flat-sided solid from a 2D outline in the corner's local axes, lifted to y0..y1. */
function cornerSolid(shape: THREE.Shape, c: { px: number; pz: number; sx: number; sz: number }, y0: number, y1: number): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: 8 });
  // Shape x -> world x (flipped by sx), shape y -> world z (flipped by sz), extrusion -> up.
  geo.applyMatrix4(new THREE.Matrix4().set(c.sx, 0, 0, c.px, 0, 0, 1, y0, 0, c.sz, 0, c.pz, 0, 0, 0, 1));
  if (c.sx * c.sz > 0) {
    // The mapping mirrors the solid, so turn its faces back outwards.
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 3) {
      const x = pos.getX(i + 1), y = pos.getY(i + 1), z = pos.getZ(i + 1);
      pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
      pos.setXYZ(i + 2, x, y, z);
    }
    geo.deleteAttribute('normal');
  }
  return geo;
}


const PLATE: Record<string, string> = {
  'old-bazaar': '#d2c4a4', residential: '#d8c29c', tech: '#cfd3d4', industrial: '#bcb8ae', campus: '#b3d98c', lakeside: '#bcd88c',
};
/** A flat district ground behind every footpath, so blocks sit on paving, earth or lawn and not bare grass. */
function groundPlates(kitFor: (x: number, z: number) => Kit): void {
  const keep: Rect[] = [
    ...ROADS, CANAL_ZONE, { x: CANAL.x, z: CANAL.z, w: CANAL.w + 16, d: CANAL.d + 20 },
    ...PLACES.map((p) => ({ x: p.x, z: p.z, w: p.w + 3, d: p.d + 3 })),
    ...LANDMARKS.map((l) => ({ x: l.x, z: l.z, w: l.w + 1, d: l.d + 1 })),
    { x: -5, z: 0, w: 46, d: 28 },
    { x: -6, z: -68, w: 40, d: 31 },
  ];
  const claimed: Rect[] = [];
  const REACH = 25;
  for (const road of ROADS) {
    const alongX = road.w > road.d;
    const length = alongX ? road.w : road.d;
    const half = (alongX ? road.d : road.w) / 2 + WALK;
    for (const side of [-1, 1]) {
      for (let t = -length / 2; t < length / 2; t += 20) {
        const piece = Math.min(20, length / 2 - t);
        const mid = t + piece / 2;
        const off = half + REACH / 2;
        const src: Rect = alongX
          ? { x: road.x + mid, z: road.z + side * off, w: piece, d: REACH }
          : { x: road.x + side * off, z: road.z + mid, w: REACH, d: piece };
        let pending = [src];
        for (const other of [...keep, ...claimed]) pending = pending.flatMap((r) => subtract(r, other));
        for (const r of pending) {
          if (r.w < 1.5 || r.d < 1.5) continue;
          if (Math.abs(r.x) + r.w / 2 > 150 || Math.abs(r.z) + r.d / 2 > 108) continue;
          const yard = kitFor(r.x, r.z);
          yard.box(r.w, 0.05, r.d, PLATE[districtAt(r.x, r.z)]!, r.x, -0.005, r.z, false);
          if (r.w > 5 && r.d > 5) {
            const seed = Math.abs(Math.floor(r.x * 7 + r.z * 11));
            const alongX = r.w > r.d;
            const edge = alongX ? r.d / 2 - 1.1 : r.w / 2 - 1.1;
            for (let n = 0; n < 2; n++) {
              const u = (n ? 1 : -1) * (alongX ? r.w : r.d) * 0.28;
              const px = alongX ? r.x + u : r.x + (n ? 1 : -1) * edge;
              const pz = alongX ? r.z + (n ? 1 : -1) * edge : r.z + u;
              yard.add(new THREE.IcosahedronGeometry(0.48 + ((seed + n) % 3) * 0.12, 0).scale(1.1, 0.78, 1).translate(px, 0.42, pz), n ? '#609451' : '#4c8554', false);
              for (let blade = 0; blade < 3; blade++) {
                const bx = px + (blade - 1) * 0.16;
                yard.add(new THREE.ConeGeometry(0.1, 0.42, 4).translate(bx, 0.21, pz + ((blade % 2) ? 0.1 : -0.1)), '#83a94f', false);
              }
            }
            if (seed % 4 === 0) {
              const px = r.x + (alongX ? 0 : edge * 0.65);
              const pz = r.z + (alongX ? edge * 0.65 : 0);
              yard.box(0.72, 0.48, 0.48, '#54715c', px, 0.24, pz, false);
              yard.box(0.76, 0.08, 0.52, '#d5c7a4', px, 0.52, pz, false);
            }
            if (seed % 5 === 1) {
              const bx = r.x + (alongX ? 0 : edge * 0.68);
              const bz = r.z + (alongX ? edge * 0.68 : 0);
              yard.box(0.42, 0.72, 0.42, '#2f7780', bx, 0.36, bz, false);
              yard.box(0.46, 0.1, 0.46, '#d3d5cb', bx, 0.76, bz, false);
            }
            if (seed % 9 === 0) {
              const bx = r.x + (alongX ? 0 : -edge * 0.55);
              const bz = r.z + (alongX ? -edge * 0.55 : 0);
              for (const wx of [-0.62, 0.62]) yard.add(new THREE.TorusGeometry(0.28, 0.035, 5, 10).rotateY(Math.PI / 2).translate(bx + wx, 0.3, bz), '#30373a', false);
              yard.box(1.0, 0.06, 0.06, '#3f5961', bx, 0.56, bz, false);
              yard.box(0.06, 0.58, 0.06, '#3f5961', bx + 0.48, 0.55, bz, false);
              yard.box(0.06, 0.48, 0.06, '#3f5961', bx - 0.2, 0.5, bz, false);
              yard.box(0.25, 0.06, 0.1, '#6b4a36', bx - 0.25, 0.76, bz, false);
            }
          }
        }
        claimed.push(src);
      }
    }
  }
}

/**
 * Footpaths beside every road outside the bazaar, cut at every junction and
 * at the canal, with rounded kerbs at the junction corners; plus the lane
 * lines, which stop short of every crossing.
 */
function footpaths(kitFor: (x: number, z: number) => Kit): void {
  const corners = junctionCorners();
  const cuts: Rect[] = corners.map((c) => ({ x: c.px + (c.sx * WALK) / 2, z: c.pz + (c.sz * WALK) / 2, w: WALK, d: WALK }));
  const claimed: Rect[] = [];
  for (const road of ROADS) {
    const alongX = road.w > road.d;
    const length = alongX ? road.w : road.d;
    for (const side of [-1, 1]) {
      // Laid in short pieces so each lands in its own chunk.
      for (let t = -length / 2; t < length / 2; t += 10) {
        const piece = Math.min(10, length / 2 - t);
        const mid = t + piece / 2;
        const cx = alongX ? road.x + mid : road.x + side * (road.w / 2 + WALK / 2);
        const cz = alongX ? road.z + side * (road.d / 2 + WALK / 2) : road.z + mid;
        if (inBazaarZone(cx, cz)) continue;
        const source = alongX ? { x: cx, z: cz, w: piece, d: WALK } : { x: cx, z: cz, w: WALK, d: piece };
        let pending = [source];
        for (const other of [...ROADS, CANAL_ZONE, ...cuts, ...claimed]) pending = pending.flatMap((rect) => subtract(rect, other));
        // The strip along the road edge is a raised kerb stone; the rest is paving.
        const edge = alongX ? road.z + side * (road.d / 2 + KERB_W / 2) : road.x + side * (road.w / 2 + KERB_W / 2);
        for (const rect of pending) {
          const kit = kitFor(rect.x, rect.z);
          const lo = alongX ? rect.z - rect.d / 2 : rect.x - rect.w / 2;
          const hi = alongX ? rect.z + rect.d / 2 : rect.x + rect.w / 2;
          const touches = edge - KERB_W / 2 >= lo - 1e-4 && edge + KERB_W / 2 <= hi + 1e-4;
          let rest = [rect];
          if (touches) {
            const stone: Rect = alongX ? { x: rect.x, z: edge, w: rect.w, d: KERB_W } : { x: edge, z: rect.z, w: KERB_W, d: rect.d };
            kit.box(stone.w, 0.29, stone.d, KERB_STONE, stone.x, GROUND_LAYERS.kerbStone - 0.145, stone.z, false);
            rest = subtract(rect, stone);
          }
          for (const r of rest) kit.box(r.w, 0.27, r.d, WALK_COLOR, r.x, 0.055, r.z, false);
          // A drain cover every so often, on the paving beside the kerb.
          const span = alongX ? rect.w : rect.d;
          if (touches && span > 4 && Math.round(Math.abs(rect.x * 3 + rect.z * 7)) % 3 === 0) {
            const at = edge + side * (KERB_W / 2 + 0.45);
            for (let i = 0; i < 5; i++) {
              const o = -0.4 + i * 0.2;
              const color = i % 2 ? '#3f4448' : '#7d8286';
              if (alongX) kit.box(0.2, 0.04, 0.6, color, rect.x + o, GROUND_LAYERS.drainCover - 0.02, at, false);
              else kit.box(0.6, 0.04, 0.2, color, at, GROUND_LAYERS.drainCover - 0.02, rect.z + o, false);
            }
          }
        }
        claimed.push(source);
      }
    }
  }

  groundPlates(kitFor);

  // Rounded kerbs: a quarter-disc of footpath, and asphalt in the rest of the corner.
  for (const c of corners) {
    const kit = kitFor(c.px, c.pz);
    const r = WALK;
    const disc = new THREE.Shape().moveTo(r, r).lineTo(r, 0).absarc(r, r, r, -Math.PI / 2, -Math.PI, true).lineTo(r, r);
    const fillet = new THREE.Shape().moveTo(0, 0).lineTo(r, 0).absarc(r, r, r, -Math.PI / 2, -Math.PI, true).lineTo(0, 0);
    kit.add(cornerSolid(disc, c, -0.08, 0.19), WALK_COLOR, false);
    kit.add(cornerSolid(fillet, c, -0.08, ROAD_TOP), ROAD_COLOR, false);
  }

  // Lane lines. Each road's lines stop before every road that crosses it.
  for (const road of ROADS) {
    const alongX = road.w > road.d;
    const length = alongX ? road.w : road.d;
    const centre = alongX ? road.x : road.z;
    const half = (alongX ? road.d : road.w) / 2;
    const stops: [number, number][] = [];
    for (const o of ROADS) {
      if (o === road || o.w > o.d === alongX) continue;
      const meets = alongX
        ? Math.abs(o.x - road.x) <= road.w / 2 && Math.abs(road.z - o.z) <= o.d / 2 + half
        : Math.abs(o.z - road.z) <= road.d / 2 && Math.abs(road.x - o.x) <= o.w / 2 + half;
      if (!meets) continue;
      const at = alongX ? o.x : o.z;
      const reach = (alongX ? o.w : o.d) / 2 + 3.7;
      stops.push([at - reach, at + reach]);
    }
    const clear = (a: number, b: number) => !stops.some(([s, e]) => b > s && a < e);
    const place = (a: number, b: number, off: number, wide: number, color: string) => {
      const m = (a + b) / 2;
      const cx = alongX ? centre + m : road.x + off;
      const cz = alongX ? road.z + off : centre + m;
      if (inBazaarZone(cx, cz) || inside(CANAL_ZONE, cx, cz)) return;
      const kit = kitFor(cx, cz);
      if (alongX) kit.box(b - a, 0.03, wide, color, cx, ROAD_TOP + 0.01, cz, false);
      else kit.box(wide, 0.03, b - a, color, cx, ROAD_TOP + 0.01, cz, false);
    };
    const LINE = '#f2e6c4';
    // Round manhole covers between the lane lines, clear of every junction.
    for (let t = -length / 2 + 9; t < length / 2 - 9; t += 27) {
      if (!clear(centre + t - 1, centre + t + 1)) continue;
      const off = half * 0.5 * (Math.round(t / 27) % 2 ? 1 : -1);
      const cx = alongX ? centre + t : road.x + off;
      const cz = alongX ? road.z + off : centre + t;
      if (inBazaarZone(cx, cz) || inside(CANAL_ZONE, cx, cz)) continue;
      const kit = kitFor(cx, cz);
      kit.cyl(0.36, 0.38, 0.04, '#55524c', cx, GROUND_LAYERS.manhole - 0.02, cz, 10, false);
    }
    if (isMajor(road)) {
      // A double centre line and an edge line down each side, in pieces.
      for (let t = -length / 2 + 0.5; t < length / 2 - 0.5; t += 6) {
        const a = t;
        const b = Math.min(t + 6, length / 2 - 0.5);
        if (!clear(centre + a, centre + b)) continue;
        for (const off of [-0.16, 0.16]) place(a, b, off, 0.1, '#e8c75a');
        for (const side of [-1, 1]) place(a, b, side * (half - 0.35), 0.1, LINE);
      }
    } else {
      for (let t = -length / 2 + 2; t < length / 2 - 2; t += 3.2) {
        if (clear(centre + t - 0.65, centre + t + 0.65)) place(t - 0.65, t + 0.65, 0, 0.14, LINE);
      }
    }
  }
}

/**
 * Zebra crossings on every arm of every junction outside the bazaar, set back
 * from the crossing road, with a stop line behind each in the approaching lane.
 */
function crossings(kitFor: (x: number, z: number) => Kit): void {
  const across = ROADS.filter((r) => r.w > r.d);
  const down = ROADS.filter((r) => r.d >= r.w);
  const Y = ROAD_TOP + 0.01;
  for (const h of across) {
    for (const v of down) {
      const x = v.x;
      const z = h.z;
      const crossing = inside(h, x, z) && inside(v, x, z);
      if (!crossing || (Math.abs(x + 5) < 24 && Math.abs(z) < 14)) continue;
      // Arms along the horizontal road (east and west of the crossing).
      for (const side of [-1, 1]) {
        const at = x + side * (v.w / 2 + 1.6);
        if (Math.abs(at - h.x) > h.w / 2 - 1 || inside(CANAL_ZONE, at, z)) continue;
        const kit = kitFor(at, z);
        const n = Math.max(4, Math.round(h.d / 0.95));
        for (let i = 0; i < n; i++) kit.box(1.8, 0.03, 0.42, '#f7f1e1', at, Y, z - h.d / 2 + 0.45 + i * ((h.d - 0.9) / (n - 1)), false);
        kit.box(0.18, 0.03, h.d / 2 - 0.3, '#f7f1e1', at + side * 1.5, Y, z + side * (h.d / 4), false);
      }
      // Arms along the vertical road (north and south of the crossing).
      for (const side of [-1, 1]) {
        const at = z + side * (h.d / 2 + 1.6);
        if (Math.abs(at - v.z) > v.d / 2 - 1 || inside(CANAL_ZONE, x, at)) continue;
        const kit = kitFor(x, at);
        const n = Math.max(4, Math.round(v.w / 0.95));
        for (let i = 0; i < n; i++) kit.box(0.42, 0.03, 1.8, '#f7f1e1', x - v.w / 2 + 0.45 + i * ((v.w - 0.9) / (n - 1)), Y, at, false);
        kit.box(v.w / 2 - 0.3, 0.03, 0.18, '#f7f1e1', x - side * (v.w / 4), Y, at + side * 1.5, false);
      }
    }
  }
}

const STONE = '#cdbf9f';
const COPING = '#e5d9bd';

/** The canal: stone banks and railings, a weir and pool at one end, a culvert at the other, and two bridges. */
function canal(kitFor: (x: number, z: number) => Kit): void {
  const cx = CANAL.x;
  const end = CANAL.d / 2;
  const bank = CANAL.w / 2 + 0.25;
  // The channel bed.
  kitFor(cx, 0).box(CANAL.w, 0.08, CANAL.d, '#5795a4', cx, -0.01, 0, false);
  // Banks run between the bridges and the ends, in chunk-sized pieces.
  const spans: [number, number][] = [[-end, CANAL_BRIDGES[0] - BRIDGE_HALF], [CANAL_BRIDGES[0] + BRIDGE_HALF, CANAL_BRIDGES[1] - BRIDGE_HALF], [CANAL_BRIDGES[1] + BRIDGE_HALF, end]];
  for (const [from, to] of spans) {
    for (let z0 = from; z0 < to - 1e-3; z0 += 12) {
      const z1 = Math.min(z0 + 12, to);
      const mid = (z0 + z1) / 2;
      const len = z1 - z0;
      for (const side of [-1, 1]) {
        const x = cx + side * bank;
        const kit = kitFor(x, mid);
        kit.box(0.5, 0.75, len, STONE, x, 0.27, mid, false);
        kit.box(0.8, 0.1, len, COPING, x, 0.69, mid, false);
        // Railing: a rail along the top and a post every two metres.
        kit.box(0.06, 0.06, len, '#3d4a5c', x, 1.38, mid, false);
        for (let z = z0 + 0.3; z < z1; z += 2) kit.box(0.08, 0.7, 0.08, '#3d4a5c', x, 1.04, z, false);
        // A low stone course near the waterline.
        kit.box(0.6, 0.12, len, '#b4a684', x - side * 0.05, 0.05, mid, false);
      }
    }
  }
  // North end: a weir wall with a spillway, a falling sheet of water and a pool below.
  const weir = kitFor(cx, -end);
  weir.box(CANAL.w + 3, 1.0, 1.0, STONE, cx, 0.4, -end - 0.5, false);
  weir.box(CANAL.w + 3.4, 0.12, 1.3, COPING, cx, 0.95, -end - 0.5, false);
  weir.box(4, 0.7, 1.05, '#4d8794', cx, 0.05, -end - 0.5, false);
  weir.box(3.4, 0.05, 1.7, '#9ccbd6', cx, 0.3, -end - 1.2, false);
  weir.box(10, 0.05, 4.4, '#5795a4', cx, 0.02, -end - 3.2, false);
  for (const side of [-1, 1]) weir.box(0.7, 0.9, 5.4, STONE, cx + side * 5.4, 0.35, -end - 2.7, false);
  weir.box(10.8, 0.9, 0.7, STONE, cx, 0.35, -end - 5.6, false);
  // Ghat steps down to the water beside the weir.
  for (let i = 0; i < 4; i++) weir.box(2.6, 0.22, 0.6, i % 2 ? '#d9cfb6' : '#cdbf9f', cx + 9.3, 0.1 + i * 0.0, -end + 4 - i * 0.6, false);
  // South end: a stone headwall with the channel running into a dark culvert mouth.
  const culvert = kitFor(cx, end);
  culvert.box(CANAL.w + 3, 2.2, 1.0, STONE, cx, 1.0, end + 0.5, false);
  culvert.box(CANAL.w + 3.4, 0.14, 1.3, COPING, cx, 2.15, end + 0.5, false);
  culvert.box(5, 1.7, 0.1, '#1d2a33', cx, 0.8, end - 0.02, false);
  culvert.box(5.6, 0.18, 0.2, COPING, cx, 1.7, end - 0.05, false);
  for (const side of [-1, 1]) culvert.box(0.7, 1.4, 3, STONE, cx + side * 6.9, 0.6, end - 1.3, false);

  // The clock tower that closes the view down the main street.
  const ct = kitFor(CLOCK_TOWER.x, CLOCK_TOWER.z);
  ct.box(CLOCK_TOWER.w + 0.6, 0.8, CLOCK_TOWER.d + 0.6, COPING, CLOCK_TOWER.x, 0.4, CLOCK_TOWER.z, false);
  ct.box(CLOCK_TOWER.w, 12, CLOCK_TOWER.d, '#e3c9a0', CLOCK_TOWER.x, 6.8, CLOCK_TOWER.z, false);
  ct.box(CLOCK_TOWER.w + 0.6, 0.5, CLOCK_TOWER.d + 0.6, '#b5623c', CLOCK_TOWER.x, 12.9, CLOCK_TOWER.z, false);
  ct.box(CLOCK_TOWER.w + 0.3, 2.6, CLOCK_TOWER.d + 0.3, '#f3ead3', CLOCK_TOWER.x, 14.4, CLOCK_TOWER.z, false);
  ct.add(new THREE.ConeGeometry(2.1, 2.4, 4).rotateY(Math.PI / 4).translate(CLOCK_TOWER.x, 16.9, CLOCK_TOWER.z), '#44627d', false);
  for (const [dx, dz, ry] of [[-1, 0, -Math.PI / 2], [1, 0, Math.PI / 2], [0, -1, Math.PI], [0, 1, 0]] as const) {
    const fx = CLOCK_TOWER.x + (dx * (CLOCK_TOWER.w + 0.3)) / 2;
    const fz = CLOCK_TOWER.z + (dz * (CLOCK_TOWER.d + 0.3)) / 2;
    ct.add(new THREE.CylinderGeometry(0.95, 0.95, 0.1, 14).rotateX(Math.PI / 2).rotateY(ry).translate(fx + dx * 0.05, 14.4, fz + dz * 0.05), '#fbf6ea', false);
    ct.add(new THREE.BoxGeometry(0.1, 0.7, 0.04).rotateY(ry).translate(fx + dx * 0.11, 14.6, fz + dz * 0.11), '#27304a', false);
  }
  ct.box(1.8, 2.2, 0.1, '#5a3d2b', CLOCK_TOWER.x - CLOCK_TOWER.w / 2 - 0.02, 1.1, CLOCK_TOWER.z, false);

  // Bridges: stone parapets with arch cut-outs, corner piers, stone kerbs and lamps.
  for (const z of CANAL_BRIDGES) {
    const kit = kitFor(cx, z);
    const len = CANAL.w + 3.4;
    for (const side of [-1, 1]) {
      const pz = z + side * (BRIDGE_HALF - 0.2);
      kit.box(len, 0.95, 0.4, STONE, cx, 0.4, pz, false);
      kit.box(len + 0.2, 0.12, 0.62, COPING, cx, 0.96, pz, false);
      for (const ax of [-3.4, 0, 3.4]) kit.box(2.2, 0.55, 0.06, '#7c8a8f', cx + ax, 0.4, pz + side * 0.21, false);
      for (const end of [-1, 1]) {
        kit.box(0.7, 1.45, 0.7, STONE, cx + (end * len) / 2, 0.65, pz, false);
        kit.box(0.82, 0.14, 0.82, COPING, cx + (end * len) / 2, 1.44, pz, false);
      }
      // The stone footway between the parapet and the asphalt.
      kit.box(len, 0.27, 0.5, WALK_COLOR, cx, 0.055, z + side * (BRIDGE_HALF - 0.6), false);
    }
    // Lamps on the two outer corner piers.
    for (const end of [-1, 1]) {
      const lx = cx + (end * len) / 2;
      kit.box(0.08, 2.6, 0.08, '#3d4a5c', lx, 2.7, z - BRIDGE_HALF + 0.2, false);
      kit.box(0.3, 0.3, 0.3, '#fbe8a6', lx, 4.1, z - BRIDGE_HALF + 0.2, false);
    }
  }
}

export interface TownBlocks {
  objects: THREE.Object3D[];
  dispose(): void;
}

export function createBlocks(ramp: THREE.Texture): TownBlocks {
  const kits = new Map<string, Kit>();
  const outlines = new Map<string, THREE.BufferGeometry[]>();
  const keyOf = (x: number, z: number) => `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
  const kitFor = (x: number, z: number): Kit => {
    const key = keyOf(x, z);
    let kit = kits.get(key);
    if (!kit) {
      kit = createKit();
      kits.set(key, kit);
      outlines.set(key, []);
    }
    return kit;
  };

  const signParts = new Map<string, THREE.BufferGeometry[]>();
  canal(kitFor);

  // College lawns, a simple campus gate and the sandy path across the grounds.
  const campus = kitFor(-6, -68);
  campus.box(38, 0.035, 29, '#9fc776', -6, -0.005, -68, false);
  campus.box(7.2, 0.16, 0.35, '#bb8651', -6, 0.08, -54.5);
  for (const x of [-9.4, -7.8, -4.2, -2.6]) campus.box(0.3, 2.4, 0.3, '#e5d4b1', x, 1.2, -54.5);
  campus.box(7.2, 0.32, 0.26, '#e5d4b1', -6, 2.4, -54.5);
  campus.box(2.4, 0.035, 24, '#d9c99f', -6, 0.025, -70, false);

  // Narrow cultivated plots make the transition beyond the ring feel lived in.
  for (const side of [-1, 1]) {
    for (const z of [-78, -56, -34, -12, 12, 34, 56, 78]) {
      const x = side * 141;
      const field = kitFor(x, z);
      field.box(8, 0.025, 18, (z / 22) % 2 ? '#b2d17c' : '#c2d889', x, -0.01, z, false);
      for (let row = -2; row <= 2; row++) field.box(7.4, 0.025, 0.12, '#93b968', x, 0.01, z + row * 3.1, false);
    }
  }
  for (const z of [-99, 99]) {
    for (let x = -126; x <= 126; x += 24) {
      const field = kitFor(x, z);
      field.box(20, 0.025, 7, (x / 24) % 2 ? '#b2d17c' : '#c2d889', x, -0.01, z, false);
    }
  }
  BLOCKS.forEach((b, i) => {
    const kit = kitFor(b.x, b.z);
    const key = keyOf(b.x, b.z);
    if (!signParts.has(key)) signParts.set(key, []);
    building(kit, b, outlines.get(key)!, i, signParts.get(key)!);
  });
  // Small courtyard planters repeat as one instanced mesh along every block.
  const planterKit = createKit();
  planterKit.box(0.62, 0.38, 0.62, '#a86a47', 0, 0.22, 0, false);
  planterKit.cyl(0.22, 0.27, 0.52, '#3f8a52', 0, 0.67, 0, 7, false);
  planterKit.add(new THREE.IcosahedronGeometry(0.46, 0).scale(1.1, 0.9, 1.1).translate(0, 1.12, 0), '#57984f', false);
  const planterGeometry = planterKit.merge().geometry;
  const planterMaterial = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  const planters = new THREE.InstancedMesh(planterGeometry, planterMaterial, BLOCKS.length * 2);
  const planterMatrix = new THREE.Matrix4();
  const planterPosition = new THREE.Vector3();
  const planterScale = new THREE.Vector3(0.8, 0.8, 0.8);
  const planterColor = new THREE.Color();
  for (let i = 0; i < BLOCKS.length; i++) {
    const b = BLOCKS[i]!;
    const alongX = b.faceZ !== 0;
    for (let side = 0; side < 2; side++) {
      const offset = side === 0 ? -0.3 : 0.3;
      planterPosition.set(
        b.x + (alongX ? offset * b.w : b.faceX * (b.w / 2 + 1.0)),
        0,
        b.z + (alongX ? b.faceZ * (b.d / 2 + 1.0) : offset * b.d),
      );
      planterMatrix.compose(planterPosition, new THREE.Quaternion(), planterScale);
      const at = i * 2 + side;
      planters.setMatrixAt(at, planterMatrix);
      planterColor.setHSL(0.28 + ((i + side * 3) % 5) * 0.025, 0.42, 0.88);
      planters.setColorAt(at, planterColor);
    }
  }
  planters.instanceMatrix.needsUpdate = true;
  planters.castShadow = false;
  PATCHES.forEach((p, i) => patchOf(kitFor(p.x, p.z), p, i));
  PARKED.forEach((v, i) => parkedOf(kitFor(v.x, v.z), v, i));
  footpaths(kitFor);
  crossings(kitFor);

  const material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  addGroundWear(material, 'chunk');
  const ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  const geometries: THREE.BufferGeometry[] = [];
  const objects: THREE.Object3D[] = [];
  objects.push(planters);
  geometries.push(planterGeometry);
  for (const [key, kit] of kits) {
    const geometry = kit.merge().geometry;
    geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    objects.push(mesh);
    const parts = outlines.get(key) ?? [];
    if (parts.length) {
      const rim = mergeClean(parts);
      geometries.push(rim);
      objects.push(new THREE.Mesh(rim, ink));
    }
  }

  // Every filler building casts a soft ground shadow through one invisible proxy.
  const proxyMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const proxyGeometry = mergeClean(BLOCKS.map((full) => {
    const b = buildingOf(full);
    return new THREE.BoxGeometry(b.w - 0.1, b.h - 0.05, b.d - 0.1).translate(b.x, b.h / 2, b.z);
  }));
  geometries.push(proxyGeometry);
  const proxy = new THREE.Mesh(proxyGeometry, proxyMaterial);
  proxy.castShadow = true;
  proxy.renderOrder = -2;
  objects.push(proxy);

  // Shop signs: one textured mesh per chunk that has shops.
  const atlas = signAtlas();
  const signMaterial = new THREE.MeshBasicMaterial({ map: atlas });
  for (const parts of signParts.values()) {
    if (!parts.length || !atlas) {
      for (const p of parts) p.dispose();
      continue;
    }
    const merged = mergeGeometries(parts) ?? new THREE.BufferGeometry();
    for (const p of parts) p.dispose();
    geometries.push(merged);
    objects.push(new THREE.Mesh(merged, signMaterial));
  }

  // The skyline is one mesh, never shadowed, softened by the fog.
  const far = createKit();
  farLand(far);
  const farGeometry = far.merge().geometry;
  geometries.push(farGeometry);
  const farMaterial = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  objects.push(new THREE.Mesh(farGeometry, farMaterial));

  return {
    objects,
    dispose(): void {
      for (const g of geometries) g.dispose();
      material.dispose();
      ink.dispose();
      farMaterial.dispose();
      signMaterial.dispose();
      planterMaterial.dispose();
      proxyMaterial.dispose();
      atlas?.dispose();
    },
  };
}
