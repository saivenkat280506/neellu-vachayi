import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Rounded cartoon people: capsules and spheres, big head (about 1:3 of the height),
 * soft hair volume, dot eyes and a smile, rounded hands and sneakers.
 * Only for the far street crowd and vehicle riders, baked into a single mesh; the
 * characters you meet up close are First Rupee people (src/world/player.ts).
 */
export interface Look {
  skin: number; hair: number; top: number; bottom: number;
  outfit: 'tee' | 'hoodie' | 'shirt';
  legs: 'jeans' | 'shorts' | 'track';
  hairStyle?: 'short' | 'long' | 'bun' | 'bald';
  shoe?: number; specs?: boolean; scarf?: number;
}
type Bone = 'body' | 'head' | 'legL' | 'legR' | 'armL' | 'armR';
interface Part { geo: THREE.BufferGeometry; color: number; bone: Bone; pos: [number, number, number]; scale?: [number, number, number]; rot?: [number, number, number] }

// Shared geometries (built once): a detailed set for rigs, a light set for the crowd.
function geoSet(lo: boolean) { // lo: the light crowd set
  const capsule = (r: number, len: number): THREE.BufferGeometry => new THREE.CapsuleGeometry(r, len, lo ? 2 : 3, lo ? 6 : 10);
  return {
    head: new THREE.SphereGeometry(0.3, lo ? 10 : 16, lo ? 7 : 11),
    ball: new THREE.SphereGeometry(1, lo ? 6 : 9, lo ? 4 : 6),
    torso: capsule(0.2, 0.26),
    thigh: capsule(0.085, 0.36),
    shortLeg: capsule(0.09, 0.14),
    shin: capsule(0.065, 0.22),
    sleeve: capsule(0.068, 0.26),
    shortSleeve: capsule(0.075, 0.08),
    fore: capsule(0.055, 0.16),
    smile: new THREE.TorusGeometry(0.06, 0.013, 4, lo ? 6 : 10, Math.PI),
    ring: new THREE.TorusGeometry(0.15, 0.045, 5, lo ? 10 : 14),
    lens: new THREE.TorusGeometry(0.055, 0.01, 4, 10),
  };
}
const LO = geoSet(true);

/** Joint positions in the rest pose (person faces +z, feet at y=0). */
const JOINT: Record<Bone, [number, number, number]> = {
  body: [0, 0, 0], head: [0, 1.28, 0], legL: [0.11, 0.6, 0], legR: [-0.11, 0.6, 0], armL: [0.27, 1.07, 0], armR: [-0.27, 1.07, 0],
};

function describe(l: Look): Part[] {
  const G = LO;
  const lo = true;
  const p: Part[] = [];
  const add = (geo: THREE.BufferGeometry, color: number, bone: Bone, pos: [number, number, number], scale?: [number, number, number], rot?: [number, number, number]): void => { p.push({ geo, color, bone, pos, scale, rot }); };
  const shoe = l.shoe ?? 0xf4f1ea;
  // Torso and hips.
  add(G.torso, l.top, 'body', [0, 0.86, 0], [1, 1, 0.78]);
  add(G.ball, l.bottom, 'body', [0, 0.64, 0], [0.19, 0.1, 0.15]);
  if (l.outfit === 'hoodie') { add(G.ball, l.top, 'body', [0, 1.1, -0.13], [0.17, 0.12, 0.09]); add(G.ball, 0xf4f1ea, 'body', [0.05, 0.95, 0.165], [0.012, 0.06, 0.012]); add(G.ball, 0xf4f1ea, 'body', [-0.05, 0.95, 0.165], [0.012, 0.06, 0.012]); }
  if (l.outfit === 'shirt') { add(G.ball, 0xf4f1ea, 'body', [0, 1.07, 0.1], [0.12, 0.04, 0.07]); for (let i = 0; i < 3; i++) add(G.ball, 0xf4f1ea, 'body', [0, 0.98 - i * 0.1, 0.162], [0.015, 0.015, 0.01]); }
  if (l.outfit === 'tee') add(G.ball, 0xfff3d6, 'body', [0, 0.92, 0.158], [0.08, 0.06, 0.01]);
  if (l.scarf !== undefined) { add(G.ring, l.scarf, 'body', [0, 1.1, 0.01], [0.95, 0.95, 0.9], [Math.PI / 2, 0, 0]); add(G.ball, l.scarf, 'body', [0.12, 0.85, 0.14], [0.06, 0.2, 0.025], [0, 0, 0.15]); }
  // Legs and sneakers.
  for (const bone of ['legL', 'legR'] as const) {
    if (l.legs === 'shorts') { add(G.shortLeg, l.bottom, bone, [0, -0.12, 0]); add(G.shin, l.skin, bone, [0, -0.38, 0]); }
    else { add(G.thigh, l.bottom, bone, [0, -0.28, 0]); if (l.legs === 'track') add(G.ball, 0xf4f1ea, bone, [bone === 'legL' ? 0.08 : -0.08, -0.28, 0], [0.012, 0.22, 0.03]); }
    add(G.ball, shoe, bone, [0, -0.54, 0.04], [0.095, 0.07, 0.15]);
    add(G.ball, 0x3d3f4a, bone, [0, -0.59, 0.04], [0.09, 0.025, 0.145]);
  }
  // Arms with rounded hands.
  for (const bone of ['armL', 'armR'] as const) {
    if (l.outfit === 'tee') { add(G.shortSleeve, l.top, bone, [0, -0.08, 0]); add(G.fore, l.skin, bone, [0, -0.27, 0]); }
    else add(G.sleeve, l.top, bone, [0, -0.2, 0]);
    add(G.ball, l.skin, bone, [0, -0.44, 0.01], [0.065, 0.075, 0.06]);
  }
  // Head: neck, face, ears, eyes, smile, hair.
  add(G.ball, l.skin, 'head', [0, -0.04, 0], [0.08, 0.1, 0.08]);
  add(G.head, l.skin, 'head', [0, 0.26, 0]);
  for (const s of [-1, 1]) {
    add(G.ball, l.skin, 'head', [s * 0.29, 0.24, 0], [0.05, 0.07, 0.04]);
    add(G.ball, 0x24170f, 'head', [s * 0.1, 0.28, 0.272], [0.038, 0.05, 0.02]);
    if (!lo) add(G.ball, 0xffffff, 'head', [s * 0.1 + 0.012, 0.295, 0.288], [0.011, 0.011, 0.006]);
    if (!lo) add(G.ball, 0xe88a78, 'head', [s * 0.17, 0.19, 0.24], [0.045, 0.03, 0.015]);
    if (l.specs) add(G.lens, 0x2a2a2a, 'head', [s * 0.1, 0.28, 0.295]);
  }
  add(G.smile, 0x7a2b22, 'head', [0, 0.18, 0.282], undefined, [0, 0, Math.PI]);
  const style = l.hairStyle ?? 'short';
  if (style !== 'bald') {
    add(G.ball, l.hair, 'head', [0, 0.33, -0.035], [0.315, 0.27, 0.31]);
    add(G.ball, l.hair, 'head', [0.05, 0.49, 0.17], [0.2, 0.08, 0.12], [0.3, 0, -0.2]);
  } else add(G.ball, l.hair, 'head', [0, 0.26, -0.06], [0.305, 0.16, 0.27]);
  if (style === 'long') add(G.ball, l.hair, 'head', [0, 0.12, -0.12], [0.3, 0.34, 0.2]);
  if (style === 'bun') add(G.ball, l.hair, 'head', [0, 0.52, -0.2], [0.11, 0.1, 0.1]);
  return p;
}

const tint = new THREE.Color();
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
/** Part geometry with its colour baked in, gently lighter on top for a soft gradient. */
function bakePart(part: Part, outer: THREE.Matrix4): THREE.BufferGeometry {
  const g = part.geo.clone();
  g.deleteAttribute('uv');
  m4.compose(new THREE.Vector3(...part.pos), q.setFromEuler(e.set(...(part.rot ?? [0, 0, 0]))), new THREE.Vector3(...(part.scale ?? [1, 1, 1])));
  g.applyMatrix4(m4.premultiply(outer));
  const n = g.attributes.position!.count, norm = g.attributes.normal!, c = new Float32Array(n * 3);
  tint.setHex(part.color);
  for (let i = 0; i < n; i++) {
    const k = 0.9 + 0.14 * norm.getY(i);
    c[i * 3] = tint.r * k; c[i * 3 + 1] = tint.g * k; c[i * 3 + 2] = tint.b * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

export const skinMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });

export interface Pose { legs?: number; arms?: number; armL?: number; armR?: number }
/** Geometries for a static person at a spot (for the merged crowd). */
export function personGeometries(look: Look, x: number, y: number, z: number, turn = 0, pose: Pose = {}, size = 1): THREE.BufferGeometry[] {
  const place = new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(size, size, size)).setPosition(x, y, z);
  const bones: Record<Bone, number> = { body: 0, head: 0, legL: pose.legs ?? 0, legR: pose.legs ?? 0, armL: pose.armL ?? pose.arms ?? 0, armR: pose.armR ?? pose.arms ?? 0 };
  return describe(look).map((p) => {
    const joint = new THREE.Matrix4().makeRotationX(bones[p.bone]).setPosition(...JOINT[p.bone]);
    return bakePart(p, place.clone().multiply(joint));
  });
}
export function bakeCrowd(geos: THREE.BufferGeometry[]): THREE.Mesh {
  const m = new THREE.Mesh(mergeGeometries(geos), skinMaterial);
  geos.forEach((g) => g.dispose());
  m.receiveShadow = true;
  return m;
}

