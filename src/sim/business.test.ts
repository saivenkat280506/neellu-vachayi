import { describe, expect, it } from 'vitest';
import { INTERVIEWS, chapterOf, decide } from './chapters';
import {
  acceptOffer,
  attemptPitch,
  beginReturns,
  beginSales,
  bootstrapBusiness,
  decideReturn,
  inspectReturn,
  nextStepAdvice,
  retrySalesChapter,
  sellCurrentWeek,
  STORY_RETURN_CASES,
  startMoneyChapter,
  timelineFor,
  updateSalesPlan,
} from './business';
import { placeFirstOrder, selectSupplier, startProduct, updatePlan } from './chapter4';
import { newGame } from './save';

function productDone(evidence = 12, trust = 8) {
  const asked = {
    ...newGame('student'),
    evidence,
    trust,
    flags: ['angle-hot', ...INTERVIEWS.slice(0, 4)],
  };
  const go = decide(asked, 'go');
  const plan = updatePlan(selectSupplier(startProduct(go), 'kaveri'), 30, 250);
  const order = placeFirstOrder(plan);
  if (!order.ok) throw new Error(order.reason);
  return order.state;
}

describe('chapters five to seven', () => {
  it('records refusals, retries a pitch, and accepts one offer exactly once', () => {
    expect(chapterOf(productDone())).toBe('product-done');
    const initial = startMoneyChapter(productDone(2, 1));
    expect(chapterOf(initial)).toBe('money');
    const refused = attemptPitch(initial, 100000);
    expect(refused.result.accepted).toBe(false);
    expect(refused.state.money).toBe(initial.money);
    expect(refused.state.funding?.feedback[0]).toMatch(/facts from real conversations/i);

    const stronger = { ...refused.state, evidence: 16, trust: 15 };
    const pitched = attemptPitch(stronger, 100000);
    expect(pitched.result.accepted).toBe(true);
    const offer = pitched.result.offers[0]!;
    const funded = acceptOffer(pitched.state, offer.id);
    expect(chapterOf(funded)).toBe('sell');
    expect(funded.money).toBe((pitched.state.money ?? 0) + offer.amount);
    expect(funded.founderPercent).toBe(100 - offer.equityPercent);
    expect(acceptOffer(funded, offer.id)).toBe(funded);
  });

  it('bootstraps without changing cash or founder ownership', () => {
    const initial = startMoneyChapter(productDone());
    const funded = bootstrapBusiness(initial);
    expect(chapterOf(funded)).toBe('sell');
    expect(funded.money).toBe(initial.money);
    expect(funded.founderPercent).toBe(100);
  });

  it('sells three weeks, carries stock, refunds defective boxes, and resumes without double charging', () => {
    let state = beginSales(bootstrapBusiness(startMoneyChapter(productDone())));
    expect(state.sales?.stock).toBe(30);
    expect(state.sales?.plannedRestock).toBe(0);
    const before = state.money!;
    state = updateSalesPlan(state, 0, 120);
    const first = sellCurrentWeek(state);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    state = first.state;
    expect(first.record.returns).toBeGreaterThan(0);
    expect(state.money).toBeLessThan(before + first.record.sold * 120);
    const savedMidRun = state;

    for (let n = 0; n < 2; n += 1) {
      state = updateSalesPlan(state, state.sales!.stock === 0 ? 30 : 0, 120);
      const week = sellCurrentWeek(state);
      expect(week.ok).toBe(true);
      if (!week.ok) return;
      state = week.state;
    }
    expect(state.sales?.history).toHaveLength(3);
    expect(chapterOf(state)).toBe('returns');
    expect(savedMidRun.sales?.history).toHaveLength(1);
    expect(beginSales(savedMidRun)).toBe(savedMidRun);
  });

  it('ends a cashless no-stock run and retries from its saved checkpoint', () => {
    const state = beginSales(bootstrapBusiness(startMoneyChapter(productDone())));
    const bankrupt = {
      ...state,
      money: 0,
      sales: {
        ...state.sales!,
        week: 1,
        stock: 0,
        plannedRestock: 0,
        startCash: 2500,
        startStock: 18,
        status: 'active' as const,
        retryCount: 0,
        history: [],
      },
    };
    const result = sellCurrentWeek(bankrupt);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(chapterOf(result.state)).toBe('bankrupt');
    const retry = retrySalesChapter(result.state);
    expect(chapterOf(retry)).toBe('sell');
    expect(retry.money).toBe(2500);
    expect(retry.sales?.stock).toBe(18);
    expect(retry.sales?.retryCount).toBe(1);
  });

  it('never lets a bad return decision push trust below zero', () => {
    let state = beginSales(bootstrapBusiness(startMoneyChapter(productDone())));
    for (let n = 0; n < 3; n += 1) {
      const week = sellCurrentWeek(updateSalesPlan(state, state.sales!.stock === 0 ? 30 : 0, 120));
      if (!week.ok) throw new Error(week.reason);
      state = week.state;
    }
    const bad = decideReturn({ ...beginReturns(state), trust: 0 }, 'reject');
    expect(bad.ok).toBe(true);
    if (!bad.ok) return;
    expect(bad.state.trust).toBe(0);
    expect(bad.record.trustChange).toBe(0);
  });

  it('uses the first three lunch-box return cases and changes cash and trust', () => {
    let state = beginSales(bootstrapBusiness(startMoneyChapter(productDone())));
    for (let n = 0; n < 3; n += 1) {
      const week = sellCurrentWeek(updateSalesPlan(state, state.sales!.stock === 0 ? 30 : 0, 120));
      if (!week.ok) throw new Error(week.reason);
      state = week.state;
    }
    state = beginReturns(state);
    expect(chapterOf(state)).toBe('returns');
    const initialCash = state.money!;
    const initialTrust = state.trust;
    state = inspectReturn(state, 'box-seal');
    state = inspectReturn(state, 'order-weight');
    const decision = decideReturn(state, 'restock');
    expect(decision.ok).toBe(true);
    if (!decision.ok) return;
    state = decision.state;
    expect(state.money).toBeGreaterThan(initialCash);
    expect(state.trust).toBeGreaterThan(initialTrust);
    expect(decision.record.verdict).toBe('best');
    expect(state.returnProgress?.index).toBe(1);

    while (chapterOf(state) === 'returns') {
      const progress = state.returnProgress!;
      const nextCase = STORY_RETURN_CASES[progress.index]!;
      for (const id of nextCase.crucialInspections) state = inspectReturn(state, id);
      const nextDecision = decideReturn(state, nextCase.bestDecision);
      if (!nextDecision.ok) throw new Error(nextDecision.reason);
      state = nextDecision.state;
    }
    expect(chapterOf(state)).toBe('ending');
    expect(timelineFor(state).some((entry) => entry.startsWith('Week 1:'))).toBe(true);
    expect(timelineFor(state).some((entry) => entry.includes('case-'))).toBe(false);
    expect(timelineFor(state).some((entry) => entry.includes('chose'))).toBe(true);
    expect(nextStepAdvice(state)).toMatch(/customers|quality|cash/i);
  });
});
