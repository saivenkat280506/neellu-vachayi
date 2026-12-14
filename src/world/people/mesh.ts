/** Small mesh builder: smooth shapes with vertex colours and bone weights. */
import * as THREE from 'three';

export const BONES = {
  hips: 0, spine: 1, chest: 2, head: 3,
  armL: 4, foreL: 5, handL: 6, armR: 7, foreR: 8, handR: 9,
  thighL: 10, shinL: 11, footL: 12, thighR: 13, shinR: 14, footR: 15,
} as const;
/** Parent of each bone, and where its joint sits in the rest pose. */
export const REST: { parent: number; at: [number, number, number] }[] = [
  { parent: -1, at: [0, 0.86, 0] }, { parent: 0, at: [0, 0.96, 0] }, { parent: 1, at: [0, 1.14, 0] }, { parent: 2, at: [0, 1.41, 0] },
  { parent: 2, at: [0.185, 1.325, 0] }, { parent: 4, at: [0.215, 1.09, 0] }, { parent: 5, at: [0.235, 0.87, 0] },
  { parent: 2, at: [-0.185, 1.325, 0] }, { parent: 7, at: [-0.215, 1.09, 0] }, { parent: 8, at: [-0.235, 0.87, 0] },
  { parent: 0, at: [0.085, 0.83, 0] }, { parent: 10, at: [0.085, 0.46, 0] }, { parent: 11, at: [0.085, 0.08, 0] },
  { parent: 0, at: [-0.085, 0.83, 0] }, { parent: 13, at: [-0.085, 0.46, 0] }, { parent: 14, at: [-0.085, 0.08, 0] },
];
export const THIGH = 0.37;
export const SHIN = 0.38;

/** Up to two bones and how much the first one counts. */
export type Weights = [a: number, b: number, share: number];
export type Weigh = (x: number, y: number, z: number) => Weights;
export const only = (bone: number): Weigh => () => [bone, bone, 1];
export const ease = (from: number, to: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export interface Vertex { x: number; y: number; z: number; color: string }

export class Mesher {
  readonly position: number[] = [];
  readonly color: number[] = [];
  readonly skinIndex: number[] = [];
  readonly skinWeight: number[] = [];
  readonly index: number[] = [];
  private tint = new Map<string, THREE.Color>();

  vertex(x: number, y: number, z: number, color: string, weigh: Weigh): number {
    let c = this.tint.get(color);
    if (!c) this.tint.set(color, (c = new THREE.Color(color)));
    const [a, b, share] = weigh(x, y, z);
    this.position.push(x, y, z);
    this.color.push(c.r, c.g, c.b);
    this.skinIndex.push(a, b, 0, 0);
    this.skinWeight.push(share, 1 - share, 0, 0);
    return this.position.length / 3 - 1;
  }

  /** A grid of points; `wrap` joins the last column to the first. Seen from outside, columns run anticlockwise. */
  grid(rows: number, cols: number, wrap: boolean, weigh: Weigh, at: (row: number, col: number) => Vertex): void {
    const first = this.position.length / 3;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const v = at(r, c);
      this.vertex(v.x, v.y, v.z, v.color, weigh);
    }
    for (let r = 0; r + 1 < rows; r++) for (let c = 0; c < (wrap ? cols : cols - 1); c++) {
      const a = first + r * cols + c, b = first + r * cols + ((c + 1) % cols);
      this.index.push(a, a + cols, b, b, a + cols, b + cols);
    }
  }

  /** Stacked ellipses, top to bottom, closed at both ends. A repeated height gives a sharp colour change. */
  loft(rings: { y: number; rx: number; rz: number; x?: number; z?: number; color: string }[], weigh: Weigh, cols = 18,
    shape?: (angle: number, y: number) => number): void {
    const top = rings[0]!, end = rings[rings.length - 1]!;
    const all = [{ ...top, rx: 0.001, rz: 0.001 }, ...rings, { ...end, rx: 0.001, rz: 0.001 }];
    this.grid(all.length, cols, true, weigh, (r, c) => {
      const ring = all[r]!, a = (c / cols) * Math.PI * 2, k = shape ? shape(a, ring.y) : 1;
      return { x: (ring.x ?? 0) + Math.sin(a) * ring.rx * k, y: ring.y, z: (ring.z ?? 0) + Math.cos(a) * ring.rz * k, color: ring.color };
    });
  }

  /** A smooth egg; `bend` may move each point. */
  egg(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, color: string, weigh: Weigh, rows = 9, cols = 12,
    bend?: (v: Vertex) => Vertex): void {
    this.grid(rows, cols, true, weigh, (r, c) => {
      const e = Math.PI / 2 - (r / (rows - 1)) * Math.PI, a = (c / cols) * Math.PI * 2;
      const v = { x: cx + Math.sin(a) * Math.cos(e) * rx, y: cy + Math.sin(e) * ry, z: cz + Math.cos(a) * Math.cos(e) * rz, color };
      return bend ? bend(v) : v;
    });
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.skinIndex, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.skinWeight, 4));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}

/* ---- The head's shape, shared by skin, face and hair --------------------- */
export const HEAD_Y = 1.615;
/** A point on the head: `az` 0 is the front, positive to the person's left; `el` is up. `out` lifts it off the skin. */
export function headPoint(az: number, el: number, out = 0): { x: number; y: number; z: number } {
  const ce = Math.cos(el), se = Math.sin(el);
  let x = Math.sin(az) * ce * (0.212 + out), z = Math.cos(az) * ce * (0.205 + out);
  const y = HEAD_Y + se * ((se > 0 ? 0.225 : 0.222) + out);
  if (se < 0) {
    const t = se * se;
    x *= 1 - 0.2 * t;
    z *= 1 - (z > 0 ? 0.02 : 0.2) * t;
  }
  if (z < 0) z *= 1.04;
  return { x, y, z };
}
