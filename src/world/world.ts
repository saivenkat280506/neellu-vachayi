/**
 * The static town: the ground, the roads, the seven places, the trees and the
 * street that dresses them.
 *
 * Nothing in here ever moves, so it is all merged into a handful of meshes:
 * one for the walls and roofs, one for the doors and windows, one for the ink
 * outlines and one for the ink lines. A whole town costs a few dozen draws
 * instead of one per object, and it still draws the same shapes in the same
 * places with the same colours.
 *
 * View only: the rules live in src/sim.
 */
import * as THREE from 'three';
import { createKit, mergeClean } from './kit';
import { PLACES, ROADS, TOWN, type Place } from './map';
import { createTrees, decoratePlace } from './scenery';
import { createStreet } from './street';
import { createBlocks } from './blocks';
import { createLife } from './life';
import { addGroundWear } from './groundDetail';

/** The ground reaches well past the town, so its edge never shows. */
const GROUND_SIZE = TOWN.width * 8;
/** How much wider the light kerb is than the road on every side. */
const KERB_WIDTH = 0.45;
/** Roofs overhang the walls a little. */
const OVERHANG = 1.12;
/** Roads are dark warm grey, so they read clearly against the grass. */
const ROAD = '#6b655c';
/** The kerb is a thin light line around every road. */
const KERB = '#f5ead2';
/** The grass the town stands on. */
const GROUND = '#a8d07a';
/** The dark ink of the outlines and the edge lines. */
const INK = '#1b2740';

type Rect = { x: number; z: number; w: number; d: number };

/** Split rectangles into non-overlapping pieces; shared edges have no area. */
function subtractRect(source: Rect, cut: Rect): Rect[] {
  const left = Math.max(source.x - source.w / 2, cut.x - cut.w / 2);
  const right = Math.min(source.x + source.w / 2, cut.x + cut.w / 2);
  const top = Math.max(source.z - source.d / 2, cut.z - cut.d / 2);
  const bottom = Math.min(source.z + source.d / 2, cut.z + cut.d / 2);
  if (right <= left || bottom <= top) return [source];
  const pieces: Rect[] = [];
  const add = (l: number, r: number, t: number, b: number) => {
    if (r - l > 1e-4 && b - t > 1e-4) pieces.push({ x: (l + r) / 2, z: (t + b) / 2, w: r - l, d: b - t });
  };
  const sx0 = source.x - source.w / 2;
  const sx1 = source.x + source.w / 2;
  const sz0 = source.z - source.d / 2;
  const sz1 = source.z + source.d / 2;
  add(sx0, left, sz0, sz1);
  add(right, sx1, sz0, sz1);
  add(left, right, sz0, top);
  add(left, right, bottom, sz1);
  return pieces;
}

export function nonOverlappingRoads(padding = 0): Rect[] {
  const claimed: Rect[] = [];
  const result: Rect[] = [];
  for (const road of ROADS) {
    const rect = { x: road.x, z: road.z, w: road.w + padding, d: road.d + padding };
    let pending = [rect];
    for (const used of claimed) pending = pending.flatMap((piece) => subtractRect(piece, used));
    result.push(...pending);
    claimed.push(rect);
  }
  return result;
}

export interface TownWorld {
  /** The objects to add to the scene. */
  objects: THREE.Object3D[];
  /** The box each place occupies, so the camera can stay clear of it. */
  bounds: THREE.Box3[];
  /** Free every geometry and material the world made. */
  dispose(): void;
}

/** A four step ramp, so the toon light lands in flat bands. */
export function toonRamp(): THREE.DataTexture {
  const steps = [96, 152, 208, 255];
  const data = new Uint8Array(steps.length * 4);
  steps.forEach((value, i) => {
    data[i * 4] = value;
    data[i * 4 + 1] = value;
    data[i * 4 + 2] = value;
    data[i * 4 + 3] = 255;
  });
  const texture = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/** Height of the pyramid roof over a place. */
export function roofHeightOf(place: Place): number {
  return Math.max(2.4, Math.min(place.w, place.d) * 0.42);
}

/** The hex colour of a place's walls, split into red, green and blue. */
function rgbOf(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** The hex colour of a red, green and blue triple. */
function hexOf(r: number, g: number, b: number): string {
  const part = (value: number) =>
    Math.round(Math.max(0, Math.min(255, value)))
      .toString(16)
      .padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

/**
 * The roof colour of a place: a darker shade of its own wall colour.
 *
 * The hue is kept, so a blue wall still gets a blue roof, and the lightness
 * is pulled down in HSL, which keeps the roof a colour of its building
 * instead of the near black navy every roof used to share.
 */
function roofColorOf(wall: string): string {
  const [r, g, b] = rgbOf(wall).map((value) => value / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;

  const l2 = l * 0.7;
  const s2 = Math.min(1, s * 1.15);
  const c = (1 - Math.abs(2 * l2 - 1)) * s2;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l2 - c / 2;

  let parts: [number, number, number];
  if (h < 60) parts = [c, x, 0];
  else if (h < 120) parts = [x, c, 0];
  else if (h < 180) parts = [0, c, x];
  else if (h < 240) parts = [0, x, c];
  else if (h < 300) parts = [x, 0, c];
  else parts = [c, 0, x];

  return hexOf((parts[0] + m) * 255, (parts[1] + m) * 255, (parts[2] + m) * 255);
}

/**
 * Draw the town itself: ground, roads, places, trees and the street.
 *
 * The returned handle frees every geometry and material it made.
 */
export function createTownWorld(ramp: THREE.Texture): TownWorld {
  const materials: THREE.Material[] = [];
  const geometries = new Set<THREE.BufferGeometry>();
  const own = <G extends THREE.BufferGeometry>(geometry: G): G => {
    geometries.add(geometry);
    return geometry;
  };
  const objects: THREE.Object3D[] = [];
  const bounds: THREE.Box3[] = [];

  // ---- ground ------------------------------------------------------------
  const groundMat = new THREE.MeshToonMaterial({ color: GROUND, gradientMap: ramp });
  addGroundWear(groundMat, 'grass');
  materials.push(groundMat);
  const ground = new THREE.Mesh(own(new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE)), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.08;
  ground.receiveShadow = true;
  objects.push(ground);

  // ---- roads -------------------------------------------------------------
  // Every kerb goes into one mesh and every road into another, so the whole
  // road network costs two draws.
  const roadMat = new THREE.MeshToonMaterial({ color: ROAD, gradientMap: ramp });
  const kerbMat = new THREE.MeshToonMaterial({ color: KERB, gradientMap: ramp });
  addGroundWear(roadMat, 'road');
  materials.push(roadMat, kerbMat);
  const kerbParts: THREE.BufferGeometry[] = [];
  const roadParts: THREE.BufferGeometry[] = [];
  for (const rect of nonOverlappingRoads(KERB_WIDTH)) {
    kerbParts.push(new THREE.BoxGeometry(rect.w, 0.16, rect.d).translate(rect.x, 0.03, rect.z));
  }
  for (const rect of nonOverlappingRoads()) {
    roadParts.push(new THREE.BoxGeometry(rect.w, 0.18, rect.d).translate(rect.x, 0.06, rect.z));
  }
  objects.push(new THREE.Mesh(own(mergeClean(kerbParts)), kerbMat));
  const strip = new THREE.Mesh(own(mergeClean(roadParts)), roadMat);
  strip.receiveShadow = true;
  objects.push(strip);

  // ---- places ------------------------------------------------------------
  // The walls and roofs of every place go into one mesh, the doors and
  // windows into another, the dark outlines into a third and all the ink
  // lines into one.
  const wallKit = createKit();
  const trimKit = createKit();
  const outlineParts: THREE.BufferGeometry[] = [];
  const inkPoints: number[] = [];
  const roofTemplate = new THREE.ConeGeometry(1, 1, 4);
  roofTemplate.rotateY(Math.PI / 4);

  /** Add the edges of a geometry to the ink lines of the whole town. */
  function pushEdges(geometry: THREE.BufferGeometry, matrix?: THREE.Matrix4): void {
    const edges = new THREE.EdgesGeometry(geometry, 30);
    if (matrix) edges.applyMatrix4(matrix);
    for (const value of edges.getAttribute('position').array) inkPoints.push(value);
    edges.dispose();
  }

  for (const place of PLACES) {
    const mine = new Map<string, THREE.Material>();
    const toon = (color: string): THREE.Material => {
      let material = mine.get(color);
      if (!material) {
        material = new THREE.MeshToonMaterial({ color, gradientMap: ramp });
        mine.set(color, material);
        materials.push(material);
      }
      return material;
    };

    const roofHeight = roofHeightOf(place);
    const roofScale = new THREE.Vector3(
      (place.w * OVERHANG) / Math.SQRT2,
      roofHeight,
      (place.d * OVERHANG) / Math.SQRT2,
    );

    // The walls of the place.
    const bodyGeo = new THREE.BoxGeometry(place.w, place.h, place.d)
      .translate(0, place.h / 2, 0)
      .translate(place.x, 0, place.z);
    pushEdges(bodyGeo);
    wallKit.add(bodyGeo, place.color, false);

    // The roof: the same pyramid on every place, scaled to the footprint.
    pushEdges(
      roofTemplate,
      new THREE.Matrix4()
        .makeTranslation(place.x, 0, place.z)
        .multiply(new THREE.Matrix4().makeTranslation(0, place.h + roofHeight / 2, 0))
        .multiply(new THREE.Matrix4().makeScale(roofScale.x, roofScale.y, roofScale.z)),
    );
    wallKit.add(
      roofTemplate
        .clone()
        .scale(roofScale.x, roofScale.y, roofScale.z)
        .translate(0, place.h + roofHeight / 2, 0)
        .translate(place.x, 0, place.z),
      roofColorOf(place.color),
      false,
    );

    // The dark edge around a solid: the same shape, a little larger, inside
    // out. The body outline is dropped a touch, so its foot hides under the
    // ground instead of showing a rim above the roof line.
    outlineParts.push(
      new THREE.BoxGeometry(place.w, place.h, place.d)
        .scale(1.025, 1, 1.025)
        .translate(0, place.h / 2 - 0.06, 0)
        .translate(place.x, 0, place.z),
    );
    outlineParts.push(
      roofTemplate
        .clone()
        .scale(roofScale.x * 1.03, roofScale.y * 1.03, roofScale.z * 1.03)
        .translate(0, place.h + roofHeight / 2, 0)
        .translate(place.x, 0, place.z),
    );

    // Doors, windows and awnings: they sit on the walls and cast no shadow.
    const detail = new THREE.Group();
    detail.position.set(place.x, 0, place.z);
    decoratePlace(detail, place, toon, own);
    detail.updateMatrixWorld(true);
    for (const child of detail.children as THREE.Mesh[]) {
      const world = child.geometry.clone().applyMatrix4(child.matrixWorld);
      pushEdges(world);
      trimKit.add(world, `#${(child.material as THREE.MeshToonMaterial).color.getHexString()}`, false);
    }

    bounds.push(
      new THREE.Box3(
        new THREE.Vector3(place.x - (place.w * OVERHANG) / 2, 0, place.z - (place.d * OVERHANG) / 2),
        new THREE.Vector3(
          place.x + (place.w * OVERHANG) / 2,
          place.h + roofHeight * 0.8,
          place.z + (place.d * OVERHANG) / 2,
        ),
      ),
    );
  }

  const wallMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  materials.push(wallMat);
  const walls = new THREE.Mesh(own(wallKit.merge().geometry), wallMat);
  walls.castShadow = true;
  walls.receiveShadow = true;
  objects.push(walls);

  const trimMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  materials.push(trimMat);
  objects.push(new THREE.Mesh(own(trimKit.merge().geometry), trimMat));

  const outlineMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  materials.push(outlineMat);
  objects.push(new THREE.Mesh(own(mergeClean(outlineParts)), outlineMat));

  const inkMat = new THREE.LineBasicMaterial({ color: INK });
  materials.push(inkMat);
  const inkGeometry = own(new THREE.BufferGeometry());
  inkGeometry.setAttribute('position', new THREE.Float32BufferAttribute(inkPoints, 3));
  objects.push(new THREE.LineSegments(inkGeometry, inkMat));

  // ---- trees and street --------------------------------------------------
  const trees = createTrees(ramp, own);
  materials.push(...trees.materials);
  objects.push(...trees.meshes);

  const street = createStreet(ramp);
  objects.push(...street.objects);

  const blocks = createBlocks(ramp);
  objects.push(...blocks.objects);

  const life = createLife(ramp);
  objects.push(...life.objects);

  return {
    objects,
    bounds,
    dispose(): void {
      street.dispose();
      blocks.dispose();
      life.dispose();
      // Instanced trees also hold per-instance buffers.
      for (const mesh of trees.meshes) mesh.dispose();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
    },
  };
}
