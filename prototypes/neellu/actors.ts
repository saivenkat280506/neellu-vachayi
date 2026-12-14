import * as THREE from 'three';

/** The same four-step toon ramp First Rupee uses for its people. */
export function toonRamp(): THREE.DataTexture {
  const steps = [96, 152, 208, 255];
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((v, i) => data.set([v, v, v, 255], i * 4));
  const texture = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/** Wrap a person: `root` sets height/position, `sway` tilts the body (strain, wobble). */
export function actorGroup(person: THREE.Group, size: number): { root: THREE.Group; sway: THREE.Group } {
  const root = new THREE.Group();
  const sway = new THREE.Group();
  sway.scale.setScalar(size);
  root.add(sway);
  sway.add(person);
  return { root, sway };
}
