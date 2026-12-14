/**
 * How the player walks.
 *
 * Pure rules on purpose — no DOM and no three.js imports, so the walking can
 * be checked by the tests and reused by any future headless run.
 *
 * Axes: +x is east, +z is south, y is up. The town is centred on 0,0.
 */

/** Walking speed, in units per second. */
export const SPEED = 6;

/** How wide the player is: the circle that must never enter a wall. */
export const PLAYER_RADIUS = 0.8;

/**
 * Where the player starts.
 *
 * On the road that runs east from Home, a little clear of its wall, and
 * outside every other building in the town.
 */
export const START = { x: -18, z: 0 };

/** A point on the ground. */
export interface Vec2 {
  x: number;
  z: number;
}

/** A solid box on the ground: its centre and its size. */
export interface Obstacle {
  x: number;
  z: number;
  w: number;
  d: number;
}

/** The size of the town, centred on 0,0. */
export interface Bounds {
  width: number;
  depth: number;
}

/** The keys that move the player, as the browser names them. */
export const MOVE_KEYS = [
  'w',
  'a',
  's',
  'd',
  'arrowup',
  'arrowdown',
  'arrowleft',
  'arrowright',
] as const;

/** The longest frame the player may move in, in seconds. */
const MAX_DT = 0.1;

/** Keep a value inside a range. */
function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

/**
 * The direction the held keys point in, in world axes.
 *
 * The input is a direction, not a speed: a longer one is normalised later, so
 * walking diagonally is no faster than walking straight.
 */
export function inputFromKeys(keys: Iterable<string>): Vec2 {
  let x = 0;
  let z = 0;
  for (const key of keys) {
    switch (key) {
      case 'w':
      case 'arrowup':
        z -= 1;
        break;
      case 's':
      case 'arrowdown':
        z += 1;
        break;
      case 'a':
      case 'arrowleft':
        x -= 1;
        break;
      case 'd':
      case 'arrowright':
        x += 1;
        break;
      default:
        break;
    }
  }
  return { x, z };
}

/**
 * Move the player one step.
 *
 * The player is a circle of PLAYER_RADIUS that never enters an obstacle: when
 * it meets a wall it slides along it instead of sticking to it, and it never
 * leaves the town. Nothing passed in is changed.
 */
export function stepPlayer(
  pos: Vec2,
  input: Vec2,
  dt: number,
  obstacles: Obstacle[],
  bounds: Bounds,
  speed: number = SPEED,
): Vec2 {
  const step = Math.min(Math.max(dt, 0), MAX_DT) * speed;
  const length = Math.hypot(input.x, input.z);
  if (step === 0 || length === 0) return { x: pos.x, z: pos.z };

  const dx = (input.x / length) * step;
  const dz = (input.z / length) * step;

  let x = pos.x;
  let z = pos.z;

  // A player that already stands in a wall leaves it the shortest way.
  for (const o of obstacles) {
    const box = grownBox(o);
    if (x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ) {
      const outLeft = x - box.minX;
      const outRight = box.maxX - x;
      const outTop = z - box.minZ;
      const outBottom = box.maxZ - z;
      const smallest = Math.min(outLeft, outRight, outTop, outBottom);
      if (smallest === outLeft) x = box.minX;
      else if (smallest === outRight) x = box.maxX;
      else if (smallest === outTop) z = box.minZ;
      else z = box.maxZ;
    }
  }

  const fromX = x;
  const fromZ = z;
  x = fromX + dx;
  z = fromZ + dz;

  for (const o of obstacles) {
    const box = grownBox(o);
    // The step in x: blocked when it would take the player into the wall.
    if (fromZ >= box.minZ && fromZ <= box.maxZ && x > box.minX && x < box.maxX) {
      x = fromX <= box.minX ? box.minX : box.maxX;
    }
    // The step in z, judged by where x ended up: this is the slide.
    if (x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ) {
      z = fromZ <= box.minZ ? box.minZ : box.maxZ;
    }
  }

  const halfWidth = Math.max(0, bounds.width / 2 - PLAYER_RADIUS);
  const halfDepth = Math.max(0, bounds.depth / 2 - PLAYER_RADIUS);
  return {
    x: clamp(x, -halfWidth, halfWidth),
    z: clamp(z, -halfDepth, halfDepth),
  };
}

/** A wall, grown by the player's radius: the player stays out of it. */
interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** The wall a player of PLAYER_RADIUS has to keep clear of. */
function grownBox(o: Obstacle): Box {
  return {
    minX: o.x - o.w / 2 - PLAYER_RADIUS,
    maxX: o.x + o.w / 2 + PLAYER_RADIUS,
    minZ: o.z - o.d / 2 - PLAYER_RADIUS,
    maxZ: o.z + o.d / 2 + PLAYER_RADIUS,
  };
}

/**
 * Turn a screen direction into a world direction for a camera that has been
 * swung `azimuth` radians from due south. With no swing the two are the same,
 * so "up" on screen is always where the walker goes.
 */
export function rotateInput(input: Vec2, azimuth: number): Vec2 {
  const cos = Math.cos(azimuth);
  const sin = Math.sin(azimuth);
  return { x: input.x * cos + input.z * sin, z: -input.x * sin + input.z * cos };
}

/** The part of the stick's travel that counts as resting. */
const DEAD_ZONE = 0.2;

/**
 * The direction a touch stick points in, from how far the thumb has moved.
 * Small wobbles are ignored and the result is never longer than 1.
 */
export function stickInput(dx: number, dy: number, radius: number): Vec2 {
  const length = Math.hypot(dx, dy);
  if (radius <= 0 || length / radius < DEAD_ZONE) return { x: 0, z: 0 };
  const scale = 1 / Math.max(radius, length);
  return { x: dx * scale, z: dy * scale };
}

/** The closest box whose wall is within `range` of the player, if any. */
export function nearestPlace<T extends Obstacle>(pos: Vec2, places: T[], range: number): T | null {
  let best: T | null = null;
  let bestDistance = range;
  for (const place of places) {
    const dx = Math.max(Math.abs(pos.x - place.x) - place.w / 2, 0);
    const dz = Math.max(Math.abs(pos.z - place.z) - place.d / 2, 0);
    const distance = Math.hypot(dx, dz);
    if (distance <= bestDistance) {
      best = place;
      bestDistance = distance;
    }
  }
  return best;
}

/** How close the walker has to be to someone to start talking. */
export const TALK_RANGE = 3.4;

/** How fast the walker turns, in radians per second. */
export const TURN_SPEED = 2.4;

/**
 * Chase-camera steering: left and right turn, up and down walk. A heading of 0
 * faces north and grows clockwise.
 */
export function steer(heading: number, input: Vec2, dt: number): { heading: number; move: Vec2 } {
  const next = heading + input.x * TURN_SPEED * Math.min(Math.max(dt, 0), MAX_DT);
  const ahead = -input.z;
  return { heading: next, move: { x: Math.sin(next) * ahead, z: -Math.cos(next) * ahead } };
}
