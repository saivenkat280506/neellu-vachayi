/** Movement: planted feet, eased starts and stops, breathing, talking and listening. */
import type * as THREE from 'three';
import { BONES as B, SHIN, THIGH, ease } from './mesh';

export interface Gait { cycle: number; stance: number; sweep: number }
/** One full step cycle at a speed: ground covered, share of time planted, and how far a planted foot travels back. */
export function gaitFor(speed: number): Gait {
  const stance = Math.max(0.34, 0.62 - speed * 0.05);
  const cycle = Math.min(0.8 / stance, 0.75 + speed * 0.3);
  return { cycle, stance, sweep: cycle * stance };
}

/** Where a foot is in its cycle (0..1): ahead of the hip, off the ground, and toe pitch. */
export function footAt(phase: number, gait: Gait, speed: number, out: { z: number; y: number; pitch: number }): void {
  const p = phase - Math.floor(phase);
  if (p < gait.stance) {
    const t = p / gait.stance;
    out.z = gait.sweep * (0.5 - t);
    out.y = 0;
    out.pitch = t < 0.18 ? -0.28 * (1 - t / 0.18) : t > 0.7 ? 0.5 * ease(0.7, 1, t) : 0;
  } else {
    const t = (p - gait.stance) / (1 - gait.stance);
    out.z = gait.sweep * (ease(0, 1, t) - 0.5);
    out.y = Math.sin(Math.PI * t) * Math.min(0.24, 0.07 + speed * 0.028);
    out.pitch = 0.5 * (1 - ease(0, 0.5, t)) - 0.28 * ease(0.6, 1, t);
  }
}

const foot = { z: 0, y: 0, pitch: 0 };

export function createMotion(bones: THREE.Bone[], options: { phase: number; stride: number; calm: boolean; older: boolean }) {
  const hips = bones[B.hips]!, spine = bones[B.spine]!, chest = bones[B.chest]!, headBone = bones[B.head]!;
  const hipRest = hips.position.y;
  let phase = options.phase / (Math.PI * 2), clock = options.phase * 3, move = 0, speedNow = 0, lean = 0;
  let right = 0, left = 0, talkNow = 0, listenNow = 0;

  function leg(thigh: THREE.Bone, shin: THREE.Bone, footBone: THREE.Bone, at: number, gait: Gait, drop: number): void {
    footAt(at, gait, speedNow, foot);
    const z = foot.z * move, y = foot.y * move;
    const up = Math.max(0.2, THIGH + SHIN - drop - y);
    const d = Math.min(THIGH + SHIN - 0.002, Math.hypot(z, up));
    const bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, (THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN))));
    const inner = Math.acos(Math.max(-1, Math.min(1, (THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d))));
    const swing = Math.atan2(z, up) + inner;
    thigh.rotation.x = -swing - hips.rotation.x;
    shin.rotation.x = bend;
    footBone.rotation.x = swing - bend + foot.pitch * move;
  }

  return {
    step(dt: number, speed: number, turn: number, talk: number, listening: boolean, wantRight: number, wantLeft: number): void {
      const k = 1 - Math.exp(-dt * 11), soft = 1 - Math.exp(-dt * 6);
      move += ((speed > 0.05 ? 1 : 0) - move) * k;
      speedNow += (speed - speedNow) * k;
      lean += (Math.max(-1, Math.min(1, turn)) - lean) * soft;
      right += (wantRight - right) * k; left += (wantLeft - left) * k;
      talkNow += (talk - talkNow) * k; listenNow += ((listening ? 1 : 0) - listenNow) * soft;
      const gait = gaitFor(Math.max(0.6, speedNow / options.stride));
      phase += (speedNow * dt) / (gait.cycle * options.stride);
      clock += dt;
      const life = options.calm ? 0 : 1, still = (1 - move) * life, run = ease(3.2, 7.5, speedNow) * move;
      const wave = phase * Math.PI * 2, s = Math.sin(wave), c2 = Math.cos(wave * 2);
      const breath = Math.sin(clock * 1.9), shiftW = ease(-0.3, 0.3, Math.sin(clock * 0.42)) * 2 - 1;

      const drop = 0.012 + move * (0.03 + 0.05 * run) - c2 * move * (0.014 + 0.02 * run) + still * 0.004 * (1 - breath);
      hips.position.y = hipRest - drop;
      hips.position.x = still * shiftW * 0.022 + s * move * 0.016 * (1 - run);
      hips.rotation.set(0, s * move * 0.13, still * shiftW * -0.035 + Math.cos(wave) * move * 0.035 - lean * move * 0.06);
      spine.rotation.set(move * (0.03 + 0.12 * run) + (options.older ? 0.1 : 0), -s * move * 0.1, still * shiftW * 0.04);
      chest.rotation.set((options.older ? 0.12 : 0) + still * breath * 0.012, -s * move * (0.13 + 0.08 * run), -lean * move * 0.04);

      const glance = still * ease(0.72, 0.9, Math.sin(clock * 0.31)) * Math.sin(clock * 0.9) * 0.5 * (1 - listenNow) * (1 - Math.min(1, talkNow * 2));
      headBone.rotation.set(
        -(options.older ? 0.2 : 0) - move * 0.04 * run + talkNow * Math.sin(clock * 6.1) * 0.07 * life + listenNow * Math.max(0, Math.sin(clock * 2.3)) * 0.1 * life,
        s * move * 0.1 + glance + lean * move * 0.15 + talkNow * Math.sin(clock * 2.7) * 0.09 * life,
        listenNow * 0.07 + talkNow * Math.sin(clock * 1.7) * 0.05 * life,
      );
      leg(bones[B.thighL]!, bones[B.shinL]!, bones[B.footL]!, phase, gait, drop);
      leg(bones[B.thighR]!, bones[B.shinR]!, bones[B.footR]!, phase + 0.5, gait, drop);

      for (const side of [1, -1]) {
        const arm = bones[side > 0 ? B.armL : B.armR]!, fore = bones[side > 0 ? B.foreL : B.foreR]!, hand = bones[side > 0 ? B.handL : B.handR]!;
        const raise = side > 0 ? left : right;
        const swing = side * s * move * (0.42 + 0.35 * run);
        const beat = talkNow * life * (0.5 + 0.5 * Math.sin(clock * 3.3 + side * 1.3));
        const hello = ease(1.6, 2.3, raise), hold = Math.min(1.2, raise) * (1 - hello);
        arm.rotation.set(
          swing * (1 - hello) + 0.04 - hold * 0.75 - beat * 0.45 - hello * 0.35 + move * 0.05,
          0,
          side * (0.07 + move * 0.05 + still * 0.015 * breath + hold * 0.12 + beat * 0.14 + hello * 2.35),
        );
        fore.rotation.set(-(0.16 + move * (0.22 + 1.05 * run) + Math.max(0, -swing) * 0.5 + hold * 0.95 + beat * 1.0) * (1 - hello), 0,
          hello * side * (0.45 + (options.calm ? 0 : Math.sin(clock * 9) * 0.35)));
        hand.rotation.set(-beat * 0.35, 0, side * (hello * 0.1 + beat * 0.25));
      }
    },
    get clock() { return clock; },
  };
}
