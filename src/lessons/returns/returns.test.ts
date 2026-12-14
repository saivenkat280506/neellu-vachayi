import { describe, expect, it } from 'vitest';
import { CASES, DECISIONS, INSPECTIONS, PRODUCTS, type DecisionId } from './cases';
import {
  RETURNS_STORAGE_KEY,
  calculateInspectionMinutes,
  clearProgress,
  emptyProgress,
  evaluateCase,
  formatRupees,
  getInspectedForCase,
  getInspectionsForCase,
  loadProgress,
  parseProgress,
  recordInspection,
  sanitizeInspectedIds,
  saveProgress,
  selectCaseIndex,
  submitDecision,
  summarizeProgress,
  type Store,
} from './rules';

function memoryStore(initial: Record<string, string> = {}): {
  store: Store;
  data: Record<string, string>;
} {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    store: {
      getItem: (key) => (Object.prototype.hasOwnProperty.call(data, key) ? data[key]! : null),
      setItem: (key, value) => {
        data[key] = value;
      },
      removeItem: (key) => {
        delete data[key];
      },
    },
  };
}

function throwingStore(): Store {
  return {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('quota');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  };
}

describe('CASES catalog', () => {
  it('contains 12 numbered cases balanced across all 3 products and all 6 decisions', () => {
    expect(CASES).toHaveLength(12);
    expect(CASES.map((c) => c.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(new Set(CASES.map((c) => c.id)).size).toBe(12);

    const productCounts = new Map<string, number>();
    const decisionCounts = new Map<DecisionId, number>();
    let fraudCount = 0;
    let hiddenFaultCount = 0;

    for (const c of CASES) {
      expect(PRODUCTS[c.product]).toBeDefined();
      productCounts.set(c.product, (productCounts.get(c.product) ?? 0) + 1);
      decisionCounts.set(c.bestDecision, (decisionCounts.get(c.bestDecision) ?? 0) + 1);
      if (c.tags.includes('fraud')) fraudCount += 1;
      if (c.tags.includes('hidden-fault')) hiddenFaultCount += 1;
    }

    expect(productCounts.get('lunch-box')).toBe(4);
    expect(productCounts.get('tshirt')).toBe(4);
    expect(productCounts.get('headphones')).toBe(4);

    for (const d of DECISIONS) {
      expect(decisionCounts.get(d.id) ?? 0).toBeGreaterThanOrEqual(1);
    }
    expect(fraudCount).toBeGreaterThanOrEqual(3);
    expect(hiddenFaultCount).toBeGreaterThanOrEqual(3);
  });

  it('has complete findings, matching parMinutes, and strictly optimal bestDecision per case', () => {
    for (const c of CASES) {
      const options = INSPECTIONS[c.product];
      const byId = new Map(options.map((o) => [o.id, o]));

      for (const opt of options) {
        expect(c.findings[opt.id]?.summary.length).toBeGreaterThan(0);
      }

      expect(c.crucialInspections.length).toBeGreaterThan(0);
      let expectedPar = 0;
      for (const crucialId of c.crucialInspections) {
        const opt = byId.get(crucialId);
        expect(opt, `${c.id} crucial ${crucialId}`).toBeDefined();
        expect(c.findings[crucialId]?.missedNote).toBeTruthy();
        expectedPar += opt!.minutes;
      }
      expect(c.parMinutes).toBe(expectedPar);

      const bestRecovered = c.outcomes[c.bestDecision].recovered;
      for (const dec of DECISIONS) {
        const outcome = c.outcomes[dec.id];
        expect(Number.isInteger(outcome.recovered)).toBe(true);
        expect(outcome.note.length).toBeGreaterThan(0);
        if (dec.id !== c.bestDecision) {
          expect(bestRecovered).toBeGreaterThan(outcome.recovered);
        }
      }
    }
  });
});

describe('formatRupees', () => {
  it('formats Indian rupees cleanly for positive, zero, and negative amounts', () => {
    expect(formatRupees(0)).toBe('₹0');
    expect(formatRupees(680)).toBe('₹680');
    expect(formatRupees(1600)).toBe('₹1,600');
    expect(formatRupees(-150)).toBe('-₹150');
  });
});

describe('evaluation rules', () => {
  it('scores best when crucial inspections are verified and bestDecision is chosen', () => {
    const lunchRepair = CASES.find((c) => c.id === 'case-07')!;
    const res = evaluateCase(lunchRepair, lunchRepair.crucialInspections, 'repair');
    expect(res.verdict).toBe('best');
    expect(res.moneyRecovered).toBe(520);
    expect(res.moneyMissed).toBe(0);
    expect(res.minutesSpent).toBe(lunchRepair.parMinutes);
    expect(res.extraMinutes).toBe(0);
    expect(res.missedClues).toEqual([]);
  });

  it('flags lucky call and missed clues when crucial inspection was skipped', () => {
    const vacuumFail = CASES.find((c) => c.id === 'case-11')!;
    const res = evaluateCase(vacuumFail, ['leak-test'], 'supplier');
    expect(res.verdict).toBe('lucky');
    expect(res.moneyRecovered).toBe(360);
    expect(res.moneyMissed).toBe(0);
    expect(res.missedClues.length).toBe(2);
    expect(res.missedClues.join(' ')).toContain('Thermal Retention Check');
  });

  it('scores suboptimal when safe fallback leaves money on the table', () => {
    const sealedLunch = CASES.find((c) => c.id === 'case-01')!;
    const res = evaluateCase(sealedLunch, ['box-seal', 'order-weight'], 'open-box');
    expect(res.verdict).toBe('suboptimal');
    expect(res.moneyRecovered).toBe(480);
    expect(res.bestMoneyRecovered).toBe(680);
    expect(res.moneyMissed).toBe(200);
  });

  it('scores wrong with negative recovery when fraud or hidden fault is restocked', () => {
    const swappedLunch = CASES.find((c) => c.id === 'case-04')!;
    const res = evaluateCase(swappedLunch, [], 'restock');
    expect(res.verdict).toBe('wrong');
    expect(res.moneyRecovered).toBe(-150);
    expect(res.bestMoneyRecovered).toBe(700);
    expect(res.moneyMissed).toBe(850);
    expect(res.minutesSpent).toBe(0);
    expect(res.missedClues.length).toBe(2);
  });

  it('deduplicates repeated inspections and ignores foreign inspection IDs', () => {
    const teeCase = CASES.find((c) => c.id === 'case-02')!;
    const clean = sanitizeInspectedIds(teeCase, [
      'tag-packaging',
      'tag-packaging',
      'box-seal',
      'underarm-collar',
    ]);
    expect(clean).toEqual(['tag-packaging', 'underarm-collar']);
    expect(calculateInspectionMinutes(teeCase, clean)).toBe(4);
    expect(getInspectionsForCase(teeCase)).toHaveLength(5);
  });
});

describe('progress state and summary', () => {
  it('records inspections per case, submits once, clamps index, and summarizes totals', () => {
    let state = emptyProgress();
    state = recordInspection(CASES, state, 'case-01', 'box-seal');
    state = recordInspection(CASES, state, 'case-01', 'order-weight');
    expect(getInspectedForCase(state, 'case-01')).toEqual(['box-seal', 'order-weight']);

    // Switching to another case preserves unresolved draft inspections on case-01.
    state = selectCaseIndex(CASES, state, 99);
    expect(state.currentIndex).toBe(11);
    expect(getInspectedForCase(state, 'case-01')).toEqual(['box-seal', 'order-weight']);

    state = selectCaseIndex(CASES, state, -5);
    expect(state.currentIndex).toBe(0);

    state = submitDecision(CASES, state, 'case-01', 'restock');
    expect(state.drafts['case-01']).toBeUndefined();
    expect(state.results['case-01']?.decision).toBe('restock');

    // Re-submitting an already resolved case does not overwrite it.
    const locked = submitDecision(CASES, state, 'case-01', 'reject');
    expect(locked.results['case-01']?.decision).toBe('restock');

    state = recordInspection(CASES, state, 'case-04', 'order-weight');
    state = recordInspection(CASES, state, 'case-04', 'box-seal');
    state = submitDecision(CASES, state, 'case-04', 'reject');

    const summary = summarizeProgress(CASES, state);
    expect(summary.totalCases).toBe(12);
    expect(summary.completedCount).toBe(2);
    expect(summary.exactCalls).toBe(2);
    expect(summary.proofVerifiedCalls).toBe(2);
    expect(summary.totalRecovered).toBe(680 + 700);
    expect(summary.totalMissedMoney).toBe(0);
    expect(summary.totalMinutes).toBe(8);
    expect(summary.totalParMinutes).toBe(8);
  });
});

describe('localStorage persistence', () => {
  it('uses key first-rupee:returns and round-trips state', () => {
    expect(RETURNS_STORAGE_KEY).toBe('first-rupee:returns');
    const { store, data } = memoryStore();

    let state = emptyProgress();
    state = recordInspection(CASES, state, 'case-03', 'audio-mic');
    state = submitDecision(CASES, state, 'case-03', 'repair');
    state = recordInspection(CASES, state, 'case-08', 'underarm-collar');
    state = selectCaseIndex(CASES, state, 7, false);

    expect(saveProgress(store, state)).toBe(true);
    expect(typeof data[RETURNS_STORAGE_KEY]).toBe('string');

    const loaded = loadProgress(store, CASES);
    expect(loaded).toEqual(state);

    expect(clearProgress(store)).toBe(true);
    expect(loadProgress(store, CASES)).toEqual(emptyProgress());
  });

  it('handles blocked, null, or throwing storage without crashing', () => {
    expect(loadProgress(null, CASES)).toEqual(emptyProgress());
    expect(saveProgress(null, emptyProgress())).toBe(false);
    expect(clearProgress(null)).toBe(false);

    const bad = throwingStore();
    expect(loadProgress(bad, CASES)).toEqual(emptyProgress());
    expect(saveProgress(bad, emptyProgress())).toBe(false);
    expect(clearProgress(bad)).toBe(false);
  });

  it('rejects damaged JSON and filters invalid results, drafts, and indices', () => {
    expect(parseProgress('not json', CASES)).toEqual(emptyProgress());
    expect(parseProgress(JSON.stringify({ version: 2, currentIndex: 3 }), CASES)).toEqual(
      emptyProgress(),
    );

    const dirty = JSON.stringify({
      version: 1,
      currentIndex: 500,
      showSummary: true,
      drafts: {
        'case-01': ['box-seal', 'bogus-check'],
        'case-02': ['tag-packaging'],
        'unknown-case': ['box-seal'],
      },
      results: {
        'case-02': {
          caseId: 'case-02',
          inspectedIds: ['tag-packaging', 'wrong-product-check'],
          decision: 'open-box',
        },
        'case-03': {
          caseId: 'case-03',
          inspectedIds: [],
          decision: 'invented-action',
        },
      },
    });

    const parsed = parseProgress(dirty, CASES);
    expect(parsed.currentIndex).toBe(11);
    expect(parsed.showSummary).toBe(true);
    expect(parsed.results['case-02']?.inspectedIds).toEqual(['tag-packaging']);
    expect(parsed.results['case-03']).toBeUndefined();
    // Draft for an already-resolved case is dropped; valid draft keeps only valid IDs.
    expect(parsed.drafts['case-02']).toBeUndefined();
    expect(parsed.drafts['case-01']).toEqual(['box-seal']);
  });
});
