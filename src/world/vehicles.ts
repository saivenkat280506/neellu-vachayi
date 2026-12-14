/**
 * Town vehicles, built from code: a side profile with real wheel arches and
 * bevelled edges, dark inset glass, then trim. Every vehicle is one merged
 * body; all wheels share one instanced geometry.
 *
 * Vehicles face +z and stand on y = 0. The driver sits on the right (-x) and
 * the kerb is on the left (+x). PAINT is tinted per vehicle, so nothing else
 * may be pure white.
 */
import * as THREE from 'three';
import { createKit } from './kit';
import { VEHICLE_WHEEL_RADIUS, type VehicleKind } from './anim/traffic';

export interface WheelSpec {
  x: number;
  z: number;
  r: number;
  w: number;
}

export interface VehicleModel {
  body: THREE.BufferGeometry;
  wheels: WheelSpec[];
}

/** Body colour marker: the traffic material multiplies it by the vehicle's own paint. */
export const PAINT = '#ffffff';
const TRIM = '#2b2d33';
const UNDER = '#1f2126';
const GLASS = '#7897a1';
const GLASS_HIGHLIGHT = '#b4cbd0';
const CHROME = '#b4bac0';
const LAMP = '#fff0bf';
const TAIL = '#c8332e';
const AMBER = '#e8902c';
const PLATE = '#f6f1e2';
const YELLOW_PLATE = '#cfb260';
/** Dusty yellow of the auto's canopy and the lorry's visor and bumper. */
const CANOPY = '#c6ac62';
const CANOPY_BACK = '#b59c58';
const CREAM = '#efe6d0';
const SKIN = '#b98058';

type ZY = [z: number, y: number];
type XYZ = [x: number, y: number, z: number];

/** Wheel arch along the underside, walked from back to front. */
function arch(z: number, axle: number, radius: number, floor: number, steps = 6): ZY[] {
  const a0 = Math.asin(THREE.MathUtils.clamp((floor - axle) / radius, -1, 1));
  return Array.from({ length: steps + 1 }, (_, i): ZY => {
    const a = Math.PI - a0 + ((2 * a0 - Math.PI) * i) / steps;
    return [z + Math.cos(a) * radius, axle + Math.sin(a) * radius];
  });
}

/** A dark flare round a wheel arch; one solid shows on both sides of the vehicle. */
function flare(z: number, axle: number, r: number, floor: number): ZY[] {
  // Inner arc first, then back over the outer one, so the faces point outwards.
  return [...arch(z, axle, r + 0.06, floor, 4), ...arch(z, axle, r + 0.18, floor, 4).reverse()];
}

/**
 * A solid from a side outline (underside back to front, then over the top),
 * with bevelled long edges. `half` gives half the width at each height.
 */
export function profileSolid(outline: ZY[], half: number | ((y: number) => number), bevel = 0.04): THREE.BufferGeometry {
  const n = outline.length;
  const width = typeof half === 'number' ? () => half : half;
  const inset = outline.map(([z, y], i): ZY => {
    const [az, ay] = outline[(i + n - 1) % n]!;
    const [bz, by] = outline[(i + 1) % n]!;
    const l1 = Math.hypot(z - az, y - ay) || 1;
    const l2 = Math.hypot(bz - z, by - y) || 1;
    const nz = -(y - ay) / l1 - (by - y) / l2;
    const ny = (z - az) / l1 + (bz - z) / l2;
    const l = Math.hypot(nz, ny) || 1;
    return [z + (nz / l) * bevel, y + (ny / l) * bevel];
  });
  const ring = (list: ZY[], side: number, shrink: number): XYZ[] => list.map(([z, y]) => [side * (width(y) - shrink), y, z]);
  const rings = [ring(inset, -1, 0), ring(outline, -1, bevel), ring(outline, 1, bevel), ring(inset, 1, 0)];
  const out: number[] = [];
  const tri = (a: XYZ, b: XYZ, c: XYZ) => out.push(...a, ...b, ...c);
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [a, b, c, d] = [rings[r]![i]!, rings[r]![j]!, rings[r + 1]![j]!, rings[r + 1]![i]!];
      tri(a, c, b);
      tri(a, d, c);
    }
  }
  const faces = THREE.ShapeUtils.triangulateShape(inset.map(([z, y]) => new THREE.Vector2(z, y)), []);
  const wind = THREE.ShapeUtils.isClockWise(inset.map(([z, y]) => new THREE.Vector2(z, y))) ? -1 : 1;
  for (const [a, b, c] of faces as [number, number, number][]) {
    const [p, q] = wind > 0 ? [b, c] : [c, b];
    tri(rings[0]![a]!, rings[0]![p]!, rings[0]![q]!);
    tri(rings[3]![a]!, rings[3]![q]!, rings[3]![p]!);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return geometry;
}

const UP = new THREE.Vector3(0, 1, 0);

/** A drawing set for vehicles: everything flat shaded. */
function bench() {
  const kit = createKit();
  const wheels: WheelSpec[] = [];
  const add = (geometry: THREE.BufferGeometry, color: string) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    flat.deleteAttribute('normal');
    kit.add(flat, color, false);
  };
  const box = (w: number, h: number, d: number, color: string, x: number, y: number, z: number) =>
    add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
  /** A square bar between two points. */
  const beam = (a: XYZ, b: XYZ, t: number, color: string) => {
    const from = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(from);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.divideScalar(len));
    add(new THREE.BoxGeometry(t, len, t).translate(0, len / 2, 0).applyQuaternion(q).translate(...a), color);
  };
  /** The same bar on both sides of the vehicle. */
  const pair = (a: XYZ, b: XYZ, t: number, color: string) => {
    for (const s of [-1, 1]) beam([s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]], t, color);
  };
  /** A round lamp or button facing along z. */
  const disc = (r: number, depth: number, color: string, x: number, y: number, z: number, sides = 8) =>
    add(new THREE.CylinderGeometry(r, r, depth, sides).rotateX(Math.PI / 2).translate(x, y, z), color);
  const solid = (outline: ZY[], half: number | ((y: number) => number), color: string, bevel = 0.04) =>
    add(profileSolid(outline, half, bevel), color);
  const ball = (r: number, color: string, x: number, y: number, z: number, sy = 1) =>
    add(new THREE.IcosahedronGeometry(r, 1).scale(1, sy, 1).translate(x, y, z), color);
  const wheel = (kind: VehicleKind, x: number, z: number, w: number) => wheels.push({ x, z, r: VEHICLE_WHEEL_RADIUS[kind], w });
  /** Lamps, plate and indicators across one end; `dir` is +1 at the front. */
  const lights = (dir: 1 | -1, z: number, y: number, spread: number, w: number, h: number) => {
    for (const s of [-1, 1]) {
      box(w + 0.11, h + 0.11, 0.04, TRIM, s * spread, y, z);
      if (dir > 0) box(w + 0.04, h + 0.04, 0.04, CHROME, s * spread, y, z + 0.012);
      box(w, h, 0.04, dir > 0 ? LAMP : TAIL, s * spread, y, z + dir * 0.025);
      box(0.07, h, 0.05, AMBER, s * (spread + w / 2 + 0.03), y, z + dir * 0.01);
    }
  };
  const plate = (dir: 1 | -1, z: number, y: number, color: string) => {
    box(0.46, 0.14, 0.02, color, 0, y, z);
    box(0.34, 0.05, 0.02, TRIM, 0, y, z + dir * 0.008);
  };
  const mirrors = (x: number, y: number, z: number, reach: number) => {
    for (const s of [-1, 1]) {
      beam([s * x, y - 0.06, z], [s * (x + reach * 0.6), y, z + 0.06], 0.03, TRIM);
      box(0.05, 0.15, 0.1, TRIM, s * (x + reach), y, z + 0.06);
    }
  };
  /** A seated person: hips at `y`, `z`, hands reaching to `grip`. */
  const person = (x: number, y: number, z: number, shirt: string, trousers: string, grip: [spread: number, y: number, z: number] | null, knee: number, helmet = false) => {
    add(new THREE.CylinderGeometry(0.19, 0.15, 0.5, 7).scale(1, 1, 0.72).translate(x, y + 0.28, z), shirt);
    box(0.09, 0.1, 0.09, SKIN, x, y + 0.56, z);
    ball(0.15, SKIN, x, y + 0.7, z + 0.01, 1.12);
    if (helmet) {
      ball(0.19, '#2e3440', x, y + 0.75, z - 0.02);
      box(0.24, 0.1, 0.06, '#7f98a6', x, y + 0.72, z + 0.16);
    } else {
      add(new THREE.CylinderGeometry(0.1, 0.165, 0.14, 7).translate(x, y + 0.8, z - 0.02), '#25211f');
    }
    for (const s of [-1, 1]) {
      beam([x + s * 0.1, y + 0.03, z], [x + s * 0.13, y + 0.02, z + knee], 0.14, trousers);
      beam([x + s * 0.13, y + 0.05, z + knee], [x + s * 0.13, y - 0.32, z + knee + 0.06], 0.11, trousers);
      if (grip) beam([x + s * 0.2, y + 0.46, z], [x + s * grip[0], grip[1], grip[2]], 0.08, shirt);
    }
  };
  const finish = (): VehicleModel => ({ body: kit.merge().geometry, wheels });
  return { add, box, beam, pair, disc, solid, ball, wheel, lights, plate, mirrors, person, finish };
}

function auto(): VehicleModel {
  const b = bench();
  const r = VEHICLE_WHEEL_RADIUS.auto;
  // Tub: pointed nose, low open doorway, raised rear engine box.
  b.solid(
    [[-1.22, 0.36], ...arch(-0.8, r, r + 0.06, 0.24), [0.55, 0.24], [0.9, 0.52], [1.2, 0.56], [1.2, 0.68], [0.98, 1.06], [0.72, 1.1], [0.64, 0.46], [-0.2, 0.44], [-0.34, 0.8], [-1.02, 0.94], [-1.22, 0.82]],
    (y) => 0.63 - Math.max(0, y - 0.5) * 0.1, PAINT, 0.05,
  );
  b.box(1.0, 0.1, 1.3, UNDER, 0, 0.3, 0);
  // Chunky dark trim: rear arch flares, side skirts and both bumpers.
  b.solid(flare(-0.8, r, r, 0.3), 0.655, TRIM, 0.015);
  for (const s of [-1, 1]) b.box(0.07, 0.13, 0.86, TRIM, s * 0.625, 0.3, 0.1);
  b.box(1.34, 0.17, 0.12, TRIM, 0, 0.42, -1.22);
  b.box(0.9, 0.13, 0.12, TRIM, 0, 0.54, 1.2);
  b.box(1.28, 0.05, 1.5, YELLOW_PLATE, 0, 0.5, -0.3);
  // Front fork guard over the single wheel.
  b.solid([[0.66, 0.5], [1.26, 0.5], [1.2, 0.66], [0.96, 0.72], [0.72, 0.66]], 0.17, TRIM, 0.03);
  b.beam([-0.14, 0.27, 0.96], [-0.14, 0.62, 0.9], 0.05, CHROME);
  b.beam([0.14, 0.27, 0.96], [0.14, 0.62, 0.9], 0.05, CHROME);
  // Windscreen in a dark frame, hoops, and the stretched canopy.
  b.add(new THREE.BoxGeometry(1.0, 0.66, 0.025).rotateX(-0.24).translate(0, 1.43, 0.74), '#a9c3c9');
  b.pair([0.54, 1.08, 0.83], [0.54, 1.78, 0.65], 0.11, TRIM);
  b.beam([-0.56, 1.09, 0.83], [0.56, 1.09, 0.83], 0.11, TRIM);
  b.beam([-0.56, 1.71, 0.67], [0.56, 1.71, 0.67], 0.1, TRIM);
  b.beam([0, 1.1, 0.83], [0, 1.28, 0.79], 0.025, TRIM);
  b.beam([0.02, 1.14, 0.83], [0.34, 1.34, 0.79], 0.02, TRIM);
  b.pair([0.58, 0.48, -0.28], [0.58, 1.78, -0.28], 0.1, TRIM);
  b.solid([[-1.2, 1.5], [-1.14, 1.72], [0.66, 1.72], [0.74, 1.78], [0.56, 1.93], [-0.1, 2.02], [-0.8, 1.97], [-1.2, 1.78]], (y) => 0.66 - Math.max(0, y - 1.75) * 0.7, CANOPY, 0.05);
  b.box(1.37, 0.11, 1.86, TRIM, 0, 1.72, -0.24);
  b.solid([[-1.2, 0.84], [-1.02, 0.84], [-1.02, 1.74], [-1.18, 1.74]], 0.6, CANOPY_BACK, 0.03);
  b.box(0.76, 0.4, 0.02, TRIM, 0, 1.42, -1.194);
  b.box(0.6, 0.24, 0.02, '#8fa9b0', 0, 1.42, -1.206);
  // Passenger bench, driver seat, meter, handlebar.
  b.box(1.08, 0.12, 0.42, '#6b3b34', 0, 0.82, -0.64);
  b.box(1.08, 0.46, 0.1, '#7a453c', 0, 1.1, -0.92);
  b.box(0.5, 0.1, 0.3, TRIM, 0, 0.76, 0.1);
  b.box(0.06, 0.34, 0.06, CHROME, 0, 0.58, 0.1);
  b.box(0.74, 0.05, 0.05, TRIM, 0, 1.12, 0.6);
  b.box(0.12, 0.14, 0.1, '#3f4650', 0.42, 1.22, 0.66);
  b.person(0, 0.8, 0.12, '#a89a72', '#5b5a52', [0.32, 1.12, 0.58], 0.34);
  b.disc(0.17, 0.09, TRIM, 0, 0.88, 1.1);
  b.disc(0.125, 0.07, CHROME, 0, 0.88, 1.135);
  b.disc(0.095, 0.06, LAMP, 0, 0.88, 1.16);
  // Nose grille under the lamp.
  b.box(0.52, 0.17, 0.06, TRIM, 0, 0.67, 1.2);
  for (const y of [0.64, 0.7]) b.box(0.44, 0.022, 0.02, CHROME, 0, y, 1.232);
  for (const s of [-1, 1]) {
    b.box(0.09, 0.07, 0.05, AMBER, s * 0.4, 0.82, 1.06);
    b.box(0.12, 0.12, 0.04, TAIL, s * 0.48, 0.7, -1.23);
  }
  b.plate(1, 1.265, 0.54, YELLOW_PLATE);
  b.plate(-1, -1.283, 0.43, YELLOW_PLATE);
  for (let i = 0; i < 4; i++) b.box(0.56, 0.025, 0.03, TRIM, 0, 0.68 + i * 0.05, -1.22);
  b.mirrors(0.56, 1.3, 0.76, 0.12);
  b.wheel('auto', 0, 0.94, 0.17);
  b.wheel('auto', -0.54, -0.8, 0.17);
  b.wheel('auto', 0.54, -0.8, 0.17);
  return b.finish();
}

function scooter(): VehicleModel {
  const b = bench();
  // Rounded rear panels, step-through floor, leg shield with apron.
  b.solid([[-0.82, 0.5], [-0.56, 0.4], [-0.14, 0.3], [0.02, 0.34], [-0.04, 0.72], [-0.3, 0.78], [-0.8, 0.72]], (y) => 0.2 - Math.max(0, 0.5 - y) * 0.3, PAINT, 0.05);
  b.solid([[-0.2, 0.26], [0.36, 0.26], [0.36, 0.33], [-0.1, 0.33]], 0.19, TRIM, 0.02);
  b.solid([[0.3, 0.28], [0.42, 0.3], [0.56, 1.0], [0.48, 1.08], [0.34, 0.42]], (y) => 0.16 + Math.max(0, 1 - Math.abs(y - 0.65) * 1.6) * 0.06, PAINT, 0.03);
  b.solid([[0.36, 0.4], [0.86, 0.36], [0.84, 0.48], [0.62, 0.55], [0.42, 0.5]], 0.09, PAINT, 0.02);
  b.pair([0.08, 0.24, 0.62], [0.06, 0.7, 0.48], 0.04, CHROME);
  b.solid([[-0.86, 0.78], [0.02, 0.76], [0, 0.85], [-0.4, 0.87], [-0.86, 0.9]], 0.17, '#2f2a28', 0.03);
  b.solid([[0.44, 1.02], [0.62, 1.04], [0.6, 1.18], [0.46, 1.22]], 0.13, PAINT, 0.03);
  b.box(0.66, 0.05, 0.05, TRIM, 0, 1.16, 0.46);
  for (const s of [-1, 1]) {
    b.beam([s * 0.24, 1.17, 0.48], [s * 0.32, 1.38, 0.44], 0.02, TRIM);
    b.box(0.13, 0.08, 0.03, TRIM, s * 0.33, 1.4, 0.44);
    b.box(0.06, 0.05, 0.04, AMBER, s * 0.15, 0.9, 0.57);
  }
  b.disc(0.08, 0.05, LAMP, 0, 1.11, 0.62);
  b.box(0.2, 0.08, 0.03, TAIL, 0, 0.66, -0.82);
  b.plate(-1, -0.83, 0.54, PLATE);
  // Silencer, stand, grab rail, rear mudguard.
  b.add(new THREE.CylinderGeometry(0.055, 0.045, 0.5, 7).rotateX(Math.PI / 2).translate(-0.17, 0.27, -0.52), '#6d7278');
  b.beam([0.12, 0.28, -0.1], [0.2, 0.03, -0.18], 0.03, TRIM);
  b.beam([-0.13, 0.94, -0.84], [0.13, 0.94, -0.84], 0.03, CHROME);
  b.pair([0.13, 0.86, -0.7], [0.13, 0.94, -0.84], 0.03, CHROME);
  b.solid([[-0.86, 0.34], [-0.82, 0.3], [-0.6, 0.5], [-0.8, 0.5]], 0.08, TRIM, 0.01);
  b.person(0, 0.88, -0.24, '#587f9c', '#3b4252', [0.3, 1.16, 0.44], 0.36, true);
  b.wheel('scooter', 0, 0.62, 0.11);
  b.wheel('scooter', 0, -0.56, 0.11);
  return b.finish();
}

function rickshaw(): VehicleModel {
  const b = bench();
  // Passenger seat on a boxed frame, with a ribbed folding hood.
  b.solid([[-0.86, 0.5], [0.0, 0.5], [0.06, 0.62], [-0.04, 0.8], [-0.86, 0.86]], 0.42, PAINT, 0.04);
  b.box(0.8, 0.12, 0.42, '#8d3f38', 0, 0.9, -0.42);
  b.box(0.8, 0.44, 0.1, '#9a4a40', 0, 1.18, -0.7);
  b.box(0.8, 0.05, 0.3, '#8a6a48', 0, 0.48, 0.14);
  // Dark skirt, footboard lip, rear bumper and deep mudguards.
  b.box(0.88, 0.12, 0.92, TRIM, 0, 0.5, -0.43);
  b.box(0.86, 0.08, 0.07, TRIM, 0, 0.48, 0.3);
  b.box(0.98, 0.1, 0.08, TRIM, 0, 0.4, -0.9);
  const rim = VEHICLE_WHEEL_RADIUS.rickshaw + 0.05;
  const guard = [150, 110, 70, 30].map((deg): ZY => [-0.42 + Math.cos((deg * Math.PI) / 180) * rim, VEHICLE_WHEEL_RADIUS.rickshaw + Math.sin((deg * Math.PI) / 180) * rim]);
  for (let i = 0; i < 3; i++) b.pair([0.465, guard[i]![1], guard[i]![0]], [0.465, guard[i + 1]![1], guard[i + 1]![0]], 0.085, TRIM);
  b.solid([[-0.9, 1.0], [-0.8, 1.0], [-0.74, 1.62], [-0.5, 1.84], [-0.02, 1.86], [0.02, 1.93], [-0.54, 1.94], [-0.84, 1.7]], 0.48, PAINT, 0.03);
  for (const [z, y] of [[-0.66, 1.72], [-0.3, 1.9]] as const) b.box(1.0, 0.04, 0.05, CANOPY, 0, y, z);
  b.pair([0.46, 0.9, -0.5], [0.46, 1.86, -0.12], 0.06, TRIM);
  b.pair([0.46, 0.9, -0.5], [0.46, 1.7, -0.7], 0.06, TRIM);
  // Thick dark binding round the hood's open edge and sides.
  b.beam([-0.5, 1.9, 0.0], [0.5, 1.9, 0.0], 0.1, TRIM);
  b.pair([0.485, 1.9, 0.0], [0.485, 1.89, -0.54], 0.07, TRIM);
  b.pair([0.485, 1.89, -0.54], [0.485, 1.66, -0.83], 0.07, TRIM);
  b.pair([0.485, 1.66, -0.83], [0.485, 1.02, -0.9], 0.07, TRIM);
  // Bicycle half: tubes, fork, saddle, bars, chain case.
  b.beam([0, 0.5, 0.0], [0, 0.4, 0.52], 0.05, TRIM);
  b.beam([0, 0.4, 0.52], [0, 0.94, 0.84], 0.05, TRIM);
  b.beam([0, 0.4, 0.52], [0, 0.92, 0.34], 0.05, TRIM);
  b.beam([0, 0.84, 0.38], [0, 0.88, 0.8], 0.05, TRIM);
  b.pair([0.06, 0.32, 0.86], [0.04, 0.98, 0.82], 0.035, CHROME);
  b.box(0.16, 0.06, 0.28, '#4a3528', 0, 0.95, 0.32);
  b.box(0.6, 0.04, 0.04, TRIM, 0, 1.08, 0.76);
  b.disc(0.095, 0.05, TRIM, 0, 0.96, 0.885, 7);
  b.disc(0.062, 0.05, LAMP, 0, 0.96, 0.91, 7);
  b.box(0.04, 0.16, 0.8, '#5b3b2d', 0.1, 0.4, 0.1);
  b.box(0.3, 0.12, 0.03, TAIL, 0, 0.62, -0.88);
  b.person(0, 0.96, 0.32, '#d9cdb2', '#6d7a72', [0.26, 1.08, 0.74], 0.26);
  b.wheel('rickshaw', -0.46, -0.42, 0.06);
  b.wheel('rickshaw', 0.46, -0.42, 0.06);
  b.wheel('rickshaw', 0, 0.86, 0.06);
  return b.finish();
}

function car(): VehicleModel {
  const b = bench();
  const r = VEHICLE_WHEEL_RADIUS.car;
  const side = (y: number) => 0.84 - Math.max(0, y - 0.62) * 0.18;
  // Hatchback: bonnet, belt line and tail in one pressed shell.
  b.solid(
    [[-1.82, 0.36], [-1.56, 0.24], ...arch(-1.12, r, r + 0.08, 0.24), ...arch(1.14, r, r + 0.08, 0.24), [1.6, 0.24], [1.84, 0.34], [1.86, 0.6], [1.72, 0.76], [0.86, 0.92], [-1.62, 0.94], [-1.84, 0.78]],
    side, PAINT, 0.05,
  );
  b.box(1.36, 0.36, 3.2, UNDER, 0, 0.4, 0);
  // Dark greenhouse, set back behind painted pillars and roof.
  b.solid([[-1.52, 0.9], [0.84, 0.9], [0.18, 1.37], [-1.24, 1.37]], (y) => 0.75 - (y - 0.9) * 0.34, GLASS, 0.03);
  b.solid([[-1.36, 1.35], [0.22, 1.35], [0.12, 1.43], [-0.6, 1.47], [-1.3, 1.42]], 0.63, PAINT, 0.04);
  // Thick dark window frames: pillars, belt, roof rails and screen surrounds.
  b.pair([0.755, 0.92, 0.84], [0.595, 1.37, 0.19], 0.11, TRIM);
  b.pair([0.76, 0.92, -0.3], [0.6, 1.37, -0.34], 0.11, TRIM);
  b.pair([0.74, 0.92, -1.51], [0.595, 1.37, -1.25], 0.14, TRIM);
  b.pair([0.765, 0.945, 0.84], [0.765, 0.945, -1.52], 0.085, TRIM);
  b.pair([0.6, 1.355, 0.2], [0.6, 1.355, -1.26], 0.085, TRIM);
  for (const [y, z, half] of [[0.945, 0.835, 0.78], [1.355, 0.215, 0.63], [0.945, -1.52, 0.78], [1.355, -1.265, 0.63]] as const) {
    b.beam([-half, y, z], [half, y, z], 0.085, TRIM);
  }
  // Dark flares round both wheel arches.
  for (const z of [1.14, -1.12]) b.solid(flare(z, r, r, 0.26), 0.865, TRIM, 0.015);
  // Bumpers, grille, lamps, plates.
  for (const dir of [1, -1]) b.solid([[dir * 1.748 - 0.135, 0.23], [dir * 1.748 + 0.135, 0.25], [dir * 1.748 + 0.135, 0.49], [dir * 1.748 - 0.135, 0.51]], 0.89, TRIM, 0.05);
  b.box(0.74, 0.27, 0.07, TRIM, 0, 0.64, 1.845);
  for (let i = 0; i < 4; i++) b.box(0.64, 0.028, 0.02, CHROME, 0, 0.555 + i * 0.057, 1.885);
  b.lights(1, 1.84, 0.64, 0.6, 0.24, 0.14);
  b.lights(-1, -1.84, 0.7, 0.6, 0.22, 0.22);
  b.plate(1, 1.884, 0.37, PLATE);
  b.plate(-1, -1.877, 0.56, PLATE);
  // Door lines, handles, sill, wipers, mirrors, aerial.
  for (const s of [-1, 1]) {
    b.box(0.02, 0.5, 0.025, TRIM, s * 0.832, 0.62, -0.28);
    b.box(0.02, 0.42, 0.025, TRIM, s * 0.832, 0.64, 0.74);
    b.box(0.03, 0.04, 0.16, CHROME, s * 0.825, 0.78, -0.12);
    b.box(0.05, 0.07, 1.4, TRIM, s * 0.83, 0.29, 0);
    b.beam([s * 0.12, 0.95, 0.82], [s * 0.46, 1.12, 0.57], 0.025, TRIM);
  }
  b.mirrors(0.76, 0.98, 0.6, 0.12);
  b.beam([0.4, 1.43, -1.1], [0.44, 1.74, -1.3], 0.02, TRIM);
  for (const z of [1.14, -1.12]) for (const x of [-0.73, 0.73]) b.wheel('car', x, z, 0.2);
  return b.finish();
}

function bus(): VehicleModel {
  const b = bench();
  const r = VEHICLE_WHEEL_RADIUS.bus;
  const H = 1.14;
  // Lower panels with arches, a dark window deck, a roof cap.
  b.solid([[-4.62, 0.5], [-4.4, 0.36], ...arch(-2.7, r, r + 0.1, 0.36), ...arch(3.05, r, r + 0.1, 0.36), [4.5, 0.36], [4.66, 0.5], [4.68, 1.5], [-4.62, 1.5]], H, PAINT, 0.06);
  b.box(1.8, 0.6, 8.6, UNDER, 0, 0.62, 0);
  b.solid([[-4.5, 1.46], [4.6, 1.46], [4.44, 2.5], [-4.48, 2.5]], H - 0.07, GLASS, 0.05);
  b.solid([[-4.64, 2.42], [4.54, 2.42], [4.42, 2.74], [4.1, 2.82], [-4.4, 2.82], [-4.64, 2.7]], (y) => H - Math.max(0, y - 2.5) * 0.4, PAINT, 0.06);
  b.box(2.3, 0.2, 8.7, CREAM, 0, 1.2, 0);
  b.box(2.31, 0.05, 8.7, TRIM, 0, 1.06, 0);
  // Pillars and a sliding-glass rail between windows.
  for (let i = 0; i < 8; i++) {
    const z = -4.4 + i * 1.12;
    for (const s of [-1, 1]) b.box(0.08, 0.98, 0.13, TRIM, s * (H - 0.06), 1.96, z);
  }
  for (const s of [-1, 1]) {
    b.box(0.06, 0.04, 7.8, CHROME, s * (H - 0.06), 2.02, -0.5);
    b.box(0.06, 0.04, 7.8, CHROME, s * (H - 0.06), 1.76, -0.5);
    b.box(0.07, 1.0, 0.14, PAINT, s * 1.06, 1.96, 4.46);
    b.box(0.09, 1.0, 0.12, PAINT, s * 1.04, 1.96, -4.5);
  }
  // Kerb-side doors with steps; the glass and leaves sit in a dark recess.
  for (const z of [3.94, -1.4]) {
    b.box(0.04, 1.9, 0.86, TRIM, H + 0.005, 1.42, z);
    for (const s of [-1, 1]) b.box(0.05, 1.5, 0.34, '#6f8b98', H + 0.01, 1.58, z + s * 0.2);
    b.box(0.12, 0.06, 0.8, CHROME, H - 0.02, 0.42, z);
    b.beam([H + 0.02, 0.9, z], [H + 0.02, 1.7, z], 0.035, YELLOW_PLATE);
  }
  // Face: destination board, split screen, wipers, grille, lamps.
  b.box(1.9, 0.3, 0.1, '#1d2430', 0, 2.56, 4.5);
  b.box(1.2, 0.12, 0.04, '#f0a83c', 0, 2.56, 4.56);
  b.box(0.07, 0.96, 0.07, TRIM, 0, 1.97, 4.55);
  for (const s of [-1, 1]) b.beam([s * 0.12, 1.52, 4.64], [s * 0.7, 1.9, 4.57], 0.03, TRIM);
  b.box(1.1, 0.34, 0.05, TRIM, 0, 0.92, 4.68);
  for (let i = 0; i < 3; i++) b.box(1.04, 0.03, 0.05, CHROME, 0, 0.82 + i * 0.1, 4.7);
  b.lights(1, 4.67, 0.9, 0.84, 0.3, 0.22);
  b.lights(-1, -4.63, 0.96, 0.9, 0.2, 0.34);
  for (const z of [4.64, -4.6]) b.box(2.24, 0.2, 0.16, TRIM, 0, 0.46, z);
  b.plate(1, 4.725, 0.48, YELLOW_PLATE);
  b.plate(-1, -4.69, 0.48, YELLOW_PLATE);
  for (let i = 0; i < 4; i++) b.box(1.1, 0.04, 0.04, TRIM, 0, 0.76 + i * 0.09, -4.63);
  // Rear ladder, roof carrier and vents.
  b.beam([0.62, 0.6, -4.68], [0.62, 2.84, -4.68], 0.04, CHROME);
  b.beam([0.94, 0.6, -4.68], [0.94, 2.84, -4.68], 0.04, CHROME);
  for (let i = 0; i < 6; i++) b.box(0.32, 0.03, 0.03, CHROME, 0.78, 0.85 + i * 0.36, -4.68);
  for (const s of [-1, 1]) b.beam([s * 0.8, 2.98, -3.8], [s * 0.8, 2.98, 2.2], 0.04, CHROME);
  for (let i = 0; i < 5; i++) {
    b.box(1.6, 0.03, 0.04, CHROME, 0, 2.96, -3.8 + i * 1.5);
    for (const s of [-1, 1]) b.box(0.04, 0.18, 0.04, CHROME, s * 0.8, 2.89, -3.8 + i * 1.5);
  }
  for (const z of [-2.4, 1]) b.box(0.6, 0.1, 0.6, '#8f979e', 0, 2.86, z);
  // Mirrors stay inside the old 2.4 wide envelope.
  for (const s of [-1, 1]) {
    b.beam([s * 0.98, 2.4, 4.56], [s * 1.12, 2.2, 4.72], 0.035, TRIM);
    b.box(0.14, 0.3, 0.05, TRIM, s * 1.12, 2.06, 4.72);
  }
  b.person(-0.5, 1.2, 3.8, '#a08f64', TRIM, [0.2, 1.5, 4.16], 0.3);
  for (const z of [3.05, -2.7]) for (const x of [-1.0, 1.0]) b.wheel('bus', x, z, 0.28);
  return b.finish();
}

type Bench = ReturnType<typeof bench>;

/** The short forward-control lorry cab shared by truck and tanker; `z` is its face. */
function lorryCab(b: Bench, z: number, roof: number, axle: number, r: number): void {
  const h = (y: number) => 0.94 - Math.max(0, y - 1.1) * 0.12;
  b.solid([[z - 1.36, 0.5], ...arch(axle, r, r + 0.09, 0.42), [z - 0.08, 0.42], [z, 0.56], [z, 1.14], [z - 0.06, 1.2], [z - 1.36, 1.2]], h, PAINT, 0.05);
  b.solid([[z - 1.32, 1.16], [z - 0.06, 1.16], [z - 0.28, roof - 0.14], [z - 1.32, roof - 0.14]], (y) => h(y) - 0.06, GLASS, 0.03);
  // Heavy dark windscreen surround and two broad, readable wipers.
  b.beam([0, 1.14, z + 0.025], [0, roof - 0.12, z - 0.23], 0.055, TRIM);
  for (const s of [-1, 1]) {
    b.beam([s * 0.79, 1.16, z + 0.025], [s * 0.79, roof - 0.15, z - 0.22], 0.075, TRIM);
    b.beam([s * 0.1, 1.28, z + 0.045], [s * 0.48, 1.48, z + 0.015], 0.025, GLASS_HIGHLIGHT);
  }
  b.solid([[z - 1.38, roof - 0.18], [z - 0.16, roof - 0.18], [z - 0.3, roof - 0.04], [z - 0.6, roof], [z - 1.38, roof]], 0.84, PAINT, 0.04);
  b.pair([0.9, 1.18, z - 0.06], [0.82, roof - 0.12, z - 0.27], 0.1, TRIM);
  b.pair([0.91, 1.18, z - 0.92], [0.84, roof - 0.12, z - 0.92], 0.11, TRIM);
  b.box(1.7, 0.94, 0.1, PAINT, 0, 1.6, z - 1.32);
  // Painted visor board above the screen, grille, lamps, bumper.
  b.add(new THREE.BoxGeometry(1.64, 0.2, 0.05).rotateX(-0.3).translate(0, roof - 0.06, z - 0.14), CANOPY);
  for (const s of [-1, 1]) b.box(0.09, 0.07, 0.12, AMBER, s * 0.7, roof + 0.025, z - 0.42);
  b.box(1.2, 0.36, 0.05, TRIM, 0, 0.94, z + 0.01);
  for (let i = 0; i < 4; i++) b.box(1.14, 0.035, 0.05, CHROME, 0, 0.82 + i * 0.08, z + 0.03);
  b.lights(1, z + 0.01, 0.7, 0.68, 0.26, 0.18);
  b.box(1.86, 0.18, 0.14, CANOPY, 0, 0.48, z + 0.01);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) b.box(0.16, 0.185, 0.15, TRIM, s * (0.3 + i * 0.36), 0.48, z + 0.012);
    b.beam([s * 0.1, 1.2, z - 0.05], [s * 0.52, 1.46, z - 0.13], 0.03, TRIM);
    b.box(0.03, 0.62, 0.02, TRIM, s * 0.945, 0.9, z - 0.96);
    b.box(0.03, 0.04, 0.14, CHROME, s * 0.95, 1.02, z - 0.82);
    b.box(0.12, 0.05, 0.36, CHROME, s * 0.86, 0.42, z - 0.98);
  }
  b.plate(1, z + 0.085, 0.48, YELLOW_PLATE);
  b.mirrors(0.86, 1.56, z - 0.2, 0.12);
  b.person(-0.42, 1.0, z - 0.8, '#8c6f52', TRIM, [0.2, 1.26, z - 0.4], 0.3);
}

/** Chassis rails, side guards and rear bar behind a lorry cab. */
function lorryFrame(b: Bench, back: number, front: number, guardFrom: number, guardTo: number): void {
  for (const s of [-1, 1]) {
    b.beam([s * 0.42, 0.56, back], [s * 0.42, 0.56, front], 0.13, UNDER);
    for (const y of [0.5, 0.64]) b.beam([s * 0.9, y, guardFrom], [s * 0.9, y, guardTo], 0.05, CHROME);
    b.box(0.2, 0.12, 0.04, TAIL, s * 0.74, 0.62, back - 0.02);
    b.box(0.1, 0.12, 0.04, AMBER, s * 0.56, 0.62, back - 0.02);
    b.box(0.3, 0.3, 0.02, TRIM, s * 0.74, 0.32, back + 0.1);
  }
  b.box(1.8, 0.1, 0.1, CANOPY, 0, 0.46, back);
  b.plate(-1, back - 0.06, 0.6, YELLOW_PLATE);
}

function van(): VehicleModel {
  const b = bench();
  const r = VEHICLE_WHEEL_RADIUS.van;
  // Delivery truck: cab, then a closed body with ribs, rear doors and tarp.
  lorryCab(b, 2.4, 2.04, 1.72, r);
  lorryFrame(b, -2.4, 1.1, -0.75, 0.8);
  b.box(1.96, 0.1, 3.4, '#6f5a45', 0, 0.83, -0.72);
  b.solid([[-2.38, 0.86], [0.96, 0.86], [0.98, 2.24], [0.86, 2.4], [-2.26, 2.4], [-2.38, 2.26]], 0.95, CREAM, 0.05);
  // A muted vermilion belt gives the long box a clear side read.
  for (const s of [-1, 1]) b.box(0.025, 0.14, 3.12, '#a94e43', s * 0.973, 1.48, -0.7);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) b.box(0.04, 1.36, 0.07, '#cfc3a6', s * 0.965, 1.56, -2.2 + i * 0.6);
  for (const s of [-1, 1]) {
    b.box(0.03, 0.34, 2.5, PAINT, s * 0.992, 1.62, -0.7);
    b.box(0.04, 0.08, 3.3, TRIM, s * 0.97, 0.92, -0.72);
    b.beam([s * 0.2, 0.95, -2.41], [s * 0.2, 2.2, -2.41], 0.035, CHROME);
    b.box(0.84, 1.3, 0.03, '#ded2b6', s * 0.44, 1.56, -2.4);
    b.box(0.2, 0.04, 0.05, TRIM, s * 0.2, 1.4, -2.42);
  }
  // A rolled tarpaulin and a spare wheel under the bed.
  b.add(new THREE.CylinderGeometry(0.16, 0.16, 1.6, 7).rotateZ(Math.PI / 2).translate(0, 2.5, 0.5), '#44685c');
  b.add(new THREE.CylinderGeometry(0.34, 0.34, 0.18, 10).translate(0, 0.42, -0.1), UNDER);
  for (const x of [-0.82, 0.82]) {
    b.wheel('van', x, 1.72, 0.24);
    b.wheel('van', x, -1.45, 0.28);
  }
  for (const s of [-1, 1]) b.solid([[-1.92, 0.7], [-0.98, 0.7], [-1.06, 0.8], [-1.84, 0.8]], 0.95 + s * 0.001, TRIM, 0.02);
  return b.finish();
}

function tanker(): VehicleModel {
  const b = bench();
  const r = VEHICLE_WHEEL_RADIUS.tanker;
  lorryCab(b, 2.9, 2.1, 2.2, r);
  lorryFrame(b, -2.86, 1.6, -0.7, 1.2);
  // The tank: a ten-sided barrel with stepped ends, hoops and saddles.
  const barrel = (rad: number, len: number, z: number, color: string, sides = 12) =>
    b.add(new THREE.CylinderGeometry(rad, rad, len, sides).rotateY(Math.PI / sides).rotateX(Math.PI / 2).scale(1.02, 0.9, 1).translate(0, 1.5, z), color);
  barrel(0.9, 3.9, -0.62, PAINT);
  barrel(0.76, 4.16, -0.62, PAINT);
  // Low-contrast safety band on both visible sides of the tank.
  for (const s of [-1, 1]) b.box(0.025, 0.16, 3.45, '#a94e43', s * 0.91, 1.5, -0.62);
  for (const z of [-2.3, -1.18, -0.06, 1.06]) barrel(0.93, 0.08, z, CHROME);
  for (const z of [-2.0, -0.6, 0.9]) b.box(1.5, 0.3, 0.16, UNDER, 0, 0.74, z);
  for (const s of [-1, 1]) {
    b.box(0.03, 0.3, 2.3, CREAM, s * 0.92, 1.5, -0.62);
    // A catwalk and hand rail along the top.
    b.beam([s * 0.3, 2.56, -2.3], [s * 0.3, 2.56, 0.9], 0.03, CHROME);
    for (const z of [-2.3, -0.7, 0.9]) b.box(0.03, 0.26, 0.03, CHROME, s * 0.3, 2.43, z);
  }
  b.box(0.5, 0.05, 3.3, '#8f979e', 0, 2.33, -0.7);
  for (const z of [-1.5, 0.2]) b.add(new THREE.CylinderGeometry(0.24, 0.26, 0.16, 8).translate(0, 2.42, z), TRIM);
  // Rear ladder, outlet pipes, red valve wheels and a coiled hose.
  b.beam([0.5, 0.62, -2.82], [0.34, 2.4, -2.5], 0.04, CHROME);
  b.beam([0.8, 0.62, -2.82], [0.64, 2.4, -2.5], 0.04, CHROME);
  for (let i = 0; i < 6; i++) b.box(0.34, 0.03, 0.03, CHROME, 0.63 - i * 0.024, 0.8 + i * 0.26, -2.79 + i * 0.047);
  for (const x of [-0.5, -0.1]) {
    b.disc(0.08, 0.36, CHROME, x, 0.94, -2.74);
    b.disc(0.12, 0.05, TRIM, x, 0.94, -2.9);
    b.add(new THREE.TorusGeometry(0.11, 0.022, 4, 8).rotateX(Math.PI / 2).translate(x, 1.18, -2.78), TAIL);
    b.box(0.03, 0.22, 0.03, CHROME, x, 1.08, -2.78);
  }
  b.add(new THREE.TorusGeometry(0.26, 0.06, 5, 10).rotateY(Math.PI / 2).translate(-0.93, 0.98, 1.0), '#3c5a52');
  b.add(new THREE.TorusGeometry(0.2, 0.06, 5, 10).rotateY(Math.PI / 2).translate(-0.93, 0.98, 1.0), '#4a6d62');
  b.box(0.3, 0.3, 0.6, UNDER, 0.8, 0.56, 0.8);
  for (const x of [-0.82, 0.82]) {
    b.wheel('tanker', x, 2.2, 0.24);
    b.wheel('tanker', x, -1.2, 0.28);
    b.wheel('tanker', x, -2.1, 0.28);
  }
  b.solid([[-2.58, 0.8], [-0.74, 0.8], [-0.84, 0.88], [-2.48, 0.88]], 0.95, TRIM, 0.02);
  return b.finish();
}

export const VEHICLE_BUILDERS: Record<VehicleKind, () => VehicleModel> = { auto, scooter, rickshaw, car, bus, van, tanker };

/** A vehicle's merged body and where its wheels go. */
export function vehicleBodyAndWheels(kind: VehicleKind): VehicleModel {
  return VEHICLE_BUILDERS[kind]();
}

/** Most triangles each kind may spend on its body plus wheels. */
export const VEHICLE_TRIANGLE_BUDGET: Record<VehicleKind, number> = {
  auto: 2100, scooter: 1600, rickshaw: 1800, car: 2000, bus: 3200, van: 2700, tanker: 3600,
};

/**
 * The wheel every vehicle shares: radius 1, width 1, axle along x. A chamfered
 * twelve-sided tyre, a recessed rim, a hub, and dark slots that show it turning.
 */
export function unitWheelGeometry(): THREE.BufferGeometry {
  const kit = createKit();
  const flat = (g: THREE.BufferGeometry) => {
    const out = g.index ? g.toNonIndexed() : g;
    out.deleteAttribute('normal');
    return out;
  };
  const tyre = [[0.62, -0.38], [0.9, -0.5], [1, -0.28], [1, 0.28], [0.9, 0.5], [0.62, 0.38]].map(([x, y]) => new THREE.Vector2(x, y));
  kit.add(flat(new THREE.LatheGeometry(tyre, 12).rotateZ(Math.PI / 2)), '#23252a', false);
  for (const s of [-1, 1]) {
    kit.add(flat(new THREE.CircleGeometry(0.64, 12).rotateY((s * Math.PI) / 2).translate(s * 0.38, 0, 0)), '#a9aeb3', false);
    for (let i = 0; i < 2; i++) {
      kit.add(flat(new THREE.PlaneGeometry(0.16, 0.24).translate(0, 0.42, 0).rotateZ((i * Math.PI) / 2).rotateY((s * Math.PI) / 2).translate(s * 0.41, 0, 0)), '#4a4f55', false);
    }
    // A chunky lug head on each face keeps the hub legible at game scale.
    const bolt = new THREE.BoxGeometry(0.035, 0.055, 0.025)
      .rotateY((s * Math.PI) / 2)
      .translate(s * 0.42, 0, 0.31);
    kit.add(flat(bolt), '#d2c6a6', false);
  }
  kit.add(flat(new THREE.CylinderGeometry(0.2, 0.2, 0.96, 6).rotateZ(Math.PI / 2)), '#777d83', false);
  return kit.merge().geometry;
}
