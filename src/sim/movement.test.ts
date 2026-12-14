import { describe, expect, it } from 'vitest';
import { MOVE_KEYS, PLAYER_RADIUS, START, inputFromKeys } from './movement';
import { PLACES, ROADS, TOWN } from '../world/map';

describe('the movement rules', () => {
  it('reads the arrow keys and WASD the same way', () => {
    expect(inputFromKeys(['arrowup'])).toEqual({ x: 0, z: -1 });
    expect(inputFromKeys(['w'])).toEqual({ x: 0, z: -1 });
    expect(inputFromKeys(['arrowdown'])).toEqual({ x: 0, z: 1 });
    expect(inputFromKeys(['a'])).toEqual({ x: -1, z: 0 });
    expect(inputFromKeys(['d'])).toEqual({ x: 1, z: 0 });
  });

  it('gives every movement key a direction, and ignores the rest', () => {
    for (const key of MOVE_KEYS) {
      const input = inputFromKeys([key]);
      expect(Math.hypot(input.x, input.z), key).toBe(1);
    }
    expect(inputFromKeys(['shift', 'enter'])).toEqual({ x: 0, z: 0 });
  });

  it('starts on a road, outside every building', () => {
    const onRoad = ROADS.some(
      (road) =>
        Math.abs(START.x - road.x) <= road.w / 2 &&
        Math.abs(START.z - road.z) <= road.d / 2,
    );
    expect(onRoad).toBe(true);

    for (const place of PLACES) {
      const inside =
        Math.abs(START.x - place.x) < place.w / 2 + PLAYER_RADIUS &&
        Math.abs(START.z - place.z) < place.d / 2 + PLAYER_RADIUS;
      expect(inside, place.id).toBe(false);
    }
    expect(Math.abs(START.x)).toBeLessThan(TOWN.width / 2);
    expect(Math.abs(START.z)).toBeLessThan(TOWN.depth / 2);
  });
});
