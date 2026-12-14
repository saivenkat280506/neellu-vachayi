import { describe, expect, it } from 'vitest';
import { chapterOf } from './chapters';
import { advanceStoryWeek, beginCustomerStory, chooseBatchResponse, markComplaintArrived, resolveComplaint, resolveCustomerSale, retryCustomerSales } from './customers';
import { newGame, parseSave, type GameState } from './save';

function readyState(): GameState {
  const state = newGame('student');
  return {
    ...state,
    money: 10000,
    venture: { supplier: 'sundar', units: 8, price: 1200, sampled: true },
    funding: { status: 'bootstrapped', askAmount: 0, feedback: [], offerIds: [] },
    flags: ['angle-leakproof', 'talked-lakshmi', 'talked-priya', 'talked-ramesh', 'talked-iqbal', 'decision-go', 'product-started', 'product-done', 'money-started'],
  };
}

function sellFive(state: GameState): GameState {
  let next = beginCustomerStory(state);
  for (const id of ['lakshmi', 'priya', 'ramesh', 'iqbal', 'devi'] as const) next = resolveCustomerSale(next, id, true);
  return next;
}

describe('chapter six customer sales', () => {
  it('adds the fixed selling price, removes one stock, saves feedback, and prevents duplicate sales', () => {
    const start = beginCustomerStory(readyState());
    const sold = resolveCustomerSale(start, 'lakshmi', true);
    expect(sold.money).toBe(11200);
    expect(sold.customerStory?.stock).toBe(7);
    expect(sold.customerStory?.sales[0]?.feedback).toContain('compact size');
    expect(resolveCustomerSale(sold, 'lakshmi', true)).toBe(sold);
  });

  it('records a refusal and lets everyone be asked again without resetting purchases', () => {
    let state = beginCustomerStory(readyState());
    for (const id of ['lakshmi', 'priya', 'ramesh', 'iqbal', 'devi'] as const) state = resolveCustomerSale(state, id, id === 'lakshmi');
    expect(state.customerStory?.sales.filter((sale) => sale.outcome === 'sold')).toHaveLength(1);
    expect(state.customerStory?.sales[1]?.feedback).toContain('budget');
    expect(chapterOf(state)).toBe('sell');
    const retry = retryCustomerSales(state);
    expect(retry.customerStory?.asked).toEqual([]);
    expect(retry.customerStory?.sales).toHaveLength(5);
    expect(retry.customerStory?.retryCount).toBe(1);
  });
});

describe('chapter seven complaint and supplier batch', () => {
  it('resolves a refund once and applies the supplier choice once', () => {
    const sold = sellFive(readyState());
    expect(chapterOf(sold)).toBe('complaint');
    const arrived = markComplaintArrived(sold);
    const refunded = resolveComplaint(arrived, 'refund');
    expect(refunded.money).toBe(14800);
    expect(refunded.trust).toBe(arrived.trust + 1);
    expect(resolveComplaint(refunded, 'refund')).toBe(refunded);
    const stopped = chooseBatchResponse(refunded, 'stop');
    expect(stopped.money).toBe(12300);
    expect(chooseBatchResponse(stopped, 'fix')).toBe(stopped);
  });

  it('shows cash, trust, returns, and reasons for the ship-as-is path over three weeks', () => {
    let state = chooseBatchResponse(resolveComplaint(markComplaintArrived(sellFive(readyState())), 'argue'), 'ship');
    state = advanceStoryWeek(state);
    expect(state.customerStory?.weeks[0]).toMatchObject({ week: 1, returns: 0 });
    state = advanceStoryWeek(state);
    expect(state.customerStory?.weeks[1]).toMatchObject({ week: 2, returns: 3, trustAfter: 1 });
    expect(state.customerStory?.weeks[1]?.reason).toContain('leak');
    state = advanceStoryWeek(state);
    expect(chapterOf(state)).toBe('returns');
    expect(state.customerStory?.weeks).toHaveLength(3);
  });

  it('keeps older saves without the optional story state loadable and validates saved progress', () => {
    const oldSave = readyState();
    expect(parseSave(JSON.stringify(oldSave))?.customerStory).toBeUndefined();
    const story = beginCustomerStory(oldSave);
    expect(parseSave(JSON.stringify(story))?.customerStory).toEqual(story.customerStory);
    expect(parseSave(JSON.stringify({ ...story, customerStory: { ...story.customerStory, stock: -1 } }))).toBeNull();
  });
});
