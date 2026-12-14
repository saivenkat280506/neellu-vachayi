import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FLEET, createTraffic } from './life';
import { ROADS, TRAFFIC_LOOPS } from './map';
import { toonRamp } from './world';
import {
  VEHICLE_HALF_WIDTH, VEHICLE_LENGTH, VEHICLE_TOP_SPEED, VEHICLE_WHEEL_RADIUS, buildSmoothLoop, findCrossings, minCenterGap, sampleSmoothLoop,
  stepTraffic, type SimVehicle, type VehicleKind,
} from './anim/traffic';
import { VEHICLE_BUILDERS, VEHICLE_TRIANGLE_BUDGET, profileSolid, unitWheelGeometry, vehicleBodyAndWheels } from './vehicles';

const KINDS = Object.keys(VEHICLE_BUILDERS) as VehicleKind[];
const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
/** Signed volume: positive when faces point outwards. */
const volume = (g: THREE.BufferGeometry) => {
  const p = g.getAttribute('position');
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let sum = 0;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    sum += a.dot(b.cross(c)) / 6;
  }
  return sum;
};

describe('vehicles', () => {
  it('keeps per-kind triangle counts within the polished fleet profile', () => {
    expect(Object.fromEntries(KINDS.map((kind) => {
      const { body, wheels } = vehicleBodyAndWheels(kind);
      return [kind, triangles(body) + wheels.length * triangles(unitWheelGeometry())];
    }))).toEqual({ auto: 1802, scooter: 1180, car: 1888, van: 2372, bus: 2460, rickshaw: 1392, tanker: 3464 });
  });
  it('turns profile solids the right way out', () => {
    expect(volume(profileSolid([[-1, 0], [1, 0], [1, 1], [-1, 1]], 1, 0.02))).toBeCloseTo(4, 0);
  });

  it.each(KINDS)('%s has finite geometry inside its road space and triangle budget', (kind) => {
    const { body, wheels } = vehicleBodyAndWheels(kind);
    for (const name of ['position', 'normal', 'color']) {
      expect([...body.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
    }
    body.computeBoundingBox();
    const { min, max } = body.boundingBox!;
    expect(max.z - min.z).toBeLessThanOrEqual(VEHICLE_LENGTH[kind]);
    expect(Math.max(max.x, -min.x)).toBeLessThanOrEqual(kind === 'bus' ? 1.21 : 1.05);
    expect(min.y).toBeGreaterThanOrEqual(0);
    expect(triangles(body) + wheels.length * triangles(unitWheelGeometry())).toBeLessThanOrEqual(VEHICLE_TRIANGLE_BUDGET[kind]);
    const c = body.getAttribute('color');
    let painted = 0;
    for (let i = 0; i < c.count; i++) if (c.getX(i) > 0.995 && c.getY(i) > 0.995 && c.getZ(i) > 0.995) painted++;
    expect(painted).toBeGreaterThan(0);
  });

  it.each(KINDS)('%s wheels are paired, inside the body and share the spin radius', (kind) => {
    const { body, wheels } = vehicleBodyAndWheels(kind);
    body.computeBoundingBox();
    const box = body.boundingBox!;
    expect(wheels.length).toBe({ auto: 3, rickshaw: 3, scooter: 2, car: 4, bus: 4, van: 4, tanker: 6 }[kind]);
    for (const w of wheels) {
      expect(w.r).toBe(VEHICLE_WHEEL_RADIUS[kind]);
      expect(w.z - w.r).toBeGreaterThanOrEqual(-VEHICLE_LENGTH[kind] / 2);
      expect(w.z + w.r).toBeLessThanOrEqual(VEHICLE_LENGTH[kind] / 2);
      expect(Math.abs(w.x) + w.w / 2).toBeLessThanOrEqual(Math.max(box.max.x, -box.min.x) + 0.02);
      if (w.x !== 0) expect(wheels.some((o) => o.x === -w.x && o.z === w.z)).toBe(true);
    }
  });

  it('has a round, light unit wheel', () => {
    const g = unitWheelGeometry();
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeCloseTo(1, 3);
    expect(g.boundingBox!.max.x).toBeLessThanOrEqual(0.5001);
    expect([...g.getAttribute('normal').array].every(Number.isFinite)).toBe(true);
    expect(triangles(g)).toBeLessThanOrEqual(200);
  });

  it('keeps the whole fleet light: one draw per kind plus the wheels', () => {
    const traffic = createTraffic(toonRamp());
    const total = traffic.objects.reduce((n, o) => {
      const mesh = o as THREE.InstancedMesh;
      return n + triangles(mesh.geometry) * mesh.count;
    }, 0);
    expect(traffic.objects.length).toBe(KINDS.length + 1);
    expect(total).toBeLessThanOrEqual(45_000);
    traffic.dispose();
  });

  it('tints only the paint, leaving glass, trim and lamps their own colours', () => {
    const traffic = createTraffic(toonRamp());
    const material = (traffic.objects[0] as THREE.InstancedMesh).material as THREE.MeshToonMaterial;
    const shader = { vertexShader: THREE.ShaderLib.toon!.vertexShader } as Parameters<THREE.Material['onBeforeCompile']>[0];
    material.onBeforeCompile(shader, null as unknown as THREE.WebGLRenderer);
    expect(shader.vertexShader).toContain('color.b > 0.995) vColor.rgb *= instanceColor.rgb;');
    traffic.dispose();
  });

  it('keeps the minimum gap between the real fleet for 60 s', () => {
    const loops = TRAFFIC_LOOPS.map((p) => buildSmoothLoop(p));
    const crossings = findCrossings(ROADS);
    const vehicles: SimVehicle[] = FLEET.flatMap((list, l) => list.map(([kind], i) => {
      const t = (loops[l]!.total / list.length) * i;
      const { x, z, dx, dz } = sampleSmoothLoop(loops[l]!, t);
      const speed = VEHICLE_TOP_SPEED[kind];
      return { kind, loopIndex: l, t, topSpeed: speed, pace: speed, length: VEHICLE_LENGTH[kind], wheelRadius: VEHICLE_WHEEL_RADIUS[kind], wheelSpin: 0, roll: 0, pitch: 0, shakePhase: 0, x, z, dx, dz };
    }));
    let worst = Infinity;
    for (let s = 0; s < 3600; s++) {
      stepTraffic(vehicles, loops, crossings, 1 / 60, s > 900 && s < 1200 ? { x: 0, z: -50 } : { x: 999, z: 999 }, s / 60);
      for (const a of vehicles) for (const b of vehicles) {
        if (a === b || a.loopIndex !== b.loopIndex) continue;
        const total = loops[a.loopIndex]!.total;
        const gap = (b.t - a.t + total) % total;
        worst = Math.min(worst, Math.min(gap, total - gap) - minCenterGap(a, b));
      }
    }
    expect(worst).toBeGreaterThanOrEqual(-1e-4);
  });

  it('keeps vehicles on different loops apart where loops meet, and never stalls them', () => {
    const loops = TRAFFIC_LOOPS.map((p) => buildSmoothLoop(p));
    const crossings = findCrossings(ROADS);
    const vehicles: SimVehicle[] = FLEET.flatMap((list, l) => list.map(([kind], i) => {
      const t = (loops[l]!.total / list.length) * i;
      const { x, z, dx, dz } = sampleSmoothLoop(loops[l]!, t);
      const speed = VEHICLE_TOP_SPEED[kind];
      return { kind, loopIndex: l, t, topSpeed: speed, pace: speed, length: VEHICLE_LENGTH[kind], wheelRadius: VEHICLE_WHEEL_RADIUS[kind], wheelSpin: 0, roll: 0, pitch: 0, shakePhase: 0, x, z, dx, dz };
    }));
    // Separation of two oriented footprints (negative means they overlap).
    const separation = (a: SimVehicle, b: SimVehicle) => {
      const reach = (v: SimVehicle, ax: number, az: number) =>
        Math.abs(v.dx * ax + v.dz * az) * (v.length / 2) + Math.abs(-v.dz * ax + v.dx * az) * VEHICLE_HALF_WIDTH[v.kind];
      let best = -Infinity;
      for (const [ax, az] of [[a.dx, a.dz], [-a.dz, a.dx], [b.dx, b.dz], [-b.dz, b.dx]] as const) {
        best = Math.max(best, Math.abs((b.x - a.x) * ax + (b.z - a.z) * az) - reach(a, ax, az) - reach(b, ax, az));
      }
      return best;
    };
    const travelled = vehicles.map(() => 0);
    let worst = Infinity;
    for (let s = 0; s < 3600; s++) {
      const before = vehicles.map((v) => v.pace);
      stepTraffic(vehicles, loops, crossings, 1 / 30, { x: 999, z: 999 }, s / 30);
      vehicles.forEach((v, i) => { travelled[i]! += (before[i]! + v.pace) / 2 / 30; });
      for (let a = 0; a < vehicles.length; a++) for (let b = a + 1; b < vehicles.length; b++) {
        if (vehicles[a]!.loopIndex !== vehicles[b]!.loopIndex) worst = Math.min(worst, separation(vehicles[a]!, vehicles[b]!));
      }
    }
    expect(worst).toBeGreaterThan(0);
    // Two minutes of driving: everyone gets well round, nobody waits forever.
    for (const d of travelled) expect(d).toBeGreaterThan(150);
  });
});
