/**
 * The flat town, drawn.
 *
 * View only: the rules live in src/sim, this file turns the layout in
 * src/world/map.ts into a scene. Nothing here decides game rules.
 *
 * Frames run while anything moves. With reduced motion the neighbours stand
 * still and it renders only on demand.
 */
import * as THREE from 'three';
import {
  MOVE_KEYS,
  SPEED,
  START,
  TALK_RANGE,
  inputFromKeys,
  nearestPlace,
  rotateInput,
  steer,
  stepPlayer,
  type Obstacle,
  type Vec2,
} from '../sim/movement';
import {
  BLOCKS,
  LAMPS,
  LAMP_SIZE,
  LANDMARKS,
  PALMS,
  PARK_BENCHES,
  LAKSHMI_SPOT,
  ROADS,
  CANAL,
  PEOPLE,
  PERSON_SIZE,
  PLACES,
  SHOPS,
  SHOPPERS,
  STREET_OBSTACLES,
  TOWN,
  TREES,
  TREE_SIZE,
  type PersonId,
  type PlaceId,
} from './map';
import { createPlayer, type Look, NAMED_LOOKS } from './player';
import { createStick } from '../ui/stick';
import { createTownWorld, roofHeightOf, toonRamp } from './world';
import { createSky, createTraffic, HORIZON } from './life';
import { createAmbient } from './ambient';
import { cameraPullIn, createShadowSnap, distanceFade, separateLabelRects, separateWalker, walkerTouchesSolid, within } from './stable';
import { BARKS } from '../content/barks';

/** Paper palette: cream sheet, dark roads, ink outlines. */
const PAPER = HORIZON;
/** Roofs overhang the walls a little. */
const OVERHANG = 1.12;
/** Camera: a fixed three-quarter view from the south-east, looking down. */
const CAM_AZIMUTH = (25 * Math.PI) / 180;
const CAM_ELEVATION = (45 * Math.PI) / 180;
const CAM_FOV = 50;
/** A little air around the town, so nothing touches the frame edge. */
const FIT_MARGIN = 1.06;
/** Room kept above each roof for the name label. */
const LABEL_GAP = 1;
/** Below this stage width the labels switch to short names and smaller type. */
const COMPACT_WIDTH = 500;
/** Keep the labels this far from the edge of the stage. */
const LABEL_PAD = 6;
/** The chase camera: close behind the walker, looking a little ahead. */
const CHASE_BACK = 6.2;
const CHASE_UP = 2.5;
const CHASE_AHEAD = 2.2;
const CHASE_FOV = 52;
/** Names further than this are hidden while walking. */
const LABEL_RANGE = 26;
/** Place names show from this far away while walking, so you can see where to head. */
const PLACE_LABEL_RANGE = 140;
/** Holding Shift (or pushing the stick all the way) jogs this much faster. */
const RUN = 1.7;
/** Passers-by further than this from the walker are hidden and still. */
const CROWD_RANGE = 60;
/** Fog while walking: the far town fades into the sky instead of popping. */
const FOG_NEAR = 40;
const FOG_FAR = 150;
/** Which way the walker faces on arrival: east, down the main street. */
const START_HEADING = Math.PI / 2;
/** How close to a wall counts as being at that place. */
const NEAR_RANGE = 2.6;
/** The point the camera looks at, above the player's feet. */
const FOLLOW_HEIGHT = 1.52;
/** How fast the camera catches up with the player, in seconds. */
const CAMERA_TAU = 0.18;
/** The longest frame the scene may step in, in seconds. */
const MAX_FRAME = 0.1;

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const miniX = (x: number) => ((x + TOWN.width / 2) / TOWN.width) * 128;
const miniY = (z: number) => ((z + TOWN.depth / 2) / TOWN.depth) * 128;

/**
 * The neighbours strolling up and down the footpaths.
 *
 * Each entry is where the walk starts, where it ends, how far down the
 * footpath it stays, the shirt it wears and how fast it walks.
 */
const SHIRTS = ['#d9573f', '#e3a92f', '#6a58a8', '#3f7fbf', '#2f8c72', '#c2417a', '#e07a5f', '#5b8c5a', '#8d6cab', '#d4a017'];
const STROLLERS: readonly (readonly [number, number, number, string, number, boolean])[] = (() => {
  const list: [number, number, number, string, number, boolean][] = [
    // The bazaar footpaths, as before.
    [-21, -9.8, -4.1, SHIRTS[0]!, 1.5, true],
    [-2, 12, 4.2, SHIRTS[1]!, 1.2, true],
    [-1, 12.5, -3.9, SHIRTS[2]!, 1.7, true],
    [-21.5, -10.5, 4.3, SHIRTS[3]!, 1.1, true],
  ];
  // Two walkers on the footpaths of every other road, one each side.
  ROADS.forEach((road, r) => {
    const alongX = road.w > road.d;
    const length = alongX ? road.w : road.d;
    for (const side of [-1, 1]) {
      const centre = alongX ? road.x : road.z;
      const offset = (alongX ? road.z : road.x) + side * ((alongX ? road.d : road.w) / 2 + 1.1);
      const from = centre - length / 2 + 6 + ((r * 13 + side * 7 + 40) % 30);
      const to = Math.min(centre + length / 2 - 6, from + 26 + ((r * 7) % 20));
      list.push([from, to, offset, SHIRTS[(r * 2 + (side > 0 ? 1 : 0) + 4) % SHIRTS.length]!, 1.1 + ((r * 3 + side) % 5) * 0.15, alongX]);
    }
  });
  return list;
})();

/** What the camera looks at: the middle of the built up town. */
const TARGET = new THREE.Vector3(0, 2.5, 0);
/** From the target towards the camera. */
const VIEW = new THREE.Vector3(
  Math.sin(CAM_AZIMUTH) * Math.cos(CAM_ELEVATION),
  Math.sin(CAM_ELEVATION),
  Math.cos(CAM_AZIMUTH) * Math.cos(CAM_ELEVATION),
);

/** The corners of the built up town, which the camera has to keep in frame. */
const CORNERS: THREE.Vector3[] = (() => {
  const corners: THREE.Vector3[] = [
    new THREE.Vector3(-TOWN.width / 2, 0, -TOWN.depth / 2),
    new THREE.Vector3(-TOWN.width / 2, 24, TOWN.depth / 2),
    new THREE.Vector3(TOWN.width / 2, 0, -TOWN.depth / 2),
    new THREE.Vector3(TOWN.width / 2, 24, TOWN.depth / 2),
  ];
  for (const place of PLACES) {
    const hw = (place.w * OVERHANG) / 2;
    const hd = (place.d * OVERHANG) / 2;
    const top = place.h + roofHeightOf(place) + LABEL_GAP;
    for (const x of [place.x - hw, place.x + hw]) {
      for (const z of [place.z - hd, place.z + hd]) {
        corners.push(new THREE.Vector3(x, 0, z));
        corners.push(new THREE.Vector3(x, top, z));
      }
    }
  }
  return corners;
})();

/**
 * The point the camera looks at, centred on the town itself.
 *
 * The town is not symmetric around the origin: the west end reaches much
 * further than the east end. Balancing the corners along the camera's own
 * axes keeps the whole town in the middle of the frame, so it uses the
 * width it has instead of hugging one edge.
 */
const CENTRE: THREE.Vector3 = (() => {
  const forward = VIEW.clone().negate();
  const right = new THREE.Vector3().crossVectors(forward, WORLD_UP).normalize();
  const up = new THREE.Vector3().crossVectors(right, forward).normalize();
  let minRight = Infinity;
  let maxRight = -Infinity;
  let minUp = Infinity;
  let maxUp = -Infinity;
  for (const corner of CORNERS) {
    const offset = corner.clone().sub(TARGET);
    const r = offset.dot(right);
    const u = offset.dot(up);
    minRight = Math.min(minRight, r);
    maxRight = Math.max(maxRight, r);
    minUp = Math.min(minUp, u);
    maxUp = Math.max(maxUp, u);
  }
  return TARGET.clone()
    .addScaledVector(right, (minRight + maxRight) / 2)
    .addScaledVector(up, (minUp + maxUp) / 2);
})();

/**
 * How far back the camera has to sit to hold every corner of the town.
 *
 * The camera keeps its fixed angle and only moves back or forward, so the
 * town is always fully visible whatever the shape of the stage.
 */
function townDistance(aspect: number): number {
  const forward = VIEW.clone().negate();
  const right = new THREE.Vector3().crossVectors(forward, WORLD_UP).normalize();
  const up = new THREE.Vector3().crossVectors(right, forward).normalize();
  const tanV = Math.tan(THREE.MathUtils.degToRad(CAM_FOV) / 2);
  const tanH = tanV * Math.max(aspect, 0.01);

  let distance = 0;
  const offset = new THREE.Vector3();
  for (const corner of CORNERS) {
    offset.copy(corner).sub(CENTRE);
    const depth = offset.dot(forward);
    distance = Math.max(
      distance,
      Math.abs(offset.dot(right)) / tanH - depth,
      Math.abs(offset.dot(up)) / tanV - depth,
    );
  }

  return Math.max(distance * FIT_MARGIN, 30);
}

/**
 * Point a camera so that the whole town is in frame.
 *
 * The camera keeps its fixed angle and only moves back or forward, so the
 * town is always fully visible whatever the shape of the stage. Exported so
 * the framing can be checked without a browser.
 */
export function fitTownCamera(camera: THREE.PerspectiveCamera): void {
  const distance = townDistance(camera.aspect);
  camera.fov = CAM_FOV;
  camera.position.copy(CENTRE).addScaledVector(VIEW, distance);
  camera.lookAt(CENTRE);
  camera.near = Math.max(0.5, distance * 0.05);
  camera.far = distance * 3 + 200;
  camera.updateProjectionMatrix();
}

export interface TownHandle {
  /** True while the whole-town overview is on screen. */
  readonly overview: boolean;
  /** Switch between the camera that follows the player and the overview. */
  setOverview(overview: boolean): void;
  /** Where the walker stands now. */
  readonly position: Vec2;
  /** While paused the walker ignores keys and the stick. */
  setPaused(paused: boolean): void;
  /** Gold sparkles over things worth a closer look. */
  setMarkers(markers: { id: string; x: number; z: number }[]): void;
  /** Change settings live. */
  configure(settings: Partial<TownSettings>): void;
  /** Who is talking in a conversation now, so the camera frames them. */
  setSpeaker(person: PersonId | null): void;
  /** Walk a temporary person from a street entrance to the player. */
  visitor(look: Look, from: Vec2, onArrive: () => void): { dispose(): void };
  dispose(): void;
}

export interface TownOptions {
  /** Where the walker begins. */
  start?: Vec2;
  /** The walker has come to rest. */
  onRest?(position: Vec2): void;
  /** The person the walker moved into or out of talking range of. */
  onNear?(person: PersonId | null): void;
  /** Where the story wants the walker to go next, if anywhere. */
  guide?(): { x: number; z: number; label: string } | null;
  /** The place the walker moved up to or away from. */
  onPlace?(place: PlaceId | null): void;
  /** Settings at start. */
  settings?: Partial<TownSettings>;
  /** How the player's founder looks. */
  look?: Look;
  /** The marker the walker moved up to or away from. */
  onMarker?(id: string | null): void;
  /** Open with an aerial shot that glides down to the walker. */
  intro?: boolean;
  /** How loud the person speaking is right now, 0..1, to move their mouth. */
  speechLevel?(): number;
}

/** Player-facing settings the town honours live. */
export interface TownSettings {
  /** 'free': WASD moves relative to the camera; 'classic': A/D turn. */
  controls: 'free' | 'classic';
  /** Camera distance multiplier. */
  camera: number;
  /** 'low' drops shadows and renders at 1x for slower devices. */
  quality: 'high' | 'low';
  /** Show the guide pin. */
  guide: boolean;
  /** Run without holding Shift. */
  run: boolean;
}

/** True when this browser can hand us a WebGL context. */
export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Keep a value between low and high, falling back when the range is empty. */
function clamp(value: number, low: number, high: number, fallback: number): number {
  if (high < low) return fallback;
  return Math.min(Math.max(value, low), high);
}

/**
 * Draw the town into `container`.
 *
 * The returned handle frees the scene, the renderer and the DOM labels.
 */
export function createTown(container: HTMLElement, options: TownOptions = {}): TownHandle {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  const settings: TownSettings = { controls: 'free', camera: 1, quality: 'high', guide: true, run: false, ...options.settings };
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAPER);

  const fog = new THREE.Fog(PAPER, FOG_NEAR, FOG_FAR);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(CAM_FOV, 1, 0.1, 1000);

  const ramp = toonRamp();

  /** Low quality: no shadows and a 1x pixel ratio, for slower devices. */
  function applyQuality(): void {
    const low = settings.quality === 'low';
    renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    if (sun.castShadow === low) {
      sun.castShadow = !low;
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (m) for (const one of Array.isArray(m) ? m : [m]) one.needsUpdate = true;
      });
    }
    if (container.clientWidth) renderer.setSize(container.clientWidth, container.clientHeight, false);
  }

  // ---- light -------------------------------------------------------------
  const sun = new THREE.DirectionalLight(0xfff2dd, 2.2);
  const SUN_OFFSET = new THREE.Vector3(-48, 64, 36);
  sun.position.copy(SUN_OFFSET);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  // The shadow box follows the walker, so a small box keeps shadows sharp
  // anywhere in the big town.
  sun.shadow.camera.left = -45;
  sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45;
  sun.shadow.camera.bottom = -45;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 220;
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.045;
  sun.shadow.intensity = 0.27;
  scene.add(sun);
  scene.add(sun.target);
  applyQuality();

  const fill = new THREE.AmbientLight(0xd9e8ff, 0.74);
  scene.add(fill);

  // ---- the town itself ----------------------------------------------------
  // The ground, the roads, the seven places, the trees and the street are all
  // static, so they are merged into a few meshes by the world builder.
  const world = createTownWorld(ramp);
  scene.add(...world.objects);
  const sky = createSky();
  scene.add(sky.mesh);
  const traffic = createTraffic(ramp);
  scene.add(...traffic.objects);
  const ambient = createAmbient(ramp);
  if (ambient.objects.length) scene.add(...ambient.objects);
  const snapShadow = createShadowSnap(SUN_OFFSET);
  const shadowFocus = new THREE.Vector3();
  /** 0 at street level, 1 high over the town; eased so nothing jumps. */
  let aerial = options.intro ? 1 : 0;
  /** Half the width of the shadow box now in use. */
  let shadowHalf = 45;

  // ---- markers: things to notice -----------------------------------------
  const MAX_MARKERS = 16;
  const sparkGeo = new THREE.OctahedronGeometry(0.32, 0);
  const sparkMat = new THREE.MeshBasicMaterial({ color: '#f5c242' });
  const sparks = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_MARKERS);
  const glowGeo = new THREE.CylinderGeometry(0.5, 0.9, 3.2, 16, 1, true).translate(0, 1.6, 0);
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
  const glows = new THREE.InstancedMesh(glowGeo, glowMat, MAX_MARKERS);
  sparks.count = glows.count = 0;
  sparks.frustumCulled = glows.frustumCulled = false;
  scene.add(sparks, glows);
  let markers: { id: string; x: number; z: number }[] = [];
  let nearMarker: string | null = null;
  const markerMatrix = new THREE.Matrix4();
  const markerQuat = new THREE.Quaternion();
  const markerUp = new THREE.Vector3(0, 1, 0);
  const markerAt = new THREE.Vector3();
  const markerScale = new THREE.Vector3(1, 1.4, 1);
  function updateMarkers(now: number): void {
    const n = Math.min(markers.length, MAX_MARKERS);
    sparks.count = glows.count = n;
    for (let i = 0; i < n; i++) {
      const m = markers[i]!;
      markerQuat.setFromAxisAngle(markerUp, now / 600 + i);
      markerAt.set(m.x, 2.3 + Math.sin(now / 400 + i) * 0.18, m.z);
      markerMatrix.compose(markerAt, markerQuat, markerScale);
      sparks.setMatrixAt(i, markerMatrix);
      markerMatrix.makeTranslation(m.x, 0, m.z);
      glows.setMatrixAt(i, markerMatrix);
    }
    sparks.instanceMatrix.needsUpdate = glows.instanceMatrix.needsUpdate = true;
    let closest: string | null = null;
    let best = 2.6;
    for (const m of markers) {
      const d = Math.hypot(m.x - playerPos.x, m.z - playerPos.z);
      if (d < best) { best = d; closest = m.id; }
    }
    if (closest !== nearMarker) {
      nearMarker = closest;
      options.onMarker?.(closest);
    }
  }

  const labelLayer = document.createElement('div');
  labelLayer.className = 'town__labels';
  container.appendChild(labelLayer);
  let missionCard = container.querySelector<HTMLElement>('.mission');
  const labelBlockers = [missionCard, container.querySelector<HTMLElement>('.town__controls'), container.querySelector<HTMLElement>('.town__prompt'), container.querySelector<HTMLElement>('.town__minimap')];
  const labels: { el: HTMLDivElement; point: THREE.Vector3; full: string; short: string; range?: number; shown?: boolean; lift?: number }[] = [];

  for (const place of PLACES) {
    const el = document.createElement('div');
    el.className = 'town-label';
    el.textContent = place.label;
    labelLayer.appendChild(el);
    labels.push({
      el,
      full: place.label,
      short: place.shortLabel,
      point: new THREE.Vector3(place.x, place.h + roofHeightOf(place) + LABEL_GAP, place.z),
      range: PLACE_LABEL_RANGE,
    });
  }
  const goalTag = document.createElement('div');
  goalTag.className = 'town-label town-label--goal';
  goalTag.textContent = 'Goal';
  labelLayer.appendChild(goalTag);
  const goalPoint = new THREE.Vector3();
  const goalLabel = { el: goalTag, point: goalPoint, full: 'Goal', short: 'Goal', range: PLACE_LABEL_RANGE, shown: false as boolean | undefined };
  let goalActive = false;
  labels.push(goalLabel);

  /** Solids the chase camera must stay in front of. */
  const walls: THREE.Box3[] = [
    ...world.bounds,
    ...SHOPS.map(
      (s) => new THREE.Box3(new THREE.Vector3(s.x - s.w / 2, 0, s.z - s.d / 2), new THREE.Vector3(s.x + s.w / 2, 8, s.z + s.d / 2)),
    ),
    ...LANDMARKS.filter((l) => l.solid).map(
      (l) => new THREE.Box3(new THREE.Vector3(l.x - l.w / 2, 0, l.z - l.d / 2), new THREE.Vector3(l.x + l.w / 2, 10, l.z + l.d / 2)),
    ),
    ...BLOCKS.map(
      (b) => new THREE.Box3(new THREE.Vector3(b.x - b.w / 2, 0, b.z - b.d / 2), new THREE.Vector3(b.x + b.w / 2, b.h + 0.5, b.z + b.d / 2)),
    ),
  ];
  const sight = new THREE.Ray();
  const hit = new THREE.Vector3();

  /** How far back from the walker the camera can go before meeting a wall. */
  function clearDistance(from: THREE.Vector3, to: THREE.Vector3): number {
    const full = from.distanceTo(to);
    sight.origin.copy(from);
    sight.direction.copy(to).sub(from).normalize();
    let clear = full;
    for (const wall of walls) {
      if (wall.containsPoint(from)) continue;
      if (sight.intersectBox(wall, hit)) clear = Math.min(clear, hit.distanceTo(from) - 0.35);
    }
    return cameraPullIn(full, clear);
  }

  // ---- player ------------------------------------------------------------
  const player = createPlayer(ramp, options.look);
  scene.add(player.group);
  let playerPos = { ...(options.start ?? START) };
  player.place(playerPos.x, playerPos.z, 1, 0);
  /** The camera's yaw behind the walker; in classic controls also the walker's. */
  let heading = START_HEADING;
  /** Which way the walker's body faces. */
  let facing = START_HEADING;
  /** Mouse wheel zoom on top of the camera setting. */
  let zoom = 1;
  /** When the player last dragged the camera, so auto-follow waits a moment. */
  let lastDrag = -1e9;
  /** The person in conversation, if any. */
  let speaker: PersonId | null = null;

  // ---- townspeople ---------------------------------------------------------
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Neighbours strolling up and down the footpaths. */
  const OUTFITS = ['shirt', 'kurta', 'sari', 'shirt', 'kurta'] as const;
  const HAIRS = ['short', 'parted', 'bun', 'curly', 'bob'] as const;
  const strollers = STROLLERS.map(([from, to, z, shirt, pace, alongX], i) => {
    const speedScale = 0.8 + ((i * 37) % 100) / 100 * 0.5;
    const person = createPlayer(ramp, {
      shirt,
      trousers: i % 2 ? '#5a4a3a' : '#2f3b4f',
      hair: i % 5 === 2 ? '#7d7873' : '#1f1a1a',
      outfit: OUTFITS[i % OUTFITS.length],
      hairStyle: HAIRS[(i * 3) % HAIRS.length],
      bag: i % 4 === 1 ? '#d9822b' : undefined,
      phase: (i * 1.73) % (Math.PI * 2),
      stride: 0.85 + ((i * 53) % 100) / 100 * 0.3,
    });
    scene.add(person.group);
    // Passers-by skip the shadow pass, to keep drawing light.
    person.group.traverse((o) => (o.castShadow = false));
    const t = from + ((to - from) * ((i % 4) + 1)) / 5;
    const yaw = Math.atan2(alongX ? 1 : 0, alongX ? 0 : 1);
    const s = { person, from, to, line: z, pace: pace * speedScale, t, way: 1, yaw, alongX, x: 0, z: 0, near: true, barkAgain: 0 };
    s.x = alongX ? t : z;
    s.z = alongX ? z : t;
    person.place(s.x, s.z, Math.sin(yaw), Math.cos(yaw));
    return s;
  });

  function stroll(now: number, dt: number): void {
    for (const s of strollers) {
      // Far away: hidden, still, and no cost to draw.
      const near = within(s.near, Math.hypot(playerPos.x - s.x, playerPos.z - s.z), CROWD_RANGE, CROWD_RANGE + 8);
      if (near !== s.near) {
        s.near = near;
        s.person.group.visible = near;
      }
      if (!near) continue;
      const dirX = s.alongX ? s.way : 0;
      const dirZ = s.alongX ? 0 : s.way;
      // Stop politely when the walker is in the way.
      const blocked = Math.hypot(playerPos.x - (s.x + dirX), playerPos.z - (s.z + dirZ)) < 1.4;
      const endDist = Math.min(Math.abs(s.t - s.from), Math.abs(s.to - s.t));
      const endEase = Math.min(1, Math.max(0.25, endDist / 1.8));
      const curSpeed = blocked ? 0 : s.pace * endEase;
      if (!blocked) {
        s.t += s.way * curSpeed * dt;
        if (s.t > s.to || s.t < s.from) {
          s.way = -s.way;
          s.t = Math.min(Math.max(s.t, s.from), s.to);
        }
      }
      const wantYaw = Math.atan2(s.alongX ? s.way : 0, s.alongX ? 0 : s.way);
      let yawDiff = wantYaw - s.yaw;
      yawDiff = Math.atan2(Math.sin(yawDiff), Math.cos(yawDiff));
      s.yaw += yawDiff * Math.min(1, dt * 6);
      s.x = s.alongX ? s.t : s.line;
      s.z = s.alongX ? s.line : s.t;
      const pathX = s.x, pathZ = s.z;
      separateWalker(s, strollers, playerPos);
      if (walkerTouchesSolid(s, WALKER_SOLIDS)) { s.x = pathX; s.z = pathZ; }
      else s.line = s.alongX ? s.z : s.x;
      s.t = s.alongX ? s.x : s.z;
      s.person.place(s.x, s.z, Math.sin(s.yaw), Math.cos(s.yaw));
      s.person.bob(now, curSpeed, Math.max(-1, Math.min(1, yawDiff)));
      // Now and then a passer-by says something as you go past.
      const close = Math.hypot(playerPos.x - s.x, playerPos.z - s.z);
      if (close < 4 && now > barkReady && now > s.barkAgain) {
        barkReady = now + 7000;
        s.barkAgain = now + 45000;
        showBark(s, BARKS[Math.floor(Math.random() * BARKS.length)]!, now);
      }
    }
    if (bark && now > bark.until) {
      bark.el.hidden = true;
      bark = null;
    }
  }

  /** The one speech bubble over a passer-by, if any. */
  const barkEl = document.createElement('div');
  container.appendChild(barkEl);
  barkEl.className = 'town__bark';
  barkEl.hidden = true;
  barkEl.setAttribute('aria-live', 'polite');
  let bark: { el: HTMLDivElement; who: { x: number; z: number }; until: number } | null = null;
  let barkReady = 0;
  function showBark(who: { x: number; z: number }, text: string, now: number): void {
    barkEl.textContent = text;
    barkEl.hidden = false;
    bark = { el: barkEl, who, until: now + 3400 };
  }
  const barkPoint = new THREE.Vector3();
  function placeBark(): void {
    if (!bark) return;
    barkPoint.set(bark.who.x, 2.9, bark.who.z).project(camera);
    const off = barkPoint.z > 1 || Math.abs(barkPoint.x) > 1 || Math.abs(barkPoint.y) > 1;
    barkEl.style.visibility = off ? 'hidden' : '';
    barkEl.style.left = `${((barkPoint.x * 0.5 + 0.5) * container.clientWidth).toFixed(1)}px`;
    barkEl.style.top = `${((-barkPoint.y * 0.5 + 0.5) * container.clientHeight).toFixed(1)}px`;
  }

  // ---- Lakshmi -------------------------------------------------------------
  const lakshmi = createPlayer(ramp, NAMED_LOOKS.lakshmi);
  scene.add(lakshmi.group);
  lakshmi.place(LAKSHMI_SPOT.x, LAKSHMI_SPOT.z, -0.5, 1);
  const personTag = document.createElement('div');
  personTag.className = 'town-label town-label--person';
  labelLayer.appendChild(personTag);
  labels.push({
    el: personTag,
    full: 'Lakshmi',
    short: 'Lakshmi',
    // The stall's Lakshmi Chai board is at head height beside her. Lift her
    // name tag clear of the board when both are visible in the overview.
    point: new THREE.Vector3(LAKSHMI_SPOT.x, 5.2, LAKSHMI_SPOT.z),
  });
  const namedPeople = PEOPLE.filter((person) => person.id !== 'lakshmi').map((person, i) => {
    const actor = createPlayer(ramp, { ...(NAMED_LOOKS[person.id] ?? { shirt: person.shirt }), phase: i * 1.3 });
    scene.add(actor.group);
    actor.place(person.x, person.z, 0, 1);
    const tag = document.createElement('div');
    tag.className = 'town-label town-label--person';
    labelLayer.appendChild(tag);
    labels.push({
      el: tag,
      full: person.name,
      short: person.name,
      point: new THREE.Vector3(person.x, 3.2, person.z),
    });
    return { actor, person };
  });
  /** People who stand at their spot: they turn to the walker and wave hello. */
  const standers = [
    { id: 'lakshmi' as PersonId | null, actor: lakshmi, x: LAKSHMI_SPOT.x, z: LAKSHMI_SPOT.z, rest: Math.atan2(-0.5, 1), yaw: Math.atan2(-0.5, 1), wave: 0, greeted: false, mouth: 0 },
    ...namedPeople.map(({ actor, person }) => ({ id: person.id as PersonId | null, actor, x: person.x, z: person.z, rest: 0, yaw: 0, wave: 0, greeted: false, mouth: 0 })),
  ];
  const shoppers = SHOPPERS.map((shopper, i) => {
    const actor = createPlayer(ramp, NAMED_LOOKS[shopper.name] ?? { shirt: shopper.shirt });
    scene.add(actor.group);
    actor.place(shopper.x, shopper.z, i ? Math.PI : 0, 1);
    const tag = document.createElement('div');
    tag.className = 'town-label town-label--person';
    labelLayer.appendChild(tag);
    labels.push({ el: tag, full: shopper.name, short: shopper.name, point: new THREE.Vector3(shopper.x, 3.2, shopper.z) });
    const rest = Math.atan2(i ? Math.PI : 0, 1);
    standers.push({ id: null, actor, x: shopper.x, z: shopper.z, rest, yaw: rest, wave: 0, greeted: false, mouth: 0 });
    return actor;
  });

  /** Turn standers towards the walker, wave once, breathe, and talk with hands. */
  function animateStanders(now: number, dt: number): void {
    for (const p of standers) {
      const dx = playerPos.x - p.x;
      const dz = playerPos.z - p.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 45) continue;
      const talking = speaker !== null && p.id === speaker;
      const target = distance < 7 || talking ? Math.atan2(dx, dz) : p.rest;
      let diff = target - p.yaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      // With reduced motion they face you at once instead of swinging round.
      p.yaw += diff * (calm ? 1 : Math.min(1, dt * 5));
      p.actor.place(p.x, p.z, Math.sin(p.yaw), Math.cos(p.yaw));
      if (distance < 6.5 && !p.greeted && !calm) {
        p.greeted = true;
        p.wave = 1.6;
      }
      if (distance > 14) p.greeted = false;
      let right = 0;
      let left = 0;
      if (p.wave > 0) {
        p.wave -= dt;
        right = 2.5 + Math.sin(now / 90) * 0.25;
      } else if (talking && !calm) {
        right = 0.55 + Math.sin(now / 210) * 0.35;
        left = 0.25 + Math.sin(now / 290 + 1) * 0.2;
      }
      p.actor.gesture(right, left);
      // Lips follow the voice: open with its loudness, eased so they flap softly.
      const level = talking ? options.speechLevel?.() ?? 0 : 0;
      p.mouth += (level - p.mouth) * Math.min(1, dt * 18);
      p.actor.talk(p.mouth);
      p.actor.bob(null);
    }
  }
  const visitors: { actor: ReturnType<typeof createPlayer>; pos: Vec2; onArrive: () => void; done: boolean; disposed: boolean }[] = [];
  let nearPerson: PersonId | null = null;
  let nearPlace: PlaceId | null = null;
  let paused = false;
  /** True while the walker has moved since it last came to rest. */
  let moved = false;

  /** The buildings and tree trunks the walker has to go around. */
  const OBSTACLES: Obstacle[] = [
    ...PLACES.map(({ x, z, w, d }) => ({ x, z, w, d })),
    ...TREES.map(({ x, z }) => ({ x, z, w: TREE_SIZE, d: TREE_SIZE })),
    ...PEOPLE.map(({ x, z }) => ({ x, z, w: PERSON_SIZE, d: PERSON_SIZE })),
    ...SHOPS.map(({ x, z, w, d }) => ({ x, z, w, d })),
    ...STREET_OBSTACLES,
    ...BLOCKS.map(({ x, z, w, d }) => ({ x, z, w, d })),
    ...LAMPS.map(({ x, z }) => ({ x, z, w: LAMP_SIZE, d: LAMP_SIZE })),
    ...PALMS.map(({ x, z }) => ({ x, z, w: TREE_SIZE, d: TREE_SIZE })),
    ...LANDMARKS.filter((l) => l.solid).map(({ x, z, w, d }) => ({ x, z, w, d })),
    ...PARK_BENCHES,
    ...traffic.obstacles,
    ...SHOPPERS.map(({ x, z }) => ({ x, z, w: PERSON_SIZE, d: PERSON_SIZE })),
    // The strollers move, so read their position fresh each step.
    ...strollers.map((s) => ({
      get x(): number {
        return s.x;
      },
      get z(): number {
        return s.z;
      },
      w: PERSON_SIZE,
      d: PERSON_SIZE,
    })),
  ];
  const WALKER_SOLIDS = OBSTACLES.slice(0, OBSTACLES.length - strollers.length);

  // A save from the old, smaller town may stand inside a new building.
  const stuck = (p: Vec2) =>
    Math.abs(p.x) > TOWN.width / 2 ||
    Math.abs(p.z) > TOWN.depth / 2 ||
    OBSTACLES.some((o) => Math.abs(p.x - o.x) < o.w / 2 + 0.8 && Math.abs(p.z - o.z) < o.d / 2 + 0.8);
  if (stuck(playerPos)) {
    playerPos = { ...START };
    player.place(playerPos.x, playerPos.z, 1, 0);
  }

  /** The guide pin: points at the next person to visit, or from the edge. */
  const pin = document.createElement('div');
  pin.className = 'town__guide';
  pin.setAttribute('aria-hidden', 'true');
  pin.hidden = true;
  container.appendChild(pin);
  const pinPoint = new THREE.Vector3();
  let pinHalfWidth = 0;

  function updateGuide(): void {
    const target = settings.guide && !overview && !paused ? options.guide?.() ?? null : null;
    const distance = target ? Math.hypot(target.x - playerPos.x, target.z - playerPos.z) : 0;
    if (!target || distance < TALK_RANGE + 0.5) {
      pin.hidden = true;
      return;
    }
    const width = container.clientWidth;
    const height = container.clientHeight;
    pinPoint.set(target.x, 4.7, target.z).project(camera);
    const behind = pinPoint.z > 1;
    let x = pinPoint.x;
    let y = pinPoint.y;
    if (behind) { x = -x; y = -1; }
    const off = behind || Math.abs(x) > 0.92 || Math.abs(y) > 0.86;
    if (off) {
      const scale = 1 / Math.max(Math.abs(x) / 0.92, Math.abs(y) / 0.86, 1e-6);
      x *= scale;
      y *= scale;
    }
    const text = `${target.label} · ${Math.round(distance)} m`;
    if (pin.textContent !== text) {
      pin.textContent = text;
      // Text changes only as the label/distance changes. Cache the rendered
      // width then, rather than forcing layout on every animation frame.
      pin.hidden = false;
      pinHalfWidth = pin.offsetWidth / 2;
    }
    pin.classList.toggle('town__guide--edge', off);
    const left = clamp((x * 0.5 + 0.5) * width, pinHalfWidth + LABEL_PAD, width - pinHalfWidth - LABEL_PAD, width / 2);
    pin.style.left = `${left.toFixed(1)}px`;
    pin.style.top = `${((-y * 0.5 + 0.5) * height).toFixed(1)}px`;
    pin.hidden = false;
  }

  /** A banner naming the place the walker is beside. */
  const banner = document.createElement('div');
  banner.className = 'town__near';
  banner.setAttribute('role', 'status');
  banner.hidden = true;
  container.appendChild(banner);

  function updateBanner(): void {
    const near = overview ? null : nearestPlace(playerPos, PLACES, NEAR_RANGE);
    const nearId = near?.id ?? null;
    if (nearId !== nearPlace) {
      nearPlace = nearId;
      options.onPlace?.(nearId);
    }
    const text = near ? `You are at: ${near.label}` : '';
    if (banner.textContent !== text) banner.textContent = text;
    if (banner.hidden !== !near) banner.hidden = !near;
    let closest: PersonId | null = null;
    let closestDistance = TALK_RANGE;
    if (!overview) {
      for (const person of PEOPLE) {
        const distance = Math.hypot(playerPos.x - person.x, playerPos.z - person.z);
        if (distance <= closestDistance) {
          closest = person.id;
          closestDistance = distance;
        }
      }
    }
    if (closest !== nearPerson) {
      nearPerson = closest;
      options.onNear?.(closest);
    }
  }

  const stick = createStick(container, () => requestRender());

  // ---- camera ------------------------------------------------------------
  /** True while the whole-town overview is on screen. */
  let overview = false;
  /** Where the camera is now, and what it looks at. */
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let placed = false;
  /** How far the map view has drifted round, and its zoom. */
  let mapSpin = 0;
  let mapZoom = 0.74;
  /** A cinematic camera move in progress, if any. */
  let glide: { fromPos: THREE.Vector3; fromLook: THREE.Vector3; t: number; duration: number; lift: number; hold: number; spin: number } | null = null;
  /** Start a glide from wherever the camera is now. */
  function startGlide(duration: number, lift: number, hold = 0): void {
    if (calm) return;
    glide = { fromPos: camPos.clone(), fromLook: camLook.clone(), t: 0, duration, lift, hold, spin: 0 };
    requestRender();
  }

  /**
   * Where the camera wants to be: its position and the point it looks at.
   *
   * The overview looks at the whole town from a corner; the follow camera
   * looks north over the walker.
   */
  function wantedCamera(): { position: THREE.Vector3; target: THREE.Vector3 } {
    if (overview) {
      // The map view drifts slowly round the town, like a camera on a crane.
      const view = VIEW.clone().applyAxisAngle(WORLD_UP, mapSpin);
      return {
        position: CENTRE.clone().addScaledVector(view, townDistance(camera.aspect) * mapZoom),
        target: CENTRE.clone(),
      };
    }
    const who = speaker ? standers.find((p) => p.id === speaker) : undefined;
    if (who) {
      // A conversation: frame both faces from the side, a little above.
      const portrait = camera.aspect < 0.8;
      const mid = new THREE.Vector3((playerPos.x + who.x) / 2, portrait ? 0.7 : 1.9, (playerPos.z + who.z) / 2);
      const across = new THREE.Vector3(who.z - playerPos.z, 0, -(who.x - playerPos.x)).normalize();
      // Pick the side nearer the follow camera, so the cut is gentle.
      if (across.dot(camPos.clone().sub(mid)) < 0) across.negate();
      const span = Math.max(3, Math.hypot(who.x - playerPos.x, who.z - playerPos.z));
      const portraitPullback = portrait ? 1.35 + (0.8 / camera.aspect - 1) * 0.4 : 1;
      const desired = mid.clone().addScaledVector(across, (span * 1.6 + 2.5) * portraitPullback).setY(portrait ? 3.8 : 3.1);
      const origin = mid.clone().setY(1.5);
      const full = origin.distanceTo(desired);
      const position = origin.lerp(desired, Math.min(1, clearDistance(origin, desired) / Math.max(full, 0.001)));
      return { position, target: mid };
    }
    const ahead = new THREE.Vector3(Math.sin(heading), 0, -Math.cos(heading));
    const feet = new THREE.Vector3(playerPos.x, 0, playerPos.z);
    // Tall screens step back a little, so both sides of the street show.
    const back = CHASE_BACK * settings.camera * zoom * Math.min(1.5, Math.max(1, 0.9 / camera.aspect));
    const head = feet.clone().setY(2.2);
    const wanted = feet.clone().addScaledVector(ahead, -back).setY(CHASE_UP * Math.sqrt(settings.camera * zoom));
    const full = head.distanceTo(wanted);
    const clear = clearDistance(head, wanted);
    const position = head.clone().lerp(wanted, Math.min(1, clear / full));
    // When squeezed against a wall, look from a little higher instead.
    position.y += (1 - Math.min(1, clear / full)) * 2.2;
    return { position, target: feet.clone().addScaledVector(ahead, CHASE_AHEAD).setY(FOLLOW_HEIGHT) };
  }

  /**
   * Move the camera towards where it wants to be.
   *
   * Returns true while the camera is still catching up.
   */
  function updateCamera(dt: number): boolean {
    if (!placed && options.intro && !calm) {
      // The opening shot starts high over the town.
      camPos.copy(CENTRE).addScaledVector(VIEW, townDistance(camera.aspect) * 0.85);
      camLook.copy(CENTRE);
      placed = true;
      glide = { fromPos: camPos.clone(), fromLook: camLook.clone(), t: 0, duration: 1.1, lift: 5, hold: 0, spin: 0 };
    }
    if (overview && !calm && dragX === null) mapSpin += dt * 0.035;
    const want = wantedCamera();
    if (glide) {
      // A cinematic move: an eased arc from where the camera was to where it
      // wants to be, lifting through the middle like a crane shot.
      glide.t += dt;
      if (glide.hold > 0) {
        // The opening shot: hang over the town, circling slowly, first.
        glide.hold -= dt;
        glide.t = 0;
        glide.spin += dt * 0.12;
        const view = VIEW.clone().applyAxisAngle(WORLD_UP, glide.spin);
        glide.fromPos.copy(CENTRE).addScaledVector(view, townDistance(camera.aspect) * 0.85);
        glide.fromLook.copy(CENTRE);
      }
      const k = Math.min(1, glide.t / glide.duration);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      camPos.copy(glide.fromPos).lerp(want.position, e);
      camPos.y += Math.sin(Math.PI * e) * glide.lift;
      camLook.copy(glide.fromLook).lerp(want.target, e);
      if (k >= 1) glide = null;
    } else {
      // The very first frame starts in place; later ones ease.
      const alpha = placed ? 1 - Math.exp(-dt / CAMERA_TAU) : 1;
      camPos.lerp(want.position, alpha);
      camLook.lerp(want.target, alpha);
    }
    placed = true;
    camera.position.copy(camPos);
    const fov = CHASE_FOV + (CAM_FOV - CHASE_FOV) * aerial;
    // Close up, the near plane must be small or the ground gets cut away; high
    // up it moves out, which stops distant surfaces fighting.
    const whole = townDistance(camera.aspect);
    const near = Math.max(0.3, Math.min((camPos.y - 8) * 0.05, whole * 0.05));
    // Walking, nothing past the fog is drawn at all.
    const far = FOG_FAR + 10 + (aerial > 0.01 || overview ? whole * 3 + 200 : 0);
    if (Math.abs(camera.fov - fov) > 0.01 || Math.abs(camera.near - near) > 0.01 || camera.far !== far) {
      camera.fov = fov;
      camera.near = near;
      camera.far = far;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(camLook);
    return (
      glide !== null ||
      (overview && !calm) ||
      camPos.distanceToSquared(want.position) > 1e-4 ||
      camLook.distanceToSquared(want.target) > 1e-4
    );
  }

  // ---- keys --------------------------------------------------------------
  /** The keys that move the player, held right now. */
  const held = new Set<string>();
  /** Shift is down: jog instead of walk. */
  let running = false;
  const moveKeys = new Set<string>(MOVE_KEYS);

  /** The physical key for letters, so WASD works on any keyboard layout. */
  const keyOf = (event: KeyboardEvent): string =>
    /^Key[WASD]$/.test(event.code) ? event.code.slice(3).toLowerCase() : event.key.toLowerCase();

  /** Any key or click cuts the opening shot short. */
  function skipHold(): void {
    if (glide && glide.hold > 0) glide.hold = 0;
  }

  function onKeyDown(event: KeyboardEvent): void {
    skipHold();
    if (paused) return;
    // Leave browser shortcuts such as Cmd+S alone.
    if (event.metaKey || event.ctrlKey || event.altKey) return onBlur();
    if (event.key === 'Shift') running = true;
    const key = keyOf(event);
    if (!moveKeys.has(key)) return;
    if (overview) {
      overview = false;
      glide = null;
      container.querySelector('#town-overview')?.setAttribute('aria-pressed', 'false');
    }
    // The arrow keys must not scroll the page away from the town.
    event.preventDefault();
    held.add(key);
    requestRender();
  }

  function onKeyUp(event: KeyboardEvent): void {
    if (event.key === 'Shift') running = false;
    const key = keyOf(event);
    if (!moveKeys.has(key)) return;
    event.preventDefault();
    held.delete(key);
    requestRender();
  }

  /** A key held when the window loses focus never gets a keyup: let it go. */
  function onBlur(): void {
    running = false;
    if (held.size === 0) return;
    held.clear();
    requestRender();
  }

  // Drag the town to swing the camera round; the wheel moves it in and out.
  let dragX: number | null = null;
  const touches = new Map<number, { x: number; y: number }>();
  let pinchSpan = 0;
  function onPointerDown(event: PointerEvent): void {
    skipHold();
    if (event.pointerType === 'touch') {
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.size === 2) {
        const points = [...touches.values()];
        pinchSpan = Math.hypot(points[0]!.x - points[1]!.x, points[0]!.y - points[1]!.y);
      }
      return;
    }
    if (event.button !== 0 && event.button !== 2) return;
    dragX = event.clientX;
  }
  function onPointerMove(event: PointerEvent): void {
    if (event.pointerType === 'touch' && touches.has(event.pointerId)) {
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.size >= 2) {
        const points = [...touches.values()];
        const span = Math.hypot(points[0]!.x - points[1]!.x, points[0]!.y - points[1]!.y);
        if (pinchSpan > 0 && span > 0) {
          const ratio = pinchSpan / span;
          if (overview) mapZoom = Math.min(1.3, Math.max(0.35, mapZoom * ratio));
          else zoom = Math.min(1.8, Math.max(0.55, zoom * ratio));
          requestRender();
        }
        pinchSpan = span;
      }
      return;
    }
    if (dragX === null) return;
    if (overview) mapSpin -= (event.clientX - dragX) * 0.004;
    else heading += (event.clientX - dragX) * 0.006;
    dragX = event.clientX;
    lastDrag = performance.now();
    requestRender();
  }
  function onPointerUp(event: PointerEvent): void {
    touches.delete(event.pointerId);
    if (touches.size < 2) pinchSpan = 0;
    dragX = null;
  }
  function onWheel(event: WheelEvent): void {
    event.preventDefault();
    if (overview) {
      mapZoom = Math.min(1.3, Math.max(0.35, mapZoom * (event.deltaY > 0 ? 1.08 : 1 / 1.08)));
      requestRender();
      return;
    }
    zoom = Math.min(1.8, Math.max(0.55, zoom * (event.deltaY > 0 ? 1.08 : 1 / 1.08)));
    requestRender();
  }
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerdown', skipHold, { capture: true });
  renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  // ---- painting ----------------------------------------------------------
  /** Where a label sits on the stage, and how big it is. */
  interface LabelBox {
    el: HTMLDivElement;
    /** Middle of the label, left to right. */
    x: number;
    /** Bottom edge of the label, top to bottom. */
    bottom: number;
    w: number;
    h: number;
    /** True when the name is out of frame, so it is hidden. */
    off: boolean;
    /** Bottom edge before any lifting. */
    base: number;
  }

  /** True while the stage is narrow and the labels use short names. */
  let compact = false;

  /**
   * Put every name just above its own roof, inside the stage, and never on
   * top of another name.
   */
  function placeLabels(dt: number): void {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    if (!missionCard) { missionCard = container.querySelector<HTMLElement>('.mission'); labelBlockers[0] = missionCard; }

    const goal = options.guide?.() ?? null;
    goalActive = overview && Boolean(goal);
    if (goal) {
      goalPoint.set(goal.x, 4.7, goal.z);
      goalLabel.full = `Goal · ${goal.label}`;
      goalLabel.short = `Goal · ${goal.label}`;
    }

    const narrow = width < COMPACT_WIDTH;
    if (narrow !== compact) {
      compact = narrow;
      labelLayer.classList.toggle('town__labels--compact', narrow);
    }
    for (const label of labels) {
      const text = compact ? label.short : label.full;
      if (label.el.textContent !== text) label.el.textContent = text;
    }

    const boxes: LabelBox[] = labels.map((label) => {
      const point = label.point.clone().project(camera);
      // A name out of frame is hidden, so the close camera stays clean.
      const edge = Math.max(Math.abs(point.x), Math.abs(point.y));
      const range = label.range ?? LABEL_RANGE;
      const distance = label.point.distanceTo(camera.position);
      let fartherPlaceRank = 0;
      if (!overview && label.range === PLACE_LABEL_RANGE) {
        for (const other of labels) {
          if (other.range === PLACE_LABEL_RANGE && other.point.distanceTo(camPos) < label.point.distanceTo(camPos)) fartherPlaceRank++;
        }
      }
      const placeTooFarForStreet = !overview && label.range === PLACE_LABEL_RANGE && fartherPlaceRank >= 4;
      let occluded = false;
      if (!overview) {
        sight.origin.copy(camera.position);
        sight.direction.copy(label.point).sub(camera.position).normalize();
        for (const wall of walls) {
          const intersection = sight.intersectBox(wall, hit);
          if (intersection !== null && intersection.distanceTo(camera.position) < distance - 1) { occluded = true; break; }
        }
      }
      const off =
        (label === goalLabel && !goalActive) ||
        placeTooFarForStreet ||
        occluded ||
        point.z > 1 ||
        !within(label.shown === true, edge, 0.98, 1.04) ||
        (!overview && !within(label.shown === true, distance, range, range + 4));
      if (label.shown !== !off) label.lift = undefined;
      label.shown = !off;
      const shown = off ? 'none' : '';
      if (label.el.style.display !== shown) label.el.style.display = shown;
      label.el.style.opacity = String(overview ? 1 : distanceFade(distance, range * 0.65, range + 4));
      return {
        el: label.el,
        x: (point.x * 0.5 + 0.5) * width,
        bottom: (-point.y * 0.5 + 0.5) * height,
        w: label.el.offsetWidth,
        h: label.el.offsetHeight,
        off,
        base: 0,
      };
    });

    // Keep every label inside the stage.
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i]!;
      if (box.off) continue;
      box.x = clamp(box.x, box.w / 2 + LABEL_PAD, width - box.w / 2 - LABEL_PAD, width / 2);
      box.bottom = clamp(box.bottom, box.h + LABEL_PAD, height - LABEL_PAD, height / 2);
      box.base = box.bottom;
      const left = box.x - box.w / 2;
      const right = box.x + box.w / 2;
      const top = box.bottom - box.h;
      for (const blocker of labelBlockers) {
        if (!blocker || blocker.offsetWidth === 0 || blocker.offsetHeight === 0) continue;
        const bx = blocker.offsetLeft, by = blocker.offsetTop, br = bx + blocker.offsetWidth, bb = by + blocker.offsetHeight;
        if (left < br && right > bx && top < bb && box.bottom > by) { box.off = true; break; }
      }
      if (!box.off && !pin.hidden && pin.style.left && pin.style.top) {
        const pinX = Number.parseFloat(pin.style.left);
        const pinY = Number.parseFloat(pin.style.top);
        if (left < pinX + pin.offsetWidth / 2 && right > pinX - pin.offsetWidth / 2 && top < pinY && box.bottom > pinY - pin.offsetHeight) box.off = true;
      }
      if (box.off) {
        labels[i]!.shown = false;
        box.el.style.display = 'none';
      }
    }

    // No label may cover another: when two of them meet, the upper one lifts.
    separateLabelRects(boxes);

    const follow = 1 - Math.exp(-dt * 14);
    boxes.forEach((box, i) => {
      if (box.off) return;
      // A label that has to move out of another's way slides there.
      const label = labels[i]!;
      const lift = box.base - box.bottom;
      label.lift = label.lift === undefined ? lift : label.lift + (lift - label.lift) * follow;
      box.bottom = clamp(box.base - label.lift, box.h + LABEL_PAD, height - LABEL_PAD, height / 2);
      box.el.style.left = `${box.x.toFixed(1)}px`;
      box.el.style.top = `${box.bottom.toFixed(1)}px`;
    });
  }

  /** The cost of the last frame, read by the headless play-through checks. */
  const stats = { calls: 0, triangles: 0, x: 0, z: 0, heading: 0 };
  (window as unknown as { __townStats?: typeof stats }).__townStats = stats;

  let frame = 0;
  /** When the last frame ran, so the step can be measured. */
  let lastTime = 0;
  const miniCanvas = container.querySelector<HTMLCanvasElement>('#town-minimap-canvas');
  const mini = miniCanvas?.getContext('2d') ?? null;
  let miniAt = -200;
  function drawMiniMap(now: number): void {
    if (!mini || now - miniAt < 200) return;
    miniAt = now;
    mini.clearRect(0, 0, 128, 128);
    mini.fillStyle = '#b6ca95'; mini.fillRect(0, 0, 128, 128);
    mini.fillStyle = '#79b8bf'; mini.fillRect(miniX(CANAL.x - CANAL.w / 2), miniY(-CANAL.d / 2), (CANAL.w / TOWN.width) * 128, (CANAL.d / TOWN.depth) * 128);
    mini.strokeStyle = '#e6dec9'; mini.lineCap = 'round';
    for (let i = 0; i < ROADS.length; i++) {
      const road = ROADS[i]!;
      mini.lineWidth = Math.max(2, (Math.min(road.w, road.d) / TOWN.width) * 128 + 2);
      mini.beginPath();
      if (road.w > road.d) { mini.moveTo(miniX(road.x - road.w / 2), miniY(road.z)); mini.lineTo(miniX(road.x + road.w / 2), miniY(road.z)); }
      else { mini.moveTo(miniX(road.x), miniY(road.z - road.d / 2)); mini.lineTo(miniX(road.x), miniY(road.z + road.d / 2)); }
      mini.stroke();
    }
    mini.fillStyle = '#9d6245';
    for (let i = 0; i < PLACES.length; i++) { const place = PLACES[i]!; mini.fillRect(miniX(place.x) - 2, miniY(place.z) - 2, 4, 4); }
    const goal = options.guide?.();
    if (goal) { mini.fillStyle = '#e5aa32'; mini.beginPath(); mini.arc(miniX(goal.x), miniY(goal.z), 3, 0, Math.PI * 2); mini.fill(); }
    mini.save(); mini.translate(miniX(playerPos.x), miniY(playerPos.z)); mini.rotate(heading);
    mini.fillStyle = '#155f62'; mini.beginPath(); mini.moveTo(0, -6); mini.lineTo(4, 4); mini.lineTo(0, 2); mini.lineTo(-4, 4); mini.closePath(); mini.fill(); mini.restore();
  }

  /**
   * Move the player, aim the camera and paint.
   *
   * The loop keeps itself going only while something is happening: while a
   * key is held, or while the camera is still catching up.
   */
  function tick(now: number): void {
    frame = 0;
    const dt = lastTime ? Math.min((now - lastTime) / 1000, MAX_FRAME) : 1 / 60;
    lastTime = now;
    drawMiniMap(now);

    // Camera-relative mode: the left and right arrows swing the camera, so the
    // town can be looked round from the keyboard alone.
    const free = settings.controls === 'free' && !overview;
    const spin = free && !paused ? (held.has('arrowright') ? 1 : 0) - (held.has('arrowleft') ? 1 : 0) : 0;
    if (spin) {
      heading += spin * 1.9 * dt;
      lastDrag = now;
    }
    const keys = inputFromKeys(free ? [...held].filter((k) => k !== 'arrowleft' && k !== 'arrowright') : held);
    const pressed = paused ? { x: 0, z: 0 } : keys.x !== 0 || keys.z !== 0 ? keys : stick.value;
    const walking = pressed.x !== 0 || pressed.z !== 0;
    let input = { x: 0, z: 0 };
    if (walking) {
      if (overview) {
        input = rotateInput(pressed, CAM_AZIMUTH + mapSpin);
        heading = Math.atan2(input.x, -input.z);
      } else if (settings.controls === 'classic') {
        const steered = steer(heading, pressed, dt);
        heading = steered.heading;
        facing = heading;
        input = steered.move;
        player.place(playerPos.x, playerPos.z, Math.sin(heading), -Math.cos(heading));
      } else {
        // Camera-relative: W is away from the camera, A and D are its left and right.
        input = rotateInput(pressed, -heading);
        const want = Math.atan2(input.x, -input.z);
        let turn = want - facing;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        facing += turn * Math.min(1, dt * 12);
        // The camera drifts round behind the walker, unless just dragged or
        // the walker is coming back towards it.
        let behind = facing - heading;
        behind = Math.atan2(Math.sin(behind), Math.cos(behind));
        // Only walking forward pulls the camera round; sideways steps strafe
        // (otherwise A or D alone would walk the player in circles).
        const forward = Math.max(0, -pressed.z);
        if (now - lastDrag > 1500 && Math.abs(behind) < 2.2) heading += behind * Math.min(1, dt * 1.3 * forward);
      }
    }
    let groundSpeed = 0;
    const prevFacing = facing;
    if (input.x !== 0 || input.z !== 0) {
      const stickFull = Math.hypot(stick.value.x, stick.value.z) > 0.95;
      const jog = running !== settings.run || stickFull;
      const moveSpeed = jog ? SPEED * RUN : SPEED;
      const next = stepPlayer(playerPos, input, dt, OBSTACLES, TOWN, moveSpeed);
      if (next.x !== playerPos.x || next.z !== playerPos.z) {
        groundSpeed = Math.hypot(next.x - playerPos.x, next.z - playerPos.z) / Math.max(dt, 1e-4);
        playerPos = next;
        // Walking backwards in classic controls keeps facing ahead.
        const face = overview ? input : { x: Math.sin(facing), z: -Math.cos(facing) };
        player.place(next.x, next.z, face.x, face.z);
        moved = true;
      }
    }
    const facingDelta = Math.atan2(Math.sin(facing - prevFacing), Math.cos(facing - prevFacing));
    const turnInput = Math.abs(pressed.x) > 0.05 ? pressed.x : Math.max(-1, Math.min(1, facingDelta / Math.max(dt * 4, 0.05)));
    player.listen?.(speaker !== null);
    player.bob(now, groundSpeed, turnInput);
    // High up, the fog rolls back so the whole town shows; at street level it
    // closes in again as the camera comes down.
    const height = overview ? 1 : Math.max(0, Math.min(1, (camPos.y - 8) / 60));
    aerial = calm ? height : aerial + (height - aerial) * (1 - Math.exp(-dt * 3));
    fog.near = FOG_NEAR + (400 - FOG_NEAR) * aerial;
    fog.far = FOG_FAR + (900 - FOG_FAR) * aerial;
    if (!calm) {
      // The town keeps living behind panels and talk; only the passers-by wait.
      if (!paused) stroll(now, dt);
      traffic.update(dt, playerPos);
      ambient.update(now / 1000);
    }
    animateStanders(now, dt);
    if (speaker) {
      // Face whoever is talking.
      const who = standers.find((p) => p.id === speaker);
      if (who) {
        facing = Math.atan2(who.x - playerPos.x, -(who.z - playerPos.z));
        player.place(playerPos.x, playerPos.z, Math.sin(facing), -Math.cos(facing));
      }
    }
    sky.mesh.position.copy(camera.position);
    let visitorsMoving = false;
    for (const visitor of visitors) {
      if (visitor.done || visitor.disposed) continue;
      const targetX = playerPos.x + Math.sin(heading) * 1.8;
      const targetZ = playerPos.z - Math.cos(heading) * 1.8;
      const dx = targetX - visitor.pos.x;
      const dz = targetZ - visitor.pos.z;
      const distance = Math.hypot(dx, dz);
      if (distance <= 0.2) {
        visitor.done = true;
        visitor.actor.bob(null);
        visitor.onArrive();
        continue;
      }
      const step = Math.min(distance, 2.2 * dt);
      visitor.pos = { x: visitor.pos.x + (dx / distance) * step, z: visitor.pos.z + (dz / distance) * step };
      visitor.actor.place(visitor.pos.x, visitor.pos.z, dx / distance, dz / distance);
      visitor.actor.bob(now);
      visitorsMoving = true;
    }

    const settling = updateCamera(dt);
    // From high up one wide shadow covers the town and is kept, which halves the
    // draws. At street level a small sharp box follows the walker.
    const high = overview || (glide !== null && camPos.y > 25);
    const half = high ? 170 : 45;
    if (half !== shadowHalf || high === renderer.shadowMap.autoUpdate) {
      shadowHalf = half;
      const box = sun.shadow.camera;
      box.left = box.bottom = -half;
      box.right = box.top = half;
      box.far = high ? 700 : 220;
      box.updateProjectionMatrix();
      sun.shadow.normalBias = high ? 0.3 : 0.045;
      // A kept shadow would stay behind a moving car, so cars cast none up high.
      for (const object of traffic.objects) object.traverse((o) => (o.castShadow = !high));
      renderer.shadowMap.autoUpdate = !high;
      renderer.shadowMap.needsUpdate = true;
    }
    snapShadow(high ? CENTRE : camLook, (half * 2) / sun.shadow.mapSize.x, shadowFocus);
    sun.target.position.copy(shadowFocus);
    sun.position.copy(shadowFocus).addScaledVector(SUN_OFFSET, high ? 4 : 1);
    updateBanner();
    renderer.render(scene, camera);
    stats.calls = renderer.info.render.calls;
    stats.x = playerPos.x;
    stats.z = playerPos.z;
    stats.heading = heading;
    stats.triangles = renderer.info.render.triangles;
    placeLabels(dt);
    updateGuide();
    updateMarkers(now);
    placeBark();

    if (!walking && moved) {
      moved = false;
      options.onRest?.({ ...playerPos });
    }
    // With neighbours strolling the street stays alive; otherwise the scene
    // rests, and the next walk starts fresh so a long rest never becomes a jump.
    if (spin || walking || settling || visitorsMoving || speaker !== null || !calm) frame = requestAnimationFrame(tick);
    else lastTime = 0;
  }

  /** Start the loop, if it is not already running. */
  function requestRender(): void {
    if (frame) return;
    frame = requestAnimationFrame(tick);
  }

  function resize(): void {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setPixelRatio(settings.quality === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // The depth range stays wide enough for the whole town, in either mode.
    const distance = townDistance(camera.aspect);
    camera.far = distance * 3 + 200;
    camera.updateProjectionMatrix();
    if (placed) renderer.render(scene, camera);
    requestRender();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(container);
  window.addEventListener('resize', resize);
  resize();

  return {
    get overview(): boolean {
      return overview;
    },
    setOverview(next: boolean): void {
      if (next === overview) return;
      if (placed) startGlide(next ? 1.1 : 1.1, next ? 8 : 4);
      if (next) mapZoom = 0.74;
      overview = next;
      requestRender();
    },
    get position(): Vec2 {
      return { ...playerPos };
    },
    setPaused(next: boolean): void {
      paused = next;
      held.clear();
      stick.release();
      requestRender();
    },
    setMarkers(next): void {
      markers = next;
      requestRender();
    },
    configure(next: Partial<TownSettings>): void {
      Object.assign(settings, next);
      applyQuality();
      requestRender();
    },
    setSpeaker(next: PersonId | null): void {
      speaker = next;
      requestRender();
    },
    visitor(look: Look, from: Vec2, onArrive: () => void): { dispose(): void } {
      const actor = createPlayer(ramp, look);
      actor.group.traverse((object) => (object.castShadow = false));
      const pos = { ...from };
      actor.place(pos.x, pos.z, 1, 0);
      scene.add(actor.group);
      const entry = { actor, pos, onArrive, done: false, disposed: false };
      visitors.push(entry);
      requestRender();
      return {
        dispose(): void {
          if (entry.disposed) return;
          entry.disposed = true;
          scene.remove(actor.group);
          actor.dispose();
          const index = visitors.indexOf(entry);
          if (index >= 0) visitors.splice(index, 1);
        },
      };
    },
    dispose(): void {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      observer.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', skipHold, { capture: true });
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      held.clear();
      stick.dispose();
      banner.remove();
      pin.remove();
      barkEl.remove();
      sparkGeo.dispose();
      sparkMat.dispose();
      glowGeo.dispose();
      glowMat.dispose();
      player.dispose();
      lakshmi.dispose();
      for (const s of strollers) s.person.dispose();
      for (const person of namedPeople) person.actor.dispose();
      for (const actor of shoppers) actor.dispose();
      for (const visitor of visitors) { visitor.disposed = true; scene.remove(visitor.actor.group); visitor.actor.dispose(); }
      visitors.length = 0;
      world.dispose();
      ambient.dispose();
      sky.dispose();
      traffic.dispose();
      ramp.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      labelLayer.remove();
    },
  };
}
