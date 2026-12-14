/** A person in town: the founder, a named neighbour or a passer-by. */
import * as THREE from 'three';
import { buildFaceSheet, buildPerson, shift, type Person } from './people/body';
import { CELLS, faceTexture, type Cell } from './people/face';
import { REST } from './people/mesh';
import { createMotion } from './people/pose';

export type Outfit = 'shirt' | 'kurta' | 'sari';
export type HairStyle = 'parted' | 'short' | 'bun' | 'bob' | 'curly' | 'plait';

export interface Look {
  shirt: string;
  trousers?: string;
  skin?: string;
  hair?: string;
  /** A bag slung on the back. */
  bag?: string;
  outfit?: Outfit;
  hairStyle?: HairStyle;
  /** Contrast trim colour for collar, pallu border, or placket. */
  accent?: string;
  /** Initial walk cycle offset in radians. */
  phase?: number;
  /** Stride length multiplier (default 1). */
  stride?: number;
  /** Body height and width variations (default 1). */
  stature?: number;
  build?: number;
  age?: 'adult' | 'older';
  apron?: string;
  dupatta?: string;
  facialHair?: 'moustache' | 'beard';
  glasses?: boolean;
  expression?: 'neutral' | 'smile' | 'worried';
}

/** How tall a person of ordinary stature stands, in town units. */
export const PERSON_HEIGHT = 2;
const SCALE = PERSON_HEIGHT / 1.86;

/** The neighbours everyone should know on sight. */
export const NAMED_LOOKS: Record<string, Look> = {
  lakshmi: { shirt: '#c2417a', trousers: '#7a2352', accent: '#f0c766', outfit: 'sari', hairStyle: 'bun', skin: '#b97a50', build: 1.08, apron: '#f4e6cf' },
  priya: { shirt: '#e3a92f', trousers: '#f0e6d0', accent: '#9c2f4b', outfit: 'kurta', hairStyle: 'plait', skin: '#c98d62', dupatta: '#c2417a', stature: 0.98 },
  ramesh: { shirt: '#eef0f2', trousers: '#2b3550', accent: '#3f7fbf', outfit: 'shirt', hairStyle: 'parted', hair: '#4b4744', skin: '#c08458', glasses: true, facialHair: 'moustache', build: 1.12, stature: 1.02 },
  iqbal: { shirt: '#6a58a8', trousers: '#4a4038', accent: '#d9cdb0', outfit: 'shirt', hairStyle: 'short', skin: '#a86f48', facialHair: 'beard', apron: '#8a6a45', build: 1.1, stature: 1.05 },
  devi: { shirt: '#2f8c72', trousers: '#33415c', accent: '#f5ead2', outfit: 'shirt', hairStyle: 'bob', skin: '#8f5d3c', bag: '#d9822b' },
  rao: { shirt: '#d9573f', trousers: '#8c2f24', accent: '#f0c766', outfit: 'sari', hairStyle: 'bun', hair: '#a9a6a2', skin: '#c08458', glasses: true, age: 'older', stature: 0.94, build: 1.06 },
  Mohan: { shirt: '#e0693f', trousers: '#5a4a3a', outfit: 'shirt', hairStyle: 'curly', skin: '#a86f48', facialHair: 'moustache' },
  Kavya: { shirt: '#6a58a8', trousers: '#f0e6d0', accent: '#f0c766', outfit: 'kurta', hairStyle: 'plait', skin: '#dba77f', dupatta: '#e3a92f' },
};

export interface PlayerHandle {
  group: THREE.Group;
  /** Put the person on the ground and point it along a direction. */
  place(x: number, z: number, dirX: number, dirZ: number): void;
  /** Animate: a time while moving, null to stand. `speed` is units/sec, `turn` is -1..1. */
  bob(time: number | null, speed?: number, turn?: number): void;
  /** Lift the arms: 0 rests, about 1 is a talking hand, about 2.5 waves. Kept until changed. */
  gesture(right: number, left?: number): void;
  /** Open the mouth, 0..1. */
  talk(open: number): void;
  /** A quiet listening nod. */
  listen?(active: boolean): void;
  dispose(): void;
}

export function createPlayer(ramp: THREE.Texture, look: Look = { shirt: '#0e6f73', bag: '#d9822b' }): PlayerHandle {
  const outfit = look.outfit ?? 'shirt';
  const style = look.hairStyle ?? 'parted';
  const woman = outfit === 'sari' || style === 'bun' || style === 'bob' || style === 'plait';
  const person: Person = {
    skin: look.skin ?? '#c98d62',
    hair: look.hair ?? (look.age === 'older' ? '#aaa69b' : '#2a2120'),
    shirt: look.shirt,
    trousers: look.trousers ?? (outfit === 'sari' ? shift(look.shirt, -0.16) : outfit === 'kurta' ? '#f0e6d0' : '#33415c'),
    accent: look.accent ?? (outfit === 'sari' ? '#f0c766' : '#f5ead2'),
    outfit, style, woman, look,
  };

  const bones = REST.map(() => new THREE.Bone());
  REST.forEach(({ parent, at }, i) => {
    const from = parent < 0 ? [0, 0, 0] : REST[parent]!.at;
    bones[i]!.position.set(at[0] - from[0]!, at[1] - from[1]!, at[2] - from[2]!);
    if (parent >= 0) bones[parent]!.add(bones[i]!);
  });
  const group = new THREE.Group();
  group.add(bones[0]!);
  group.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);

  const geometry = buildPerson(person);
  const material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: THREE.DoubleSide });
  // A little warm light along the edges lifts people off the street.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',
      'float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);\noutgoingLight += diffuseColor.rgb * 0.1 + vec3(1.0, 0.86, 0.66) * rim * 0.16;\n#include <opaque_fragment>');
  };
  const body = new THREE.SkinnedMesh(geometry, material);
  body.castShadow = true;
  body.receiveShadow = false;
  body.bind(skeleton, new THREE.Matrix4());
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.35);
  group.add(body);

  const art = faceTexture({
    skin: person.skin, hair: person.hair, lashes: woman, bindi: outfit === 'sari',
    facialHair: look.facialHair, glasses: look.glasses === true, older: look.age === 'older',
  });
  const faceGeometry = art ? buildFaceSheet() : null;
  const faceUv = { value: new THREE.Vector2() };
  let faceMaterial: THREE.MeshToonMaterial | null = null;
  if (art && faceGeometry) {
    faceMaterial = new THREE.MeshToonMaterial({ map: art.texture, gradientMap: ramp, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
    faceMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uCell = faceUv;
      shader.vertexShader = `uniform vec2 uCell;\n${shader.vertexShader}`.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv + uCell;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * 0.12;\n#include <opaque_fragment>');
    };
    const face = new THREE.SkinnedMesh(faceGeometry, faceMaterial);
    face.bind(skeleton, new THREE.Matrix4());
    face.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.6, 0), 0.9);
    group.add(face);
  }
  const base: Cell = look.expression ?? 'neutral';
  let shown: Cell | null = null;
  function show(cell: Cell): void {
    if (cell === shown) return;
    shown = cell;
    const i = CELLS.indexOf(cell);
    faceUv.value.set((i % 4) * 0.25, -Math.floor(i / 4) * 0.5);
  }
  show(base);

  const build = look.build ?? 1;
  const stature = look.stature ?? 1;
  group.scale.set(build * SCALE, stature * SCALE, build * SCALE);
  const calm = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const motion = createMotion(bones, { phase: look.phase ?? 0, stride: (look.stride ?? 1) * stature * SCALE, calm, older: look.age === 'older' });
  let last = -1, speaking = 0, listening = false, armR = 0, armL = 0;
  motion.step(1 / 60, 0, 0, 0, false, 0, 0);

  return {
    group,
    place(x, z, dirX, dirZ) {
      group.position.set(x, 0, z);
      if (dirX !== 0 || dirZ !== 0) group.rotation.y = Math.atan2(dirX, dirZ);
    },
    bob(time, speed = 2.2, turn = 0) {
      const now = performance.now();
      const dt = last < 0 ? 1 / 60 : Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      motion.step(dt, time === null ? 0 : speed, turn, speaking, listening, armR, armL);
      const t = motion.clock;
      if (speaking > 0.08) show(speaking > 0.45 ? 'talkA' : Math.sin(t * 13) > 0.25 ? 'talkO' : Math.sin(t * 9) > -0.4 ? 'talkE' : 'smile');
      else if (!calm && t % 3.7 < 0.13) show('blink');
      else show(armR > 1.8 ? 'joy' : listening ? 'smile' : base);
    },
    gesture(right, left = 0) { armR = right; armL = left; },
    talk(open) { speaking = Math.min(1, Math.max(0, open)); },
    listen(active) { listening = active; },
    dispose() {
      geometry.dispose(); material.dispose(); faceGeometry?.dispose(); faceMaterial?.dispose(); skeleton.dispose(); art?.release();
    },
  };
}
