import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PLACES } from './map';
import { fitTownCamera } from './townScene';

/** Every corner of a place, including the roof and the label above it. */
function placeCorners(): THREE.Vector3[] {
  const corners: THREE.Vector3[] = [];
  for (const place of PLACES) {
    const hw = place.w / 2;
    const hd = place.d / 2;
    for (const x of [place.x - hw, place.x + hw]) {
      for (const z of [place.z - hd, place.z + hd]) {
        corners.push(new THREE.Vector3(x, 0, z));
        corners.push(new THREE.Vector3(x, place.h + 4, z));
      }
    }
  }
  return corners;
}

describe('town camera', () => {
  const aspects = [0.5, 0.75, 1, 4 / 3, 16 / 9, 21 / 9, 3];

  for (const aspect of aspects) {
    it(`keeps the whole town in frame at ${aspect.toFixed(2)}`, () => {
      const camera = new THREE.PerspectiveCamera(50, aspect, 0.1, 1000);
      fitTownCamera(camera);
      camera.updateMatrixWorld(true);

      for (const corner of placeCorners()) {
        const projected = corner.clone().project(camera);
        expect(projected.z, 'corner is in front of the camera').toBeLessThan(1);
        expect(Math.abs(projected.x), 'corner is inside the frame').toBeLessThanOrEqual(1);
        expect(Math.abs(projected.y), 'corner is inside the frame').toBeLessThanOrEqual(1);
      }
    });
  }

  it('keeps the same angle at every aspect', () => {
    const wide = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
    const tall = new THREE.PerspectiveCamera(50, 0.5, 0.1, 1000);
    fitTownCamera(wide);
    fitTownCamera(tall);

    const direction = (camera: THREE.PerspectiveCamera) =>
      camera.getWorldDirection(new THREE.Vector3());
    const wideDirection = direction(wide);
    const tallDirection = direction(tall);
    wideDirection.toArray().forEach((value, i) => {
      expect(tallDirection.toArray()[i]).toBeCloseTo(value, 10);
    });

    expect(tall.position.length()).toBeGreaterThan(wide.position.length());
  });
});
