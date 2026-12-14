import { describe, expect, it } from 'vitest';
import { parseRoute } from '../src/ui/routes';

describe('parseRoute', () => {
  it('maps known hashes and falls back to home', () => {
    expect(parseRoute('#/story')).toBe('story');
    expect(parseRoute('#/lessons')).toBe('lessons');
    expect(parseRoute('#/lessons/returns')).toBe('returns');
    expect(parseRoute('#/lessons/batch')).toBe('batch');
    for (const h of ['', '#', '#/', '#/nope']) expect(parseRoute(h)).toBe('home');
  });
});
