import { describe, expect, it } from 'vitest';
import { ROADS, TRAFFIC_LOOPS } from '../map';
import {
  VEHICLE_LENGTH,
  VEHICLE_TOP_SPEED,
  VEHICLE_WHEEL_RADIUS,
  buildSmoothLoop,
  findCrossings,
  minCenterGap,
  sampleSmoothLoop,
  stepTraffic,
  type SimVehicle,
  type VehicleKind,
} from './traffic';

describe('traffic curve sampling and gap rule', () => {
  it('keeps curve samples strictly on the loop within corner radius', () => {
    for (const rawLoop of TRAFFIC_LOOPS) {
      const smooth = buildSmoothLoop(rawLoop, 3.8);
      const minX = Math.min(...rawLoop.map((p) => p.x)) - 2;
      const maxX = Math.max(...rawLoop.map((p) => p.x)) + 2;
      const minZ = Math.min(...rawLoop.map((p) => p.z)) - 2;
      const maxZ = Math.max(...rawLoop.map((p) => p.z)) + 2;

      for (let i = 0; i < 200; i++) {
        const s = (smooth.total / 200) * i;
        const sample = sampleSmoothLoop(smooth, s);
        expect(sample.x).toBeGreaterThanOrEqual(minX);
        expect(sample.x).toBeLessThanOrEqual(maxX);
        expect(sample.z).toBeGreaterThanOrEqual(minZ);
        expect(sample.z).toBeLessThanOrEqual(maxZ);
        expect(Math.hypot(sample.dx, sample.dz)).toBeCloseTo(1, 5);
      }
    }
  });

  it('never lets two vehicles on a loop come closer than the minimum gap over 60 s', () => {
    const loops = TRAFFIC_LOOPS.map((pts) => buildSmoothLoop(pts));
    const crossings = findCrossings(ROADS);
    const fleet: VehicleKind[][] = [
      ['bus', 'auto', 'car', 'scooter', 'auto', 'car'],
      ['auto', 'scooter', 'car', 'rickshaw', 'van', 'scooter', 'car'],
      ['auto', 'car', 'rickshaw', 'scooter'],
    ];

    const vehicles: SimVehicle[] = [];
    fleet.forEach((list, l) => {
      const loop = loops[l]!;
      list.forEach((kind, i) => {
        const topSpeed = VEHICLE_TOP_SPEED[kind];
        const t = (loop.total / list.length) * i;
        const at = sampleSmoothLoop(loop, t);
        vehicles.push({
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
          shakePhase: i,
          x: at.x,
          z: at.z,
          dx: at.dx,
          dz: at.dz,
        });
      });
    });

    const dt = 1 / 60;
    const steps = 60 * 60;
    for (let step = 0; step < steps; step++) {
      // Also briefly block one lane with a pedestrian around t = 15..20s to test queue-up.
      const walker = step >= 900 && step <= 1200 ? { x: 0, z: -50 } : { x: 999, z: 999 };
      stepTraffic(vehicles, loops, crossings, dt, walker, step * dt);

      for (let i = 0; i < vehicles.length; i++) {
        for (let j = i + 1; j < vehicles.length; j++) {
          const a = vehicles[i]!;
          const b = vehicles[j]!;
          if (a.loopIndex !== b.loopIndex) continue;
          const total = loops[a.loopIndex]!.total;
          const forwardGap = ((b.t - a.t) % total + total) % total;
          const backwardGap = total - forwardGap;
          const actualGap = Math.min(forwardGap, backwardGap);
          expect(actualGap).toBeGreaterThanOrEqual(minCenterGap(a, b) - 1e-4);
        }
      }
    }
  });

  it('wraps a loop without a position jump', () => {
    const loop = buildSmoothLoop(TRAFFIC_LOOPS[0]!);
    const before = sampleSmoothLoop(loop, loop.total - 1e-4);
    const after = sampleSmoothLoop(loop, 1e-4);
    expect(Math.hypot(before.x - after.x, before.z - after.z)).toBeLessThan(0.001);
  });

  it('spins wheels in the forward rolling direction', () => {
    const loop = buildSmoothLoop(TRAFFIC_LOOPS[0]!);
    const at = sampleSmoothLoop(loop, 10);
    const vehicle: SimVehicle = {
      kind: 'car', loopIndex: 0, t: 10, topSpeed: 2, pace: 2, length: VEHICLE_LENGTH.car,
      wheelRadius: VEHICLE_WHEEL_RADIUS.car, wheelSpin: 0, roll: 0, pitch: 0, shakePhase: 0,
      x: at.x, z: at.z, dx: at.dx, dz: at.dz,
    };
    stepTraffic([vehicle], [loop], [], 0.1, { x: 999, z: 999 }, 0);
    expect(vehicle.wheelSpin).toBeLessThan(0);
  });
});
