import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createPlayer, NAMED_LOOKS, type HairStyle, type Outfit } from '../player';
import { footAt, gaitFor } from './pose';
import { buildPerson } from './body';
import { HEAD_Y, headPoint } from './mesh';

const ramp = new THREE.DataTexture(new Uint8Array([80, 160, 255]), 3, 1);
const styles: HairStyle[] = ['parted', 'short', 'bun', 'bob', 'curly', 'plait'];
const outfits: Outfit[] = ['shirt', 'kurta', 'sari'];

describe('people', () => {
  it('builds every outfit and hair style with clean geometry and a fair triangle count', () => {
    for (const outfit of outfits) for (const style of styles) {
      const g = buildPerson({ skin: '#c98d62', hair: '#222222', shirt: '#0e6f73', trousers: '#33415c', accent: '#ffffff', outfit, style, woman: true, look: { shirt: '#0e6f73', bag: '#d9822b', apron: '#ffffff', dupatta: '#c2417a' } });
      for (const v of g.getAttribute('position').array) expect(Number.isFinite(v)).toBe(true);
      expect(g.index!.count / 3).toBeLessThan(14000);
      g.computeBoundingBox();
      expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(0);
      expect(g.boundingBox!.max.y).toBeLessThan(1.95);
      g.dispose();
    }
  });

  it('never lets hair cover the eyes', () => {
    for (const style of styles) {
      const g = buildPerson({ skin: '#c98d62', hair: '#123456', shirt: '#ffffff', trousers: '#ffffff', accent: '#ffffff', outfit: 'shirt', style, woman: false, look: { shirt: '#ffffff' } });
      const pos = g.getAttribute('position'), col = g.getAttribute('color'), skin = new THREE.Color('#c98d62');
      for (let i = 0; i < pos.count; i++) {
        if (Math.abs(col.getX(i) - skin.r) < 0.06) continue;
        const inFront = pos.getZ(i) > 0.13 && Math.abs(pos.getX(i)) < 0.14;
        if (inFront) expect(pos.getY(i) < HEAD_Y - 0.1 || pos.getY(i) > headPoint(0, 0.2).y, style).toBe(true);
      }
      g.dispose();
    }
  });

  it('keeps a planted foot still on the ground at every speed', () => {
    const a = { z: 0, y: 0, pitch: 0 }, b = { z: 0, y: 0, pitch: 0 };
    for (const speed of [1, 2.4, 6, 9]) {
      const gait = gaitFor(speed), step = 0.01;
      footAt(gait.stance * 0.3, gait, speed, a);
      footAt(gait.stance * 0.3 + step, gait, speed, b);
      expect(a.z - b.z).toBeCloseTo(step * gait.cycle, 6);
      expect(a.y).toBe(0);
    }
  });

  it('moves every named person without a bad number, hands hanging at rest', () => {
    for (const look of Object.values(NAMED_LOOKS)) {
      const p = createPlayer(ramp, look);
      const body = p.group.children.find((c) => c instanceof THREE.SkinnedMesh) as THREE.SkinnedMesh;
      for (let i = 0; i < 120; i++) p.bob(i * 16, i < 60 ? 0 : 6);
      p.group.updateMatrixWorld(true);
      for (const bone of body.skeleton.bones) expect(bone.matrixWorld.elements.every(Number.isFinite)).toBe(true);
      const rest = createPlayer(ramp, look);
      rest.group.updateMatrixWorld(true);
      const at = new THREE.Vector3().setFromMatrixPosition((rest.group.children.find((c) => c instanceof THREE.SkinnedMesh) as THREE.SkinnedMesh).skeleton.bones[6]!.matrixWorld);
      expect(at.y / rest.group.scale.y).toBeLessThan(1);
      p.dispose(); rest.dispose();
    }
  });
});
