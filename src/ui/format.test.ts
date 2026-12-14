import { describe, expect, it } from 'vitest';
import { formatRupees } from './format';

describe('formatRupees', () => {
  it('writes amounts the way India writes them', () => {
    expect(formatRupees(15000)).toBe('₹15,000');
    expect(formatRupees(200000)).toBe('₹2,00,000');
    expect(formatRupees(50000)).toBe('₹50,000');
    expect(formatRupees(0)).toBe('₹0');
  });
});
