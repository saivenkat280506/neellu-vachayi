/** Chapters five to seven: funding, selling weeks, and customer returns. */
import { CASES, DECISIONS, INSPECTIONS, type DecisionId, type ReturnCase } from '../lessons/returns/cases';
import { accept, bootstrap, OFFERS, pitch, runwayMonths, type PitchResult } from './money';
import { advice as salesAdvice, demand, PACK_AND_SHIP, sellWeek } from './orders';
import { SUPPLIERS } from './product';
import { chapterOf } from './chapters';
import { CHARACTERS } from './characters';
import type {
  FundingProgress,
  GameState,
  ReturnRecord,
  SalesProgress,
  SalesWeekRecord,
  StoryReturnProgress,
} from './save';
import { evaluateCase } from '../lessons/returns/rules';

export const STORY_RETURN_CASES: readonly ReturnCase[] = CASES.filter((item) => item.product === 'lunch-box').slice(0, 3);

function currentCash(state: GameState): number {
  return state.money ?? CHARACTERS.find((item) => item.id === state.character)!.savings;
}

function currentFounderShare(state: GameState): number {
  return state.founderPercent ?? 100;
}

function fundingState(state: GameState): FundingProgress {
  return state.funding ?? { status: 'pitching', askAmount: 100000, feedback: [], offerIds: [] };
}

export function startMoneyChapter(state: GameState): GameState {
  if (chapterOf(state) !== 'product-done') return state;
  return { ...state, flags: [...state.flags, 'money-started'] };
}

export function attemptPitch(state: GameState, askAmount: number): { state: GameState; result: PitchResult } {
  if (chapterOf(state) !== 'money' || !Number.isSafeInteger(askAmount) || askAmount < 0) {
    const rejected: PitchResult = { accepted: false, offers: [], feedback: ['Enter a whole-number ask of zero rupees or more.'] };
    return { state, result: rejected };
  }
  const result = pitch({ evidence: state.evidence, trust: state.trust, askAmount, hasProduct: true });
  const progress: FundingProgress = {
    ...fundingState(state),
    status: 'pitching',
    askAmount,
    feedback: result.feedback,
    offerIds: result.offers.map((offer) => offer.id),
    acceptedOfferId: undefined,
  };
  return { state: { ...state, funding: progress }, result };
}

export function bootstrapBusiness(state: GameState): GameState {
  if (chapterOf(state) !== 'money') return state;
  const funded = bootstrap(currentCash(state));
  return {
    ...state,
    money: funded.cash,
    founderPercent: funded.founderPercent,
    funding: {
      status: 'bootstrapped',
      askAmount: 0,
      feedback: ['You chose to build with the cash already in the business. You kept all of the company.'],
      offerIds: [],
    },
  };
}

export function acceptOffer(state: GameState, offerId: string): GameState {
  const progress = state.funding;
  if (
    chapterOf(state) !== 'money' ||
    progress?.status !== 'pitching' ||
    !progress.offerIds.includes(offerId)
  ) return state;
  const offer = OFFERS.find((item) => item.id === offerId);
  if (!offer) return state;
  const funded = accept(currentCash(state), offer, currentFounderShare(state));
  return {
    ...state,
    money: funded.cash,
    founderPercent: funded.founderPercent,
    funding: { ...progress, status: 'accepted', acceptedOfferId: offer.id },
  };
}

function supplierFor(state: GameState) {
  return SUPPLIERS.find((supplier) => supplier.id === state.venture?.supplier) ?? null;
}

export function beginSales(state: GameState): GameState {
  if (chapterOf(state) !== 'sell' || state.sales) return state;
  const supplier = supplierFor(state);
  if (!supplier) return state;
  const openingStock = state.venture?.units ?? 0;
  const sales: SalesProgress = {
    week: 1,
    stock: openingStock,
    plannedRestock: 0,
    plannedPrice: state.venture?.price ?? supplier.unitCost * 2,
    startCash: currentCash(state),
    startStock: openingStock,
    status: 'active',
    retryCount: 0,
    history: [],
  };
  return { ...state, sales };
}

export function updateSalesPlan(state: GameState, restock: number, price: number): GameState {
  if (
    chapterOf(state) !== 'sell' ||
    state.sales?.status !== 'active' ||
    !Number.isSafeInteger(restock) || restock < 0 ||
    !Number.isSafeInteger(price) || price < 0
  ) return state;
  return { ...state, sales: { ...state.sales, plannedRestock: restock, plannedPrice: price } };
}

export type SellWeekResult =
  | { ok: true; state: GameState; record: SalesWeekRecord }
  | { ok: false; state: GameState; reason: string };

export function sellCurrentWeek(state: GameState): SellWeekResult {
  const sales = state.sales;
  const supplier = supplierFor(state);
  if (chapterOf(state) !== 'sell' || !sales || sales.status !== 'active' || !supplier) {
    return { ok: false, state, reason: 'This selling week is not ready to run.' };
  }
  if (sales.plannedRestock > 0 && sales.plannedRestock < supplier.minOrder) {
    return { ok: false, state, reason: `${supplier.name} needs at least ${supplier.minOrder} boxes for a restock.` };
  }
  const cash = currentCash(state);
  const restockCost = sales.plannedRestock * supplier.unitCost;
  if (restockCost > cash) {
    return { ok: false, state, reason: `That restock costs ₹${restockCost}, but the business has only ₹${cash}.` };
  }

  const available = sales.stock + sales.plannedRestock;
  const wanted = demand({
    price: sales.plannedPrice,
    evidence: state.evidence,
    trust: state.trust,
    week: sales.week,
  });
  const result = sellWeek(available, wanted, sales.plannedPrice, supplier.unitCost);
  const defective = Math.min(result.sold, Math.round(result.sold * supplier.leakRate));
  const profit = result.profit - defective * sales.plannedPrice;
  const cashAfter = Math.max(
    0,
    cash - restockCost + result.revenue - defective * sales.plannedPrice - PACK_AND_SHIP,
  );
  const warnings = salesAdvice(result);
  if (defective > 0) warnings.push(`${defective} defective ${defective === 1 ? 'box came' : 'boxes came'} back at this supplier's leak rate; refunds reduced your cash.`);
  const nextWeek = sales.week + 1;
  const status = nextWeek > 3 ? 'complete' : cashAfter === 0 && result.left === 0 ? 'bankrupt' : 'active';
  const record: SalesWeekRecord = {
    week: sales.week,
    restocked: sales.plannedRestock,
    price: sales.plannedPrice,
    demand: wanted,
    sold: result.sold,
    missed: result.missed,
    left: result.left,
    returns: defective,
    profit,
    cashAfter,
    advice: warnings,
  };
  const nextSales: SalesProgress = {
    ...sales,
    week: nextWeek,
    stock: result.left,
    plannedRestock: 0,
    plannedPrice: sales.plannedPrice,
    status,
    history: [...sales.history, record],
  };
  const trust = defective > 0 ? Math.max(0, state.trust - 1) : state.trust;
  return {
    ok: true,
    state: { ...state, money: cashAfter, trust, sales: nextSales },
    record,
  };
}

export function retrySalesChapter(state: GameState): GameState {
  const sales = state.sales;
  if (chapterOf(state) !== 'bankrupt' || !sales || sales.status !== 'bankrupt') return state;
  return {
    ...state,
    money: sales.startCash,
    sales: {
      ...sales,
      week: 1,
      stock: sales.startStock,
      plannedRestock: supplierFor(state)?.minOrder ?? 0,
      status: 'active',
      retryCount: sales.retryCount + 1,
      history: [],
    },
  };
}

export function beginReturns(state: GameState): GameState {
  if (chapterOf(state) !== 'returns' || state.returnProgress) return state;
  return { ...state, returnProgress: { index: 0, inspectedIds: [], records: [] } };
}

export function inspectReturn(state: GameState, inspectionId: string): GameState {
  const progress = state.returnProgress;
  const currentCase = STORY_RETURN_CASES[progress?.index ?? -1];
  if (chapterOf(state) !== 'returns' || !progress || !currentCase) return state;
  const valid = INSPECTIONS[currentCase.product].some((item) => item.id === inspectionId);
  if (!valid || progress.inspectedIds.includes(inspectionId)) return state;
  return {
    ...state,
    returnProgress: { ...progress, inspectedIds: [...progress.inspectedIds, inspectionId] },
  };
}

export type ReturnDecisionResult =
  | { ok: true; state: GameState; record: ReturnRecord }
  | { ok: false; state: GameState; reason: string };

export function decideReturn(state: GameState, decisionId: DecisionId): ReturnDecisionResult {
  const progress = state.returnProgress;
  const currentCase = STORY_RETURN_CASES[progress?.index ?? -1];
  if (chapterOf(state) !== 'returns' || !progress || !currentCase) {
    return { ok: false, state, reason: 'There is no return case ready to decide.' };
  }
  if (!DECISIONS.some((decision) => decision.id === decisionId)) {
    return { ok: false, state, reason: 'Choose one of the listed return actions.' };
  }
  const evaluation = evaluateCase(currentCase, progress.inspectedIds, decisionId);
  const cash = currentCash(state);
  const nextCash = Math.max(0, cash + evaluation.moneyRecovered);
  const trustChange = evaluation.verdict === 'best' ? 2 : evaluation.verdict === 'lucky' ? 1 : evaluation.verdict === 'suboptimal' ? -1 : -2;
  // Trust never drops below zero, and the record shows what really changed.
  const nextTrust = Math.max(0, state.trust + trustChange);
  const record: ReturnRecord = {
    caseId: currentCase.id,
    inspectedIds: [...progress.inspectedIds],
    decision: decisionId,
    verdict: evaluation.verdict,
    recovered: evaluation.moneyRecovered,
    cashChange: nextCash - cash,
    trustChange: nextTrust - state.trust,
    outcomeNote: evaluation.outcomeNote,
    missedClues: evaluation.missedClues,
    takeaway: currentCase.takeaway,
  };
  return {
    ok: true,
    state: {
      ...state,
      money: nextCash,
      trust: nextTrust,
      returnProgress: {
        index: progress.index + 1,
        inspectedIds: [],
        records: [...progress.records, record],
      } satisfies StoryReturnProgress,
    },
    record,
  };
}

export function timelineFor(state: GameState): string[] {
  const timeline: string[] = [];
  const angle = state.flags.find((flag) => flag.startsWith('angle-'))?.slice('angle-'.length);
  if (angle) timeline.push(`Chose the “${angle}” problem angle.`);
  const interviews = state.flags.filter((flag) => flag.startsWith('talked-')).length;
  if (interviews) timeline.push(`Talked with ${interviews} people to gather evidence.`);
  const decision = state.flags.find((flag) => flag.startsWith('decision-'))?.slice('decision-'.length);
  if (decision) timeline.push(`Decided to ${decision === 'go' ? 'go ahead' : decision}.`);
  if (state.venture) {
    const supplier = supplierFor(state);
    timeline.push(`Ordered ${state.venture.units} boxes from ${supplier?.name ?? state.venture.supplier}${state.venture.sampled ? ' after sampling' : ' without a sample'}.`);
  }
  if (state.funding?.status === 'bootstrapped') timeline.push('Funded the next step from business cash and kept 100% ownership.');
  if (state.funding?.status === 'accepted') {
    const offer = OFFERS.find((item) => item.id === state.funding?.acceptedOfferId);
    if (offer) timeline.push(`Accepted ${formatAmount(offer.amount)} from ${offer.name} for ${offer.equityPercent}% equity.`);
  }
  for (const week of state.sales?.history ?? []) {
    timeline.push(`Week ${week.week}: sold ${week.sold}, missed ${week.missed}, ${week.left} left, defective returns: ${week.returns}.`);
  }
  for (const sale of state.customerStory?.sales ?? []) {
    timeline.push(`${sale.customerId}: ${sale.outcome === 'sold' ? `bought at ₹${sale.price}` : 'declined'}. Feedback: ${sale.feedback}`);
  }
  if (state.customerStory?.complaintAction) timeline.push(`Leak complaint: chose to ${state.customerStory.complaintAction} the customer.`);
  if (state.customerStory?.batchChoice) timeline.push(`Supplier batch: chose to ${state.customerStory.batchChoice} the 100-box run.`);
  for (const week of state.customerStory?.weeks ?? []) {
    timeline.push(`Batch week ${week.week}: cash ₹${week.cashAfter}, trust ${week.trustAfter}, returns ${week.returns}. ${week.reason}`);
  }
  for (const record of state.returnProgress?.records ?? []) {
    const returnCase = STORY_RETURN_CASES.find((item) => item.id === record.caseId);
    const cashSign = record.cashChange < 0 ? '−' : '+';
    const trustSign = record.trustChange < 0 ? '−' : '+';
    timeline.push(
      `${returnCase?.customerName ?? record.caseId}: chose ${record.decision} (${record.verdict}); ${record.outcomeNote} Cash ${cashSign}${formatAmount(Math.abs(record.cashChange))}, trust ${trustSign}${Math.abs(record.trustChange)}.`,
    );
  }
  return timeline;
}

export function nextStepAdvice(state: GameState): string {
  const runway = runwayMonths(currentCash(state));
  if (runway < 2) return 'Cash is tight. Keep the next order small and protect enough money for the work around each sale.';
  if ((state.founderPercent ?? 100) < 70) return 'You have cash to work with. Focus on reliable quality and learn which customers return.';
  return 'Keep listening to customers, watch every return, and use the next small batch to improve the product.';
}

function formatAmount(amount: number): string {
  return `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amount)}`;
}
