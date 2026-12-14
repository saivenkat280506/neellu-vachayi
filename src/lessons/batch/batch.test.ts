import { describe, expect, it } from 'vitest';
import { DECISIONS, SCENARIOS } from './cases';
import {
  BATCH_STORAGE_KEY,
  calculateCheckDays,
  clearProgress,
  emptyProgress,
  evaluateScenario,
  formatRupees,
  formatSignedTrust,
  getCheckedForScenario,
  getChecksForScenario,
  loadProgress,
  parseProgress,
  recordCheck,
  sanitizeCheckedIds,
  saveProgress,
  selectScenarioIndex,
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

describe('SCENARIOS catalog', () => {
  it('contains 8 numbered scenarios covering all products and all 5 decisions', () => {
    expect(SCENARIOS).toHaveLength(8);
    expect(SCENARIOS.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(8);

    const products = new Set(SCENARIOS.map((s) => s.product));
    expect(products).toEqual(new Set(['lunch-box', 'tshirt', 'headphones']));

    const bestDecisions = new Set(SCENARIOS.map((s) => s.bestDecision));
    for (const d of DECISIONS) {
      expect(bestDecisions.has(d.id)).toBe(true);
    }

    // Includes both a non-defect case and a ship-as-is-is-fine case.
    const shipAsIsCases = SCENARIOS.filter((s) => s.bestDecision === 'ship-as-is');
    expect(shipAsIsCases.length).toBeGreaterThanOrEqual(2);
  });

  it('has complete findings, matching parDays, 4-week arrays, and strictly optimal bestDecision', () => {
    for (const s of SCENARIOS) {
      const byId = new Map(s.checks.map((c) => [c.id, c]));
      for (const opt of s.checks) {
        expect(s.findings[opt.id]?.summary.length).toBeGreaterThan(0);
      }

      expect(s.crucialChecks.length).toBeGreaterThan(0);
      let expectedPar = 0;
      for (const crucialId of s.crucialChecks) {
        const opt = byId.get(crucialId);
        expect(opt, `${s.id} crucial ${crucialId}`).toBeDefined();
        expect(s.findings[crucialId]?.missedNote).toBeTruthy();
        expectedPar += opt!.days;
      }
      expect(s.parDays).toBe(expectedPar);

      const bestCash = s.outcomes[s.bestDecision].weeks.reduce((sum, w) => sum + w.cash, 0);
      for (const dec of DECISIONS) {
        const outcome = s.outcomes[dec.id];
        expect(outcome.weeks.map((w) => w.week)).toEqual([1, 2, 3, 4]);
        expect(outcome.summaryNote.length).toBeGreaterThan(0);
        const totalCash = outcome.weeks.reduce((sum, w) => sum + w.cash, 0);
        if (dec.id !== s.bestDecision) {
          expect(bestCash).toBeGreaterThan(totalCash);
        }
      }
    }
  });
});

describe('formatters', () => {
  it('formats rupees and signed trust deltas cleanly', () => {
    expect(formatRupees(0)).toBe('₹0');
    expect(formatRupees(188000)).toBe('₹1,88,000');
    expect(formatRupees(-18000)).toBe('-₹18,000');
    expect(formatSignedTrust(5)).toBe('+5');
    expect(formatSignedTrust(0)).toBe('0');
    expect(formatSignedTrust(-7)).toBe('-7');
  });
});

describe('evaluation rules', () => {
  it('scores best when crucial checks are run and bestDecision is chosen', () => {
    const lidLeak = SCENARIOS.find((s) => s.id === 'case-01')!;
    const res = evaluateScenario(lidLeak, lidLeak.crucialChecks, 'fix-in-production');
    expect(res.verdict).toBe('best');
    expect(res.checkDays).toBe(3);
    expect(res.decisionDelayDays).toBe(4);
    expect(res.totalDays).toBe(7);
    expect(res.totalCash).toBe(188000);
    expect(res.cashMissed).toBe(0);
    expect(res.totalTrustDelta).toBe(5);
    expect(res.totalReturns).toBe(2);
    expect(res.missedClues).toEqual([]);
  });

  it('flags lucky when bestDecision is picked without running crucial checks', () => {
    const dyeRuns = SCENARIOS.find((s) => s.id === 'case-02')!;
    const res = evaluateScenario(dyeRuns, ['stitch-audit'], 'stop-batch');
    expect(res.verdict).toBe('lucky');
    expect(res.totalCash).toBe(80000);
    expect(res.missedClues).toHaveLength(2);
  });

  it('scores suboptimal when safe non-negative option leaves cash on the table', () => {
    const stiffLid = SCENARIOS.find((s) => s.id === 'case-04')!;
    const res = evaluateScenario(stiffLid, stiffLid.crucialChecks, 'ship-discount');
    expect(res.verdict).toBe('suboptimal');
    expect(res.totalCash).toBe(96000);
    expect(res.bestTotalCash).toBe(140000);
    expect(res.cashMissed).toBe(44000);
  });

  it('scores wrong when shipping defective or dangerous batch causes negative cash or trust', () => {
    const hingeCrack = SCENARIOS.find((s) => s.id === 'case-03')!;
    const res = evaluateScenario(hingeCrack, [], 'ship-as-is');
    expect(res.verdict).toBe('wrong');
    expect(res.totalCash).toBe(-80000);
    expect(res.totalTrustDelta).toBe(-23);
    expect(res.totalReturns).toBe(210);
    expect(res.cashMissed).toBe(146000);
  });

  it('deduplicates repeated checks and ignores unknown check IDs', () => {
    const s = SCENARIOS.find((item) => item.id === 'case-06')!;
    const clean = sanitizeCheckedIds(s, ['batch-sweep', 'batch-sweep', 'fake-check', 'returned-unit']);
    expect(clean).toEqual(['batch-sweep', 'returned-unit']);
    expect(calculateCheckDays(s, clean)).toBe(2);
    expect(getChecksForScenario(s)).toHaveLength(3);
  });
});

describe('progress state and summary', () => {
  it('tracks draft checks across switches, locks submitted decisions, and summarizes 4-week totals', () => {
    let state = emptyProgress();
    state = recordCheck(SCENARIOS, state, 'case-01', 'gasket-jig');
    state = selectScenarioIndex(SCENARIOS, state, 99);
    expect(state.currentIndex).toBe(7);
    expect(getCheckedForScenario(state, 'case-01')).toEqual(['gasket-jig']);

    state = selectScenarioIndex(SCENARIOS, state, -3);
    expect(state.currentIndex).toBe(0);

    state = recordCheck(SCENARIOS, state, 'case-01', 'line-sample');
    state = submitDecision(SCENARIOS, state, 'case-01', 'fix-in-production');
    expect(state.drafts['case-01']).toBeUndefined();
    expect(state.results['case-01']?.decision).toBe('fix-in-production');

    const locked = submitDecision(SCENARIOS, state, 'case-01', 'stop-batch');
    expect(locked.results['case-01']?.decision).toBe('fix-in-production');

    state = recordCheck(SCENARIOS, state, 'case-04', 'latch-cycle');
    state = recordCheck(SCENARIOS, state, 'case-04', 'repeat-reviews');
    state = submitDecision(SCENARIOS, state, 'case-04', 'ship-as-is');

    const summary = summarizeProgress(SCENARIOS, state);
    expect(summary.totalCases).toBe(8);
    expect(summary.completedCount).toBe(2);
    expect(summary.exactCalls).toBe(2);
    expect(summary.proofVerifiedCalls).toBe(2);
    expect(summary.totalCash).toBe(188000 + 140000);
    expect(summary.totalTrustDelta).toBe(5 + 5);
    expect(summary.totalReturns).toBe(4);
    expect(summary.totalDays).toBe(7 + 2);
  });
});

describe('localStorage persistence', () => {
  it('uses key first-rupee:batch and round-trips state', () => {
    expect(BATCH_STORAGE_KEY).toBe('first-rupee:batch');
    const { store, data } = memoryStore();

    let state = emptyProgress();
    state = recordCheck(SCENARIOS, state, 'case-02', 'wash-fastness');
    state = submitDecision(SCENARIOS, state, 'case-02', 'stop-batch');
    state = recordCheck(SCENARIOS, state, 'case-05', 'fabric-print');
    state = selectScenarioIndex(SCENARIOS, state, 4, false);

    expect(saveProgress(store, state)).toBe(true);
    expect(typeof data[BATCH_STORAGE_KEY]).toBe('string');
    expect(loadProgress(store, SCENARIOS)).toEqual(state);

    expect(clearProgress(store)).toBe(true);
    expect(loadProgress(store, SCENARIOS)).toEqual(emptyProgress());
  });

  it('handles blocked, null, or throwing storage without crashing', () => {
    expect(loadProgress(null, SCENARIOS)).toEqual(emptyProgress());
    expect(saveProgress(null, emptyProgress())).toBe(false);
    expect(clearProgress(null)).toBe(false);

    const bad = throwingStore();
    expect(loadProgress(bad, SCENARIOS)).toEqual(emptyProgress());
    expect(saveProgress(bad, emptyProgress())).toBe(false);
    expect(clearProgress(bad)).toBe(false);
  });

  it('rejects damaged JSON and filters invalid results, drafts, and indices', () => {
    expect(parseProgress('bad-json', SCENARIOS)).toEqual(emptyProgress());
    expect(parseProgress(JSON.stringify({ version: 2 }), SCENARIOS)).toEqual(emptyProgress());

    const dirty = JSON.stringify({
      version: 1,
      currentIndex: 999,
      showSummary: true,
      drafts: {
        'case-01': ['gasket-jig', 'unknown'],
        'case-02': ['wash-fastness'],
        'unknown-case': ['gasket-jig'],
      },
      results: {
        'case-02': {
          caseId: 'case-02',
          checkedIds: ['wash-fastness', 'invalid'],
          decision: 'stop-batch',
        },
        'case-03': {
          caseId: 'case-03',
          checkedIds: [],
          decision: 'bogus',
        },
      },
    });

    const parsed = parseProgress(dirty, SCENARIOS);
    expect(parsed.currentIndex).toBe(7);
    expect(parsed.showSummary).toBe(true);
    expect(parsed.results['case-02']?.checkedIds).toEqual(['wash-fastness']);
    expect(parsed.results['case-03']).toBeUndefined();
    expect(parsed.drafts['case-02']).toBeUndefined();
    expect(parsed.drafts['case-01']).toEqual(['gasket-jig']);
  });
});
