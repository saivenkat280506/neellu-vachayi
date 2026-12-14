import { describe, expect, it } from 'vitest';
import { INTERVIEWS, decide } from './chapters';
import { beginReturns, beginSales, bootstrapBusiness, sellCurrentWeek, startMoneyChapter, updateSalesPlan } from './business';
import { placeFirstOrder, selectSupplier, startProduct, updatePlan } from './chapter4';
import { newGame, parseSave } from './save';

function storyAtMoney() {
  const base = { ...newGame('student'), evidence: 12, flags: ['angle-hot', ...INTERVIEWS.slice(0, 4)] };
  const go = decide(base, 'go');
  const order = placeFirstOrder(updatePlan(selectSupplier(startProduct(go), 'kaveri'), 30, 250));
  if (!order.ok) throw new Error(order.reason);
  return startMoneyChapter(order.state);
}

function storyAtReturns() {
  let state = beginSales(bootstrapBusiness(storyAtMoney()));
  for (let i = 0; i < 3; i += 1) {
    const planned = updateSalesPlan(state, state.sales!.stock === 0 ? 30 : 0, 120);
    const result = sellCurrentWeek(planned);
    if (!result.ok) throw new Error(result.reason);
    state = result.state;
  }
  return beginReturns(state);
}

describe('later chapter save fields', () => {
  it('round-trips a valid in-progress funding, sales, and returns state', () => {
    const atReturns = storyAtReturns();
    expect(parseSave(JSON.stringify(atReturns))).toEqual(atReturns);
  });

  it('continues to accept a version-one save with all newer fields omitted', () => {
    const { money: _money, ...legacy } = newGame('homemaker');
    expect(parseSave(JSON.stringify(legacy))).toEqual(legacy);
  });

  it('rejects malformed optional chapter fields', () => {
    const base = storyAtMoney();
    const validSales = beginSales(bootstrapBusiness(base)).sales!;
    const invalid = [
      { ...base, founderPercent: 101 },
      { ...base, funding: { status: 'maybe', askAmount: 1, feedback: [], offerIds: [] } },
      { ...base, funding: { status: 'accepted', askAmount: 100000, feedback: [], offerIds: ['meenakshi'] } },
      { ...base, sales: { ...validSales, week: 5 } },
      { ...base, sales: { ...validSales, stock: -1 } },
      { ...storyAtReturns(), returnProgress: { index: 4, inspectedIds: [], records: [] } },
      { ...storyAtReturns(), returnProgress: { index: 0, inspectedIds: ['not-a-real-check'], records: [] } },
    ];
    invalid.forEach((state) => expect(parseSave(JSON.stringify(state))).toBeNull());
  });
});
