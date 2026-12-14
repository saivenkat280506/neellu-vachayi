/** Chapter six and seven town sales and supplier decisions. Pure game rules. */
import { chapterOf } from './chapters';
import type { CustomerSaleRecord, CustomerStoryProgress, GameState, StoryWeekRecord } from './save';
import { CHARACTERS } from './characters';

export type CustomerId = 'lakshmi' | 'priya' | 'ramesh' | 'iqbal' | 'devi' | 'rao' | 'stroller-east' | 'stroller-west';
export type CustomerAnswer = 'relevant' | 'vague' | 'overpromise';
export interface StoryCustomer {
  id: CustomerId;
  name: string;
  concern: 'size' | 'price' | 'leaks' | 'cleaning' | 'owns-one';
  objection: string;
  feedback: string;
  budgetFactor: number;
  answers: Record<CustomerAnswer, string>;
  /** Two fixed points on paths used by town strollers. */
  x: number;
  z: number;
}

export const STORY_CUSTOMERS: readonly StoryCustomer[] = [
  { id: 'lakshmi', name: 'Lakshmi', concern: 'size', objection: 'Will it fit in my work bag?', feedback: 'A compact size matters for a crowded commute.', budgetFactor: 1.15, x: -10.4, z: 2.9, answers: { relevant: 'I can show you the dimensions so you can compare them with your bag.', vague: 'It should probably fit.', overpromise: 'I guarantee it fits every work bag.' } },
  { id: 'priya', name: 'Priya', concern: 'price', objection: 'I planned to spend less on a lunch box.', feedback: 'She wants the price clearly explained.', budgetFactor: 0.92, x: -14, z: -18.5, answers: { relevant: 'The price is clear; let me show you what is included before you decide.', vague: 'It is a fair price, really.', overpromise: 'It will pay for itself immediately.' } },
  { id: 'ramesh', name: 'Ramesh', concern: 'leaks', objection: 'I need to know it will not leak.', feedback: 'He wants proof of the seal before trusting the box.', budgetFactor: 1.08, x: 12, z: -18, answers: { relevant: 'We have not tested every bag angle, so I will not promise it never leaks.', vague: 'It should be okay.', overpromise: 'I guarantee it can never leak.' } },
  { id: 'iqbal', name: 'Iqbal', concern: 'cleaning', objection: 'How easy is it to clean?', feedback: 'Easy cleaning matters as much as keeping food warm.', budgetFactor: 1, x: -13, z: 18, answers: { relevant: 'The lid comes apart for hand washing; I can show you how.', vague: 'Cleaning should be simple.', overpromise: 'It cleans itself; you will never have to scrub it.' } },
  { id: 'devi', name: 'Devi', concern: 'owns-one', objection: 'I already have a lunch box that works.', feedback: 'She would switch only if the lid stays secure.', budgetFactor: 0.8, x: 12, z: 18, answers: { relevant: 'If yours works, keep using it; you do not need to replace it.', vague: 'This one is a little nicer.', overpromise: 'This will make your current box useless.' } },
  { id: 'rao', name: 'Mrs Rao', concern: 'leaks', objection: 'My staff carry lunch on a crowded bus. Will it stay shut?', feedback: 'She needs reliable lids for her staff’s bus commute.', budgetFactor: 1.3, x: 27, z: 0, answers: { relevant: 'We have not tested it on a crowded bus, so I cannot guarantee that.', vague: 'It should be fine on the bus.', overpromise: 'Not one box will leak, I promise.' } },
  { id: 'stroller-east', name: 'Mohan', concern: 'price', objection: 'I cannot spend too much before payday.', feedback: 'He is comparing the price with his weekly budget.', budgetFactor: 0.86, x: -15.4, z: -4.1, answers: { relevant: 'I can offer this price, and you can decide if it fits your budget.', vague: 'You will get used to the price.', overpromise: 'You will save more than this by next week.' } },
  { id: 'stroller-west', name: 'Kavya', concern: 'size', objection: 'I need something small enough for my cycle basket.', feedback: 'She needs to compare the dimensions with her cycle basket.', budgetFactor: 1.2, x: 5, z: 4.2, answers: { relevant: 'Let us compare the listed dimensions with your basket.', vague: 'It is probably small enough.', overpromise: 'It fits every cycle basket, definitely.' } },
];

export function customerAnswerText(customerId: CustomerId, answer: CustomerAnswer): string {
  return STORY_CUSTOMERS.find((customer) => customer.id === customerId)!.answers[answer];
}

export type OfferResult = 'bought' | 'not-at-this-price' | 'not-convinced';
export function customerBudget(state: GameState, customerId: CustomerId): number {
  const customer = STORY_CUSTOMERS.find((person) => person.id === customerId)!;
  return Math.max(1, Math.round((state.venture?.price ?? 1200) * customer.budgetFactor));
}

export function evaluateCustomerOffer(state: GameState, customerId: CustomerId, price: number, answer: CustomerAnswer): OfferResult {
  const customer = STORY_CUSTOMERS.find((person) => person.id === customerId);
  if (!customer || !Number.isSafeInteger(price) || price < 0) return 'not-at-this-price';
  if (price > customerBudget(state, customerId)) return 'not-at-this-price';
  if (state.customerStory && state.customerStory.stock < 1) return 'not-convinced';
  // Devi already owns a sound box and is not ready to replace it at any price.
  if (customer.concern === 'owns-one') return 'not-convinced';
  if (answer === 'vague' && price > Math.floor(customerBudget(state, customerId) * 0.72)) return 'not-convinced';
  return 'bought';
}

const cashOf = (state: GameState) => state.money ?? CHARACTERS.find((person) => person.id === state.character)!.savings;
export function beginCustomerStory(state: GameState): GameState {
  if (chapterOf(state) !== 'sell' || state.customerStory) return state;
  const stock = state.venture?.units ?? 0;
  return { ...state, customerStory: {
    asked: [], stock, sales: [], roundSales: [],
    roundStartCash: cashOf(state), roundStartTrust: state.trust, roundStartStock: stock, retryCount: 0,
    complaint: 'waiting', weeks: [],
  } };
}

export function currentRoundSales(progress: CustomerStoryProgress): CustomerSaleRecord[] {
  return progress.roundSales ?? progress.sales;
}

export function canOfferCustomer(state: GameState, customerId: CustomerId): boolean {
  const progress = state.customerStory;
  if (!progress || chapterOf(state) !== 'sell') return false;
  const attempts = currentRoundSales(progress).filter((sale) => sale.customerId === customerId);
  if (attempts.some((sale) => sale.outcome === 'sold')) return false;
  return attempts.length < 2;
}

export function customerRoundImpossible(state: GameState): boolean {
  const progress = state.customerStory;
  if (!progress || chapterOf(state) !== 'sell') return false;
  const attempts = currentRoundSales(progress);
  const won = attempts.filter((sale) => sale.outcome === 'sold').length;
  const potential = STORY_CUSTOMERS.filter((customer) => {
    const offers = attempts.filter((sale) => sale.customerId === customer.id);
    return !offers.some((sale) => sale.outcome === 'sold') && offers.length < 2;
  }).length;
  return won + Math.min(potential, progress.stock) < 5;
}

export function complainingBuyer(progress: CustomerStoryProgress): CustomerId | undefined {
  const current = currentRoundSales(progress);
  const buyer = [...current].reverse().find((sale) => sale.outcome === 'sold' && sale.overpromised)?.customerId
    ?? [...current].reverse().find((sale) => sale.outcome === 'sold')?.customerId;
  return buyer as CustomerId | undefined;
}

export function resolveCustomerSale(
  state: GameState,
  customerId: CustomerId,
  priceOrLegacyBuy: number | boolean,
  answer: CustomerAnswer = 'relevant',
): GameState {
  const progress = state.customerStory;
  const customer = STORY_CUSTOMERS.find((person) => person.id === customerId);
  const current = progress ? currentRoundSales(progress) : [];
  if (chapterOf(state) !== 'sell' || !progress || !customer || !canOfferCustomer(state, customerId) || current.filter((sale) => sale.outcome === 'sold').length >= 5) return state;
  const legacy = typeof priceOrLegacyBuy === 'boolean';
  const price = legacy ? (state.venture?.price ?? 1200) : priceOrLegacyBuy;
  const result: OfferResult = legacy ? (priceOrLegacyBuy ? 'bought' : 'not-convinced') : evaluateCustomerOffer(state, customerId, price, answer);
  const buy = result === 'bought' && progress.stock > 0;
  const actualResult = result === 'bought' && !buy ? 'not-convinced' : result;
  const overpromised = answer === 'overpromise' && buy;
  const resultText = actualResult === 'bought'
    ? `${customer.feedback} ${overpromised ? 'They bought today, trusting a claim you have not tested.' : 'They bought at the offered price.'}`
    : actualResult === 'not-at-this-price' ? `They declined: their budget is about ₹${customerBudget(state, customerId)}, below your ₹${price} offer.`
      : progress.stock < 1 ? 'They declined: you have no boxes left to sell.'
        : customer.concern === 'owns-one' ? 'They declined: their current lunch box still works.'
          : customer.concern === 'price' ? `They declined: the price was above their budget. “${customer.objection}”`
        : `They declined: “${customer.objection}” Your answer did not settle that concern.`;
  const entry: CustomerSaleRecord = {
    customerId,
    outcome: buy ? 'sold' : 'refused',
    result: actualResult,
    price,
    feedback: resultText,
    ...(legacy ? {} : { answer }),
    overpromised,
  };
  const sales = [...progress.sales, entry];
  const roundSales = [...current, entry];
  const asked = progress.asked.includes(customerId) ? progress.asked : [...progress.asked, customerId];
  const next = { ...state, customerStory: { ...progress, asked, stock: progress.stock - (buy ? 1 : 0), sales, roundSales } };
  return buy ? { ...next, money: cashOf(state) + price, trust: state.trust + 1 } : next;
}

export function retryCustomerSales(state: GameState): GameState {
  const progress = state.customerStory;
  const current = progress ? currentRoundSales(progress) : [];
  const legacyRound = current.length >= 5 && current.every((sale) => sale.answer === undefined);
  if (!progress || (!customerRoundImpossible(state) && !legacyRound)) return state;
  return {
    ...state,
    money: progress.roundStartCash ?? cashOf(state),
    trust: progress.roundStartTrust ?? state.trust,
    customerStory: {
      ...progress, asked: [], stock: progress.roundStartStock ?? progress.stock,
      roundSales: [], retryCount: progress.retryCount + 1,
    },
  };
}

export function markComplaintArrived(state: GameState): GameState {
  const progress = state.customerStory;
  if (chapterOf(state) !== 'complaint' || !progress || progress.complaint !== 'waiting') return state;
  const buyer = complainingBuyer(progress);
  if (!buyer) return state;
  const overpromised = currentRoundSales(progress).some((sale) => sale.customerId === buyer && sale.overpromised);
  return { ...state, trust: Math.max(0, state.trust - (overpromised ? 2 : 0)), customerStory: { ...progress, complaint: 'arrived', complaintBuyer: buyer } };
}

export function resolveComplaint(state: GameState, action: 'refund' | 'replace' | 'argue'): GameState {
  const progress = state.customerStory;
  if (chapterOf(state) !== 'complaint' || !progress || progress.complaint !== 'arrived') return state;
  const cash = cashOf(state);
  if (action === 'replace' && progress.stock < 1) return state;
  const buyerSale = currentRoundSales(progress).find((sale) => sale.customerId === progress.complaintBuyer && sale.outcome === 'sold');
  const price = buyerSale?.price ?? state.venture?.price ?? 1200;
  const money = action === 'refund' ? Math.max(0, cash - price) : cash;
  const trust = action === 'argue'
    ? Math.max(0, state.trust - (buyerSale?.overpromised ? 3 : 2))
    : state.trust + (buyerSale?.overpromised ? 0 : action === 'refund' ? 1 : 2);
  return {
    ...state, money, trust,
    customerStory: {
      ...progress, complaint: 'resolved', complaintAction: action,
      stock: progress.stock - (action === 'replace' ? 1 : 0),
    },
  };
}

export type BatchChoice = NonNullable<CustomerStoryProgress['batchChoice']>;
export function chooseBatchResponse(state: GameState, choice: BatchChoice): GameState {
  const progress = state.customerStory;
  if (chapterOf(state) !== 'batch' || !progress || progress.batchChoice) return state;
  const cost = choice === 'stop' ? 2500 : choice === 'fix' ? 6500 : 0;
  if (cost > cashOf(state)) return state;
  return { ...state, money: cashOf(state) - cost, customerStory: { ...progress, batchChoice: choice } };
}

const WEEK_REASONS: Record<BatchChoice, string[]> = {
  stop: ['The supplier stops the run; the cancellation fee is spent, and no faulty units ship.', 'A smaller corrected order is delayed while the team confirms the seal.', 'No new leak returns arrive because the batch never left the supplier.'],
  fix: ['Production pauses for a seal change; the repair cost is paid and delivery slips.', 'The corrected batch passes a spot check, so trust begins to recover.', 'No leak returns arrive from the corrected batch.'],
  ship: ['The batch ships with a note and a discount; buyers accept the lower price but still see the leak risk.', 'Discounted sales bring in less cash, and several lids leak in customers’ bags.', 'Refunds and replacements reduce cash; the warning note did not fix the lid.'],
  recall: ['The batch ships before the defect is understood; the recall has not reached everyone yet.', 'Customers report leaks, so returns rise while the recall notice goes out.', 'The recall collects more boxes and costs cash, but reduces further trust loss.'],
};

export function advanceStoryWeek(state: GameState): GameState {
  const progress = state.customerStory;
  if (chapterOf(state) !== 'aftermath' || !progress?.batchChoice || progress.weeks.length >= 3) return state;
  const choice = progress.batchChoice;
  const week = progress.weeks.length + 1;
  const cash = cashOf(state);
  const baseSales = state.venture?.price ?? 1200;
  const refundCost = choice === 'ship' ? Math.round(baseSales * 2) : choice === 'recall' ? baseSales : 0;
  const income = choice === 'ship' && week === 1 ? Math.round(baseSales * 8 * 0.85) : choice === 'fix' && week === 2 ? baseSales * 5 : choice === 'stop' && week === 3 ? baseSales * 3 : 0;
  const returns = choice === 'ship' ? (week === 2 ? 3 : week === 3 ? 2 : 0) : choice === 'recall' ? (week === 2 ? 2 : week === 3 ? 4 : 0) : 0;
  const trustDelta = choice === 'ship' ? (week === 2 ? -2 : week === 3 ? -1 : 0) : choice === 'recall' ? (week === 2 ? -1 : week === 3 ? 1 : 0) : choice === 'fix' && week === 2 ? 1 : choice === 'stop' && week === 3 ? 1 : 0;
  const afterCash = Math.max(0, cash + income - refundCost);
  const afterTrust = Math.max(0, state.trust + trustDelta);
  const record: StoryWeekRecord = { week, cashAfter: afterCash, trustAfter: afterTrust, returns, reason: WEEK_REASONS[choice][week - 1]! };
  return { ...state, money: afterCash, trust: afterTrust, customerStory: { ...progress, weeks: [...progress.weeks, record] } };
}

export function customerJournal(state: GameState): string[] {
  return (state.customerStory?.sales ?? []).map((sale) => {
    const person = STORY_CUSTOMERS.find((candidate) => candidate.id === sale.customerId);
    const answer = sale.answer ? ` Answer: ${sale.answer}.` : '';
    return `${person?.name ?? sale.customerId}: ${sale.outcome === 'sold' ? `bought for ₹${sale.price}` : 'did not buy'}. ${sale.feedback}${answer}`;
  });
}

