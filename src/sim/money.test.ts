import { describe, expect, it } from 'vitest';
import {
  MAX_ASK,
  MIN_ASK,
  MIN_EVIDENCE,
  MONTHLY_BURN,
  OFFERS,
  accept,
  askCeiling,
  bootstrap,
  pitch,
  pitchScore,
  runwayMonths,
  type Offer,
  type PitchInput,
} from './money';

function offer(id: string): Offer {
  const found = OFFERS.find((item) => item.id === id);
  if (!found) throw new Error(`No offer ${id}`);
  return found;
}

function input(overrides: Partial<PitchInput> = {}): PitchInput {
  return { evidence: 12, trust: 6, askAmount: 100000, hasProduct: true, ...overrides };
}

describe('MONTHLY_BURN', () => {
  it('is the eight thousand rupee monthly burn of our teaching example', () => {
    expect(MONTHLY_BURN).toBe(8000);
  });
});

describe('runwayMonths', () => {
  it('counts the months the cash lasts at the monthly burn', () => {
    expect(runwayMonths(8000)).toBe(1);
    expect(runwayMonths(16000)).toBe(2);
    expect(runwayMonths(24000)).toBe(3);
    expect(runwayMonths(80000)).toBe(10);
  });

  it('keeps one decimal place', () => {
    expect(runwayMonths(20000)).toBe(2.5);
    expect(runwayMonths(45000)).toBe(5.6);
    for (const cash of [0, 1, 777, 12345, 99999, 250000]) {
      const months = runwayMonths(cash);
      const decimals = String(months).split('.')[1]?.length ?? 0;
      expect(decimals).toBeLessThanOrEqual(1);
    }
  });

  it('is never negative', () => {
    expect(runwayMonths(0)).toBe(0);
    expect(runwayMonths(-1)).toBe(0);
    expect(runwayMonths(-80000)).toBe(0);
  });

  it('treats rubbish as no money at all', () => {
    expect(runwayMonths(Number.NaN)).toBe(0);
    expect(runwayMonths(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('OFFERS', () => {
  it('lists two or three invented investors', () => {
    expect(OFFERS.length).toBeGreaterThanOrEqual(2);
    expect(OFFERS.length).toBeLessThanOrEqual(3);
  });

  it('gives every offer an id, a name, a cheque and an equity share', () => {
    expect(new Set(OFFERS.map((item) => item.id)).size).toBe(OFFERS.length);
    for (const item of OFFERS) {
      expect(item.name.length).toBeGreaterThan(0);
      expect(Number.isInteger(item.amount)).toBe(true);
      expect(item.amount).toBeGreaterThan(0);
      expect(item.equityPercent).toBeGreaterThan(0);
      expect(item.equityPercent).toBeLessThanOrEqual(100);
    }
  });

  it('has a different cheque for every investor', () => {
    expect(new Set(OFFERS.map((item) => item.amount)).size).toBe(OFFERS.length);
    expect(Math.max(...OFFERS.map((item) => item.amount))).toBe(MAX_ASK);
  });
});

describe('askCeiling', () => {
  it('grows with evidence, with trust and with a product', () => {
    const plain = askCeiling(8, 0, false);
    expect(askCeiling(16, 0, false)).toBeGreaterThan(plain);
    expect(askCeiling(8, 10, false)).toBeGreaterThan(plain);
    expect(askCeiling(8, 0, true)).toBeGreaterThan(plain);
  });

  it('never promises more than the biggest cheque on the table', () => {
    expect(askCeiling(100, 100, true)).toBe(MAX_ASK);
  });

  it('ignores rubbish', () => {
    expect(askCeiling(Number.NaN, -5, false)).toBe(askCeiling(0, 0, false));
  });
});

describe('pitchScore', () => {
  it('gives the same number for the same pitch', () => {
    const pitch_ = input();
    expect(pitchScore(pitch_)).toBe(pitchScore(pitch_));
  });

  it('stays between 0 and 100', () => {
    const cases = [
      input({ evidence: 0, trust: 0, askAmount: 0, hasProduct: false }),
      input({ evidence: 999, trust: 999, askAmount: 1, hasProduct: true }),
      input({ evidence: 6, trust: 3, askAmount: 750000, hasProduct: false }),
      input({ evidence: Number.NaN, trust: Number.NaN, askAmount: Number.NaN, hasProduct: true }),
    ];
    for (const case_ of cases) {
      const score = pitchScore(case_);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
      expect(Number.isInteger(score)).toBe(true);
    }
  });

  it('pays for evidence, for trust and for a product', () => {
    const weak = pitchScore(input({ evidence: 4, trust: 0, askAmount: 50000, hasProduct: false }));
    const strong = pitchScore(input({ evidence: 16, trust: 0, askAmount: 50000, hasProduct: false }));
    expect(strong).toBeGreaterThan(weak);

    const trusted = pitchScore(input({ evidence: 16, trust: 15, askAmount: 50000, hasProduct: false }));
    expect(trusted).toBeGreaterThan(strong);

    const built = pitchScore(input({ evidence: 16, trust: 15, askAmount: 50000, hasProduct: true }));
    expect(built).toBeGreaterThan(trusted);
  });

  it('rewards a perfect pitch with the full hundred', () => {
    expect(pitchScore(input({ evidence: 16, trust: 15, askAmount: 1000, hasProduct: true }))).toBe(100);
  });

  it('gives nothing to a pitch with nothing behind it', () => {
    expect(pitchScore(input({ evidence: 0, trust: 0, askAmount: 1000000, hasProduct: false }))).toBe(0);
  });

  it('costs points to ask for more than the evidence supports', () => {
    const ceiling = askCeiling(12, 6, true);
    const sensible = pitchScore(input({ askAmount: ceiling }));
    const greedy = pitchScore(input({ askAmount: ceiling * 3 }));
    expect(greedy).toBeLessThan(sensible);
  });
});

describe('pitch', () => {
  it('refuses a pitch with too little evidence and says how much more is needed', () => {
    const result = pitch(input({ evidence: 3, trust: 5, askAmount: 60000, hasProduct: false }));
    expect(result.accepted).toBe(false);
    expect(result.offers).toEqual([]);
    expect(result.feedback.join(' ')).toMatch(/at least 8/i);
    expect(result.feedback.join(' ')).toMatch(/5 more/i);
  });

  it('refuses an ask bigger than the evidence supports', () => {
    const result = pitch(input({ evidence: 12, trust: 4, askAmount: 250000, hasProduct: false }));
    expect(result.accepted).toBe(false);
    expect(result.offers).toEqual([]);
    expect(result.feedback.join(' ')).toMatch(/only supports about/i);
    expect(result.feedback.join(' ')).toMatch(/₹1,80,000/);
  });

  it('refuses an ask that is larger than any cheque on the table', () => {
    const result = pitch(input({ askAmount: 900000 }));
    expect(result.accepted).toBe(false);
    expect(result.feedback.join(' ')).toMatch(/largest cheque/i);
    expect(result.feedback.join(' ')).toMatch(/₹4,00,000/);
  });

  it('refuses an ask too small to be worth a meeting', () => {
    const result = pitch(input({ evidence: 10, trust: 2, askAmount: 10000, hasProduct: false }));
    expect(result.accepted).toBe(false);
    expect(result.offers).toEqual([]);
    expect(result.feedback.join(' ')).toMatch(/too small/i);
  });

  it('accepts a pitch that holds together and offers real investors', () => {
    const result = pitch(input());
    expect(result.accepted).toBe(true);
    expect(result.offers.length).toBeGreaterThan(0);
    for (const item of result.offers) {
      expect(OFFERS.some((known) => known.id === item.id)).toBe(true);
    }
    expect(result.feedback.length).toBeGreaterThan(0);
    expect(result.feedback.join(' ')).toMatch(/scores \d+ out of 100/i);
  });

  it('gives the same answer every time', () => {
    expect(pitch(input())).toEqual(pitch(input()));
  });

  it('lets the player improve and try again', () => {
    const first = pitch(input({ evidence: 2, trust: 0, askAmount: 100000, hasProduct: false }));
    expect(first.accepted).toBe(false);

    const second = pitch(input({ evidence: 10, trust: 4, askAmount: 100000, hasProduct: false }));
    expect(second.accepted).toBe(true);
    expect(second.offers.length).toBeGreaterThan(0);
  });

  it('lets a smaller ask bring the smaller investors to the table', () => {
    const result = pitch(input({ askAmount: 100000 }));
    const ids = result.offers.map((item) => item.id);
    expect(ids).toContain('meenakshi');
    expect(ids).not.toContain('sriram');
  });

  it('lets a bigger ask bring the bigger investors to the table', () => {
    const result = pitch(input({ askAmount: 250000 }));
    const ids = result.offers.map((item) => item.id);
    expect(ids).toContain('sriram');
    expect(ids).not.toContain('meenakshi');
  });

  it('keeps every investor inside their own band', () => {
    for (const ask of [MIN_ASK, 90000, 100000, 150000, 200000, 300000, MAX_ASK]) {
      const result = pitch(input({ evidence: 16, trust: 15, askAmount: ask, hasProduct: true }));
      expect(result.accepted).toBe(true);
      for (const item of result.offers) {
        expect(ask).toBeGreaterThanOrEqual(item.amount * 0.4);
        expect(ask).toBeLessThanOrEqual(item.amount);
      }
    }
  });

  it('asks for at least the minimum evidence before it says anything', () => {
    const result = pitch(input({ evidence: MIN_EVIDENCE - 1, askAmount: 60000 }));
    expect(result.accepted).toBe(false);
  });
});

describe('bootstrap', () => {
  it('starts the business on your own money and keeps all of it', () => {
    const state = bootstrap(50000);
    expect(state.cash).toBe(50000);
    expect(state.founderPercent).toBe(100);
    expect(state.runway).toBe(runwayMonths(50000));
    expect(state.runway).toBe(6.3);
  });

  it('never starts with negative money', () => {
    const state = bootstrap(-100);
    expect(state.cash).toBe(0);
    expect(state.founderPercent).toBe(100);
    expect(state.runway).toBe(0);
  });
});

describe('accept', () => {
  it('adds the cheque and gives away the equity', () => {
    const state = accept(20000, offer('meenakshi'), 100);
    expect(state.cash).toBe(120000);
    expect(state.founderPercent).toBe(90);
    expect(state.runway).toBe(runwayMonths(120000));
  });

  it('recalculates the runway after the money arrives', () => {
    const state = accept(0, offer('sriram'), 100);
    expect(state.cash).toBe(400000);
    expect(state.founderPercent).toBe(70);
    expect(state.runway).toBe(50);
  });

  it('never lets the founder share fall below zero', () => {
    const state = accept(0, offer('sriram'), 10);
    expect(state.founderPercent).toBe(0);
    expect(state.founderPercent).toBeGreaterThanOrEqual(0);
  });

  it('never lets the founder share rise above a hundred', () => {
    const state = accept(0, offer('meenakshi'), 120);
    expect(state.founderPercent).toBe(100);
  });

  it('keeps the share honest when two investors are taken in a row', () => {
    const first = accept(0, offer('meenakshi'), 100);
    expect(first.founderPercent).toBe(90);
    const second = accept(first.cash, offer('kapoor'), first.founderPercent);
    expect(second.cash).toBe(300000);
    expect(second.founderPercent).toBe(72);
    expect(second.runway).toBe(37.5);
  });

  it('refuses an offer that makes no sense', () => {
    expect(() => accept(0, { id: 'x', name: 'X', amount: Number.NaN, equityPercent: 10 }, 100)).toThrow(
      /cheque amount/i,
    );
    expect(() => accept(0, { id: 'x', name: 'X', amount: 1000, equityPercent: -5 }, 100)).toThrow(
      /equity share/i,
    );
    expect(() => accept(0, offer('meenakshi'), Number.NaN)).toThrow(/founder share/i);
  });
});
