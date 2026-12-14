/**
 * Ground wear painted in the shader: soft patches of colour on the grass,
 * asphalt and paving, paving joints and painted kerb stripes. It adds no
 * triangles and no stacked layers, so nothing on the ground can flicker.
 *
 * Also the one table of every flat ground height, so new layers keep clear.
 */
import type * as THREE from 'three';

/** Top faces of every flat ground layer, lowest first. Overlapping layers keep 0.02 apart. */
export const GROUND_LAYERS = {
  grass: -0.08,
  plate: 0.02,
  kerbBase: 0.11,
  road: 0.15,
  roadMark: 0.175,
  manhole: 0.172,
  footpath: 0.19,
  kerbStone: 0.21,
  drainCover: 0.21,
} as const;

/** The colours the shader looks for, so it paints only the surfaces it should. */
export const WALK_COLOR = '#d8c7a8';
export const KERB_STONE = '#c9c2b2';

export type GroundKind = 'grass' | 'road' | 'chunk';

const NOISE = /* glsl */ `
varying vec3 vGroundPos;
varying vec3 vGroundNormal;
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** Soft blotches a few metres across, in -1..1. */
float gWear(vec2 p) { return (gNoise(p * 0.11) * 0.65 + gNoise(p * 0.37 + 7.3) * 0.35) * 2.0 - 1.0; }
/** A thin anti-aliased line every 'size' metres, faded out with distance. */
float gGrid(float v, float size, float width) {
  float d = abs(fract(v / size + 0.5) - 0.5) * size;
  float w = fwidth(v);
  return (1.0 - smoothstep(width, width + w * 1.2, d)) * (1.0 - smoothstep(0.04, 0.12, w));
}
`;

/** Add the shader wear to a toon material. Safe to call once per material. */
export function addGroundWear(material: THREE.Material, kind: GroundKind, walk = WALK_COLOR, kerb = KERB_STONE): void {
  const hex = (c: string) => {
    const n = parseInt(c.slice(1), 16);
    // Vertex colours arrive in linear space.
    const lin = (v: number) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
    return `vec3(${lin((n >> 16) & 255).toFixed(4)}, ${lin((n >> 8) & 255).toFixed(4)}, ${lin(n & 255).toFixed(4)})`;
  };
  const previous = material.onBeforeCompile;
  material.customProgramCacheKey = () => `ground-${kind}-${walk}-${kerb}`;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGroundPos;\nvarying vec3 vGroundNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGroundPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvGroundNormal = normalize(mat3(modelMatrix) * objectNormal);');
    let paint = '';
    if (kind === 'grass') {
      paint = `float w = gWear(vGroundPos.xz);
        diffuseColor.rgb *= 1.0 + w * 0.07;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.38, 0.22), smoothstep(0.55, 0.95, gNoise(vGroundPos.xz * 0.05 + 3.1)) * 0.18);`;
    } else if (kind === 'road') {
      paint = `if (vGroundNormal.y > 0.9) {
          float w = gWear(vGroundPos.xz * 1.3);
          diffuseColor.rgb *= 1.0 + w * 0.06;
          float patchy = smoothstep(0.72, 0.8, gNoise(floor(vGroundPos.xz / 3.0) * 1.7));
          diffuseColor.rgb *= 1.0 - patchy * 0.07;
        }`;
    } else {
      paint = `vec3 walkC = ${hex(walk)};
        vec3 kerbC = ${hex(kerb)};
        bool flatTop = vGroundNormal.y > 0.9 && vGroundPos.y < 0.4;
        if (flatTop) diffuseColor.rgb *= 1.0 + gWear(vGroundPos.xz) * 0.05;
        if (flatTop && distance(vColor.rgb, walkC) < 0.01) {
          // Paving slabs in running bond.
          float row = floor(vGroundPos.z / 0.9);
          float joint = max(gGrid(vGroundPos.z, 0.9, 0.018), gGrid(vGroundPos.x + mod(row, 2.0) * 0.6, 1.2, 0.018));
          diffuseColor.rgb *= 1.0 - joint * 0.16;
          diffuseColor.rgb *= 1.0 + (gHash(floor(vec2(vGroundPos.x / 1.2 + mod(row, 2.0) * 0.5, row))) - 0.5) * 0.05;
        }
        if (vGroundNormal.y < 0.5 && vGroundPos.y < 0.3 && distance(vColor.rgb, kerbC) < 0.01) {
          // Painted kerb faces: charcoal and cream blocks along the road.
          float along = abs(vGroundNormal.x) > 0.5 ? vGroundPos.z : vGroundPos.x;
          float band = step(0.5, fract(along / 2.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.05, 0.05, 0.055), vec3(0.78, 0.74, 0.66), band), 0.75);
        }`;
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${paint}`);
  };
  material.needsUpdate = true;
}
