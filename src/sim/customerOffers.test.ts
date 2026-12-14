import { describe, expect, it } from 'vitest';
import { chapterOf } from './chapters';
import {
  beginCustomerStory,
  canOfferCustomer,
  complainingBuyer,
  customerBudget,
  customerRoundImpossible,
  evaluateCustomerOffer,
  markComplaintArrived,
  resolveComplaint,
  resolveCustomerSale,
  retryCustomerSales,
  STORY_CUSTOMERS,
} from './customers';
import { newGame, type GameState } from './save';

function readyState(): GameState {
  return {
    ...newGame('student'),
    money: 10000,
    venture: { supplier: 'sundar', units: 12, price: 1000, sampled: true },
    funding: { status: 'bootstrapped', askAmount: 0, feedback: [], offerIds: [] },
    flags: ['angle-leakproof', 'talked-lakshmi', 'talked-priya', 'talked-ramesh', 'talked-iqbal', 'decision-go', 'product-started', 'product-done', 'money-started'],
  };
}

describe('customer offers', () => {
  it('uses budgets, response quality, and the pitched price for deterministic results', () => {
    const state = beginCustomerStory(readyState());
    const budget = customerBudget(state, 'priya');
    expect(evaluateCustomerOffer(state, 'priya', budget + 1, 'overpromise')).toBe('not-at-this-price');
    expect(evaluateCustomerOffer(state, 'priya', budget, 'vague')).toBe('not-convinced');
    expect(evaluateCustomerOffer(state, 'priya', budget, 'relevant')).toBe('bought');

    const sale = resolveCustomerSale(state, 'priya', 650, 'relevant');
    expect(sale.money).toBe(10650);
    expect(sale.customerStory?.sales[0]).toMatchObject({ price: 650, outcome: 'sold', result: 'bought', answer: 'relevant' });
  });

  it('does not let one response and price sell to every customer', () => {
    const state = beginCustomerStory(readyState());
    for (const answer of ['relevant', 'vague', 'overpromise'] as const) {
      for (const price of [0, 500, 1000, 100000]) {
        const results = STORY_CUSTOMERS.map((customer) => evaluateCustomerOffer(state, customer.id, price, answer));
        expect(results.filter((result) => result === 'bought').length).toBeLessThan(STORY_CUSTOMERS.length);
      }
    }
  });

  it('lets a refused customer make exactly one more offer and records both attempts', () => {
    const state = beginCustomerStory(readyState());
    const budget = customerBudget(state, 'priya');
    const first = resolveCustomerSale(state, 'priya', budget + 1, 'relevant');
    expect(canOfferCustomer(first, 'priya')).toBe(true);
    const second = resolveCustomerSale(first, 'priya', budget, 'relevant');
    expect(second.customerStory?.roundSales).toHaveLength(2);
    expect(second.customerStory?.roundSales?.[1]).toMatchObject({ outcome: 'sold', price: budget });
    expect(canOfferCustomer(second, 'priya')).toBe(false);
  });

  it('selects an overpromised buyer for the later complaint and lowers trust more', () => {
    let state = beginCustomerStory(readyState());
    for (const id of ['lakshmi', 'priya', 'iqbal', 'rao'] as const) state = resolveCustomerSale(state, id, 500, 'relevant');
    state = resolveCustomerSale(state, 'ramesh', 500, 'overpromise');
    expect(chapterOf(state)).toBe('complaint');
    expect(complainingBuyer(state.customerStory!)).toBe('ramesh');
    const arrived = markComplaintArrived(state);
    expect(arrived.customerStory?.complaintBuyer).toBe('ramesh');
    expect(arrived.trust).toBe(state.trust - 2);
    expect(resolveComplaint(arrived, 'argue').trust).toBe(arrived.trust - 3);
  });

  it('restores the round checkpoint when no path can reach five sales', () => {
    let state = beginCustomerStory(readyState());
    for (const id of ['lakshmi', 'priya', 'ramesh', 'iqbal'] as const) state = resolveCustomerSale(state, id, 500, 'relevant');
    for (const customer of STORY_CUSTOMERS.filter((person) => !state.customerStory?.roundSales?.some((sale) => sale.customerId === person.id && sale.outcome === 'sold'))) {
      const refusedPrice = customerBudget(state, customer.id) + 100;
      state = resolveCustomerSale(state, customer.id, refusedPrice, 'relevant');
      state = resolveCustomerSale(state, customer.id, refusedPrice, 'relevant');
    }
    expect(customerRoundImpossible(state)).toBe(true);
    const retried = retryCustomerSales(state);
    expect(retried.customerStory?.roundSales).toEqual([]);
    expect(retried.customerStory?.asked).toEqual([]);
    expect(retried.money).toBe(10000);
    expect(retried.customerStory?.stock).toBe(12);
    expect(retried.customerStory?.sales.length).toBeGreaterThan(0);
  });
});
