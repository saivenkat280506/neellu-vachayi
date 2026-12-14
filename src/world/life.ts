/**
 * What makes the town feel lived in beyond its buildings: a painted sky, street
 * lamps, coconut palms, landmarks (temple, park, water tank, mobile tower) and
 * traffic that keeps to the left and waits for people on the road.
 *
 * Everything repeated is instanced (one draw per kind); the landmarks are one
 * merged mesh; each vehicle is a single mesh. View only.
 */
import * as THREE from 'three';
import { createKit } from './kit';
import { LAMPS, LANDMARKS, PALMS, PARK_BENCHES, ROADS, TRAFFIC_LOOPS, type Landmark } from './map';
import {
  VEHICLE_LENGTH,
  VEHICLE_TOP_SPEED,
  VEHICLE_WHEEL_RADIUS,
  buildSmoothLoop,
  findCrossings,
  sampleSmoothLoop,
  stepTraffic,
  type SimVehicle,
  type VehicleKind,
} from './anim/traffic';
import { unitWheelGeometry, vehicleBodyAndWheels, type WheelSpec } from './vehicles';

type Kit = ReturnType<typeof createKit>;

/** Horizon and zenith of the sky; the fog uses the horizon colour. */
export const HORIZON = '#e9e4d6';
const ZENITH = '#6fa6cf';

/**
 * A sky dome that rides with the camera: a soft gradient with painted clouds,
 * drawn behind everything and never fogged.
 */
export function createSky(): { mesh: THREE.Mesh; dispose(): void } {
  const geometry = new THREE.SphereGeometry(120, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uHorizon: { value: new THREE.Color(HORIZON) },
      uZenith: { value: new THREE.Color(ZENITH) },
      uCloudTime: { value: 0 },
    },
    vertexShader: `varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `uniform vec3 uHorizon; uniform vec3 uZenith; uniform float uCloudTime; varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.7); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        // Warm cream at the horizon, through a pale band, to cool blue overhead.
        vec3 col = mix(uHorizon, mix(vec3(0.78, 0.86, 0.9), uZenith, smoothstep(0.08, 0.7, h)), smoothstep(0.0, 0.18, h));
        float az = atan(vDir.z, vDir.x);
        // Cumulus: each heap has a flat base and a bumpy top, light above and warm grey below.
        vec2 p = vec2(az * 3.2 - uCloudTime * 0.00002, h);
        float c = 0.0; float shadeY = 0.0;
        for (int i = 0; i < 9; i++) {
          float fi = float(i);
          float cx = -10.0 + fi * 2.3 + sin(fi * 3.7) * 0.5;
          float base = 0.1 + 0.05 * fract(fi * 0.618);
          float width = 0.55 + 0.25 * fract(fi * 0.37);
          float dx = (p.x - cx) / width;
          float top = base + (0.07 + 0.03 * fract(fi * 0.71)) * max(0.0, 1.0 - dx * dx) * (0.75 + 0.25 * noise(vec2(p.x * 6.0, fi)));
          float inside = step(abs(dx), 1.0) * smoothstep(base - 0.004, base + 0.004, p.y) * (1.0 - smoothstep(top - 0.006, top + 0.002, p.y));
          if (inside > c) { c = inside; shadeY = clamp((p.y - base) / max(top - base, 0.001), 0.0, 1.0); }
        }
        vec3 cloud = mix(vec3(0.86, 0.85, 0.83), vec3(1.0, 0.99, 0.96), smoothstep(0.1, 0.7, shadeY));
        col = mix(col, cloud, c * 0.92 * smoothstep(0.03, 0.08, h));
        // Rolling hills on the horizon, in two hazy layers: far and blue-green,
        // near and greener, with a small temple spire on one far ridge.
        float far = 0.045 + 0.022 * sin(az * 3.0 + 1.3) + 0.012 * sin(az * 7.0 + 0.4) + 0.006 * sin(az * 17.0);
        float spire = max(0.0, 0.035 - abs(az - 0.9) * 0.9);
        float near = 0.028 + 0.016 * sin(az * 4.0 - 0.7) + 0.008 * sin(az * 11.0 + 2.0);
        float y = vDir.y;
        if (y < far + spire && y > -0.02) col = mix(col, vec3(0.66, 0.76, 0.68), 0.7);
        if (y < near && y > -0.02) col = mix(col, vec3(0.55, 0.69, 0.5), 0.75);
        // Haze: the very bottom melts into the fog colour.
        col = mix(col, uHorizon, 1.0 - smoothstep(-0.01, 0.03, y));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  mesh.onBeforeRender = () => { if (!reducedMotion) material.uniforms.uCloudTime!.value = performance.now(); };
  return { mesh, dispose: () => { geometry.dispose(); material.dispose(); } };
}

/** Instanced street lamps: a post with an arm and a warm lamp head. */
function createLamps(ramp: THREE.Texture) {
  const post = createKit();
  post.cyl(0.07, 0.11, 5.2, '#5d6670', 0, 2.6, 0, 8, false);
  post.box(0.08, 0.08, 1.2, '#5d6670', 0, 5.1, 0.55, false);
  post.box(0.42, 0.14, 0.62, '#3d444c', 0, 5.0, 1.1, false);
  post.box(0.32, 0.05, 0.5, '#fff2c4', 0, 4.92, 1.1, false);
  const geometry = post.merge().geometry;
  const material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  const mesh = new THREE.InstancedMesh(geometry, material, LAMPS.length);
  const m = new THREE.Matrix4();
  LAMPS.forEach((lamp, i) => {
    // The arm reaches out over the road.
    const yaw = Math.atan2(lamp.faceX, lamp.faceZ);
    m.makeRotationY(yaw).setPosition(lamp.x, 0, lamp.z);
    mesh.setMatrixAt(i, m);
  });
  mesh.castShadow = true;
  return { mesh, dispose: () => { geometry.dispose(); material.dispose(); mesh.dispose(); } };
}

/** Instanced coconut palms: a leaning trunk and a crown of drooping fronds. */
function createPalms(ramp: THREE.Texture) {
  const trunkKit = createKit();
  for (let i = 0; i < 6; i++) {
    const y = 0.6 + i * 1.05;
    trunkKit.add(new THREE.CylinderGeometry(0.2 - i * 0.012, 0.24 - i * 0.012, 1.1, 7).translate(i * 0.09, y, 0), i % 2 ? '#8a6a48' : '#7a5c3d', false);
  }
  const crownKit = createKit();
  for (let f = 0; f < 8; f++) {
    const a = (f / 8) * Math.PI * 2;
    const frond = new THREE.BoxGeometry(2.6, 0.06, 0.5).translate(1.3, 0, 0).rotateZ(-0.45 - (f % 2) * 0.15).rotateY(a);
    crownKit.add(frond, f % 2 ? '#4f8a3c' : '#5f9b45', false);
  }
  crownKit.add(new THREE.IcosahedronGeometry(0.3, 0).scale(1, 0.8, 1).translate(0, -0.1, 0), '#6b4a2b', false);
  const trunkGeo = trunkKit.merge().geometry;
  const crownGeo = crownKit.merge().geometry;
  const material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  const crownMaterial = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  const palmTime = { value: 0 };
  crownMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uPalmTime = palmTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uPalmTime;')
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        float sway = sin(uPalmTime * 0.45 + float(gl_InstanceID) * 0.71) * 0.035;
        float c = cos(sway); float s = sin(sway);
        transformed.xz = mat2(c, -s, s, c) * transformed.xz;
        transformed.z += sin(uPalmTime * 0.32 + float(gl_InstanceID)) * max(0.0, transformed.x) * 0.018;`);
  };
  const trunks = new THREE.InstancedMesh(trunkGeo, material, PALMS.length);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMaterial, PALMS.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  PALMS.forEach((palm, i) => {
    const size = 0.85 + ((i * 29) % 10) / 30;
    q.setFromAxisAngle(up, ((i * 97) % 360) * (Math.PI / 180));
    s.setScalar(size);
    m.compose(new THREE.Vector3(palm.x, 0, palm.z), q, s);
    trunks.setMatrixAt(i, m);
    const top = new THREE.Vector3(0.45 * size, 6.8 * size, 0).applyQuaternion(q);
    m.compose(new THREE.Vector3(palm.x + top.x, top.y, palm.z + top.z), q, s);
    crowns.setMatrixAt(i, m);
  });
  trunks.castShadow = crowns.castShadow = true;
  const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  crowns.onBeforeRender = () => { if (!reducedMotion) palmTime.value = performance.now() * 0.001; };
  return {
    meshes: [trunks, crowns],
    dispose: () => { trunkGeo.dispose(); crownGeo.dispose(); material.dispose(); crownMaterial.dispose(); trunks.dispose(); crowns.dispose(); },
  };
}

function temple(kit: Kit, l: Landmark): void {
  const { x, z } = l;
  kit.box(l.w, 0.8, l.d, '#e9dcc0', x, 0.4, z);
  kit.box(l.w - 1.6, 0.4, l.d - 1.6, '#f3ead6', x, 1.0, z);
  kit.box(5, 3.4, 5, '#f4e7cf', x, 2.9, z);
  // The shikhara: stacked, narrowing tiers with a kalash on top.
  for (let i = 0; i < 6; i++) kit.box(4.4 - i * 0.62, 0.9, 4.4 - i * 0.62, i % 2 ? '#e4c79c' : '#efd8b0', x, 5.05 + i * 0.85, z);
  kit.add(new THREE.ConeGeometry(0.9, 1.6, 8).translate(x, 10.6, z), '#e8b04a');
  kit.sphere(0.28, '#e8b04a', x, 11.5, z, 1, 1, 1, false);
  kit.box(0.06, 1.6, 0.06, '#6b4a2b', x + 0.5, 12.2, z, false);
  kit.box(0.8, 0.5, 0.03, '#f08a24', x + 0.9, 12.75, z, false);
  // Doorway and pillars on the side facing the road.
  kit.box(1.6, 2.4, 0.2, '#7a3b2a', x, 2.4, z + 2.55);
  for (const dx of [-2, 2]) kit.cyl(0.22, 0.25, 3.4, '#f7efdc', x + dx, 2.9, z + 3.1, 10);
  kit.box(5, 0.3, 1.4, '#e4c79c', x, 4.7, z + 2.9);
  // Steps.
  for (let i = 0; i < 3; i++) kit.box(3, 0.25, 0.6, '#d9ccb0', x, 0.12 + i * 0.25, z + l.d / 2 + 0.8 - i * 0.6, false);
}

function park(kit: Kit, l: Landmark): void {
  const { x, z } = l;
  kit.box(l.w, 0.12, l.d, '#9cc47a', x, 0.06, z, false);
  // A low hedge round the edge, with gaps to walk in.
  for (const side of [-1, 1]) {
    kit.box(l.w * 0.38, 0.7, 0.6, '#4f8a52', x - l.w * 0.3, 0.35, z + side * (l.d / 2 - 0.3), false);
    kit.box(l.w * 0.38, 0.7, 0.6, '#4f8a52', x + l.w * 0.3, 0.35, z + side * (l.d / 2 - 0.3), false);
  }
  // A path across and a round flower bed in the middle.
  kit.box(l.w - 1, 0.04, 1.6, '#e3d3b0', x, 0.14, z, false);
  kit.cyl(2.2, 2.2, 0.35, '#b5623c', x, 0.2, z, 20, false);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    kit.sphere(0.35, ['#e4572e', '#f3a712', '#c2417a', '#ffffff'][i % 4]!, x + Math.cos(a) * 1.4, 0.55, z + Math.sin(a) * 1.4, 1, 0.7, 1, false);
  }
  for (const b of PARK_BENCHES) {
    kit.box(b.w, 0.12, b.d - 0.1, '#8a5a3b', b.x, 0.55, b.z);
    kit.box(b.w, 0.5, 0.08, '#8a5a3b', b.x, 0.85, b.z + (b.z < z ? -0.3 : 0.3));
    for (const dx of [-0.9, 0.9]) kit.box(0.1, 0.5, 0.5, '#4a3f35', b.x + dx, 0.25, b.z, false);
  }
}

function tank(kit: Kit, l: Landmark): void {
  const { x, z } = l;
  for (const [dx, dz] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]] as const) {
    kit.add(new THREE.CylinderGeometry(0.18, 0.22, 13, 8).translate(x + dx, 6.5, z + dz), '#b8b1a3');
  }
  for (const y of [4, 8.5]) {
    for (const dz of [-1.8, 1.8]) kit.box(3.9, 0.15, 0.15, '#b8b1a3', x, y, z + dz, false);
  }
  kit.cyl(3.2, 2.6, 3.2, '#d9d2c3', x, 14.4, z, 16);
  kit.add(new THREE.ConeGeometry(3.3, 1.2, 16).translate(x, 16.6, z), '#c5bcac');
  kit.box(3.5, 0.5, 0.06, '#2f7f8c', x, 14.6, z + 3.0, false);
}

function tower(kit: Kit, l: Landmark): void {
  const { x, z } = l;
  // A lattice mast: four legs that lean in, with cross braces and dishes.
  const h = 26;
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const leg = new THREE.CylinderGeometry(0.07, 0.12, h, 5);
    leg.rotateZ(-dx * 0.03).rotateX(dz * 0.03).translate(x + dx * 0.7, h / 2, z + dz * 0.7);
    kit.add(leg, '#9aa3ab', false);
  }
  for (let y = 2; y < h; y += 2.6) kit.box(1.6 - y * 0.02, 0.06, 1.6 - y * 0.02, '#9aa3ab', x, y, z, false);
  for (const a of [0, 2.1, 4.2]) {
    kit.add(new THREE.CylinderGeometry(0.45, 0.45, 0.12, 12).rotateX(Math.PI / 2).rotateY(a).translate(x + Math.sin(a) * 0.9, h - 3, z + Math.cos(a) * 0.9), '#f1ede4');
  }
  kit.box(0.12, 1.2, 0.12, '#c23f38', x, h + 0.6, z, false);
}

/** Every landmark, merged into one mesh with ink lines. */
function createLandmarks(ramp: THREE.Texture) {
  const kit = createKit();
  for (const l of LANDMARKS) {
    if (l.kind === 'temple') temple(kit, l);
    else if (l.kind === 'park') park(kit, l);
    else if (l.kind === 'tank') tank(kit, l);
    else tower(kit, l);
  }
  return kit.build(ramp);
}

// ---- traffic -------------------------------------------------------------

export interface Traffic {
  objects: THREE.Object3D[];
  /** The vehicles as solid boxes, read fresh each step. */
  obstacles: { x: number; z: number; w: number; d: number }[];
  /** Move the traffic; it waits for anyone standing in its way. */
  update(dt: number, walker: { x: number; z: number }): void;
  dispose(): void;
}

/** Top of the asphalt: vehicles stand on it, not in it. */
export const ROAD_SURFACE = 0.15;

/** Which vehicles drive each loop, with their paint, spaced evenly. */
export const FLEET: readonly (readonly (readonly [VehicleKind, string])[])[] = [
  [['bus', '#9f5b52'], ['auto', '#667f55'], ['car', '#d8d1bf'], ['tanker', '#5b7f95'], ['scooter', '#567f87'], ['auto', '#667f55'], ['car', '#53627f']],
  [['auto', '#667f55'], ['scooter', '#9f5b52'], ['car', '#d8d1bf'], ['rickshaw', '#4c7276'], ['van', '#577c8f'], ['scooter', '#b99a5e'], ['car', '#8b625c']],
  [['auto', '#667f55'], ['car', '#66727f'], ['rickshaw', '#946a54'], ['scooter', '#567f87']],
];

export function createTraffic(ramp: THREE.Texture): Traffic {
  const bodyMaterial = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  bodyMaterial.onBeforeCompile = (shader) => {
    // Includes are not expanded yet here, so patch the chunk and put it in whole.
    // Only PAINT (pure white) takes the vehicle's colour; glass, trim and lamps keep theirs.
    shader.vertexShader = shader.vertexShader.replace(
      '#include <color_vertex>',
      THREE.ShaderChunk.color_vertex.replace(
        'vColor.rgb *= instanceColor.rgb;',
        'if (color.r > 0.995 && color.g > 0.995 && color.b > 0.995) vColor.rgb *= instanceColor.rgb;',
      ),
    );
  };
  const wheelMaterial = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });

  const loops = TRAFFIC_LOOPS.map((pts) => buildSmoothLoop(pts));
  const crossings = findCrossings(ROADS);
  const simVehicles: SimVehicle[] = [];
  const entries: { sim: SimVehicle; kind: VehicleKind; color: string; wheels: WheelSpec[]; bodyMeshIndex: number; wheelStart: number }[] = [];
  const byKind = new Map<VehicleKind, { bodyGeo: THREE.BufferGeometry; wheels: WheelSpec[]; indices: number[] }>();
  let totalWheels = 0;

  FLEET.forEach((list, l) => {
    const loop = loops[l]!;
    list.forEach(([kind, color], i) => {
      let group = byKind.get(kind);
      if (!group) {
        const built = vehicleBodyAndWheels(kind);
        group = { bodyGeo: built.body, wheels: built.wheels, indices: [] };
        byKind.set(kind, group);
      }
      const topSpeed = VEHICLE_TOP_SPEED[kind];
      const t = (loop.total / list.length) * i;
      const at = sampleSmoothLoop(loop, t);
      const sim: SimVehicle = {
        kind,
        loopIndex: l,
        t,
        topSpeed,
        pace: topSpeed,
        length: VEHICLE_LENGTH[kind],
        wheelRadius: VEHICLE_WHEEL_RADIUS[kind],
        wheelSpin: 0,
        roll: 0,
        pitch: 0,
        shakePhase: i * 1.7 + l * 2.3,
        x: at.x,
        z: at.z,
        dx: at.dx,
        dz: at.dz,
      };
      const entryIdx = entries.length;
      group.indices.push(entryIdx);
      entries.push({
        sim,
        kind,
        color,
        wheels: group.wheels,
        bodyMeshIndex: group.indices.length - 1,
        wheelStart: totalWheels,
      });
      totalWheels += group.wheels.length;
      simVehicles.push(sim);
    });
  });

  const geometries: THREE.BufferGeometry[] = [];
  const bodyMeshes: THREE.InstancedMesh[] = [];
  const kindToMesh = new Map<VehicleKind, THREE.InstancedMesh>();
  const tintColor = new THREE.Color();

  for (const [kind, group] of byKind.entries()) {
    geometries.push(group.bodyGeo);
    const mesh = new THREE.InstancedMesh(group.bodyGeo, bodyMaterial, group.indices.length);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    group.indices.forEach((entryIdx, instanceIdx) => {
      tintColor.set(entries[entryIdx]!.color);
      mesh.setColorAt(instanceIdx, tintColor);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    bodyMeshes.push(mesh);
    kindToMesh.set(kind, mesh);
  }

  const wheelGeo = unitWheelGeometry();
  geometries.push(wheelGeo);
  const wheelMesh = new THREE.InstancedMesh(wheelGeo, wheelMaterial, totalWheels);
  wheelMesh.castShadow = true;
  wheelMesh.frustumCulled = false;

  // Reusable math objects: zero per-frame allocations.
  const mat = new THREE.Matrix4();
  const rootQuat = new THREE.Quaternion();
  const partQuat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const euler = new THREE.Euler();

  let elapsed = 0;

  function syncMatrices(): void {
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i]!;
      const v = e.sim;
      const yaw = Math.atan2(v.dx, v.dz);
      euler.set(0, yaw, 0, 'YXZ');
      rootQuat.setFromEuler(euler);

      const isLightEngine = v.kind === 'auto' || v.kind === 'scooter';
      const idleFactor = isLightEngine ? Math.max(0, 1 - v.pace / 2.0) : 0;
      const shake = idleFactor > 0 ? Math.sin(elapsed * 38 + v.shakePhase) * 0.008 * idleFactor : 0;

      euler.set(v.pitch, 0, v.roll + shake * 0.8, 'YXZ');
      partQuat.setFromEuler(euler).premultiply(rootQuat);
      pos.set(v.x, ROAD_SURFACE + Math.abs(shake), v.z);
      scl.set(1, 1, 1);
      mat.compose(pos, partQuat, scl);
      kindToMesh.get(e.kind)!.setMatrixAt(e.bodyMeshIndex, mat);

      euler.set(v.wheelSpin, 0, 0, 'YXZ');
      partQuat.setFromEuler(euler).premultiply(rootQuat);
      for (let w = 0; w < e.wheels.length; w++) {
        const ws = e.wheels[w]!;
        pos.set(ws.x, ws.r, ws.z).applyQuaternion(rootQuat);
        pos.x += v.x;
        pos.y += ROAD_SURFACE;
        pos.z += v.z;
        scl.set(ws.w, ws.r, ws.r);
        mat.compose(pos, partQuat, scl);
        wheelMesh.setMatrixAt(e.wheelStart + w, mat);
      }
    }
    for (let i = 0; i < bodyMeshes.length; i++) {
      bodyMeshes[i]!.instanceMatrix.needsUpdate = true;
    }
    wheelMesh.instanceMatrix.needsUpdate = true;
  }

  syncMatrices();

  return {
    objects: [...bodyMeshes, wheelMesh],
    obstacles: simVehicles.map((v) => ({
      get x() { return v.x; },
      get z() { return v.z; },
      // The box follows the vehicle's length and which way it is heading.
      get w() { return Math.abs(v.dx) > 0.5 ? v.length : 2; },
      get d() { return Math.abs(v.dx) > 0.5 ? 2 : v.length; },
    })),
    update(dt, walker) {
      elapsed += Math.min(Math.max(dt, 0), 0.1);
      stepTraffic(simVehicles, loops, crossings, dt, walker, elapsed);
      syncMatrices();
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of bodyMeshes) m.dispose();
      wheelMesh.dispose();
      bodyMaterial.dispose();
      wheelMaterial.dispose();
    },
  };
}

export interface Life {
  objects: THREE.Object3D[];
  dispose(): void;
}

/** Lamps, palms and landmarks: the static part of the town's life. */
export function createLife(ramp: THREE.Texture): Life {
  const lamps = createLamps(ramp);
  const palms = createPalms(ramp);
  const landmarks = createLandmarks(ramp);
  return {
    objects: [lamps.mesh, ...palms.meshes, ...landmarks.objects],
    dispose() {
      lamps.dispose();
      palms.dispose();
      landmarks.dispose();
    },
  };
}
