import { describe, expect, it } from 'vitest';
import { revealTimes } from './caption';

describe('captions', () => {
  it('reveals in order from 0 and pauses longer after a full stop', () => {
    const times = revealTimes('Hi. Yes');
    expect(times[0]).toBe(0);
    for (let i = 1; i < times.length; i++) expect(times[i]!).toBeGreaterThan(times[i - 1]!);
    const afterStop = times[3]! - times[2]!;
    const plain = times[1]! - times[0]!;
    expect(afterStop).toBeGreaterThan(plain * 5);
    expect(times.at(-1)!).toBeLessThan(1);
  });
});
