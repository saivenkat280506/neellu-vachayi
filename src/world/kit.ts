/**
 * A drawing kit for still and articulated scenery: every piece is painted with
 * vertex colours and merged, so a whole street or limb costs minimal draws.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const INK = '#27304a';

/** Merge geometries safely after normalising indexing and dropping UVs. */
export function mergeClean(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (list.length === 0) return new THREE.BufferGeometry();
  const ready: THREE.BufferGeometry[] = [];
  for (const geometry of list) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    flat.deleteAttribute('uv');
    if (!flat.getAttribute('normal')) flat.computeVertexNormals();
    ready.push(flat);
  }
  const merged = mergeGeometries(ready) ?? new THREE.BufferGeometry();
  for (const geometry of ready) geometry.dispose();
  return merged;
}

/**
 * Create an outward-inflated copy of a geometry for back-face ink outlines.
 * Averages vertex normals at shared positions so edges and caps stay sealed.
 */
export function inflateOutline(source: THREE.BufferGeometry, thickness: number): THREE.BufferGeometry {
  const geo = source.clone();
  geo.deleteAttribute('color');
  geo.deleteAttribute('uv');
  const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!pos || pos.count === 0) return geo;
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  const norm = geo.getAttribute('normal') as THREE.BufferAttribute;

  const sums = new Map<string, [number, number, number]>();
  const keyOf = (i: number) =>
    `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;

  for (let i = 0; i < pos.count; i++) {
    const k = keyOf(i);
    let entry = sums.get(k);
    if (!entry) {
      entry = [0, 0, 0];
      sums.set(k, entry);
    }
    entry[0] += norm.getX(i);
    entry[1] += norm.getY(i);
    entry[2] += norm.getZ(i);
  }

  for (let i = 0; i < pos.count; i++) {
    const entry = sums.get(keyOf(i));
    if (!entry) continue;
    const len = Math.hypot(entry[0], entry[1], entry[2]);
    if (len > 1e-6) {
      const s = thickness / len;
      pos.setXYZ(i, pos.getX(i) + entry[0] * s, pos.getY(i) + entry[1] * s, pos.getZ(i) + entry[2] * s);
    }
  }
  pos.needsUpdate = true;
  geo.deleteAttribute('normal');
  return geo;
}

export function createKit() {
  const solids: THREE.BufferGeometry[] = [];
  const lines: number[] = [];

  /** Paint a geometry, already in world position, and optionally ink its edges. */
  function add(geometry: THREE.BufferGeometry, color: string, ink = true): void {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    flat.deleteAttribute('uv');
    if (!flat.getAttribute('normal')) flat.computeVertexNormals();
    const c = new THREE.Color(color);
    const count = flat.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([c.r, c.g, c.b], i * 3);
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (ink) {
      const edges = new THREE.EdgesGeometry(flat, 30);
      for (const value of edges.getAttribute('position').array) lines.push(value);
      edges.dispose();
    }
    solids.push(flat);
  }

  /** Merge added solids into one vertex-coloured geometry and drain edge lines. */
  function merge(): { geometry: THREE.BufferGeometry; lines: number[] } {
    const geometry = solids.length > 0 ? (mergeGeometries(solids) ?? new THREE.BufferGeometry()) : new THREE.BufferGeometry();
    for (const solid of solids) solid.dispose();
    solids.length = 0;
    const outLines = lines.splice(0, lines.length);
    return { geometry, lines: outLines };
  }

  return {
    add,
    merge,
    /** A box given by its size and centre. */
    box(w: number, h: number, d: number, color: string, x: number, y: number, z: number, ink = true): void {
      add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color, ink);
    },
    /** A cylinder given by top/bottom radii, height and centre. */
    cyl(rt: number, rb: number, h: number, color: string, x: number, y: number, z: number, segs = 12, ink = true): void {
      add(new THREE.CylinderGeometry(rt, rb, h, segs).translate(x, y, z), color, ink);
    },
    /** A scaled sphere given by radius, colour, centre and optional scale. */
    sphere(
      r: number,
      color: string,
      x: number,
      y: number,
      z: number,
      sx = 1,
      sy = 1,
      sz = 1,
      ink = false,
    ): void {
      add(new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz).translate(x, y, z), color, ink);
    },
    /** A vertical capsule given by radius, middle shaft length and centre. */
    capsule(r: number, len: number, color: string, x: number, y: number, z: number, ink = false): void {
      add(new THREE.CapsuleGeometry(r, len, 5, 10).translate(x, y, z), color, ink);
    },
    /** A loose ink stroke, for wires and strings. */
    line(a: THREE.Vector3, b: THREE.Vector3): void {
      lines.push(a.x, a.y, a.z, b.x, b.y, b.z);
    },
    build(ramp: THREE.Texture) {
      const { geometry, lines: inkLines } = merge();
      const material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const inkGeometry = new THREE.BufferGeometry();
      inkGeometry.setAttribute('position', new THREE.Float32BufferAttribute(inkLines, 3));
      const inkMaterial = new THREE.LineBasicMaterial({ color: INK });
      const strokes = new THREE.LineSegments(inkGeometry, inkMaterial);
      return {
        objects: [mesh, strokes] as THREE.Object3D[],
        dispose(): void {
          geometry.dispose();
          material.dispose();
          inkGeometry.dispose();
          inkMaterial.dispose();
        },
      };
    },
  };
}
