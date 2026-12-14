import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CANAL, PLACES } from './map';

/** Small movements that make the town feel alive: water, cloth, birds, smoke. */
export interface Ambient {
  objects: THREE.Object3D[];
  /** `time` is in seconds. Must not allocate. */
  update(time: number): void;
  dispose(): void;
}

/** Shared by scenery vertex shaders so the whole town uses one clock. */
export const ambientTime: THREE.IUniform<number> = { value: 0 };
export const ambientMotionEnabled =
  typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function animatedMaterial(color: string, kind: 'water' | 'effects'): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({
    color,
    vertexColors: kind === 'effects',
    transparent: kind === 'effects',
    opacity: 1,
    side: THREE.DoubleSide,
    depthWrite: kind !== 'effects',
  });
  material.customProgramCacheKey = () => `ambient-${kind}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = ambientTime;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      '#include <common>\nuniform float uTime;\nvarying float vMotion;\n',
    );
    if (kind === 'effects') {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        '#include <common>\nattribute float aSmoke;\nvarying float vSmoke;\nvarying vec2 vPuff;\n',
      );
    }
    if (kind === 'water') {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWater;\n');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWater;\n');
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float ripple = sin(position.x * 1.65 + position.z * 0.75 + uTime * 1.2)
           + sin(position.x * 0.72 - position.z * 1.1 - uTime * 0.83);
         transformed.y += ripple * 0.012;
         vWater = position.xz;
         vMotion = ripple;
        `,
      );
    } else {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vSmoke = aSmoke;
         float motion = sin(position.x * 2.4 + position.y * 1.7 + uTime * 2.1);
         float plume = uTime * 0.7 + uv.y * 4.0 + position.x * 0.8;
         vPuff = uv;
         transformed.z += mix(motion * uv.x * 0.14, sin(plume) * uv.y * 0.18, aSmoke);
         transformed.y += mix(sin(uTime * 1.4 + position.x * 2.0) * uv.x * 0.05, sin(plume * 0.65) * uv.y * 0.12, aSmoke);
         transformed.x += aSmoke * cos(plume * 0.8) * uv.y * 0.12;
         vMotion = motion;
        `,
      );
    }
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nuniform float uTime;\nvarying float vMotion;\n',
    );
    if (kind === 'effects') {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        '#include <common>\nvarying float vSmoke;\nvarying vec2 vPuff;\n',
      );
    }
    if (kind === 'water') {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         // Short streaks of light drifting along the canal.
         float band = sin(vWater.y * 1.6 - uTime * 1.1 + sin(vWater.x * 0.9) * 1.4);
         float broken = sin(vWater.x * 1.9 + vWater.y * 0.27 + uTime * 0.4);
         float glint = smoothstep(0.9, 1.0, band) * smoothstep(0.35, 0.9, broken) * 0.16;
         diffuseColor.rgb += vec3(glint * 0.72, glint * 0.88, glint);
        `,
      );
    } else {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         // Soft at the sides and the top, in puffs that rise.
         float side = smoothstep(0.0, 0.5, 0.5 - abs(vPuff.x - 0.5));
         float puff = 0.65 + 0.35 * sin(vPuff.y * 14.0 - uTime * 2.2 + vMotion);
         float rise = smoothstep(0.0, 0.15, vPuff.y) * (1.0 - vPuff.y);
         diffuseColor.a *= mix(1.0, side * puff * rise * 1.6, vSmoke);
        `,
      );
    }
  };
  return material;
}

function addMesh(
  objects: THREE.Object3D[],
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[],
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
): THREE.Mesh {
  geometries.push(geometry);
  materials.push(material);
  const mesh = new THREE.Mesh(geometry, material);
  objects.push(mesh);
  return mesh;
}

function tintEffect(geometry: THREE.BufferGeometry, color: string, alpha = 1): THREE.BufferGeometry {
  const count = geometry.getAttribute('position').count;
  const tint = new THREE.Color(color);
  const colors = new Float32Array(count * 4);
  const smoke = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    colors.set([tint.r, tint.g, tint.b, alpha], i * 4);
    smoke[i] = alpha < 1 ? 1 : 0;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  geometry.setAttribute('aSmoke', new THREE.BufferAttribute(smoke, 1));
  return geometry;
}

export function createAmbient(_ramp: THREE.Texture): Ambient {
  const objects: THREE.Object3D[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // A segmented surface gives the vertex shader enough points to form gentle ripples.
  const waterGeo = new THREE.PlaneGeometry(CANAL.w - 0.8, CANAL.d - 4, 20, 120);
  waterGeo.rotateX(-Math.PI / 2);
  // Troughs stay above the still water below (top 0.03), so they never cross.
  waterGeo.translate(CANAL.x, 0.07, CANAL.z);
  const water = addMesh(objects, geometries, materials, waterGeo, animatedMaterial('#5795a4', 'water'));
  water.frustumCulled = false;

  // The plaza flag and its pole. The pole has no uv spread, so it stays still.
  const clothParts: THREE.BufferGeometry[] = [];
  const plazaFlag = new THREE.PlaneGeometry(1.6, 1.0, 4, 3);
  plazaFlag.translate(-34, 5.6, 28);
  clothParts.push(tintEffect(plazaFlag, '#d9573f'));
  const pole = new THREE.BoxGeometry(0.1, 6.2, 0.1);
  pole.translate(-34.85, 3.1, 28);
  (pole.getAttribute('uv') as THREE.BufferAttribute).array.fill(0);
  clothParts.push(tintEffect(pole, '#5b4a3a'));
  // Merge identical attribute layouts without adding a draw call per awning.
  // Three small flocks circle at different heights and phases; one instanced draw.
  const birdGeometry = new THREE.BufferGeometry();
  birdGeometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-0.48, 0, 0, 0, 0.13, 0, 0.48, 0, 0, 0, 0.05, 0.12], 3),
  );
  birdGeometry.computeVertexNormals();
  const birdMaterial = new THREE.MeshBasicMaterial({ color: '#364152', side: THREE.DoubleSide });
  const birdCount = 18;
  const birds = new THREE.InstancedMesh(birdGeometry, birdMaterial, birdCount);
  const birdMatrix = new THREE.Matrix4();
  const birdPos = new THREE.Vector3();
  const birdScale = new THREE.Vector3();
  const birdRot = new THREE.Quaternion();
  const euler = new THREE.Euler();
  for (let i = 0; i < birdCount; i++) {
    const flock = Math.floor(i / 6);
    const n = i % 6;
    birdPos.set(-18 + flock * 28 + n * 1.8, 34 + flock * 8 + (n % 3) * 1.6, -18 + flock * 20);
    birdScale.setScalar(0.7 + (n % 2) * 0.18);
    euler.set(0, (n / 6) * Math.PI * 2, 0);
    birdRot.setFromEuler(euler);
    birdMatrix.compose(birdPos, birdRot, birdScale);
    birds.setMatrixAt(i, birdMatrix);
  }
  birds.instanceMatrix.needsUpdate = true;
  objects.push(birds);
  geometries.push(birdGeometry);
  materials.push(birds.material);
  birds.frustumCulled = false;
  const birdData = Array.from({ length: birdCount }, (_, i) => ({
    phase: i * 1.17,
    radius: 4.5 + (i % 3) * 0.9,
    height: 34 + Math.floor(i / 6) * 8 + (i % 3) * 1.6,
    centerX: -18 + Math.floor(i / 6) * 28,
    centerZ: -18 + Math.floor(i / 6) * 20,
    scale: 0.7 + (i % 2) * 0.18,
  }));
  const flockPosition = new THREE.Vector3();
  const flockScale = new THREE.Vector3();
  const flockRotation = new THREE.Quaternion();
  const flockMatrix = new THREE.Matrix4();

  // One merged plume mesh supplies the chai stall, kiln and district rooftops.
  const smokeParts: THREE.BufferGeometry[] = [];
  const chimneys = [
    ...PLACES.filter((p) => p.id === 'workshop').map((p) => ({ x: p.x + p.w * 0.22, y: p.h + 1.3, z: p.z })),
  ];
  chimneys.forEach((c, i) => {
    const plume = new THREE.PlaneGeometry(1.1, 3.6, 3, 8);
    plume.translate(c.x + (i % 2) * 0.4, c.y + 1.8, c.z);
    smokeParts.push(tintEffect(plume, '#e6e0d3', 0.42));
  });
  const effects = addMesh(objects, geometries, materials, mergeAnimated([...clothParts, ...smokeParts]), animatedMaterial('#ffffff', 'effects'));
  effects.frustumCulled = false;

  const update = (time: number) => {
    if (!ambientMotionEnabled) return;
    ambientTime.value = time;
    for (let i = 0; i < birdData.length; i++) {
      const bird = birdData[i]!;
      const angle = time * 0.16 + bird.phase;
      flockPosition.set(
        bird.centerX + Math.cos(angle) * bird.radius,
        bird.height + Math.sin(angle * 1.7) * 1.2,
        bird.centerZ + Math.sin(angle) * bird.radius,
      );
      flockScale.setScalar(bird.scale);
      flockRotation.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -angle + Math.PI / 2);
      flockMatrix.compose(flockPosition, flockRotation, flockScale);
      birds.setMatrixAt(i, flockMatrix);
    }
    birds.instanceMatrix.needsUpdate = true;
  };
  return {
    objects,
    update,
    dispose(): void {
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
    },
  };
}

function mergeAnimated(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const geometries = parts.map((part) => {
    const geo = part.toNonIndexed();
    if (geo !== part) part.dispose();
    return geo;
  });
  const merged = mergeGeometries(geometries);
  for (const geometry of geometries) geometry.dispose();
  return merged ?? new THREE.BufferGeometry();
}
