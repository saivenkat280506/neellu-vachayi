import { describe, expect, it } from 'vitest';
import { PACK_AND_SHIP, advice, demand, sellWeek } from './orders';

const BASE = { price: 200, evidence: 2, trust: 1, week: 1 };

describe('demand', () => {
  it('is deterministic and always whole', () => {
    const first = demand(BASE);
    expect(demand({ ...BASE })).toBe(first);
    expect(Number.isInteger(first)).toBe(true);
  });

  it('falls as the price rises', () => {
    let previous = demand({ ...BASE, price: 0 });
    for (let price = 10; price <= 500; price += 10) {
      const current = demand({ ...BASE, price });
      expect(current).toBeLessThanOrEqual(previous);
      previous = current;
    }
    expect(demand({ ...BASE, price: 200 })).toBeGreaterThan(demand({ ...BASE, price: 300 }));
  });

  it('rises with evidence and trust', () => {
    const low = demand({ ...BASE, evidence: 0, trust: 0 });
    expect(demand({ ...BASE, evidence: 5, trust: 0 })).toBeGreaterThan(low);
    expect(demand({ ...BASE, evidence: 0, trust: 5 })).toBeGreaterThan(low);
  });

  it('never goes negative, even with impossible inputs', () => {
    expect(demand({ price: 10000, evidence: -10, trust: -10, week: -4 })).toBe(0);
    expect(demand({ price: -100, evidence: -10, trust: -10, week: 0 })).toBeGreaterThanOrEqual(0);
  });

  it('varies by week without randomness', () => {
    const weeks = [1, 2, 3, 4, 5].map((week) => demand({ ...BASE, week }));
    expect(new Set(weeks).size).toBeGreaterThan(1);
    expect(demand({ ...BASE, week: 6 })).toBe(demand({ ...BASE, week: 1 }));
  });
});

describe('sellWeek', () => {
  it('sells what it can and counts the rest', () => {
    expect(sellWeek(100, 120, 200, 100)).toEqual({
      sold: 100,
      missed: 20,
      left: 0,
      revenue: 20000,
      cost: 10060,
      profit: 9940,
    });
    expect(sellWeek(100, 60, 200, 100)).toEqual({
      sold: 60,
      missed: 0,
      left: 40,
      revenue: 12000,
      cost: 6060,
      profit: 5940,
    });
  });

  it('keeps sold plus left equal to stock and sold plus missed equal to demand', () => {
    for (const [stock, want] of [[0, 50], [30, 30], [80, 20], [12, 90]] as const) {
      const result = sellWeek(stock, want, 180, 110);
      expect(result.sold + result.left).toBe(stock);
      expect(result.sold + result.missed).toBe(want);
    }
  });

  it('charges packing and shipping once, even with no sales', () => {
    expect(PACK_AND_SHIP).toBe(60);
    expect(sellWeek(0, 50, 200, 100)).toEqual({
      sold: 0,
      missed: 50,
      left: 0,
      revenue: 0,
      cost: 60,
      profit: -60,
    });
  });

  it('does not charge for stock it did not sell', () => {
    const result = sellWeek(100, 25, 200, 100);
    expect(result.cost).toBe(25 * 100 + PACK_AND_SHIP);
  });

  it('clamps impossible numbers instead of returning nonsense', () => {
    expect(sellWeek(-5, -3, -10, -20)).toEqual({
      sold: 0,
      missed: 0,
      left: 0,
      revenue: 0,
      cost: 60,
      profit: -60,
    });
  });
});

describe('advice', () => {
  it('warns when the week ran out of stock', () => {
    const messages = advice(sellWeek(10, 20, 300, 100));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(/ran out/i);
    expect(messages[0]).toMatch(/missed 10 sales/i);
  });

  it('warns about a large leftover stock', () => {
    const messages = advice(sellWeek(100, 20, 300, 100));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(/large leftover stock/i);
    expect(messages[0]).toMatch(/80 boxes/i);
  });

  it('warns when the week loses money', () => {
    const messages = advice(sellWeek(100, 100, 50, 100));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(/losing money/i);
  });

  it('stays quiet when the week sells well at a profit', () => {
    expect(advice(sellWeek(100, 80, 200, 100))).toEqual([]);
  });

  it('can combine a loss with running out or leftovers', () => {
    const ranOut = advice(sellWeek(10, 20, 50, 100));
    expect(ranOut).toHaveLength(2);
    expect(ranOut.some((message) => /ran out/i.test(message))).toBe(true);
    expect(ranOut.some((message) => /losing money/i.test(message))).toBe(true);

    const unsold = advice(sellWeek(100, 20, 50, 100));
    expect(unsold).toHaveLength(2);
    expect(unsold.some((message) => /leftover/i.test(message))).toBe(true);
    expect(unsold.some((message) => /losing money/i.test(message))).toBe(true);
  });
});
