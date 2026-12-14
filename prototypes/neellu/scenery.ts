import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bakeCrowd, personGeometries, type Look } from './characters';
import { createPlayer, type PlayerHandle } from '../../src/world/player';
import { actorGroup } from './actors';

/**
 * The street the staircase overlooks: road, traffic, shops, stalls, neighbours, clouds.
 * Everything that does not move is baked into ONE vertex-coloured mesh; each vehicle is
 * one mesh; clouds are one InstancedMesh. That keeps draw calls low on phones.
 */
export type Parts = THREE.BufferGeometry[];
const tint = new THREE.Color();

function part(list: Parts, geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number): void {
  tint.setHex(color);
  const n = geo.attributes.position!.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = tint.r; c[i * 3 + 1] = tint.g; c[i * 3 + 2] = tint.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  geo.deleteAttribute('uv');
  geo.translate(x, y, z);
  list.push(geo);
}
export const B = (l: Parts, w: number, h: number, d: number, c: number, x: number, y: number, z: number): void => part(l, new THREE.BoxGeometry(w, h, d), c, x, y, z);
const C = (l: Parts, r: number, h: number, c: number, x: number, y: number, z: number, seg = 12): void => part(l, new THREE.CylinderGeometry(r, r, h, seg), c, x, y, z);
const S = (l: Parts, r: number, c: number, x: number, y: number, z: number): void => part(l, new THREE.SphereGeometry(r, 8, 6), c, x, y, z);
/** A wheel lying across the x axis (vehicles drive along z). */
function W(l: Parts, r: number, x: number, y: number, z: number): void {
  const g = new THREE.CylinderGeometry(r, r, 0.16, 12);
  g.rotateZ(Math.PI / 2);
  part(l, g, 0x22201e, x, y, z);
}

const material = new THREE.MeshLambertMaterial({ vertexColors: true });
export function bake(list: Parts, shadows = false): THREE.Mesh {
  const m = new THREE.Mesh(mergeGeometries(list), material);
  list.forEach((g) => g.dispose());
  m.receiveShadow = true;
  m.castShadow = shadows;
  return m;
}

const GROUND = -0.7;
/** Everyday looks for the street; one scarf as the local touch. */
const LOOKS: Look[] = [
  { skin: 0x9b6a48, hair: 0x231d1a, top: 0x5a8fd6, bottom: 0x2f3a5a, outfit: 'tee', legs: 'jeans' },
  { skin: 0x7a5235, hair: 0x1d1714, top: 0xf6f1e6, bottom: 0x4a4f5a, outfit: 'shirt', legs: 'track', hairStyle: 'long', scarf: 0xe0a030 },
  { skin: 0xb5825a, hair: 0x2a1d14, top: 0x6fbf73, bottom: 0x8a6a48, outfit: 'hoodie', legs: 'shorts' },
  { skin: 0x6b4630, hair: 0x9a9a9a, top: 0xe8574a, bottom: 0x2f3a5a, outfit: 'shirt', legs: 'jeans', hairStyle: 'bald' },
  { skin: 0x9b6a48, hair: 0x231d1a, top: 0x8b6fd6, bottom: 0x3a3f4a, outfit: 'tee', legs: 'track', hairStyle: 'bun' },
];
const crowd: THREE.BufferGeometry[] = [];
/** A person facing the stairs (-x) at street level; riders sit with legs forward. */
function human(l: Parts, x: number, z: number, _shirt: number, i: number, sitting = false): void {
  const look = LOOKS[i % LOOKS.length]!;
  if (sitting) l.push(...personGeometries(look, x, GROUND + 0.2, z, Math.PI, { legs: -1.4, arms: -1.1 }, 0.75));
  else crowd.push(...personGeometries(look, x, GROUND, z, -Math.PI / 2 + (i % 3 - 1) * 0.4, { armR: i % 2 ? -0.5 : 0 }));
}

// ---- vehicles (local space, nose toward -z) ----
function auto(): Parts {
  const l: Parts = [];
  B(l, 1.2, 0.8, 1.9, 0x2f8f4e, 0, 0.75, 0.1);
  B(l, 1.3, 0.12, 2, 0xf2c94c, 0, 1.75, 0.15);
  B(l, 1.24, 0.85, 0.08, 0xf2c94c, 0, 1.3, -0.75);
  B(l, 1.0, 0.6, 0.06, 0x9fd3e6, 0, 1.35, -0.8);
  for (const x of [-0.6, 0.6]) B(l, 0.06, 0.9, 0.06, 0x222222, x, 1.3, 0.9);
  B(l, 0.5, 0.5, 0.5, 0x2f8f4e, 0, 0.6, -1.1);
  W(l, 0.28, 0, 0.28, -1.2); W(l, 0.28, -0.6, 0.28, 0.7); W(l, 0.28, 0.6, 0.28, 0.7);
  human(l, -0.15, -0.35 - 0, 0xffffff, 1, true);
  l.forEach((g) => g.translate(0, -GROUND, 0));
  return l;
}
function scooter(shirt: number, body: number): Parts {
  const l: Parts = [];
  B(l, 0.4, 0.35, 1.3, body, 0, 0.5, 0.1);
  B(l, 0.35, 0.8, 0.2, body, 0, 0.8, -0.55);
  B(l, 0.7, 0.06, 0.06, 0x333333, 0, 1.2, -0.55);
  W(l, 0.25, 0, 0.25, -0.6); W(l, 0.25, 0, 0.25, 0.6);
  human(l, 0, 0.15, shirt, 2, true);
  l.forEach((g) => g.translate(0, -GROUND + 0.15, 0));
  return l;
}
function bus(): Parts {
  const l: Parts = [];
  B(l, 2.3, 1.8, 8, 0xd2462f, 0, 1.4, 0);
  B(l, 2.32, 0.7, 7.4, 0x2b4a5e, 0, 1.75, 0.1);
  for (let z = -3.2; z <= 3.4; z += 1.1) B(l, 2.36, 0.72, 0.1, 0xf6e7c8, 0, 1.75, z);
  B(l, 2.34, 0.25, 8.02, 0xf6e7c8, 0, 0.75, 0);
  B(l, 2.3, 0.15, 8, 0xf2c94c, 0, 2.38, 0);
  B(l, 1.6, 0.3, 0.05, 0xffe9a8, 0, 2.15, -4.02);
  for (const z of [-2.8, 2.6]) { W(l, 0.45, -1.1, 0.45, z); W(l, 0.45, 1.1, 0.45, z); }
  return l;
}
function cycle(): Parts {
  const l: Parts = [];
  for (const z of [-0.5, 0.5]) { const t = new THREE.TorusGeometry(0.32, 0.04, 6, 14); t.rotateY(Math.PI / 2); part(l, t, 0x2a2a2a, 0, 0.32, z); }
  B(l, 0.06, 0.06, 1, 0x2a6fb5, 0, 0.6, 0);
  B(l, 0.06, 0.5, 0.06, 0x2a6fb5, 0, 0.55, 0.2);
  human(l, 0, 0.15, 0xe8574a, 3, true);
  l.forEach((g, i) => { if (i > 3) g.translate(0, 0.1, 0); g.translate(0, -GROUND, 0); });
  return l;
}
function tanker(): Parts {
  const l: Parts = [];
  B(l, 2, 1.7, 1.8, 0x2f6fb5, 0, 1.35, -3);
  B(l, 1.9, 0.7, 0.06, 0x9fd3e6, 0, 1.8, -3.92);
  B(l, 2, 0.3, 6.6, 0x333333, 0, 0.7, -0.1);
  const t = new THREE.CylinderGeometry(1, 1, 4.6, 16);
  t.rotateX(Math.PI / 2);
  part(l, t, 0x3d8fd6, 0, 1.85, 0.9);
  B(l, 2.04, 0.35, 3, 0xf6e7c8, 0, 1.85, 0.9);
  C(l, 0.25, 0.2, 0x2a2f33, 0, 2.9, 0.9);
  for (const z of [-3, 0, 2.4]) { W(l, 0.45, -1, 0.45, z); W(l, 0.45, 1, 0.45, z); }
  return l;
}

interface Mover { mesh: THREE.Mesh; speed: number }

export interface Street { update(dt: number, now: number): void }

export function buildStreet(scene: THREE.Scene, ramp: THREE.Texture): Street {
  const keepers: PlayerHandle[] = [];
  const KEEPERS = [
    { shirt: '#3f7fbf', trousers: '#2b3550', hairStyle: 'parted' as const, skin: '#a86f48', facialHair: 'moustache' as const },
    { shirt: '#f5f2ea', trousers: '#33415c', hairStyle: 'bun' as const, skin: '#8f5d3c', dupatta: '#d98a2b' },
    { shirt: '#2f8c72', trousers: '#4a4038', hairStyle: 'short' as const, skin: '#c08458', facialHair: 'beard' as const },
  ];
  const s: Parts = [];
  // Ground, footpath, road with dashes.
  B(s, 60, 0.2, 80, 0xd8c09a, 14, GROUND - 0.1, -14);
  B(s, 0.6, 0.12, 80, 0xc8b49a, 1.95, GROUND + 0.01, -14);
  B(s, 4.4, 0.06, 80, 0x55524f, 4.4, GROUND, -14);
  for (let z = 24; z > -54; z -= 3) B(s, 0.15, 0.02, 1.4, 0xf3e6c4, 4.2, GROUND + 0.04, z);
  B(s, 2.4, 0.12, 80, 0xc8b49a, 10.9, GROUND + 0.01, -14);

  // Shops and stalls between the stairs and the road, facing the staircase.
  const shops: [string, number, number, number][] = [
    ['KIRANA', 0x3d8f8a, 0xf2c14e, 1],
    ['TIFFIN', 0xe8574a, 0xfff3d6, -5],
    ['CHAI', 0xf29e38, 0x7a3b1e, -11],
  ];
  const signs: THREE.Mesh[] = [];
  shops.forEach(([name, colour, stripe, z], i) => {
    B(s, 2.2, 2.6, 3.4, i === 0 ? 0xf0d49a : 0xeac0a0, 12.5, GROUND + 1.3, z);
    B(s, 0.08, 1.4, 2.6, 0x3b2a20, 11.38, GROUND + 0.9, z);
    B(s, 0.5, 0.8, 2.6, 0x9b6a40, 11.1, GROUND + 0.4, z);
    for (let k = 0; k < 6; k++) { const a = new THREE.BoxGeometry(1.2, 0.06, 0.56); a.rotateZ(-0.35); part(s, a, k % 2 ? colour : stripe, 10.9, GROUND + 2.2, z - 1.4 + k * 0.56); }
    if (name === 'KIRANA') for (let k = 0; k < 8; k++) B(s, 0.3, 0.3, 0.3, [0xe8574a, 0xf2c14e, 0x5a8fd6, 0x6fbf73][k % 4]!, 11.1, GROUND + 0.95, z - 1.1 + k * 0.3);
    if (name === 'CHAI') { C(s, 0.2, 0.35, 0x9aa3a8, 11.1, GROUND + 1, z); C(s, 0.07, 0.15, 0xfff3d6, 11.1, GROUND + 0.88, z + 0.5); B(s, 0.4, 0.35, 1.6, 0x6b4a32, 10.1, GROUND + 0.18, z + 1.6); }
    if (name === 'TIFFIN') for (let k = 0; k < 3; k++) C(s, 0.18, 0.4, 0xc9ced2, 11.1, GROUND + 1, z - 0.6 + k * 0.6);
    const k = createPlayer(ramp, { ...KEEPERS[i]!, outfit: 'shirt', phase: i * 1.7 });
    const { root } = actorGroup(k.group, 0.85);
    root.position.set(10.3, GROUND, z - 0.6);
    k.place(0, 0, -1, 0);
    scene.add(root);
    keepers.push(k);
    human(s, 10.2, z + 0.6, [0xe8574a, 0xf2c14e, 0x8b6fd6][i]!, i + 1);
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 64;
    const g = cv.getContext('2d')!;
    g.fillStyle = `#${colour.toString(16).padStart(6, '0')}`; g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#fff6e0'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.fillText(name, 128, 46);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv) }));
    sign.position.set(11.38, GROUND + 2.75, z);
    sign.rotation.y = -Math.PI / 2;
    signs.push(sign);
  });
  // A chair-and-table crowd at the chai stall and a hand pump with a bucket queue.
  human(s, 10, -8.6, 0xf2c94c, 2, true);
  C(s, 0.07, 1.1, 0x3d6f6a, 10.7, GROUND + 0.55, 4.5);
  B(s, 0.6, 0.06, 0.08, 0x3d6f6a, 10.7, GROUND + 1.1, 4.3);
  C(s, 0.22, 0.3, 0x5a8fd6, 10.7, GROUND + 0.15, 3.9);
  C(s, 0.22, 0.3, 0xe8574a, 10.2, GROUND + 0.15, 3.4);
  human(s, 10.1, 2.9, 0xd96fa0, 1);

  // Neighbouring blocks across the road and up the hill: balconies, windows, Sintex tanks.
  const walls = [0xf4c7a1, 0xbfe0d0, 0xf6e2a0, 0xd9c2ec, 0xf2b8a8, 0xcfe3f0];
  const blocks: [number, number, number, number, number][] = [
    [19, 4, 8, 4, 0], [19, -6, 8, 6, 1], [19, -17, 9, 5, 2], [19, -29, 10, 7, 3], [8, -38, 10, 6, 4], [-4, -40, 9, 8, 5],
  ];
  for (const [x, z, w, floors, i] of blocks) {
    const h = floors * 2.2;
    B(s, 5, h, w, walls[i]!, x, GROUND + h / 2, z);
    const face = x > 10 ? x - 2.55 : x;
    for (let f = 0; f < floors; f++) {
      const y = GROUND + 1 + f * 2.2;
      for (let k = 0; k < Math.floor(w / 2.4); k++) {
        const wz = z - w / 2 + 1.4 + k * 2.4;
        if (x > 10) {
          B(s, 0.06, 0.9, 1, (f + k + i) % 5 === 0 ? 0xffd36b : 0x4b9aa0, face, y + 0.2, wz);
          if (f > 0 && k % 2 === 0) { B(s, 0.9, 0.1, 2.2, 0xe9dccb, face - 0.45, y - 0.55, wz + 0.4); B(s, 0.05, 0.5, 2.2, 0x6d7276, face - 0.88, y - 0.25, wz + 0.4); B(s, 0.04, 0.35, 0.4, [0xe8574a, 0xf2c14e, 0x5a8fd6][(f + k) % 3]!, face - 0.86, y - 0.2, wz); }
        } else {
          B(s, 1, 0.9, 0.06, (f + k + i) % 5 === 0 ? 0xffd36b : 0x4b9aa0, x - w / 2 + 1.4 + k * 2.4, y + 0.2, z + 2.55);
        }
      }
    }
    C(s, 0.55, 1.1, 0x2a2f33, x + 1, GROUND + h + 0.55, z + 1, 14);
    if (i % 2) C(s, 0.5, 1, 0x2a2f33, x - 1, GROUND + h + 0.5, z - 1.5, 14);
    B(s, 5.1, 0.25, w + 0.1, 0xffffff, x, GROUND + h, z);
  }
  // Coconut palms and a neem tree for colour.
  for (const [x, z] of [[16, 8], [16.5, -11], [16.5, -24], [16, -2]] as const) {
    C(s, 0.15, 3.5, 0x8a6a48, x, GROUND + 1.75, z, 6);
    S(s, 1.1, 0x5e9e4e, x, GROUND + 3.8, z);
    S(s, 0.8, 0x74b35c, x + 0.6, GROUND + 3.5, z + 0.4);
  }
  const statics = bake(s);
  scene.add(statics);
  scene.add(bakeCrowd(crowd.splice(0)));
  signs.forEach((m) => scene.add(m));

  // Traffic: two lanes along the road, each vehicle a single mesh.
  const movers: Mover[] = [];
  const add = (parts: Parts, lane: number, z: number, speed: number): void => {
    const m = bake(parts);
    m.position.set(lane, GROUND, z);
    if (speed > 0) m.rotation.y = Math.PI;
    scene.add(m);
    movers.push({ mesh: m, speed });
  };
  add(auto(), 3.3, -4, -3.2);
  add(scooter(0x6fbf73, 0xe8574a), 3.3, -20, -4.5);
  add(tanker(), 3.3, 14, -2.2);
  add(bus(), 5.4, -26, 2.6);
  add(auto(), 5.4, 6, 3.4);
  add(scooter(0xffffff, 0x5a8fd6), 5.4, -12, 4.8);
  add(cycle(), 5.4, -36, 1.6);
  add(scooter(0xf2c14e, 0x6fbf73), 3.3, -34, -3.8);
  add(auto(), 5.4, -16, 2.9);

  // Clouds: one InstancedMesh of puffs.
  const PUFFS = [[0, 0, 1.6], [1.6, -0.3, 1.2], [-1.6, -0.35, 1.1], [0.6, 0.7, 1.1], [-0.7, 0.5, 0.9]];
  const homes = [[6, 15, -14], [-8, 17, -30], [16, 16, -34], [26, 14, -10], [-2, 19, -48], [12, 20, -50]];
  const cloudMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xf6e6d6, emissiveIntensity: 0.55, fog: false }), PUFFS.length * homes.length);
  scene.add(cloudMesh);
  const tmp = new THREE.Object3D();
  const clouds = homes.map(([x, y, z]) => ({ x: x!, y: y!, z: z!, s: 0.9 + Math.random() * 0.8 }));
  const placeClouds = (): void => {
    let k = 0;
    for (const c of clouds) for (const [dx, dy, r] of PUFFS) {
      tmp.position.set(c.x + dx! * c.s * 1.3, c.y + dy! * c.s, c.z);
      tmp.scale.set(r! * c.s * 1.4, r! * c.s, r! * c.s);
      tmp.updateMatrix();
      cloudMesh.setMatrixAt(k++, tmp.matrix);
    }
    cloudMesh.instanceMatrix.needsUpdate = true;
  };
  placeClouds();

  return {
    update(dt: number, now: number): void {
      keepers.forEach((k, i) => { k.gesture(0.5 + Math.sin(now / 700 + i * 2) * 0.4, 0); k.bob(null); });
      for (const v of movers) {
        v.mesh.position.z += v.speed * dt;
        if (v.mesh.position.z < -56) v.mesh.position.z = 26;
        if (v.mesh.position.z > 26) v.mesh.position.z = -56;
      }
      for (const [i, c] of clouds.entries()) { c.x += dt * (0.25 + i * 0.06); if (c.x > 34) c.x = -24; }
      placeClouds();
    },
  };
}
