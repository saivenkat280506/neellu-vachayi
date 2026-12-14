/** Chapter-four actions: sample a supplier and place the first order. */
import { CHARACTERS } from './characters';
import { chapterOf } from './chapters';
import { advice, expectedReturns, margin, orderCost, RETURN_SHIPPING, SUPPLIERS } from './product';
import type { GameState, Venture } from './save';

export const SAMPLE_COST = 500;

function savingsFor(state: GameState): number {
  return state.money ?? CHARACTERS.find((character) => character.id === state.character)!.savings;
}

function canBuild(state: GameState): boolean {
  return chapterOf(state) === 'debrief' && state.flags.includes('decision-go');
}

export function startProduct(state: GameState): GameState {
  if (!canBuild(state)) return state;
  return {
    ...state,
    money: savingsFor(state),
    flags: [...state.flags, 'product-started'],
  };
}

export function selectSupplier(state: GameState, supplierId: string): GameState {
  if (chapterOf(state) !== 'product' || state.venture?.supplier === supplierId) return state;
  const supplier = SUPPLIERS.find((item) => item.id === supplierId);
  if (!supplier) return state;
  const venture: Venture = {
    supplier: supplier.id,
    units: supplier.minOrder,
    price: supplier.unitCost * 2,
    sampled: false,
  };
  return { ...state, venture };
}

export function sampleSupplier(state: GameState): { state: GameState; ok: boolean; message: string } {
  const venture = state.venture;
  if (chapterOf(state) !== 'product' || !venture) {
    return { state, ok: false, message: 'Choose a supplier before paying for a sample.' };
  }
  if (venture.sampled) return { state, ok: false, message: 'You have already sampled this supplier.' };
  const money = savingsFor(state);
  if (money < SAMPLE_COST) {
    return { state, ok: false, message: 'You need ₹500 available to pay for a sample.' };
  }
  return {
    state: { ...state, money: money - SAMPLE_COST, venture: { ...venture, sampled: true } },
    ok: true,
    message: 'Sample purchased. Check the quality result before placing your order.',
  };
}

export function updatePlan(state: GameState, units: number, price: number): GameState {
  if (
    chapterOf(state) !== 'product' ||
    !state.venture ||
    !Number.isSafeInteger(units) || units < 0 ||
    !Number.isSafeInteger(price) || price < 0
  ) return state;
  return { ...state, venture: { ...state.venture, units, price } };
}

export type OrderResult =
  | { ok: true; state: GameState; lesson: string }
  | { ok: false; state: GameState; reason: string };

export function placeFirstOrder(state: GameState): OrderResult {
  const venture = state.venture;
  if (chapterOf(state) !== 'product' || !venture) {
    return { ok: false, state, reason: 'Choose a supplier and plan the order first.' };
  }
  const supplier = SUPPLIERS.find((item) => item.id === venture.supplier);
  if (!supplier || !Number.isSafeInteger(venture.units) || !Number.isSafeInteger(venture.price)) {
    return { ok: false, state, reason: 'Enter a whole-number quantity and selling price.' };
  }
  if (venture.units < supplier.minOrder) {
    return {
      ok: false,
      state,
      reason: `${supplier.name} requires at least ${supplier.minOrder} boxes per order.`,
    };
  }
  const cost = orderCost(supplier.id, venture.units);
  const money = savingsFor(state);
  if (cost > money) {
    return { ok: false, state, reason: `The order costs ₹${cost}, but you have only ₹${money} available.` };
  }

  const expected = expectedReturns(supplier.id, venture.units);
  const next: GameState = {
    ...state,
    money: money - cost,
    flags: [...state.flags, 'product-done'],
  };
  const lesson = venture.sampled
    ? `Each box costs ₹${supplier.unitCost}. Your sample suggested ${Math.round(supplier.leakRate * 100)}% may leak, so include the cost of quality checks and returns in your price. This order could see about ${expected} returns, with ₹${RETURN_SHIPPING} shipping each.`
    : `Each box costs ₹${supplier.unitCost}. You ordered without a sample, so the quality is still unknown. Check the batch carefully and allow for returns, with ₹${RETURN_SHIPPING} shipping each.`;
  return { ok: true, state: next, lesson };
}

export function planSummary(state: GameState): {
  cost: number;
  returns: number;
  margin: number;
  warnings: string[];
} | null {
  const venture = state.venture;
  if (!venture) return null;
  const money = savingsFor(state);
  return {
    cost: orderCost(venture.supplier, venture.units),
    returns: expectedReturns(venture.supplier, venture.units),
    margin: margin(venture.supplier, venture.units, venture.price),
    warnings: advice(venture.supplier, venture.units, venture.price, money),
  };
}
