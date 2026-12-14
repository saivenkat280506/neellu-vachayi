import { describe, expect, it } from 'vitest';
import { INTERVIEWS, chapterOf, decide, objective } from './chapters';
import {
  placeFirstOrder,
  planSummary,
  sampleSupplier,
  selectSupplier,
  startProduct,
  updatePlan,
} from './chapter4';
import { newGame } from './save';

function readyToBuild() {
  const state = {
    ...newGame('student'),
    evidence: 9,
    flags: ['angle-hot', ...INTERVIEWS.slice(0, 4)],
  };
  return decide(state, 'go');
}

describe('chapter four product orders', () => {
  it('starts only after a go decision and begins with the character savings', () => {
    const go = readyToBuild();
    expect(chapterOf(go)).toBe('debrief');
    const product = startProduct(go);
    expect(chapterOf(product)).toBe('product');
    expect(objective(product)).toMatch(/supplier/i);
    expect(product.money).toBe(15000);
    expect(startProduct(product)).toBe(product);

    const stop = decide({ ...go, flags: go.flags.filter((flag) => !flag.startsWith('decision-')) }, 'stop');
    expect(startProduct(stop)).toBe(stop);
  });

  it('charges once for a sample and reveals supplier quality', () => {
    const product = selectSupplier(startProduct(readyToBuild()), 'sundar');
    const sample = sampleSupplier(product);
    expect(sample.ok).toBe(true);
    expect(sample.state.money).toBe(14500);
    expect(sample.state.venture?.sampled).toBe(true);
    expect(sampleSupplier(sample.state).state).toBe(sample.state);
    expect(selectSupplier(sample.state, 'sundar')).toBe(sample.state);
    // A bad sample must not trap the player: another supplier starts unsampled.
    const other = selectSupplier(sample.state, 'kaveri');
    expect(other.venture).toMatchObject({ supplier: 'kaveri', sampled: false });
    expect(other.money).toBe(14500);
  });

  it('blocks orders below the supplier minimum or above available money', () => {
    const product = selectSupplier(startProduct(readyToBuild()), 'sundar');
    const tooFew = updatePlan(product, 19, 300);
    expect(placeFirstOrder(tooFew)).toMatchObject({ ok: false, reason: expect.stringMatching(/at least/i) });
    const tooExpensive = updatePlan(product, 1000, 300);
    expect(placeFirstOrder(tooExpensive)).toMatchObject({ ok: false, reason: expect.stringMatching(/only/i) });
  });

  it('shows a live summary and deducts the order cost when confirmed', () => {
    const product = selectSupplier(startProduct(readyToBuild()), 'sundar');
    const plan = updatePlan(product, 20, 220);
    expect(planSummary(plan)).toMatchObject({ cost: 1900, returns: 3.6 });
    const result = placeFirstOrder(plan);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.state.money).toBe(13100);
    expect(chapterOf(result.state)).toBe('product-done');
    expect(objective(result.state)).toMatch(/first product order/i);
    expect(result.lesson).toMatch(/costs ₹95/);
    expect(result.lesson).toMatch(/without a sample/);
    expect(placeFirstOrder(result.state).ok).toBe(false);
  });
});
