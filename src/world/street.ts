/**
 * The main street and landmark places, dressed: shops, signs, poles and wires,
 * scooters, stalls, bunting and place-specific architecture. Built from code
 * geometry with no downloaded assets. View only.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createKit } from './kit';
import { addGroundWear } from './groundDetail';
import {
  AUTO_STANDS,
  CHAI_BENCH,
  MILK_CANS,
  PLACES,
  POTS,
  SCOOTERS,
  SHOPS,
  STREET_OBSTACLES,
  STREET_POLES,
  type Place,
  type PlaceId,
  type Shop,
} from './map';

type Kit = ReturnType<typeof createKit>;

const GOODS = ['#e4572e', '#f3a712', '#3b8ea5', '#5b8c5a', '#c2417a', '#f1e9d2'];
const pick = <T>(list: T[], i: number): T => list[((i % list.length) + list.length) % list.length]!;

/** Pyramid roof height matching townScene.ts. */
function roofY(p: Place, dx: number, dz: number): number {
  const roofH = Math.max(2.4, Math.min(p.w, p.d) * 0.42);
  const halfW = (p.w * 1.12) / 2;
  const halfD = (p.d * 1.12) / 2;
  return p.h + roofH * Math.max(0, 1 - Math.max(Math.abs(dx) / halfW, Math.abs(dz) / halfD));
}

/** One shop with a home upstairs. `face` is +1 when its front looks south. */
function shopHouse(kit: Kit, shop: Shop, index: number): void {
  const { x, z, w, d, color } = shop;
  const face = z < 0 ? 1 : -1;
  const front = z + (face * d) / 2;
  const out = (n: number) => front + face * n;
  const upper = index % 3 === 0 ? 5.4 : index % 3 === 1 ? 4.2 : 3.2;

  kit.box(w, 3.2, d, color, x, 1.6, z);
  kit.box(w - 0.3, upper, d - 0.3, pick(['#f2d7b6', '#cfe0dc', '#f0c4b4', '#e6dfa8', '#d8cdea'], index), x, 3.2 + upper / 2, z);
  // Parapet, water tank and a roof hut.
  const top = 3.2 + upper;
  kit.box(w, 0.3, d, '#b9a58c', x, top + 0.15, z);
  kit.add(new THREE.CylinderGeometry(0.65, 0.65, 1.1, 10).translate(x - w * 0.25, top + 0.85, z), index % 2 ? '#2f2f35' : '#4a6d8c');
  if (index % 2) kit.box(1.5, 1.2, 1.4, '#d9b38c', x + w * 0.22, top + 0.9, z);

  // Shop opening, shelves and counter.
  kit.box(w - 0.8, 2.3, 0.12, '#3a2e2a', x, 1.25, out(0.03));
  for (let row = 0; row < 3; row++) {
    kit.box(w - 1.1, 0.07, 0.3, '#a9825a', x, 0.9 + row * 0.55, out(0.12), false);
    for (let i = 0; i < Math.floor((w - 1.3) / 0.45); i++) {
      const tall = 0.2 + ((i + row + index) % 3) * 0.07;
      kit.box(0.28, tall, 0.2, pick(GOODS, i * 2 + row + index), x - (w - 1.3) / 2 + 0.2 + i * 0.45, 0.95 + row * 0.55 + tall / 2, out(0.18), false);
    }
  }
  kit.box(w * 0.55, 0.85, 0.55, '#8a5a3b', x - w * 0.12, 0.42, out(0.55));
  for (let i = 0; i < 3; i++) kit.box(0.5, 0.35 + (i % 2) * 0.2, 0.5, pick(GOODS, index + i), x + w * 0.28, 0.2 + i * 0.01, out(0.55 + i * 0.45));

  // Striped awning under the sign.
  const stripes = 8;
  const each = w / stripes;
  const stripe = pick(['#c23f38', '#1f7a6d', '#d9822b', '#3d5a99'], index);
  for (let i = 0; i < stripes; i++) {
    kit.add(new THREE.BoxGeometry(each, 0.08, 1.3).rotateX(face * 0.36).translate(x - w / 2 + each * (i + 0.5), 2.55, out(0.62)), i % 2 ? '#f7efdc' : stripe, i === 0 || i === stripes - 1);
  }

  // Upstairs windows with shutters, a balcony and its rail.
  for (const side of [-1, 1]) {
    const wx = x + side * w * 0.24;
    kit.box(1.2, 1.3, 0.1, '#33506b', wx, 4.7, out(-0.1));
    for (const s of [-1, 1]) kit.box(0.34, 1.34, 0.08, stripe, wx + s * 0.8, 4.7, out(-0.06));
    kit.box(0.06, 1.3, 0.04, '#f7efdc', wx, 4.7, out(-0.02), false);
  }
  if (upper > 3.5) {
    kit.box(w - 0.4, 0.14, 0.9, '#b9a58c', x, 3.45, out(0.3));
    kit.box(w - 0.4, 0.08, 0.08, '#3d4a5c', x, 4.15, out(0.72));
    for (let i = 0; i <= 8; i++) kit.box(0.06, 0.65, 0.06, '#3d4a5c', x - (w - 0.5) / 2 + (i * (w - 0.5)) / 8, 3.8, out(0.72), false);
    // Washing hung out to dry.
    for (let i = 0; i < 3; i++) kit.box(0.5, 0.55, 0.04, pick(GOODS, index + i * 2), x - w * 0.25 + i * 0.62, 3.82, out(0.8));
  }
  if (upper > 5) kit.box(1.1, 1.1, 0.1, '#33506b', x, 7.3, out(-0.1));
}

/** A painted board with the shop's name. */
function signBoard(shop: Shop, index: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = pick(['#fbe8a6', '#1f4e79', '#f7efdc', '#a62c2b'], index);
    g.fillRect(0, 0, 512, 96);
    g.strokeStyle = '#27304a';
    g.lineWidth = 8;
    g.strokeRect(4, 4, 504, 88);
    g.fillStyle = index % 2 ? '#fff7e0' : '#27304a';
    g.font = 'bold 46px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(shop.name, 256, 50, 470);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const geometry = new THREE.PlaneGeometry(shop.w - 0.5, 0.85);
  const material = new THREE.MeshBasicMaterial({ map: texture });
  const mesh = new THREE.Mesh(geometry, material);
  const face = shop.z < 0 ? 1 : -1;
  mesh.position.set(shop.x, 3.02, shop.z + face * (shop.d / 2 + 0.12));
  if (face < 0) mesh.rotation.y = Math.PI;
  return { mesh, dispose: () => [texture, geometry, material].forEach((r) => r.dispose()) };
}

function scooter(kit: Kit, x: number, z: number, color: string, turn: number, cargoColor?: string): void {
  const place = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(x, 0, z);
  for (const end of [-0.55, 0.55]) kit.add(place(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 12).rotateX(Math.PI / 2).translate(end, 0.28, 0)), '#24242b');
  kit.add(place(new THREE.BoxGeometry(0.75, 0.42, 0.36).translate(-0.28, 0.55, 0)), color);
  kit.add(place(new THREE.BoxGeometry(0.6, 0.12, 0.32).translate(-0.3, 0.82, 0)), '#2f2a28');
  kit.add(place(new THREE.BoxGeometry(0.16, 0.85, 0.34).rotateZ(-0.28).translate(0.45, 0.72, 0)), color);
  kit.add(place(new THREE.BoxGeometry(0.1, 0.1, 0.6).translate(0.58, 1.18, 0)), '#3d4a5c');
  if (cargoColor) kit.add(place(new THREE.BoxGeometry(0.48, 0.44, 0.44).translate(-0.42, 1.12, 0)), cargoColor);
}

/** A cardboard parcel carton with pale tape and optional red return label. */
function parcelBox(kit: Kit, w: number, h: number, d: number, x: number, y: number, z: number, returnTag = false): void {
  kit.box(w, h, d, '#c99a63', x, y, z);
  kit.box(w * 0.24, h + 0.015, d + 0.015, '#efe2c4', x, y, z, false);
  if (returnTag) kit.box(w * 0.28, h * 0.28, 0.02, '#d9573f', x + w * 0.2, y, z + d / 2 + 0.01, false);
}

/** A parked campus bicycle built out of thin frames and wheels. */
function bicycle(kit: Kit, x: number, z: number, color: string, yaw: number): void {
  const at = (g: THREE.BufferGeometry) => g.rotateY(yaw).translate(x, 0, z);
  for (const wx of [-0.38, 0.38]) {
    kit.add(at(new THREE.TorusGeometry(0.24, 0.032, 6, 12).translate(wx, 0.26, 0)), '#24242b', false);
  }
  kit.add(at(new THREE.BoxGeometry(0.52, 0.05, 0.05).rotateZ(0.24).translate(0, 0.46, 0)), color, false);
  kit.add(at(new THREE.BoxGeometry(0.05, 0.44, 0.05).rotateZ(-0.28).translate(0.26, 0.5, 0)), color, false);
  kit.add(at(new THREE.BoxGeometry(0.05, 0.36, 0.05).rotateZ(0.22).translate(-0.14, 0.46, 0)), color, false);
  kit.add(at(new THREE.BoxGeometry(0.05, 0.05, 0.34).translate(0.32, 0.72, 0)), '#3d4a5c', false);
  kit.add(at(new THREE.BoxGeometry(0.18, 0.05, 0.1).translate(-0.18, 0.65, 0)), '#4a2f22', false);
}

/** College: portico columns, pediment with crest, clock cupola, flagpole, notice board & bikes. */
function dressCollege(kit: Kit, p: Place): void {
  const south = p.z + p.d / 2;
  const east = p.x + p.w / 2;
  const stone = '#f3ead3';
  const trim = '#e2d4b5';

  // Stone plinth, floor band and eaves cornice.
  kit.box(p.w + 0.16, 0.62, p.d + 0.16, trim, p.x, 0.31, p.z);
  kit.box(p.w + 0.2, 0.2, p.d + 0.2, stone, p.x, 5.05, p.z);
  kit.box(p.w + 0.28, 0.24, p.d + 0.28, stone, p.x, p.h - 0.12, p.z);

  // Portico columns strictly outside the road kerb [-8.725, -3.275], plus doorway pilasters.
  for (const sx of [-1, 1]) {
    const colX = p.x + sx * 2.95;
    const colZ = south + 0.55;
    kit.box(0.44, 0.46, 0.44, trim, colX, 0.23, colZ);
    kit.cyl(0.15, 0.17, 2.55, stone, colX, 1.72, colZ, 10);
    kit.box(0.42, 0.22, 0.42, trim, colX, 3.1, colZ);
    kit.box(0.24, 3.05, 0.16, stone, p.x + sx * 1.35, 1.525, south + 0.08);
    // Warm brass entry lamps.
    kit.box(0.16, 0.24, 0.16, '#fbe8a6', p.x + sx * 1.15, 2.45, south + 0.18);
  }

  // Architrave & triangular pediment high above the road.
  kit.box(6.4, 0.54, 0.86, stone, p.x, 3.48, south + 0.36);
  const tri = new THREE.Shape().moveTo(-3.25, 0).lineTo(3.25, 0).lineTo(0, 0.95).closePath();
  kit.add(new THREE.ExtrudeGeometry(tri, { depth: 0.9, bevelEnabled: false }).translate(p.x, 3.74, south - 0.08), trim);
  kit.add(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 12).rotateX(Math.PI / 2).translate(p.x, 4.12, south + 0.84), '#1f4e79');
  kit.add(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 10).rotateX(Math.PI / 2).translate(p.x, 4.12, south + 0.85), '#e3b24b', false);

  // Rooftop clock cupola sitting inside the south roof slope.
  const cupZ = p.z + 1.6;
  kit.box(1.9, 2.75, 1.9, stone, p.x, 10.72, cupZ);
  for (const [fx, fz, rotY] of [[0, 0.97, 0], [0.97, 0, Math.PI / 2]] as const) {
    const face = (g: THREE.BufferGeometry) => g.rotateY(rotY).translate(p.x + fx, 11.52, cupZ + fz);
    kit.add(face(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 14).rotateX(Math.PI / 2)), '#27304a');
    kit.add(face(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 14).rotateX(Math.PI / 2)), '#fbf6ea', false);
    kit.add(face(new THREE.BoxGeometry(0.05, 0.22, 0.03).translate(0, 0.09, 0.06)), '#27304a', false);
    kit.add(face(new THREE.BoxGeometry(0.16, 0.04, 0.03).translate(0.07, 0, 0.06)), '#27304a', false);
  }
  kit.add(new THREE.ConeGeometry(1.42, 0.8, 4).rotateY(Math.PI / 4).translate(p.x, 12.48, cupZ), '#44627d');
  kit.sphere(0.11, '#e3b24b', p.x, 12.95, cupZ, 1, 1, 1, false);

  // Campus flagpole on east roof corner.
  const flagBase = roofY(p, 3.6, 1.6);
  kit.cyl(0.05, 0.06, 2.2, '#cfd6de', p.x + 3.6, flagBase + 0.9, p.z + 1.6, 8);
  kit.box(0.85, 0.48, 0.05, '#0e6f73', p.x + 4.02, flagBase + 1.72, p.z + 1.6);
  kit.box(0.28, 0.48, 0.06, '#e3b24b', p.x + 3.74, flagBase + 1.72, p.z + 1.6, false);

  // West flank: campus notice board (off road, within 0.75 of south wall).
  const nx = p.x - 4.1;
  const nz = south + 0.72;
  for (const dx of [-0.58, 0.58]) kit.box(0.1, 2.05, 0.1, '#6b442c', nx + dx, 1.02, nz);
  kit.box(1.36, 0.9, 0.1, '#6b442c', nx, 1.55, nz);
  kit.box(1.16, 0.74, 0.12, '#c89b67', nx, 1.55, nz, false);
  kit.box(1.46, 0.12, 0.28, '#4a3224', nx, 2.05, nz);
  for (const [fx, fy, col] of [[-0.36, 1.7, '#fbf3df'], [0.02, 1.65, '#d9573f'], [0.35, 1.72, '#3b8ea5'], [-0.15, 1.38, '#e3a92f']] as const) {
    kit.box(0.22, 0.24, 0.03, col, nx + fx, fy, nz + 0.07, false);
  }

  // East flank: bicycle rack & 2 student bikes (off road, within 1.3 of south wall).
  const rx = p.x + 4.15;
  const rz = south + 0.62;
  kit.box(1.5, 0.08, 0.45, '#546170', rx, 0.04, rz);
  for (const hx of [-0.4, 0.4]) kit.add(new THREE.TorusGeometry(0.24, 0.028, 6, 10, Math.PI).rotateY(Math.PI / 2).translate(rx + hx, 0.06, rz), '#546170', false);
  bicycle(kit, rx - 0.4, rz + 0.06, '#d9573f', Math.PI / 2 + 0.12);
  bicycle(kit, rx + 0.4, rz + 0.06, '#3b8ea5', Math.PI / 2 - 0.1);

  // East wall courtyard bench & terracotta shrubs.
  kit.box(0.6, 0.12, 2.1, '#8a5a3b', east + 0.72, 0.56, p.z);
  for (const bz of [-0.85, 0.85]) kit.box(0.5, 0.5, 0.12, '#d8cbb0', east + 0.72, 0.25, p.z + bz);
  for (const sz of [-1.95, 1.95]) {
    kit.cyl(0.3, 0.22, 0.48, '#b5623c', east + 0.62, 0.24, p.z + sz, 8);
    kit.add(new THREE.IcosahedronGeometry(0.42, 0).translate(east + 0.62, 0.78, p.z + sz), '#3f8a52');
  }
}

/** Investor office: brass fins, glass canopy, rupee crest, rooftop skylight & solar array. */
function dressInvestor(kit: Kit, p: Place): void {
  const south = p.z + p.d / 2;
  const east = p.x + p.w / 2;
  const slate = '#364152';
  const brass = '#d8a948';
  const glass = '#4b859e';

  // Granite plinth, fascia and vertical fins.
  kit.box(p.w + 0.16, 0.72, p.d + 0.16, slate, p.x, 0.36, p.z);
  kit.box(p.w + 0.24, 0.28, p.d + 0.24, slate, p.x, p.h - 0.14, p.z);
  for (const sx of [-1, 1]) {
    kit.box(0.22, p.h - 0.9, 0.22, brass, p.x + sx * 1.75, p.h / 2 + 0.22, south + 0.08);
    kit.box(0.22, p.h - 0.9, 0.22, slate, east + 0.08, p.h / 2 + 0.22, p.z + sx * 0.9);
  }

  // Cantilevered glass-and-brass entrance canopy above Road 5.
  kit.box(4.6, 0.32, 1.3, slate, p.x, 3.26, south + 0.65);
  kit.box(4.3, 0.08, 1.05, glass, p.x, 3.43, south + 0.65, false);
  for (const sx of [-1, 1]) {
    const x = p.x + sx * 1.85;
    kit.line(new THREE.Vector3(x, 3.42, south + 1.15), new THREE.Vector3(x, 4.35, south + 0.05));
    kit.box(0.18, 0.18, 0.14, brass, x, 4.35, south + 0.07);
  }

  // 2nd-floor glass executive balcony.
  kit.box(3.5, 0.16, 0.82, slate, p.x, 5.05, south + 0.41);
  kit.box(3.4, 0.7, 0.08, glass, p.x, 5.48, south + 0.78);
  kit.box(3.5, 0.08, 0.1, brass, p.x, 5.86, south + 0.78);

  // Embossed rupee medallion above the canopy.
  const rz = south + 0.12;
  kit.add(new THREE.CylinderGeometry(0.56, 0.56, 0.1, 16).rotateX(Math.PI / 2).translate(p.x, 4.3, rz), slate);
  kit.add(new THREE.CylinderGeometry(0.46, 0.46, 0.12, 16).rotateX(Math.PI / 2).translate(p.x, 4.3, rz + 0.01), '#fbf3df', false);
  kit.box(0.44, 0.07, 0.06, brass, p.x, 4.52, rz + 0.08, false);
  kit.box(0.44, 0.07, 0.06, brass, p.x, 4.38, rz + 0.08, false);
  kit.box(0.08, 0.28, 0.06, brass, p.x + 0.08, 4.38, rz + 0.08, false);
  kit.box(0.28, 0.07, 0.06, brass, p.x - 0.02, 4.24, rz + 0.08, false);
  kit.add(new THREE.BoxGeometry(0.08, 0.34, 0.06).rotateZ(0.58).translate(p.x - 0.01, 4.1, rz + 0.08), brass, false);

  // Rooftop glass skylight prism + solar panel banks + AC unit.
  kit.box(2.4, 1.3, 2.0, slate, p.x, 11.2, p.z);
  kit.add(new THREE.ConeGeometry(1.55, 0.75, 4).rotateY(Math.PI / 4).scale(1.14, 1, 0.96).translate(p.x, 12.2, p.z), glass);
  for (const dz of [-1.2, 1.2]) {
    const sy = roofY(p, 2.4, dz);
    kit.add(new THREE.BoxGeometry(1.4, 0.1, 1.1).rotateZ(-0.54).translate(p.x + 2.35, sy + 0.2, p.z + dz), '#cfd6de');
    kit.add(new THREE.BoxGeometry(1.25, 0.12, 0.95).rotateZ(-0.54).translate(p.x + 2.37, sy + 0.23, p.z + dz), '#203c5c', false);
  }
  kit.box(1.1, 0.75, 1.1, '#b8c2cc', p.x - 2.3, roofY(p, -2.3, -1.1) + 0.25, p.z - 1.1);

  // Flanking topiary planters & brass bollard lights (off Road 5, within 0.8 of south wall).
  for (const sx of [-1, 1]) {
    const fx = p.x + sx * 3.7;
    const fz = south + 0.7;
    kit.box(0.8, 0.55, 0.8, slate, fx, 0.275, fz);
    kit.add(new THREE.ConeGeometry(0.36, 1.05, 8).translate(fx, 1.08, fz), '#3d7a4f');
    kit.cyl(0.06, 0.07, 0.85, slate, p.x + sx * 3.05, 0.425, south + 0.68, 8);
    kit.sphere(0.11, '#fbe79f', p.x + sx * 3.05, 0.9, south + 0.68, 1, 1, 1, false);
  }

  // East wall pitch table & chairs (within 1.15 of east wall).
  kit.box(1.1, 0.1, 2.2, slate, east + 0.62, 0.05, p.z);
  kit.cyl(0.05, 0.05, 0.72, brass, east + 0.62, 0.44, p.z, 8);
  kit.cyl(0.42, 0.42, 0.07, glass, east + 0.62, 0.82, p.z, 12);
  for (const cz of [-0.72, 0.72]) {
    kit.box(0.42, 0.08, 0.42, '#c99b67', east + 0.62, 0.46, p.z + cz);
    kit.box(0.42, 0.4, 0.08, '#c99b67', east + 0.62, 0.68, p.z + cz + Math.sign(cz) * 0.18);
  }
}

/** Workshop: north roll-up shutter bay, hoist crane, roof vent & chimney, east supply yard. */
function dressWorkshop(kit: Kit, p: Place): void {
  const north = p.z - p.d / 2;
  const south = p.z + p.d / 2;
  const east = p.x + p.w / 2;
  const steel = '#505e6b';
  const slat = '#738494';
  const hazard = '#e8ac2e';

  // North road-facing roll-up shutter bay.
  kit.box(2.9, 2.85, 0.18, steel, p.x, 1.425, north - 0.06);
  kit.box(2.5, 2.55, 0.12, '#252a32', p.x, 1.275, north - 0.08, false);
  for (let i = 0; i < 6; i++) kit.box(2.48, 0.22, 0.16, slat, p.x, 1.25 + i * 0.24, north - 0.1);
  // Safety hazard lintel above the shutter.
  kit.box(2.94, 0.26, 0.24, hazard, p.x, 2.86, north - 0.08);
  for (let i = -2; i <= 2; i++) kit.box(0.24, 0.28, 0.26, '#27304a', p.x + i * 0.56, 2.86, north - 0.08, false);

  // Corrugated tin awning (north) + fascia board for sign.
  for (let i = 0; i < 9; i++) {
    const ax = p.x - 2.0 + i * 0.5;
    kit.add(new THREE.BoxGeometry(0.48, 0.08, 0.96).rotateX(-0.24).translate(ax, 3.36, north - 0.52), i % 2 ? '#7c8d9b' : '#647583', i === 0 || i === 8);
  }
  kit.box(4.2, 0.54, 0.12, '#3c4752', p.x, 3.26, north - 1.02);

  // Projecting red-orange hoist I-beam + hanging pulley & hook.
  kit.box(0.26, 0.26, 1.15, '#c84b31', p.x, 4.65, north - 0.56);
  kit.add(new THREE.BoxGeometry(0.18, 0.6, 0.18).rotateX(0.65).translate(p.x, 4.35, north - 0.26), '#c84b31');
  kit.cyl(0.12, 0.12, 0.14, '#3d4a5c', p.x, 4.46, north - 1.0, 10);
  kit.line(new THREE.Vector3(p.x, 4.38, north - 1.0), new THREE.Vector3(p.x, 3.72, north - 1.0));
  kit.sphere(0.08, '#cfd6de', p.x, 3.68, north - 1.0, 1, 1.3, 1, false);

  // Rooftop clerestory skylight monitor, exhaust stack & turbine vent.
  kit.box(4.6, 1.8, 1.6, '#5c6d7a', p.x, 10.3, p.z);
  kit.box(4.2, 0.45, 1.68, '#74a7ba', p.x, 10.72, p.z);
  const stackY = roofY(p, 2.8, -1.4);
  kit.cyl(0.22, 0.26, 1.75, '#7e8992', p.x + 2.8, stackY + 0.6, p.z - 1.4, 10);
  kit.add(new THREE.ConeGeometry(0.42, 0.28, 10).translate(p.x + 2.8, stackY + 1.58, p.z - 1.4), '#5c6d7a');
  const ventY = roofY(p, -2.5, -1.6);
  kit.cyl(0.32, 0.36, 0.45, '#8e9ba6', p.x - 2.5, ventY + 0.15, p.z - 1.6, 10);
  kit.sphere(0.38, '#b4c0ca', p.x - 2.5, ventY + 0.58, p.z - 1.6, 1, 0.85, 1, false);

  // North flanks (off Road 4 kerb [-8.725, -3.275]): industrial drums & workbench.
  for (const [dx, col] of [[-4.05, '#3b73a8'], [-3.45, '#c85a32']] as const) {
    kit.cyl(0.3, 0.3, 0.92, col, p.x + dx, 0.46, north - 0.55, 10);
    kit.cyl(0.32, 0.32, 0.06, '#27304a', p.x + dx, 0.28, north - 0.55, 10, false);
    kit.cyl(0.32, 0.32, 0.06, '#27304a', p.x + dx, 0.72, north - 0.55, 10, false);
  }
  // North-east workbench with vise.
  const wx = p.x + 3.65;
  const wz = north - 0.52;
  kit.box(1.4, 0.1, 0.65, '#8a5a3b', wx, 0.86, wz);
  for (const lx of [-0.58, 0.58]) kit.box(0.1, 0.82, 0.55, steel, wx + lx, 0.41, wz);
  kit.box(0.24, 0.22, 0.26, '#3b73a8', wx - 0.32, 1.02, wz);
  kit.box(0.4, 0.12, 0.35, '#c9d1d8', wx + 0.25, 0.97, wz);

  // East wall galvanized duct (between windows at z=18) + steel blank pallets & hand truck.
  kit.cyl(0.22, 0.22, 6.4, '#9aa6b2', east + 0.22, 4.9, p.z, 10);
  kit.box(0.55, 0.6, 0.3, '#505e6b', east + 0.16, 1.8, p.z);
  kit.box(0.95, 0.14, 1.3, '#a9825a', east + 0.58, 0.07, p.z - 1.2);
  for (const dz of [-0.32, 0.25]) kit.cyl(0.22, 0.22, 0.45, '#c9d1d8', east + 0.56, 0.36, p.z - 1.2 + dz, 10);
  kit.cyl(0.22, 0.22, 0.45, '#d9822b', east + 0.56, 0.81, p.z - 1.2, 10);
  // Leaning red hand-truck at east wall.
  kit.add(new THREE.BoxGeometry(0.1, 1.15, 0.44).rotateZ(-0.22).translate(east + 0.58, 0.62, p.z + 1.4), '#c84b31');
  kit.box(0.45, 0.08, 0.44, steel, east + 0.75, 0.16, p.z + 1.4);

  // South wall secondary bay, sign fascia & compressor (facing Overview).
  kit.box(2.5, 2.5, 0.14, steel, p.x, 1.25, south + 0.07);
  kit.box(2.2, 2.2, 0.16, slat, p.x, 1.1, south + 0.08);
  kit.box(4.2, 0.54, 0.1, '#3c4752', p.x, 3.15, south + 0.07);
  kit.cyl(0.26, 0.26, 0.9, '#3b8ea5', p.x - 2.1, 0.52, south + 0.55, 10);
  kit.box(0.4, 0.24, 0.4, steel, p.x - 2.1, 0.2, south + 0.55);
}

/** Courier & returns: north dispatch hatch, red postbox, parcel stacks, delivery scooter & roof box emblem. */
function dressCourier(kit: Kit, p: Place): void {
  const north = p.z - p.d / 2;
  const south = p.z + p.d / 2;
  const east = p.x + p.w / 2;
  const teal = '#2b6773';
  const amber = '#e89c31';

  // North dispatch door (left) & open returns hatch (right).
  kit.box(1.35, 2.5, 0.14, '#fbf3df', p.x - 1.0, 1.25, north - 0.05);
  kit.box(1.08, 2.26, 0.18, '#3f6f82', p.x - 1.0, 1.15, north - 0.06);
  kit.box(1.95, 1.38, 0.14, '#fbf3df', p.x + 0.95, 1.68, north - 0.05);
  kit.box(1.72, 1.15, 0.16, '#2b3640', p.x + 0.95, 1.68, north - 0.06, false);
  kit.box(2.05, 0.12, 0.34, '#8a5a3b', p.x + 0.95, 1.0, north - 0.14);
  kit.box(0.32, 0.1, 0.26, '#3b8ea5', p.x + 0.55, 1.11, north - 0.15);
  parcelBox(kit, 0.38, 0.26, 0.32, p.x + 1.25, 1.19, north - 0.15, true);

  // Striped teal-and-amber loading canopy + north sign backing.
  const stripes = 9;
  const each = 4.6 / stripes;
  for (let i = 0; i < stripes; i++) {
    kit.add(
      new THREE.BoxGeometry(each, 0.08, 1.2).rotateX(-0.28).translate(p.x - 2.3 + each * (i + 0.5), 3.06, north - 0.6),
      i % 2 ? amber : teal,
      i === 0 || i === stripes - 1,
    );
  }
  kit.box(4.3, 0.54, 0.1, teal, p.x, 2.92, north - 1.22);

  // North-west flank: Indian red pillar postbox (off Road 6 kerb).
  const px = p.x - 3.65;
  const pz = north - 0.72;
  kit.cyl(0.24, 0.26, 1.1, '#c93b32', px, 0.55, pz, 12);
  kit.cyl(0.26, 0.26, 0.14, '#fbf3df', px, 0.82, pz, 12, false);
  kit.box(0.28, 0.08, 0.08, '#27304a', px, 0.96, pz - 0.23, false);
  kit.sphere(0.26, '#c93b32', px, 1.1, pz, 1, 0.72, 1, false);

  // North-east flank: pallet of taped return parcels (off Road 6 kerb).
  const nx = p.x + 3.55;
  const nz = north - 0.65;
  kit.box(1.3, 0.12, 0.9, '#a9825a', nx, 0.06, nz);
  parcelBox(kit, 0.52, 0.38, 0.48, nx - 0.3, 0.31, nz, true);
  parcelBox(kit, 0.48, 0.46, 0.46, nx + 0.28, 0.35, nz);
  parcelBox(kit, 0.42, 0.32, 0.4, nx - 0.04, 0.66, nz, true);

  // East wall loading deck, parcel stack & courier delivery scooter (within 1.2 of east wall).
  kit.box(1.0, 0.34, 2.8, '#8a5a3b', east + 0.52, 0.17, p.z + 0.75);
  parcelBox(kit, 0.54, 0.42, 0.54, east + 0.5, 0.55, p.z + 0.1, true);
  parcelBox(kit, 0.46, 0.38, 0.5, east + 0.52, 0.53, p.z + 0.85);
  parcelBox(kit, 0.44, 0.36, 0.44, east + 0.5, 0.94, p.z + 0.3, true);
  parcelBox(kit, 0.52, 0.44, 0.52, east + 0.5, 0.56, p.z + 1.55);
  scooter(kit, east + 0.68, p.z - 1.9, amber, Math.PI / 2, '#c93b32');

  // South wall loading bay, stacked returns & fascia sign (facing Overview).
  kit.box(2.3, 2.35, 0.14, '#505e6b', p.x, 1.175, south + 0.07);
  kit.box(2.0, 2.1, 0.16, teal, p.x, 1.05, south + 0.08);
  kit.box(4.3, 0.56, 0.08, teal, p.x, 5.42, south + 0.06);
  parcelBox(kit, 0.55, 0.44, 0.52, p.x - 1.85, 0.22, south + 0.55, true);
  parcelBox(kit, 0.48, 0.38, 0.46, p.x - 1.85, 0.63, south + 0.55);

  // Roof 3D parcel emblem on south slope + dispatch tracking mast.
  const emY = roofY(p, 0, 1.35);
  kit.box(1.6, 0.95, 1.35, '#fbf3df', p.x, emY - 0.25, p.z + 1.35);
  kit.box(1.22, 0.74, 0.94, '#c99a63', p.x, emY + 0.55, p.z + 1.35);
  kit.box(0.28, 0.77, 0.97, '#efe2c4', p.x, emY + 0.55, p.z + 1.35, false);
  kit.box(1.25, 0.14, 0.97, '#c93b32', p.x, emY + 0.55, p.z + 1.35, false);
  const mastY = roofY(p, 2.5, -1.1);
  kit.cyl(0.035, 0.045, 1.8, '#cfd6de', p.x + 2.5, mastY + 0.7, p.z - 1.1, 8);
  kit.sphere(0.09, '#c93b32', p.x + 2.5, mastY + 1.62, p.z - 1.1, 1, 1, 1, false);
}

/** One shared texture atlas mesh for all four story-place signs (1 draw call total). */
function createPlaceSigns() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext('2d');
  const entries: { bg: string; border: string; fg: string; text: string; stripe?: string }[] = [
    { bg: '#fbf3df', border: '#1f4e79', fg: '#1f4e79', text: 'CITY COLLEGE' },
    { bg: '#1f2f46', border: '#e3b24b', fg: '#fff7e0', text: 'INVESTOR OFFICE' },
    { bg: '#e8ac2e', border: '#27304a', fg: '#27304a', text: 'WORKSHOP & SUPPLY' },
    { bg: '#1f6a78', border: '#fff7e0', fg: '#fff7e0', text: 'COURIER & RETURNS', stripe: '#c93b32' },
  ];
  if (g) {
    entries.forEach((e, r) => {
      const y0 = r * 128;
      g.fillStyle = e.bg;
      g.fillRect(0, y0, 512, 128);
      if (e.stripe) {
        g.fillStyle = e.stripe;
        g.fillRect(0, y0 + 106, 512, 16);
      }
      g.strokeStyle = e.border;
      g.lineWidth = 8;
      g.strokeRect(6, y0 + 6, 500, 116);
      g.fillStyle = e.fg;
      g.font = 'bold 42px Georgia, serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(e.text, 256, y0 + (e.stripe ? 56 : 64), 468);
    });
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const byId = new Map<PlaceId, Place>(PLACES.map((p) => [p.id, p]));
  const college = byId.get('college');
  const investor = byId.get('investor');
  const workshop = byId.get('workshop');
  const courier = byId.get('courier');

  const quads: { row: number; w: number; h: number; x: number; y: number; z: number; ry: number }[] = [];
  if (college) quads.push({ row: 0, w: 4.4, h: 0.48, x: college.x, y: 3.48, z: college.z + college.d / 2 + 0.82, ry: 0 });
  if (investor) quads.push({ row: 1, w: 4.1, h: 0.44, x: investor.x, y: 3.26, z: investor.z + investor.d / 2 + 1.33, ry: 0 });
  if (workshop) {
    quads.push({ row: 2, w: 4.0, h: 0.48, x: workshop.x, y: 3.26, z: workshop.z - workshop.d / 2 - 1.11, ry: Math.PI });
    quads.push({ row: 2, w: 4.0, h: 0.48, x: workshop.x, y: 3.15, z: workshop.z + workshop.d / 2 + 0.15, ry: 0 });
  }
  if (courier) {
    quads.push({ row: 3, w: 4.1, h: 0.48, x: courier.x, y: 2.92, z: courier.z - courier.d / 2 - 1.3, ry: Math.PI });
    quads.push({ row: 3, w: 4.1, h: 0.5, x: courier.x, y: 5.42, z: courier.z + courier.d / 2 + 0.13, ry: 0 });
  }

  const inset = 3 / 512;
  const planes = quads.map((q) => {
    const plane = new THREE.PlaneGeometry(q.w, q.h);
    const uv = plane.getAttribute('uv') as THREE.BufferAttribute;
    const vTop = 1 - q.row * 0.25 - inset;
    const vBot = 1 - (q.row + 1) * 0.25 + inset;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) < 0.5 ? inset : 1 - inset, uv.getY(i) < 0.5 ? vBot : vTop);
    }
    uv.needsUpdate = true;
    plane.rotateY(q.ry).translate(q.x, q.y, q.z);
    return plane;
  });

  const geometry = planes.length > 0 ? (mergeGeometries(planes) ?? new THREE.BufferGeometry()) : new THREE.BufferGeometry();
  for (const p of planes) p.dispose();
  const material = new THREE.MeshBasicMaterial({ map: texture });
  const mesh = new THREE.Mesh(geometry, material);
  return {
    mesh,
    dispose: () => [texture, geometry, material].forEach((r) => r.dispose()),
  };
}

/** The open counter of Lakshmi's stall, on the side that faces the walk from home. */
function chaiFront(kit: Kit): void {
  const chai = PLACES.find((p) => p.id === 'chai')!;
  const wall = chai.x - chai.w / 2;
  const out = (n: number) => wall - n;
  kit.box(0.1, 2.2, chai.d - 0.9, '#3a2e2a', out(0.03), 1.4, chai.z);
  for (let row = 0; row < 2; row++) {
    kit.box(0.3, 0.07, chai.d - 1.3, '#a9825a', out(0.14), 1.45 + row * 0.6, chai.z, false);
    for (let i = 0; i < 9; i++) kit.box(0.2, 0.34, 0.3, pick(GOODS, i + row * 3), out(0.18), 1.66 + row * 0.6, chai.z - 2 + i * 0.5, false);
  }
  kit.box(0.6, 0.95, chai.d - 1.4, '#8a5a3b', out(0.42), 0.48, chai.z);
  kit.add(new THREE.CylinderGeometry(0.28, 0.34, 0.5, 10).translate(out(0.42), 1.2, chai.z - 1.1), '#c9ced3');
  kit.add(new THREE.TorusGeometry(0.2, 0.04, 6, 12, Math.PI).translate(out(0.42), 1.45, chai.z - 1.1), '#3d4a5c');
  for (let i = 0; i < 4; i++) kit.add(new THREE.CylinderGeometry(0.09, 0.07, 0.22, 8).translate(out(0.55), 1.07, chai.z + 0.1 + i * 0.35), '#f4e3c1');
  const stripes = 9;
  const each = (chai.d + 0.4) / stripes;
  for (let i = 0; i < stripes; i++) {
    kit.add(new THREE.BoxGeometry(1.2, 0.08, each).rotateZ(0.36).translate(out(0.58), 2.7, chai.z - (chai.d + 0.4) / 2 + each * (i + 0.5)), i % 2 ? '#f7efdc' : '#c23f38', i === 0 || i === stripes - 1);
  }
}

export function createStreet(ramp: THREE.Texture) {
  const kit = createKit();
  SHOPS.forEach((shop, i) => shopHouse(kit, shop, i));

  // A small, shaded auto-rickshaw waiting bay beside the market avenue.
  for (const stand of AUTO_STANDS) {
    kit.box(3.5, 0.12, 1.3, '#c23f38', stand.x, 2.9, stand.z);
    for (const x of [-1.55, 1.55]) for (const z of [-0.55, 0.55]) {
      kit.box(0.12, 2.8, 0.12, '#e0cda7', stand.x + x, 1.4, stand.z + z);
    }
    kit.box(2.4, 0.4, 0.12, '#1f6a78', stand.x, 3.6, stand.z - 0.68);
  }

  // Footpaths on both sides, with paving lines, and a dashed centre line.
  for (const side of [-1, 1]) {
    for (const [from, to] of [[-22.5, -9.2], [-2.8, 13]] as const) {
      kit.box(to - from, 0.2, 2.2, '#d8c7a8', (from + to) / 2, 0.08, side * 4.1);
      for (let x = from + 1.4; x < to; x += 1.4) kit.box(0.05, 0.02, 2.1, '#a8977c', x, 0.19, side * 4.1, false);
    }
  }
  for (let x = -21; x < 12.5; x += 2.6) if (x < -10.5 || x > -2) kit.box(1.2, 0.03, 0.14, '#f2e6c4', x, 0.17, 0, false);

  // Electric poles and the tangle of wires between them.
  const tops: THREE.Vector3[][] = [[], []];
  for (const { x, z } of STREET_POLES) {
    const row = z < 0 ? 0 : 1;
    kit.add(new THREE.CylinderGeometry(0.1, 0.15, 7.2, 8).translate(x, 3.6, z), '#7a6a58');
    kit.box(0.12, 0.12, 1.3, '#4a3f35', x, 6.8, z);
    kit.box(0.4, 0.5, 0.3, '#8d9aa5', x, 5.4, z);
    tops[row]!.push(new THREE.Vector3(x, 6.85, z));
  }
  const sag = (a: THREE.Vector3, b: THREE.Vector3, drop: number) => {
    let last = a;
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      const next = a.clone().lerp(b, t);
      next.y -= Math.sin(t * Math.PI) * drop;
      kit.line(last, next);
      last = next;
    }
  };
  for (const row of tops) {
    for (let i = 1; i < row.length; i++) {
      for (const offset of [-0.55, 0.55]) {
        const shift = new THREE.Vector3(0, 0, offset);
        sag(row[i - 1]!.clone().add(shift), row[i]!.clone().add(shift), 0.7 + offset * 0.3);
      }
    }
  }
  tops[0]!.forEach((a, i) => i % 2 && sag(a, tops[1]![i]!, 0.9));

  // Bunting across the street.
  for (const x of [-17, 5.5]) {
    const a = new THREE.Vector3(x, 7.4, -5.9);
    const b = new THREE.Vector3(x, 7.4, 5.9);
    sag(a, b, 0.8);
    for (let i = 1; i < 14; i++) {
      const t = i / 14;
      const at = a.clone().lerp(b, t);
      at.y -= Math.sin(t * Math.PI) * 0.8 + 0.18;
      kit.add(new THREE.ConeGeometry(0.17, 0.32, 3).rotateX(Math.PI).translate(at.x, at.y, at.z), pick(GOODS, i));
    }
  }

  for (const s of SCOOTERS) scooter(kit, s.x, s.z, s.color, s.turn);

  // Potted plants, milk cans and a bench by the chai stall.
  for (const { x, z } of POTS) {
    kit.add(new THREE.CylinderGeometry(0.32, 0.24, 0.5, 8).translate(x, 0.43, z), '#b5623c');
    kit.add(new THREE.IcosahedronGeometry(0.45, 0).translate(x, 1.02, z), '#3f8a52');
  }
  for (const { x, z } of MILK_CANS) kit.add(new THREE.CylinderGeometry(0.2, 0.26, 0.7, 10).translate(x, 0.35, z), '#c9ced3');
  kit.box(CHAI_BENCH.w, 0.14, CHAI_BENCH.d, '#8a5a3b', CHAI_BENCH.x, 0.6, CHAI_BENCH.z);
  for (const x of [CHAI_BENCH.x - 0.9, CHAI_BENCH.x + 0.9]) kit.box(0.14, 0.55, 0.5, '#6b442c', x, 0.3, CHAI_BENCH.z);

  chaiFront(kit);

  const byId = new Map<PlaceId, Place>(PLACES.map((p) => [p.id, p]));
  const college = byId.get('college');
  const investor = byId.get('investor');
  const workshop = byId.get('workshop');
  const courier = byId.get('courier');
  if (college) dressCollege(kit, college);
  if (investor) dressInvestor(kit, investor);
  if (workshop) dressWorkshop(kit, workshop);
  if (courier) dressCourier(kit, courier);

  finishingTouches(kit);
  const built = kit.build(ramp);
  addGroundWear((built.objects[0] as THREE.Mesh).material as THREE.Material, 'chunk');
  // The bundled street strokes include the overhead wires and bunting. Keep
  // line art out of the shadow map so cables never paint marks onto the road.
  built.objects[1]!.castShadow = false;
  const signs = SHOPS.map(signBoard);
  const standSigns = AUTO_STANDS.map((stand, i) => {
    const sign = signBoard({ name: 'AUTO STAND', x: stand.x, z: stand.z, w: 3, d: 0.2, color: '#2f8c4f' }, i + 1);
    sign.mesh.position.set(stand.x, 3.65, stand.z - 0.75);
    return sign;
  });
  const chai = byId.get('chai')!;
  const board = signBoard({ name: 'Lakshmi Chai', x: 0, z: -1, w: chai.d, d: 0, color: '' }, 0);
  board.mesh.position.set(chai.x - chai.w / 2 - 0.14, 3.35, chai.z);
  board.mesh.rotation.y = -Math.PI / 2;
  signs.push(board);
  const placeSigns = createPlaceSigns();

  return {
    objects: [...built.objects, ...signs.map((s) => s.mesh), ...standSigns.map((s) => s.mesh), placeSigns.mesh],
    obstacles: STREET_OBSTACLES.map((o) => ({ ...o })),
    dispose(): void {
      built.dispose();
      for (const sign of signs) sign.dispose();
      for (const sign of standSigns) sign.dispose();
      placeSigns.dispose();
    },
  };
}

/** Fills the blank spots: side walls, the back of the chai stall, and a horizon. */
function finishingTouches(kit: Kit): void {
  const paint = ['#e4572e', '#3b8ea5', '#f3a712', '#5b8c5a', '#c2417a'];
  const at = (i: number) => paint[i % paint.length]!;

  // Windows and pasted posters on every shop's side walls.
  SHOPS.forEach((shop, i) => {
    for (const side of [-1, 1]) {
      const x = shop.x + side * (shop.w / 2 + 0.03);
      for (const dz of [-1.2, 1.2]) {
        kit.box(0.06, 1.0, 0.9, '#f1e6cf', x, 4.4, shop.z + dz);
        kit.box(0.09, 0.8, 0.7, '#33506b', x, 4.4, shop.z + dz, false);
      }
      kit.box(0.05, 0.9, 0.7, at(i + side + 1), x, 1.7, shop.z - 0.8);
      kit.box(0.05, 0.7, 0.55, '#f7efdc', x, 1.55, shop.z + 0.5);
    }
  });

  // The chai stall's other walls: shutters, menu boards and crates.
  const chai = PLACES.find((p) => p.id === 'chai')!;
  for (const side of [-1, 1]) {
    const z = chai.z + side * (chai.d / 2 + 0.03);
    for (const dx of [-1.6, 1.6]) {
      kit.box(1.1, 1.0, 0.06, '#f7efdc', chai.x + dx, 2.3, z);
      kit.box(0.9, 0.8, 0.09, '#33506b', chai.x + dx, 2.3, z, false);
    }
    kit.box(1.4, 0.8, 0.07, '#2f4a3a', chai.x, 1.5, z);
    for (let line = 0; line < 3; line++) kit.box(1.0 - line * 0.2, 0.06, 0.09, '#f7efdc', chai.x, 1.75 - line * 0.22, z, false);
  }
}
