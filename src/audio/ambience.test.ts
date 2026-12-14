import { describe, expect, it } from 'vitest';
import { ambienceMix, strideInterval } from './ambience';
import { sectionPattern } from './music';

describe('ambience mix', () => {
  it('places water by the canal, market in the bazaar, and traffic by roads', () => {
    expect(ambienceMix({ x: 115, z: 20 }).water).toBeGreaterThan(0.9);
    expect(ambienceMix({ x: 0, z: 0 }).market).toBeGreaterThan(0.8);
    expect(ambienceMix({ x: 20, z: -50 }).traffic).toBeGreaterThan(0.6);
    for (const mix of [ambienceMix({ x: -1000, z: -1000 }), ambienceMix({ x: 0, z: 0 })]) {
      for (const value of Object.values(mix)) expect(value).toBeGreaterThanOrEqual(0);
      for (const value of Object.values(mix)) expect(value).toBeLessThanOrEqual(1);
    }
  });

  it('shortens stride spacing as walking speed rises, within safe limits', () => {
    expect(strideInterval(4)).toBeLessThan(strideInterval(1));
    expect(strideInterval(0)).toBe(0.68);
    expect(strideInterval(100)).toBe(0.24);
  });

  it('does not repeat the complete musical section signature within three minutes', () => {
    const signatures = Array.from({ length: 13 }, (_, section) => {
      const p = sectionPattern(section);
      return `${p.chord}:${p.transpose}`;
    });
    expect(new Set(signatures).size).toBe(signatures.length);
  });
});
