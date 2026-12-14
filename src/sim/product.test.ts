import { describe, expect, it } from 'vitest';
import {
  RETURN_SHIPPING,
  SUPPLIERS,
  advice,
  expectedReturns,
  margin,
  orderCost,
  type Supplier,
} from './product';

function supplier(id: string): Supplier {
  const found = SUPPLIERS.find((item) => item.id === id);
  if (!found) throw new Error(`No supplier ${id}`);
  return found;
}

describe('SUPPLIERS', () => {
  it('lists three suppliers with invented, usable numbers', () => {
    expect(SUPPLIERS).toHaveLength(3);
    expect(new Set(SUPPLIERS.map((item) => item.id)).size).toBe(3);
    for (const item of SUPPLIERS) {
      expect(item.name.length).toBeGreaterThan(0);
      expect(Number.isInteger(item.unitCost)).toBe(true);
      expect(item.unitCost).toBeGreaterThan(0);
      expect(item.leakRate).toBeGreaterThan(0);
      expect(item.leakRate).toBeLessThan(1);
      expect(Number.isInteger(item.minOrder)).toBe(true);
      expect(item.minOrder).toBeGreaterThan(0);
      expect(Number.isInteger(item.deliveryDays)).toBe(true);
      expect(item.deliveryDays).toBeGreaterThan(0);
    }
  });

  it('trades price against leaks, minimums and delivery', () => {
    const cheapest = supplier('sundar');
    const best = supplier('narmada');
    const fastest = supplier('kaveri');
    expect(cheapest.unitCost).toBeLessThan(best.unitCost);
    expect(cheapest.leakRate).toBeGreaterThan(best.leakRate);
    expect(cheapest.minOrder).toBeLessThan(best.minOrder);
    expect(fastest.deliveryDays).toBeLessThan(best.deliveryDays);
    expect(new Set(SUPPLIERS.map((item) => item.deliveryDays)).size).toBe(3);
  });
});

describe('orderCost', () => {
  it('multiplies the unit cost by the number of boxes', () => {
    for (const item of SUPPLIERS) {
      expect(orderCost(item.id, 12)).toBe(item.unitCost * 12);
      expect(orderCost(item.id, 0)).toBe(0);
    }
  });

  it('rejects unknown suppliers and impossible order sizes', () => {
    expect(() => orderCost('unknown', 10)).toThrow(/unknown supplier/i);
    expect(() => orderCost('sundar', -1)).toThrow(/whole number/i);
    expect(() => orderCost('sundar', 1.5)).toThrow(/whole number/i);
    expect(() => orderCost('sundar', Number.NaN)).toThrow(/whole number/i);
  });
});

describe('expectedReturns', () => {
  it('averages the leak rate across the order', () => {
    for (const item of SUPPLIERS) {
      expect(expectedReturns(item.id, 1000)).toBeCloseTo(item.leakRate * 1000, 6);
      expect(expectedReturns(item.id, 0)).toBe(0);
    }
  });

  it('keeps the average to two decimals', () => {
    expect(expectedReturns('sundar', 3)).toBe(0.54);
    expect(expectedReturns('sundar', 7)).toBe(1.26);
  });
});

describe('margin', () => {
  it('subtracts the order, refunds and return shipping', () => {
    for (const item of SUPPLIERS) {
      const units = 100;
      const price = 250;
      const returns = expectedReturns(item.id, units);
      const expected =
        units * price - orderCost(item.id, units) - returns * price - returns * RETURN_SHIPPING;
      expect(margin(item.id, units, price)).toBeCloseTo(expected, 2);
    }
  });

  it('counts sixty rupees shipping for every expected return', () => {
    const units = 100;
    const price = 200;
    const returns = expectedReturns('sundar', units);
    const withoutShipping = units * price - orderCost('sundar', units) - returns * price;
    expect(returns).toBe(18);
    expect(margin('sundar', units, price)).toBeCloseTo(withoutShipping - 18 * 60, 6);
    expect(margin('sundar', units, price)).toBe(5820);
  });

  it('is negative when the price is below cost', () => {
    expect(margin('sundar', 20, 50)).toBeLessThan(0);
  });
});

describe('advice', () => {
  it('stays quiet for a sensible order', () => {
    expect(advice('kaveri', 100, 250, 100000)).toEqual([]);
  });

  it('warns when the order is below the supplier minimum', () => {
    const messages = advice('narmada', 10, 300, 100000);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(/minimum order of 50/i);
    expect(messages[0]).toMatch(/chosen 10/i);
  });

  it('warns when the order takes more than half the savings', () => {
    const messages = advice('kaveri', 100, 250, 20000);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(/half/i);
    expect(messages[0]).toMatch(/₹12,000/);
    expect(messages[0]).toMatch(/₹20,000/);
  });

  it('warns when returns and shipping turn a profit into a loss', () => {
    const messages = advice('sundar', 100, 80, 100000);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(/lose/i);
  });

  it('can give all three warnings at once', () => {
    const messages = advice('narmada', 10, 100, 1000);
    expect(messages).toHaveLength(3);
    expect(messages.some((message) => /minimum order/i.test(message))).toBe(true);
    expect(messages.some((message) => /half/i.test(message))).toBe(true);
    expect(messages.some((message) => /lose/i.test(message))).toBe(true);
  });
});
