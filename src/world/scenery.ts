/**
 * The small things that make the boxes read as a town: doors, windows,
 * shop awnings and trees. View only.
 */
import * as THREE from 'three';
import { mergeClean } from './kit';
import { TREES, type Place } from './map';
import { ambientMotionEnabled, ambientTime } from './ambient';

type Own = <T extends THREE.BufferGeometry>(geometry: T) => T;

/** Door, windows and, for the shops, a striped awning on the south wall. */
export function decoratePlace(
  group: THREE.Group,
  place: Place,
  toon: (color: string) => THREE.Material,
  own: Own,
): void {
  const front = place.d / 2 + 0.16;
  // Pieces of one colour are merged, so each colour costs a single draw.
  const pieces = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const add = (w: number, h: number, d: number, color: THREE.Material, x: number, y: number, z: number, tilt = 0) => {
    const geometry = new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z);
    const list = pieces.get(color) ?? [];
    list.push(geometry);
    pieces.set(color, list);
  };

  const isModern = place.id === 'investor';
  const isIndustrial = place.id === 'workshop';
  const isCourier = place.id === 'courier';

  const frame = toon(isIndustrial ? '#3c4752' : isModern ? '#2d3748' : '#fbf3df');
  const glass = toon(isModern ? '#2b5970' : '#3f6f82');
  const door = toon(isModern ? '#2b5970' : '#5a3d2b');
  const doorH = Math.min(2.8, place.h * 0.62);

  // Chai is an open counter; workshop & courier have custom north-facing bays in street.ts.
  if (place.id !== 'chai' && !isIndustrial && !isCourier) {
    const doorW = isModern ? 2.1 : 1.9;
    add(doorW, doorH + 0.2, 0.1, frame, 0, (doorH + 0.2) / 2, front);
    add(doorW - 0.4, doorH, 0.14, door, 0, doorH / 2, front);
    if (isModern || place.id === 'college') {
      // Double-door centre stile.
      add(0.08, doorH, 0.18, frame, 0, doorH / 2, front);
    }
  }

  const rows = isCourier
    ? [place.h * 0.65]
    : place.h >= 8
      ? [place.h * 0.4, place.h * 0.74]
      : [place.h * 0.56];
  const side = place.id === 'college' ? place.w / 2 - 1.15 : place.w / 2 - 1.5;
  const winW = isIndustrial ? 1.85 : isModern ? 1.55 : place.id === 'college' ? 1.35 : 1.6;
  const winH = isIndustrial ? 1.15 : isModern ? 2.0 : 1.5;
  const frontWalls = isIndustrial || isCourier || place.id === 'college' || isModern ? [-front, front] : [front];

  for (const y of rows) {
    for (const x of [-side, side]) {
      if (Math.abs(x) < 1.7) continue;
      for (const zWall of frontWalls) {
        add(winW, winH, 0.1, frame, x, y, zWall);
        add(winW - 0.28, winH - 0.28, 0.14, glass, x, y, zWall);
        if (isIndustrial || place.id === 'college' || isModern) {
          add(0.07, winH - 0.24, 0.17, frame, x, y, zWall);
          if (isIndustrial || place.id === 'college') {
            add(winW - 0.24, 0.07, 0.17, frame, x, y, zWall);
          }
        }
      }
      for (const wall of [-1, 1]) {
        const xWall = wall * (place.w / 2 + 0.16);
        const zOff = x * 0.52;
        add(0.1, winH, winW, frame, xWall, y, zOff);
        add(0.14, winH - 0.28, winW - 0.28, glass, xWall, y, zOff);
        if (isIndustrial || place.id === 'college' || isModern) {
          add(0.17, winH - 0.24, 0.07, frame, xWall, y, zOff);
          if (isIndustrial || place.id === 'college') {
            add(0.17, 0.07, winW - 0.24, frame, xWall, y, zOff);
          }
        }
      }
    }
  }

  if (place.id === 'chai' || place.id === 'market') {
    const stripes = 7;
    const width = (place.w + 0.6) / stripes;
    const red = toon('#b83f34');
    const white = toon('#fbf3df');
    for (let i = 0; i < stripes; i++) {
      add(width, 0.14, 1.9, i % 2 ? white : red, -(place.w + 0.6) / 2 + width * (i + 0.5), doorH + 0.55, front + 0.8, 0.28);
    }
    const counter = place.id === 'chai' ? place.w * 0.7 : place.w * 0.28;
    const offset = place.id === 'chai' ? 0 : -place.w * 0.3;
    add(counter, 0.9, 0.7, door, offset, 0.45, front + 0.6);
  }

  for (const [material, list] of pieces) {
    group.add(new THREE.Mesh(own(mergeClean(list)), material));
  }
}

/** All the trees, drawn with two instanced meshes. */
export function createTrees(ramp: THREE.Texture, own: Own): { meshes: THREE.InstancedMesh[]; materials: THREE.Material[] } {
  const trunkMat = new THREE.MeshToonMaterial({ color: '#7a5436', gradientMap: ramp });
  const leafMat = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: ramp });
  if (ambientMotionEnabled) {
    leafMat.onBeforeCompile = (shader) => {
      shader.uniforms.uAmbientTime = ambientTime;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        '#include <common>\nuniform float uAmbientTime;\n',
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float phase = uAmbientTime * 0.5 + instanceMatrix[3].x * 0.11 + instanceMatrix[3].z * 0.07;
         float sway = sin(phase + position.y * 0.32) * max(0.0, position.y + 0.4) * 0.028;
         transformed.x += sway;
         transformed.z += cos(phase * 0.72) * max(0.0, position.y + 0.4) * 0.018;
        `,
      );
    };
  }

  const trunkGeo = own(
    mergeClean([
      new THREE.CylinderGeometry(0.22, 0.4, 1.85, 8).translate(0, 0.92, 0),
      new THREE.CylinderGeometry(0.1, 0.17, 0.8, 7).rotateZ(0.48).translate(-0.26, 1.72, 0.06),
      new THREE.CylinderGeometry(0.1, 0.16, 0.75, 7).rotateZ(-0.44).rotateX(0.22).translate(0.24, 1.68, -0.08),
    ]),
  );
  const crownGeo = own(
    mergeClean([
      new THREE.IcosahedronGeometry(1.36, 1).scale(1.06, 0.94, 1.02),
      new THREE.IcosahedronGeometry(0.95, 1).translate(-0.78, -0.22, 0.36),
      new THREE.IcosahedronGeometry(0.92, 1).translate(0.76, -0.18, -0.34),
      new THREE.IcosahedronGeometry(0.88, 1).translate(0.08, 0.72, 0.05),
    ]),
  );

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, TREES.length);
  const crowns = new THREE.InstancedMesh(crownGeo, leafMat, TREES.length);
  const greens = ['#4f8a52', '#689b4c', '#3f7a5c'];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();

  TREES.forEach((tree, i) => {
    const size = 0.85 + ((i * 37) % 10) / 28;
    const yaw = ((i * 73) % 360) * (Math.PI / 180);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    pos.set(tree.x, 0, tree.z);
    scale.set(size, size, size);
    m.compose(pos, q, scale);
    trunks.setMatrixAt(i, m);

    pos.set(tree.x, 2.75 * size, tree.z);
    scale.set(size, size * 1.06, size);
    m.compose(pos, q, scale);
    crowns.setMatrixAt(i, m);
    crowns.setColorAt(i, new THREE.Color(greens[i % greens.length]));
  });
  trunks.castShadow = true;
  crowns.castShadow = false;
  return { meshes: [trunks, crowns], materials: [trunkMat, leafMat] };
}
