/** What is remembered between visits. Pure rules: storage is passed in. */
import { CHARACTERS, type CharacterId } from './characters';
import { START, type Vec2 } from './movement';
import { SUPPLIERS } from './product';
import { OFFERS } from './money';
import { CASES, DECISIONS, INSPECTIONS } from '../lessons/returns/cases';
import type { Effect } from '../content/errands';

export interface ErrandProgress {
  step: number;
  done: boolean;
  choice?: string;
}

export interface DelayedConsequence {
  id: string;
  dueDay: number;
  text: string;
  effect?: Effect;
}

/** The day clock, the promise to Amma, side stories and day events. Optional on older saves. */
export interface StoryState {
  day: number;
  hours: number;
  /** Hours worked past the day's free hours. */
  overtime: number;
  /** The opening cards have been seen. */
  opening: boolean;
  /** Chapters whose story beat has been shown. */
  beats: string[];
  errands: Record<string, ErrandProgress>;
  /** Events that have already happened. */
  doneEvents: string[];
  eventToday?: string;
  delayed: DelayedConsequence[];
  /** Lines for this morning's card. */
  morning: string[];
  /** What happened today, for the night card. */
  today: string[];
  /** "Because you ..." lines, newest last. */
  log: string[];
  /** Every rupee story rewards, events and living costs moved. */
  ledger: { day: number; amount: number; why: string }[];
  profitDay?: number;
  fairNoted?: boolean;
}

export interface Venture {
  supplier: string;
  units: number;
  price: number;
  sampled: boolean;
}

export interface FundingProgress {
  status: 'pitching' | 'accepted' | 'bootstrapped';
  askAmount: number;
  feedback: string[];
  offerIds: string[];
  acceptedOfferId?: string;
}

export interface SalesWeekRecord {
  week: number;
  restocked: number;
  price: number;
  demand: number;
  sold: number;
  missed: number;
  left: number;
  returns: number;
  profit: number;
  cashAfter: number;
  advice: string[];
}

export interface SalesProgress {
  week: number;
  stock: number;
  plannedRestock: number;
  plannedPrice: number;
  startCash: number;
  startStock: number;
  status: 'active' | 'bankrupt' | 'complete';
  retryCount: number;
  history: SalesWeekRecord[];
}

export interface ReturnRecord {
  caseId: string;
  inspectedIds: string[];
  decision: string;
  verdict: 'best' | 'lucky' | 'suboptimal' | 'wrong';
  recovered: number;
  cashChange: number;
  trustChange: number;
  outcomeNote: string;
  missedClues: string[];
  takeaway: string;
}

export interface StoryReturnProgress {
  index: number;
  inspectedIds: string[];
  records: ReturnRecord[];
}

export interface CustomerSaleRecord {
  customerId: string;
  outcome: 'sold' | 'refused';
  result?: 'bought' | 'not-at-this-price' | 'not-convinced';
  price: number;
  feedback: string;
  answer?: 'relevant' | 'vague' | 'overpromise';
  overpromised?: boolean;
}

export interface StoryWeekRecord {
  week: number;
  cashAfter: number;
  trustAfter: number;
  returns: number;
  reason: string;
}

/** Optional chapter-six/seven story state; absent on older saves. */
export interface CustomerStoryProgress {
  asked: string[];
  stock: number;
  /** Lifetime feedback history, retained across a retried round. */
  sales: CustomerSaleRecord[];
  /** Successful and attempted offers in the current round. */
  roundSales?: CustomerSaleRecord[];
  roundStartCash?: number;
  roundStartTrust?: number;
  roundStartStock?: number;
  retryCount: number;
  complaint: 'waiting' | 'arrived' | 'resolved';
  complaintBuyer?: string;
  complaintAction?: 'refund' | 'replace' | 'argue';
  batchChoice?: 'stop' | 'fix' | 'ship' | 'recall';
  weeks: StoryWeekRecord[];
}

export interface GameState {
  version: 1;
  character: CharacterId;
  pos: Vec2;
  /** How much people believe in you. */
  trust: number;
  /** Facts you have learned about what people really do. */
  evidence: number;
  flags: string[];
  /** Spendable venture cash. Missing on older version-1 saves. */
  money?: number;
  /** The chapter-four supplier and first order plan. */
  venture?: Venture;
  /** Chapter five funding choice and the last pitch response. */
  founderPercent?: number;
  funding?: FundingProgress;
  /** Chapter six stock, weekly plan, and resolved weeks. */
  sales?: SalesProgress;
  /** Chapter seven inspections and resolved lunch-box returns. */
  returnProgress?: StoryReturnProgress;
  customerStory?: CustomerStoryProgress;
  story?: StoryState;
}

/** The part of localStorage this needs. */
export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SAVE_KEY = 'first-rupee:save';

export function newGame(character: CharacterId): GameState {
  const savings = CHARACTERS.find((item) => item.id === character)!.savings;
  return { version: 1, character, pos: { ...START }, trust: 0, evidence: 0, flags: [], money: savings, story: freshStory(character) };
}

export function freshStory(character: CharacterId): StoryState {
  const hours = CHARACTERS.find((item) => item.id === character)!.freeHours;
  return {
    day: 1, hours, overtime: 0, opening: false, beats: [], errands: {}, doneEvents: [],
    delayed: [], morning: [], today: [], log: [], ledger: [],
  };
}

function isValidStory(value: unknown): value is StoryState {
  if (!value || typeof value !== 'object') return false;
  const s = value as Partial<StoryState>;
  const errandsOk = !!s.errands && typeof s.errands === 'object' && !Array.isArray(s.errands) &&
    Object.values(s.errands).every((e) => !!e && isWholeAtLeastZero((e as ErrandProgress).step) && typeof (e as ErrandProgress).done === 'boolean');
  return isWholeAtLeastZero(s.day) && s.day! >= 1 && isWholeAtLeastZero(s.hours) && isWholeAtLeastZero(s.overtime) &&
    typeof s.opening === 'boolean' && isStrings(s.beats) && errandsOk && isStrings(s.doneEvents) &&
    (s.eventToday === undefined || typeof s.eventToday === 'string') &&
    Array.isArray(s.delayed) && s.delayed.every((d) => !!d && typeof d.id === 'string' && isWholeAtLeastZero(d.dueDay) && typeof d.text === 'string') &&
    isStrings(s.morning) && isStrings(s.today) && isStrings(s.log) &&
    Array.isArray(s.ledger) && s.ledger.every((l) => !!l && Number.isSafeInteger(l.amount) && typeof l.why === 'string') &&
    (s.profitDay === undefined || isWholeAtLeastZero(s.profitDay));
}

/** Read a saved game. Anything damaged or from another version is ignored. */
export function parseSave(text: string | null): GameState | null {
  if (!text) return null;
  try {
    const data = JSON.parse(text) as Partial<GameState> | null;
    if (
      !data ||
      data.version !== 1 ||
      !CHARACTERS.some((c) => c.id === data.character) ||
      !Number.isFinite(data.pos?.x) ||
      !Number.isFinite(data.pos?.z) ||
      !Number.isFinite(data.trust) ||
      !Number.isFinite(data.evidence) ||
      !Array.isArray(data.flags) ||
      !data.flags.every((flag) => typeof flag === 'string') ||
      (data.money !== undefined && (!Number.isSafeInteger(data.money) || data.money < 0)) ||
      (data.venture !== undefined && !isValidVenture(data.venture)) ||
      (data.founderPercent !== undefined && (!Number.isFinite(data.founderPercent) || data.founderPercent < 0 || data.founderPercent > 100)) ||
      (data.funding !== undefined && !isValidFunding(data.funding)) ||
      (data.sales !== undefined && !isValidSales(data.sales)) ||
      (data.returnProgress !== undefined && !isValidReturnProgress(data.returnProgress))
      || (data.customerStory !== undefined && !isValidCustomerStory(data.customerStory))
    ) {
      return null;
    }
    // A damaged story block is dropped, not the whole save; it is rebuilt on load.
    if (data.story !== undefined && !isValidStory(data.story)) delete data.story;
    return data as GameState;
  } catch {
    return null;
  }
}

const CUSTOMER_IDS = ['lakshmi', 'priya', 'ramesh', 'iqbal', 'devi', 'rao', 'stroller-east', 'stroller-west'] as const;
function isValidCustomerStory(value: unknown): value is CustomerStoryProgress {
  if (!value || typeof value !== 'object') return false;
  const progress = value as Partial<CustomerStoryProgress>;
  if (!isStrings(progress.asked) || progress.asked.some((id) => !CUSTOMER_IDS.includes(id as typeof CUSTOMER_IDS[number])) || new Set(progress.asked).size !== progress.asked.length ||
    !isWholeAtLeastZero(progress.stock) || !isWholeAtLeastZero(progress.retryCount) ||
    !Array.isArray(progress.sales) || !progress.sales.every(isValidCustomerSale) ||
    (progress.roundSales !== undefined && (!Array.isArray(progress.roundSales) || !progress.roundSales.every(isValidCustomerSale))) ||
    (progress.roundStartCash !== undefined && !isWholeAtLeastZero(progress.roundStartCash)) ||
    (progress.roundStartTrust !== undefined && !isWholeAtLeastZero(progress.roundStartTrust)) ||
    (progress.roundStartStock !== undefined && !isWholeAtLeastZero(progress.roundStartStock)) ||
    !['waiting', 'arrived', 'resolved'].includes(String(progress.complaint)) ||
    !Array.isArray(progress.weeks) || progress.weeks.length > 3 ||
    !progress.weeks.every((entry, index) => {
      const week = entry as Partial<StoryWeekRecord>;
      return week.week === index + 1 && isWholeAtLeastZero(week.cashAfter) && isWholeAtLeastZero(week.trustAfter) &&
        isWholeAtLeastZero(week.returns) && typeof week.reason === 'string';
    })) return false;
  if (progress.complaintBuyer !== undefined && !CUSTOMER_IDS.includes(progress.complaintBuyer as typeof CUSTOMER_IDS[number])) return false;
  if (progress.complaintAction !== undefined && !['refund', 'replace', 'argue'].includes(progress.complaintAction)) return false;
  if (progress.batchChoice !== undefined && !['stop', 'fix', 'ship', 'recall'].includes(progress.batchChoice)) return false;
  return (progress.complaint === 'waiting' || progress.complaintBuyer !== undefined) &&
    (progress.complaint !== 'resolved' || progress.complaintAction !== undefined) &&
    (progress.weeks.length === 0 || progress.batchChoice !== undefined);
}

function isValidCustomerSale(entry: unknown): entry is CustomerSaleRecord {
  if (!entry || typeof entry !== 'object') return false;
  const sale = entry as Partial<CustomerSaleRecord>;
  return CUSTOMER_IDS.includes(sale.customerId as typeof CUSTOMER_IDS[number]) &&
    ['sold', 'refused'].includes(String(sale.outcome)) && isWholeAtLeastZero(sale.price) && typeof sale.feedback === 'string' &&
    (sale.result === undefined || ['bought', 'not-at-this-price', 'not-convinced'].includes(sale.result)) &&
    (sale.answer === undefined || ['relevant', 'vague', 'overpromise'].includes(sale.answer)) &&
    (sale.overpromised === undefined || typeof sale.overpromised === 'boolean');
}

function isValidVenture(value: unknown): value is Venture {
  if (!value || typeof value !== 'object') return false;
  const venture = value as Partial<Venture>;
  return (
    typeof venture.supplier === 'string' && SUPPLIERS.some((supplier) => supplier.id === venture.supplier) &&
    Number.isSafeInteger(venture.units) && venture.units! >= 0 &&
    Number.isSafeInteger(venture.price) && venture.price! >= 0 &&
    typeof venture.sampled === 'boolean'
  );
}

function isStrings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isWholeAtLeastZero(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function isValidFunding(value: unknown): value is FundingProgress {
  if (!value || typeof value !== 'object') return false;
  const funding = value as Partial<FundingProgress>;
  const offerIdsValid =
    isStrings(funding.offerIds) &&
    funding.offerIds.every((id) => OFFERS.some((offer) => offer.id === id)) &&
    new Set(funding.offerIds).size === funding.offerIds.length;
  return (
    ['pitching', 'accepted', 'bootstrapped'].includes(String(funding.status)) &&
    isWholeAtLeastZero(funding.askAmount) &&
    isStrings(funding.feedback) &&
    offerIdsValid &&
    (funding.acceptedOfferId === undefined ||
      (typeof funding.acceptedOfferId === 'string' && OFFERS.some((offer) => offer.id === funding.acceptedOfferId))) &&
    (funding.status !== 'accepted' ||
      (funding.acceptedOfferId !== undefined && funding.offerIds?.includes(funding.acceptedOfferId) === true)) &&
    (funding.status === 'accepted' || funding.acceptedOfferId === undefined)
  );
}

function isValidSalesRecord(value: unknown, expectedWeek: number): value is SalesWeekRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<SalesWeekRecord>;
  return (
    record.week === expectedWeek &&
    isWholeAtLeastZero(record.restocked) &&
    isWholeAtLeastZero(record.price) &&
    isWholeAtLeastZero(record.demand) &&
    isWholeAtLeastZero(record.sold) &&
    isWholeAtLeastZero(record.missed) &&
    isWholeAtLeastZero(record.left) &&
    isWholeAtLeastZero(record.returns) &&
    Number.isSafeInteger(record.profit) &&
    isWholeAtLeastZero(record.cashAfter) &&
    isStrings(record.advice)
  );
}

function isValidSales(value: unknown): value is SalesProgress {
  if (!value || typeof value !== 'object') return false;
  const sales = value as Partial<SalesProgress>;
  if (
    ![1, 2, 3, 4].includes(sales.week as number) ||
    !isWholeAtLeastZero(sales.stock) ||
    !isWholeAtLeastZero(sales.plannedRestock) ||
    !isWholeAtLeastZero(sales.plannedPrice) ||
    !isWholeAtLeastZero(sales.startCash) ||
    !isWholeAtLeastZero(sales.startStock) ||
    !isWholeAtLeastZero(sales.retryCount) ||
    !['active', 'bankrupt', 'complete'].includes(String(sales.status)) ||
    !Array.isArray(sales.history) ||
    sales.history.length > 3 ||
    !sales.history.every((record, index) => isValidSalesRecord(record, index + 1))
  ) return false;
  const week = sales.week as number;
  if (sales.status === 'complete') return week === 4 && sales.history.length === 3;
  if (sales.status === 'bankrupt') return week >= 2 && week <= 3 && sales.history.length === week - 1;
  return week >= 1 && week <= 3 && sales.history.length === week - 1;
}

function validInspectionIds(caseId: string, ids: unknown): ids is string[] {
  const returnCase = CASES.find((item) => item.id === caseId);
  if (!returnCase || !isStrings(ids)) return false;
  const allowed = new Set(INSPECTIONS[returnCase.product].map((item) => item.id));
  return ids.every((id) => allowed.has(id)) && new Set(ids).size === ids.length;
}

function isValidReturnRecord(value: unknown, index: number): value is ReturnRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<ReturnRecord>;
  const returnCases = CASES.filter((item) => item.product === 'lunch-box');
  const expected = returnCases[index];
  if (!expected) return false;
  return (
    record.caseId === expected.id &&
    validInspectionIds(expected.id, record.inspectedIds) &&
    DECISIONS.some((decision) => decision.id === record.decision) &&
    ['best', 'lucky', 'suboptimal', 'wrong'].includes(String(record.verdict)) &&
    Number.isSafeInteger(record.recovered) &&
    Number.isSafeInteger(record.cashChange) &&
    Number.isSafeInteger(record.trustChange) &&
    typeof record.outcomeNote === 'string' &&
    isStrings(record.missedClues) &&
    typeof record.takeaway === 'string'
  );
}

function isValidReturnProgress(value: unknown): value is StoryReturnProgress {
  if (!value || typeof value !== 'object') return false;
  const progress = value as Partial<StoryReturnProgress>;
  return (
    Number.isSafeInteger(progress.index) &&
    (progress.index as number) >= 0 && (progress.index as number) <= 3 &&
    isStrings(progress.inspectedIds) &&
    Array.isArray(progress.records) &&
    progress.records.length === progress.index &&
    progress.records.every((record, index) => isValidReturnRecord(record, index)) &&
    (progress.index === 3 ? progress.inspectedIds?.length === 0 :
      validInspectionIds(CASES.filter((item) => item.product === 'lunch-box')[progress.index as number]!.id, progress.inspectedIds))
  );
}

/** Storage may be missing or blocked; the game then simply forgets. */
export function loadGame(store: Store | null): GameState | null {
  try {
    return parseSave(store?.getItem(SAVE_KEY) ?? null);
  } catch {
    return null;
  }
}

/** Returns false when the progress could not be stored. */
export function saveGame(store: Store | null, state: GameState): boolean {
  if (!store) return false;
  try {
    store.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearGame(store: Store | null): void {
  try {
    store?.removeItem(SAVE_KEY);
  } catch {
    /* Nothing to clear when storage is blocked. */
  }
}
