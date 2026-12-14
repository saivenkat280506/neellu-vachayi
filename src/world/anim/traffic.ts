/**
 * Pure traffic curve & vehicle kinematics:
 * - Rounded-corner (filleted) loop sampling so steering eases smoothly and
 *   vehicles stay strictly on the road loop.
 * - Speed limits before corners and road crossings.
 * - Strict bumper-to-bumper gap rule so cars never overlap.
 * - Wheel spin, body roll in turns, braking/accel pitch, and idle shake.
 */

export interface LoopPoint {
  x: number;
  z: number;
}

type Segment =
  | {
      kind: 'line';
      ax: number;
      az: number;
      bx: number;
      bz: number;
      dx: number;
      dz: number;
      length: number;
      startS: number;
    }
  | {
      kind: 'arc';
      cx: number;
      cz: number;
      radius: number;
      startAngle: number;
      sweep: number;
      length: number;
      startS: number;
    };

export interface SmoothLoop {
  segments: Segment[];
  total: number;
  corners: number[];
}

export interface LoopSample {
  x: number;
  z: number;
  dx: number;
  dz: number;
  curvature: number;
}

const LANE_OFFSET = 1.3;

/**
 * Build a C1-continuous rounded-corner loop from corner points.
 * Corner radius `cornerRadius` (default 3.8m) keeps vehicles inside the 5m road.
 */
export function buildSmoothLoop(points: readonly LoopPoint[], cornerRadius = 3.8): SmoothLoop {
  const n = points.length;
  const segments: Segment[] = [];
  const corners: number[] = [];

  // Compute unit edge directions and lengths.
  const edges = points.map((a, i) => {
    const b = points[(i + 1) % n]!;
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const len = Math.hypot(vx, vz);
    return { dx: vx / len, dz: vz / len, len };
  });

  // For each corner i, compute trim distance along incoming & outgoing edges.
  const trims = points.map((_, i) => {
    const prev = edges[(i - 1 + n) % n]!;
    const next = edges[i]!;
    const dot = Math.max(-0.99, Math.min(0.99, prev.dx * next.dx + prev.dz * next.dz));
    const turnAngle = Math.acos(dot);
    const maxTrim = Math.min(prev.len, next.len) * 0.35;
    const trim = turnAngle > 0.01 ? Math.min(maxTrim, cornerRadius * Math.tan(turnAngle / 2)) : 0;
    return { trim, turnAngle };
  });

  let s = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % n]!;
    const edge = edges[i]!;
    const trimStart = trims[i]!.trim;
    const trimEnd = trims[(i + 1) % n]!.trim;

    const lineLen = Math.max(0.001, edge.len - trimStart - trimEnd);
    const ax = a.x + edge.dx * trimStart;
    const az = a.z + edge.dz * trimStart;
    const bx = b.x - edge.dx * trimEnd;
    const bz = b.z - edge.dz * trimEnd;
    segments.push({
      kind: 'line',
      ax,
      az,
      bx,
      bz,
      dx: edge.dx,
      dz: edge.dz,
      length: lineLen,
      startS: s,
    });
    s += lineLen;

    // Arc at corner (i + 1) % n
    const nextEdge = edges[(i + 1) % n]!;
    const { trim, turnAngle } = trims[(i + 1) % n]!;
    if (trim > 0.01 && turnAngle > 0.01) {
      const r = trim / Math.tan(turnAngle / 2);
      // Cross product in XZ plane (x right, z down): +1 means clockwise turn (right), -1 means CCW (left).
      const cross = edge.dx * nextEdge.dz - edge.dz * nextEdge.dx;
      const sign = cross >= 0 ? 1 : -1;
      // Normal pointing towards arc center.
      const nx = -edge.dz * sign;
      const nz = edge.dx * sign;
      const cx = bx + nx * r;
      const cz = bz + nz * r;
      const startAngle = Math.atan2(bz - cz, bx - cx);
      const sweep = sign * turnAngle;
      const arcLen = r * turnAngle;
      corners.push(s);
      segments.push({
        kind: 'arc',
        cx,
        cz,
        radius: r,
        startAngle,
        sweep,
        length: arcLen,
        startS: s,
      });
      s += arcLen;
    }
  }

  return { segments, total: s, corners };
}

/** Sample position, unit tangent, and signed curvature at arc-length `t`, keeping to the left lane. */
export function sampleSmoothLoop(loop: SmoothLoop, t: number): LoopSample {
  const total = loop.total;
  const d = ((t % total) + total) % total;
  const segs = loop.segments;

  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i]!;
    if (d <= seg.startS + seg.length || i === segs.length - 1) {
      const local = Math.min(seg.length, Math.max(0, d - seg.startS));
      if (seg.kind === 'line') {
        const f = local / seg.length;
        const cx = seg.ax + (seg.bx - seg.ax) * f;
        const cz = seg.az + (seg.bz - seg.az) * f;
        // Keep to the left of direction of travel.
        return {
          x: cx + seg.dz * LANE_OFFSET,
          z: cz - seg.dx * LANE_OFFSET,
          dx: seg.dx,
          dz: seg.dz,
          curvature: 0,
        };
      } else {
        const f = local / seg.length;
        const angle = seg.startAngle + seg.sweep * f;
        const sign = seg.sweep >= 0 ? 1 : -1;
        const dx = -Math.sin(angle) * sign;
        const dz = Math.cos(angle) * sign;
        const cx = seg.cx + Math.cos(angle) * seg.radius;
        const cz = seg.cz + Math.sin(angle) * seg.radius;
        return {
          x: cx + dz * LANE_OFFSET,
          z: cz - dx * LANE_OFFSET,
          dx,
          dz,
          curvature: sign / seg.radius,
        };
      }
    }
  }
  return { x: 0, z: 0, dx: 1, dz: 0, curvature: 0 };
}

export type VehicleKind = 'auto' | 'scooter' | 'car' | 'van' | 'bus' | 'rickshaw' | 'tanker';

export interface SimVehicle {
  kind: VehicleKind;
  loopIndex: number;
  t: number;
  topSpeed: number;
  pace: number;
  length: number;
  wheelRadius: number;
  wheelSpin: number;
  roll: number;
  pitch: number;
  shakePhase: number;
  x: number;
  z: number;
  dx: number;
  dz: number;
}

export const VEHICLE_TOP_SPEED: Record<VehicleKind, number> = {
  scooter: 7.5,
  car: 6.5,
  van: 5.5,
  tanker: 4.4,
  auto: 4.8,
  bus: 4.6,
  rickshaw: 3.0,
};

export const VEHICLE_LENGTH: Record<VehicleKind, number> = {
  bus: 9.5,
  van: 5.0,
  tanker: 6.1,
  car: 3.8,
  auto: 2.6,
  rickshaw: 2.4,
  scooter: 1.8,
};

export const VEHICLE_WHEEL_RADIUS: Record<VehicleKind, number> = {
  bus: 0.45,
  van: 0.36,
  tanker: 0.38,
  car: 0.3,
  auto: 0.27,
  rickshaw: 0.32,
  scooter: 0.24,
};

/** Half of each vehicle's width, for clearance against vehicles from other loops. */
export const VEHICLE_HALF_WIDTH: Record<VehicleKind, number> = {
  bus: 1.2,
  van: 1.0,
  tanker: 1.0,
  car: 0.9,
  auto: 0.7,
  rickshaw: 0.55,
  scooter: 0.4,
};

/** True when `o` sits in the stretch of road just ahead of `v`. */
function inPathAhead(v: SimVehicle, at: LoopPoint & { dx: number; dz: number }, o: SimVehicle): boolean {
  const rx = o.x - at.x;
  const rz = o.z - at.z;
  const fwd = rx * at.dx + rz * at.dz;
  const reach = v.length / 2 + o.length / 2 + 3.5;
  if (fwd <= 0 || fwd > reach) return false;
  const lat = Math.abs(-rx * at.dz + rz * at.dx);
  // How far the other vehicle spreads sideways across this vehicle's path.
  const cross = Math.abs(o.dx * at.dz - o.dz * at.dx);
  const along = 1 - cross;
  const spread = cross * (o.length / 2) + along * VEHICLE_HALF_WIDTH[o.kind];
  return lat < VEHICLE_HALF_WIDTH[v.kind] + spread + 0.3;
}

/** Minimum bumper-to-bumper clearance between two vehicles on the same loop. */
export const MIN_BUMPER_GAP = 2.6;

export function minCenterGap(a: { length: number }, b: { length: number }): number {
  return (a.length + b.length) / 2 + MIN_BUMPER_GAP;
}

/** Compute road intersection centers from axis-aligned roads. */
export function findCrossings(roads: readonly { x: number; z: number; w: number; d: number }[]): LoopPoint[] {
  const crossings: LoopPoint[] = [];
  for (let i = 0; i < roads.length; i++) {
    const a = roads[i]!;
    if (a.w <= a.d) continue; // horizontal
    for (let j = 0; j < roads.length; j++) {
      const b = roads[j]!;
      if (b.d <= b.w) continue; // vertical
      const xInA = Math.abs(b.x - a.x) <= a.w / 2 + 1;
      const zInB = Math.abs(a.z - b.z) <= b.d / 2 + 1;
      if (xInA && zInB) {
        crossings.push({ x: b.x, z: a.z });
      }
    }
  }
  return crossings;
}

/**
 * Step all vehicles by `dt` seconds without allocating per frame.
 * Enforces corner/crossing slowing, walker yield, and strict non-overlapping gaps.
 */
export function stepTraffic(
  vehicles: SimVehicle[],
  loops: readonly SmoothLoop[],
  crossings: readonly LoopPoint[],
  dt: number,
  walker: LoopPoint,
  timeSec: number,
): void {
  const safeDt = Math.min(Math.max(dt, 0), 0.1);
  if (safeDt <= 0) return;

  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i]!;
    const loop = loops[v.loopIndex]!;
    const total = loop.total;
    const at = sampleSmoothLoop(loop, v.t);

    let targetSpeed = v.topSpeed;

    // 1. Slow down before and inside corners.
    if (Math.abs(at.curvature) > 0.05) {
      targetSpeed = Math.min(targetSpeed, 3.2);
    } else {
      for (let c = 0; c < loop.corners.length; c++) {
        const distToCorner = ((loop.corners[c]! - v.t) % total + total) % total;
        if (distToCorner > 0 && distToCorner < 10) {
          const f = distToCorner / 10;
          targetSpeed = Math.min(targetSpeed, 3.2 + (v.topSpeed - 3.2) * f);
        }
      }
    }

    // 2. Slow down when approaching a zebra crossing / road intersection.
    for (let c = 0; c < crossings.length; c++) {
      const cr = crossings[c]!;
      const rx = cr.x - at.x;
      const rz = cr.z - at.z;
      const forwardDist = rx * at.dx + rz * at.dz;
      if (forwardDist > 1.0 && forwardDist < 9.0) {
        const lateralDist = Math.abs(-rx * at.dz + rz * at.dx);
        if (lateralDist < 3.0) {
          targetSpeed = Math.min(targetSpeed, v.topSpeed * 0.58);
        }
      }
    }

    // 3. Yield to walker if ahead.
    const aheadX = at.x + at.dx * (v.length / 2 + 2.6);
    const aheadZ = at.z + at.dz * (v.length / 2 + 2.6);
    if (Math.hypot(walker.x - aheadX, walker.z - aheadZ) < 2.8) {
      targetSpeed = 0;
    }

    // 4. Gap rule: find closest vehicle ahead on the same loop.
    let closestAhead: SimVehicle | null = null;
    let closestGap = Infinity;
    for (let j = 0; j < vehicles.length; j++) {
      if (i === j) continue;
      const o = vehicles[j]!;
      if (o.loopIndex !== v.loopIndex) continue;
      const gap = ((o.t - v.t) % total + total) % total;
      if (gap > 0 && gap < closestGap) {
        closestGap = gap;
        closestAhead = o;
      }
    }

    if (closestAhead) {
      const reqGap = minCenterGap(v, closestAhead);
      const brakeZone = 9.0;
      if (closestGap <= reqGap + 0.4) {
        targetSpeed = 0;
      } else if (closestGap < reqGap + brakeZone) {
        const f = (closestGap - reqGap) / brakeZone;
        targetSpeed = Math.min(targetSpeed, closestAhead.pace + (v.topSpeed - closestAhead.pace) * f);
      }
    }

    // 5. Vehicles on other loops meet at shared corners and roads: give way to one
    // already in the road ahead. If each is in the other's way, the lower loop goes first.
    for (let j = 0; j < vehicles.length; j++) {
      const o = vehicles[j]!;
      if (o.loopIndex === v.loopIndex || !inPathAhead(v, at, o)) continue;
      if (inPathAhead(o, o, v) && o.loopIndex > v.loopIndex) continue;
      targetSpeed = 0;
      break;
    }

    const prevPace = v.pace;
    const braking = targetSpeed < v.pace;
    const rate = braking ? (targetSpeed === 0 ? 8.5 : 4.5) : 1.8;
    v.pace += (targetSpeed - v.pace) * Math.min(1, safeDt * rate);
    if (targetSpeed === 0 && v.pace < 0.05) v.pace = 0;

    v.t = ((v.t + v.pace * safeDt) % total + total) % total;

    // Hard non-overlap clamp: never encroach closer than minCenterGap.
    if (closestAhead) {
      const reqGap = minCenterGap(v, closestAhead);
      const newGap = ((closestAhead.t - v.t) % total + total) % total;
      if (newGap < reqGap || newGap > total - reqGap * 0.5) {
        v.t = ((closestAhead.t - reqGap) % total + total) % total;
        v.pace = Math.min(v.pace, closestAhead.pace);
      }
    }

    const next = sampleSmoothLoop(loop, v.t);
    v.x = next.x;
    v.z = next.z;
    v.dx = next.dx;
    v.dz = next.dz;

    // Wheel spin matches ground distance traveled.
    // Local forward is +Z and the axle is +X; rolling in +Z turns the bottom
    // of the tire forward with a negative X rotation.
    v.wheelSpin -= (v.pace * safeDt) / v.wheelRadius;

    // Body roll into turns & pitch on braking/acceleration.
    const wantRoll = Math.max(-0.14, Math.min(0.14, -next.curvature * v.pace * v.pace * 0.011));
    v.roll += (wantRoll - v.roll) * Math.min(1, safeDt * 8);

    const accel = (v.pace - prevPace) / safeDt;
    const wantPitch = Math.max(-0.07, Math.min(0.07, -accel * 0.012));
    v.pitch += (wantPitch - v.pitch) * Math.min(1, safeDt * 8);

    // Subtle idle shake is read in the view via timeSec + v.shakePhase.
    void timeSec;
  }
}
