import { describe, expect, it } from 'vitest';
import { newGame, parseSave } from './save';

describe('chapter-four save fields', () => {
  it('keeps loading old version-one saves without venture fields', () => {
    const { money: _money, ...legacy } = newGame('student');
    expect(parseSave(JSON.stringify(legacy))).toEqual(legacy);
    expect(newGame('student').money).toBe(15000);
    expect(newGame('engineer').money).toBe(200000);
    expect(newGame('homemaker').money).toBe(50000);
  });

  it('round-trips a valid money balance and venture', () => {
    const game = {
      ...newGame('student'),
      money: 12300,
      venture: { supplier: 'kaveri', units: 30, price: 280, sampled: true },
    };
    expect(parseSave(JSON.stringify(game))).toEqual(game);
  });

  it('rejects malformed new fields while still accepting their omission', () => {
    const good = newGame('student');
    const legacy = { ...good } as Record<string, unknown>;
    delete legacy.money;
    for (const bad of [
      { ...good, money: -1 },
      { ...good, money: 1.5 },
      { ...good, money: '15000' },
      { ...good, venture: null },
      { ...good, venture: { supplier: 'unknown', units: 10, price: 200, sampled: false } },
      { ...good, venture: { supplier: 'sundar', units: -1, price: 200, sampled: false } },
      { ...good, venture: { supplier: 'sundar', units: 10.5, price: 200, sampled: false } },
      { ...good, venture: { supplier: 'sundar', units: 10, price: -1, sampled: false } },
      { ...good, venture: { supplier: 'sundar', units: 10, price: 200, sampled: 'yes' } },
    ]) {
      expect(parseSave(JSON.stringify(bad))).toBeNull();
    }
    expect(parseSave(JSON.stringify(legacy))).not.toBeNull();
  });
});
