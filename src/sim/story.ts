/**
 * The story layer: the promise to Amma, a day clock, optional errands, day
 * events and "because you" consequences. Pure rules: no DOM, no three.js.
 *
 * Money only moves through `adjust`, which keeps cash a whole number that is
 * never below zero and writes every change to the story ledger. Walking is
 * free. Running out of hours never blocks anything; extra work is counted as
 * overtime and makes the next day shorter. Days the sim already knows (the
 * supplier's delivery days) move the clock once, when the order is placed; the
 * weeks of the batch chapter are a time-lapse and do not move it again.
 */
import { CHARACTERS } from './characters';
import { ANGLES, chapterOf, type Chapter } from './chapters';
import { SUPPLIERS } from './product';
import { STORY_CUSTOMERS } from './customers';
import { DECISIONS } from '../lessons/returns/cases';
import { freshStory, type GameState, type StoryState } from './save';
import { BEATS, FAIR_DAY, HINTS, LIVING_COST, OPENINGS, type OpeningCard } from '../content/story';
import { ERRANDS, type Effect, type Errand, type ErrandChoice, type ErrandPlace, type ErrandStep } from '../content/errands';
import { DAY_EVENTS, type DayEvent } from '../content/dayEvents';

export { FAIR_DAY };

const NAMES: Record<string, string> = {
  'talked-lakshmi': 'Lakshmi', 'talked-priya': 'Priya', 'talked-ramesh': 'Ramesh',
  'talked-iqbal': 'Iqbal', 'talked-devi': 'Devi', 'talked-rao': 'Mrs Rao',
};
const CHAPTER_ORDER: Chapter[] = [
  'spark', 'ask', 'decide', 'debrief', 'product', 'product-done', 'money', 'sell',
  'complaint', 'batch', 'aftermath', 'returns', 'bankrupt', 'ending',
];

const freeHours = (state: GameState) => CHARACTERS.find((c) => c.id === state.character)!.freeHours;
const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const cashOf = (state: GameState) => state.money ?? CHARACTERS.find((c) => c.id === state.character)!.savings;

/** The story block, built from progress for a save that has none. */
export function ensureStory(state: GameState): GameState {
  if (state.story) return state;
  const chapter = chapterOf(state);
  const idx = CHAPTER_ORDER.indexOf(chapter);
  const interviews = state.flags.filter((f) => f.startsWith('talked-')).length;
  const supplier = SUPPLIERS.find((s) => s.id === state.venture?.supplier);
  const sold = (state.customerStory?.sales ?? []).filter((s) => s.outcome === 'sold').length;
  const day = Math.min(24, 1 + interviews + (state.flags.some((f) => f.startsWith('decision-')) ? 1 : 0) +
    (state.flags.includes('product-done') ? (supplier?.deliveryDays ?? 3) : 0) + sold + (state.customerStory?.weeks.length ?? 0));
  const base = freshStory(state.character);
  const story: StoryState = {
    ...base, day, opening: false,
    // Everything up to and including the current chapter is old news; only the promise is new.
    beats: ['legacy', ...CHAPTER_ORDER.slice(0, idx + 1)],
  };
  return { ...state, story };
}

const story = (state: GameState): StoryState => state.story ?? freshStory(state.character);
const withStory = (state: GameState, patch: Partial<StoryState>): GameState => ({ ...state, story: { ...story(state), ...patch } });

/** Cap a list so a long game cannot grow a save without end. */
const tail = <T,>(list: T[], max: number): T[] => (list.length > max ? list.slice(list.length - max) : list);

/** Move cash, trust and evidence by a small whole amount. Cash is never negative. */
export function adjust(state: GameState, effect: Effect | undefined, why: string): GameState {
  if (!effect) return state;
  const s = story(state);
  let next = state;
  const trust = Math.max(0, state.trust + Math.trunc(effect.trust ?? 0));
  const evidence = Math.max(0, state.evidence + Math.trunc(effect.evidence ?? 0));
  next = { ...next, trust, evidence };
  const want = Math.trunc(effect.cash ?? 0);
  let ledger = s.ledger;
  if (want !== 0) {
    const cash = cashOf(state);
    const money = Math.max(0, cash + want);
    const delta = money - cash;
    next = { ...next, money };
    // A retried sales round must not undo story money.
    if (next.customerStory?.roundStartCash !== undefined) {
      next = { ...next, customerStory: { ...next.customerStory, roundStartCash: Math.max(0, next.customerStory.roundStartCash + delta) } };
    }
    if (delta !== 0) ledger = tail([...ledger, { day: s.day, amount: delta, why }], 60);
  }
  return { ...next, story: { ...s, ledger } };
}

/** Spend hours. Never blocks: hours past zero count as overtime. */
export function spendHours(state: GameState, hours: number): GameState {
  if (hours <= 0) return state;
  const s = story(state);
  const left = Math.max(0, s.hours - hours);
  const over = hours - (s.hours - left);
  return withStory(state, { hours: left, overtime: s.overtime + over });
}

const note = (state: GameState, today?: string, because?: string): GameState => {
  const s = story(state);
  return withStory(state, {
    today: today ? tail([...s.today, today], 12) : s.today,
    log: because ? tail([...s.log, because], 30) : s.log,
  });
};

/**
 * Profit on the boxes you sold: price minus what each box cost, less refunds and
 * replacements. One-off set-up costs (samples, the first stock order, a batch fix)
 * are not counted; the ending says so. Zero or less means no profit yet.
 */
export function profitSoFar(state: GameState): number {
  const unit = SUPPLIERS.find((s) => s.id === state.venture?.supplier)?.unitCost ?? 0;
  if (state.customerStory) {
    const round = state.customerStory.roundSales ?? state.customerStory.sales;
    const sold = round.filter((s) => s.outcome === 'sold');
    const refund = state.customerStory.complaintAction === 'refund'
      ? sold.find((s) => s.customerId === state.customerStory?.complaintBuyer)?.price ?? 0 : 0;
    // A replacement box given away costs what it cost to make.
    const replaced = state.customerStory.complaintAction === 'replace' ? unit : 0;
    return sold.reduce((sum, s) => sum + s.price - unit, 0) - refund - replaced;
  }
  return (state.sales?.history ?? []).reduce((sum, r) => sum + r.profit, 0);
}

export type PromiseState = 'open' | 'kept' | 'late' | 'missed';
export function promiseStatus(state: GameState): { state: PromiseState; day?: number } {
  const s = story(state);
  if (s.profitDay !== undefined) return { state: s.profitDay <= FAIR_DAY ? 'kept' : 'late', day: s.profitDay };
  return { state: s.day > FAIR_DAY ? 'missed' : 'open' };
}

export function daysToFair(state: GameState): number {
  return FAIR_DAY - story(state).day;
}

/** "Day 3 of 30 · 4 h left · ₹15,000" for the town bar. */
export function clockText(state: GameState): string {
  const s = story(state);
  const day = s.day <= FAIR_DAY ? `Day ${s.day} of ${FAIR_DAY}` : `Day ${s.day} · fair passed`;
  const hours = s.hours > 0 ? `${s.hours} h left` : s.overtime > 0 ? 'late hours' : 'no hours left';
  return `${day} · ${hours} · ${rupees(cashOf(state))}`;
}

/** The three opening cards, until they are seen. */
export function pendingOpening(state: GameState): OpeningCard[] | null {
  const s = story(state);
  if (s.opening) return null;
  return s.beats.includes('legacy') ? [OPENINGS[state.character][2]!] : OPENINGS[state.character];
}
export function ackOpening(state: GameState): GameState {
  return withStory(state, { opening: true });
}

/** A short beat when a chapter starts, once. */
export function pendingBeat(state: GameState): { chapter: Chapter; title: string; text: string } | null {
  const chapter = chapterOf(state);
  const beat = BEATS[chapter];
  if (!beat || !story(state).opening || story(state).beats.includes(chapter)) return null;
  return { chapter, ...beat };
}
export function ackBeat(state: GameState): GameState {
  const chapter = chapterOf(state);
  const s = story(state);
  return s.beats.includes(chapter) ? state : withStory(state, { beats: [...s.beats, chapter] });
}

function pass(state: GameState, days: number): GameState {
  const s = story(state);
  const cost = Math.min(cashOf(state), LIVING_COST[state.character] * days);
  const moved = adjust(state, { cash: -cost }, `Living costs for ${days} day${days === 1 ? '' : 's'}`);
  return withStory(moved, { day: s.day + days, hours: freeHours(state), overtime: 0 });
}

/**
 * Compare a state before and after a change and charge hours, add the
 * "because you" line, and move the clock for an order. Called for every change
 * the game keeps, so no screen needs its own time rules.
 */
export function tickStory(prev: GameState, next: GameState): GameState {
  if (!next.story) next = ensureStory(next);
  if (prev === next) return next;
  let state = next;
  const spend = (hours: number, today?: string, because?: string) => { state = note(spendHours(state, hours), today, because); };
  const had = new Set(prev.flags);
  for (const flag of next.flags) {
    if (had.has(flag)) continue;
    if (flag.startsWith('talked-')) {
      spend(1, `Talked to ${NAMES[flag] ?? 'someone'}`, `Because you asked ${NAMES[flag] ?? 'them'} what they really do, you now hold ${next.evidence} pieces of evidence.`);
    } else if (flag.startsWith('angle-')) {
      const angle = ANGLES.find((a) => `angle-${a.id}` === flag);
      state = note(state, undefined, `Because you chose "${angle?.title ?? 'an angle'}", your questions in town will start there.`);
    } else if (flag === 'decision-go') {
      state = note(state, 'Decided to go ahead', `Because you went ahead with ${next.evidence} pieces of evidence, ${next.evidence >= 8 ? 'you are building on solid ground' : 'you are taking a risk on thin proof'}.`);
    } else if (flag === 'decision-stop') {
      state = note(state, 'Decided to stop', 'Because you stopped, you kept your savings and the promise to Amma stays open.');
    } else if (flag === 'product-done') {
      const supplier = SUPPLIERS.find((s) => s.id === next.venture?.supplier);
      const days = supplier?.deliveryDays ?? 3;
      state = pass(spendHours(state, 1), days);
      state = withStory(state, { today: [], morning: tail([...story(state).morning, `Your boxes from ${supplier?.name ?? 'the supplier'} arrived after ${days} days.`], 6) });
      state = note(state, undefined, `Because you chose ${supplier?.name ?? 'a supplier'} (${days}-day delivery), the stock only arrived on day ${story(state).day}.`);
    }
  }
  if (next.funding && !prev.funding?.status.match(/accepted|bootstrapped/) && /accepted|bootstrapped/.test(next.funding.status)) {
    spend(1, 'Settled the money', next.funding.status === 'bootstrapped'
      ? 'Because you bootstrapped, you keep all of your company but every rupee is your own.'
      : `Because you took an investor's cheque, you have more cash and a smaller share (${next.founderPercent ?? 100}% yours).`);
  }
  const before = prev.customerStory;
  const after = next.customerStory;
  if (after && before && after.sales.length > before.sales.length) {
    const sale = after.sales[after.sales.length - 1]!;
    const name = STORY_CUSTOMERS.find((c) => c.id === sale.customerId)?.name ?? sale.customerId;
    spend(1, sale.outcome === 'sold' ? `Sold a box to ${name}` : `${name} did not buy`,
      sale.outcome === 'sold'
        ? `Because you ${sale.answer === 'overpromise' ? 'promised more than you had tested' : 'answered their worry with something real'}, ${name} paid ${rupees(sale.price)}.`
        : `Because ${sale.result === 'not-at-this-price' ? `your price of ${rupees(sale.price)} was above their budget` : 'your answer did not settle their worry'}, ${name} did not buy.`);
  }
  if (after && after.complaint === 'resolved' && before?.complaint !== 'resolved') {
    spend(1, 'Settled a complaint', `Because you ${({ refund: 'refunded the buyer', replace: 'replaced the leaky box', argue: 'argued about the leaky lid' })[after.complaintAction ?? 'argue']}, ${after.complaintAction === 'argue' ? 'the buyer left unhappy and word got around' : 'the buyer left feeling heard'}.`);
  }
  if (after?.batchChoice && !before?.batchChoice) {
    const text = { stop: 'stopped the batch', fix: 'fixed the seal first', ship: 'shipped with a warning', recall: 'shipped and recalled later' }[after.batchChoice];
    spend(1, 'Called the supplier', `Because you ${text}, the next weeks will follow that choice.`);
  }
  if (after && before && after.weeks.length > before.weeks.length) {
    state = note(state, undefined, `Because of your batch call, week ${after.weeks.length}: ${after.weeks[after.weeks.length - 1]!.reason}`);
  }
  if (next.returnProgress && next.returnProgress.records.length > (prev.returnProgress?.records.length ?? 0)) {
    const record = next.returnProgress.records[next.returnProgress.records.length - 1]!;
    spend(1, 'Decided a return', `Because you chose “${DECISIONS.find((d) => d.id === record.decision)?.label ?? record.decision}”, that return went ${record.verdict === 'best' ? 'as well as it could' : record.verdict === 'wrong' ? 'badly' : 'part of the way right'}.`);
  }
  if (after && before && after.retryCount > before.retryCount && story(state).profitDay !== undefined && profitSoFar(state) <= 0) {
    state = withStory(state, { profitDay: undefined });
    state = note(state, 'Started the round again', 'Because you restarted the selling round, your earlier profit no longer counts and you must earn it again.');
  }
  if (next.venture?.sampled && !prev.venture?.sampled) {
    state = note(state, 'Paid for a sample', 'Because you paid ₹500 for a sample, you know how likely this supplier’s boxes are to leak before you order.');
  }
  if (prev.flags.some((f) => f.startsWith('angle-')) && !next.flags.some((f) => f.startsWith('angle-')) && next.flags.length < prev.flags.length) {
    state = note(state, 'Changed the idea', 'Because you changed your idea, you keep what you heard and pick a new angle to test.');
  }
  // The first real rupee of profit, as soon as it exists.
  const s = story(state);
  if (s.profitDay === undefined && profitSoFar(state) > 0) {
    state = withStory(state, { profitDay: s.day });
    state = note(state, 'Earned your first rupee of profit', s.day <= FAIR_DAY
      ? `Because you sold boxes for more than they cost, you earned your first real rupee of profit on day ${s.day}. You kept your promise to Amma.`
      : `Because you sold for more than the boxes cost, you earned your first real rupee of profit on day ${s.day}. The fair has passed, but the promise is kept at last.`);
  }
  return state;
}

/** New "because you" lines between two states, for a toast. */
export function newBecause(prev: GameState | null, next: GameState): string[] {
  const a = prev?.story?.log.length ?? 0;
  const b = next.story?.log ?? [];
  return b.length > a ? b.slice(a) : [];
}

/* ---- ending the day ---------------------------------------------------- */

export interface NightCard {
  title: string;
  did: string[];
  living: number;
  notes: string[];
  hint: string;
}

function pickEvent(state: GameState): DayEvent | null {
  const s = story(state);
  const chapter = chapterOf(state);
  const pool = DAY_EVENTS.filter((e) => e.chapters.includes(chapter) && !s.doneEvents.includes(e.id) && e.minDay <= s.day && (e.maxDay === undefined || s.day <= e.maxDay));
  if (!pool.length) return null;
  const seed = CHARACTERS.findIndex((c) => c.id === state.character);
  // Roughly two mornings in three bring something.
  if ((s.day * 5 + seed) % 3 === 0) return null;
  return pool[(s.day + seed) % pool.length]!;
}

/** End the day anywhere. Returns the night card and the state of tomorrow morning. */
export function endDay(state: GameState): { state: GameState; night: NightCard } {
  const s = story(state);
  const cost = Math.min(cashOf(state), LIVING_COST[state.character]);
  const notes: string[] = [];
  if (s.overtime > 0) notes.push('You worked late, so tomorrow starts tired and short of hours.');
  if (s.hours > 0 && s.today.length === 0) notes.push('You mostly walked and planned today.');
  const night: NightCard = {
    title: `Night falls on day ${s.day}`,
    did: s.today.length ? s.today : ['A quiet day.'],
    living: cost,
    notes,
    hint: HINTS[chapterOf(state)] ?? 'Tomorrow: keep going.',
  };
  let next = adjust(state, { cash: -cost }, `Living costs, day ${s.day}`);
  const newDay = s.day + 1;
  const tired = s.overtime > 0 ? 1 : 0;
  const morning: string[] = [];
  const keepDelayed: StoryState['delayed'] = [];
  for (const item of s.delayed) {
    if (item.dueDay <= newDay) {
      next = adjust(next, item.effect, item.text);
      morning.push(`Because of what you chose earlier: ${item.text}`);
    } else keepDelayed.push(item);
  }
  let fairNoted = s.fairNoted;
  if (newDay > FAIR_DAY && !fairNoted && s.profitDay === undefined) {
    morning.push('The Diwali fair has come and gone, and you have not yet earned your first rupee of profit. Amma does not scold you. The story goes on, and so can you.');
    fairNoted = true;
  } else if (newDay === FAIR_DAY) morning.push('Today is the day of the Diwali fair.');
  else if (newDay === FAIR_DAY - 5 && s.profitDay === undefined) morning.push('Five days to the Diwali fair, and Amma is asking.');
  next = withStory(next, {
    day: newDay, hours: Math.max(1, freeHours(state) - tired), overtime: 0, today: [], morning,
    delayed: keepDelayed, fairNoted,
  });
  const event = pickEvent(next);
  if (event) next = withStory(next, { eventToday: event.id });
  return { state: next, night };
}

export interface MorningCard {
  title: string;
  lines: string[];
  event: DayEvent | null;
}

export function morningCard(state: GameState): MorningCard | null {
  const s = story(state);
  const event = s.eventToday ? DAY_EVENTS.find((e) => e.id === s.eventToday) ?? null : null;
  if (!s.morning.length && !event) return null;
  return { title: `Morning, day ${s.day}`, lines: s.morning, event };
}

export function ackMorning(state: GameState): GameState {
  const s = story(state);
  if (s.eventToday && DAY_EVENTS.some((e) => e.id === s.eventToday)) return withStory(state, { morning: [] });
  return withStory(state, { morning: [], eventToday: undefined });
}

export function eventOptionAffordable(state: GameState, option: { effect?: Effect }): boolean {
  return (option.effect?.cash ?? 0) >= 0 || cashOf(state) >= -(option.effect!.cash!);
}

export function resolveEvent(state: GameState, optionIndex: number): { state: GameState; because: string } | null {
  const s = story(state);
  const event = DAY_EVENTS.find((e) => e.id === s.eventToday);
  const option = event?.options[optionIndex];
  if (!event || !option || !eventOptionAffordable(state, option)) return null;
  let next = adjust(state, option.effect, event.title);
  const cur = story(next);
  const delayed = option.delayed
    ? [...cur.delayed, { id: event.id, dueDay: cur.day + option.delayed.afterDays, text: option.delayed.text, effect: option.delayed.effect }]
    : cur.delayed;
  next = withStory(next, {
    delayed, doneEvents: [...cur.doneEvents, event.id], eventToday: undefined, morning: [],
    hours: Math.max(1, cur.hours - (option.hoursLost ?? 0)),
  });
  next = note(next, `${event.title}: ${option.label}`, option.because);
  return { state: next, because: option.because };
}

/* ---- errands ----------------------------------------------------------- */

export function errandProgress(state: GameState, id: string): { step: number; done: boolean; choice?: string } {
  return story(state).errands[id] ?? { step: 0, done: false };
}

export function nextErrandStep(state: GameState, errand: Errand): ErrandStep | null {
  const p = errandProgress(state, errand.id);
  return p.done ? null : errand.steps[p.step] ?? null;
}

/** The errand a visit to this place can start or continue. Under way first. */
export function errandAt(state: GameState, place: ErrandPlace): Errand | null {
  const ready = ERRANDS.filter((e) => nextErrandStep(state, e)?.place === place);
  return ready.find((e) => errandProgress(state, e.id).step > 0) ?? ready[0] ?? null;
}

export function errandChoiceAffordable(state: GameState, choice: ErrandChoice): boolean {
  return (choice.effect?.cash ?? 0) >= 0 || cashOf(state) >= -(choice.effect!.cash!);
}

export interface ErrandResult {
  ok: boolean;
  state: GameState;
  /** What happened, starting "Because you ..." when a choice was made. */
  text: string;
  done: boolean;
  reward?: string;
  lesson?: string;
}

/** Do the next step of an errand at a place. Optional, and costs only the step's hours. */
export function doErrandStep(state: GameState, errandId: string, place: ErrandPlace, choiceId?: string): ErrandResult {
  const errand = ERRANDS.find((e) => e.id === errandId);
  const step = errand ? nextErrandStep(state, errand) : null;
  if (!errand || !step || step.place !== place) return { ok: false, state, text: '', done: false };
  let choice: ErrandChoice | undefined;
  if (step.choices) {
    choice = step.choices.find((c) => c.id === choiceId);
    if (!choice || !errandChoiceAffordable(state, choice)) return { ok: false, state, text: '', done: false };
  }
  const p = errandProgress(state, errandId);
  const finished = p.step + 1 >= errand.steps.length;
  let next = spendHours(state, step.hours);
  next = adjust(next, choice?.effect, `${errand.title}: ${choice?.label ?? 'step'}`);
  let text = choice?.result ?? '';
  next = withStory(next, { errands: { ...story(next).errands, [errandId]: { step: p.step + 1, done: finished, ...(choice ? { choice: choice.id } : p.choice ? { choice: p.choice } : {}) } } });
  if (choice) next = note(next, undefined, choice.result);
  let reward: string | undefined;
  if (finished) {
    next = adjust(next, errand.reward, `${errand.title}: reward`);
    next = note(next, `Finished: ${errand.title}`, `Because you finished "${errand.title}", ${errand.rewardText.charAt(0).toLowerCase()}${errand.rewardText.slice(1)}`);
    reward = errand.rewardText;
  } else if (!choice) {
    text = errand.steps[p.step + 1] ? `Next: go to the ${placeName(errand.steps[p.step + 1]!.place)}.` : '';
    next = note(next, `Errand: ${errand.title}`);
  }
  return { ok: true, state: next, text, done: finished, reward, lesson: finished ? errand.lesson : undefined };
}

export const PLACE_NAMES: Record<ErrandPlace, string> = {
  home: 'Home', college: 'College / Office', chai: 'Chai stall', market: 'Market',
  investor: 'Investor office', workshop: 'Workshop', courier: 'Courier office',
};
export const placeName = (place: ErrandPlace): string => PLACE_NAMES[place];

export interface ErrandLine { id: string; title: string; status: string; done: boolean }
/** Side stories for the journal. */
export function errandLines(state: GameState): ErrandLine[] {
  return ERRANDS.map((e) => {
    const p = errandProgress(state, e.id);
    const next = nextErrandStep(state, e);
    return {
      id: e.id, title: e.title, done: p.done,
      status: p.done ? 'Done' : next ? (p.step === 0 ? `Starts at the ${placeName(next.place)}` : `Step ${p.step + 1} of ${e.steps.length}: ${placeName(next.place)}`) : '',
    };
  });
}

/* ---- the ending --------------------------------------------------------- */

/** The ending's reflection on the promise, the choices and the side stories. */
export function endingReflection(state: GameState): string[] {
  const s = story(state);
  const lines: string[] = [];
  const promise = promiseStatus(state);
  if (promise.state === 'kept') lines.push(`You kept your promise to Amma: you earned your first real rupee of profit on the boxes you sold on day ${promise.day}, before the fair on day ${FAIR_DAY}.`);
  else if (promise.state === 'late') lines.push(`The fair came and went first, but on day ${promise.day} you earned your first real rupee of profit. Amma says a promise kept late is still kept.`);
  else lines.push(`You have not yet earned that first real rupee of profit${promise.state === 'missed' ? ', and the Diwali fair has passed' : ''}. Amma is not angry; she asks what you would do differently next time.`);
  const savings = CHARACTERS.find((c) => c.id === state.character)!.savings;
  lines.push(`Your cash now is ${rupees(cashOf(state))}, against ${rupees(savings)} when you began. Profit on boxes sold does not count set-up costs yet, so the real test is whether the next batch earns them back.`);
  const angle = ANGLES.find((a) => state.flags.includes(`angle-${a.id}`));
  if (angle) lines.push(`Because you chose "${angle.title}" and gathered ${state.evidence} pieces of evidence, your first boxes came from listening and not from guessing.`);
  const supplier = SUPPLIERS.find((x) => x.id === state.venture?.supplier);
  if (supplier) lines.push(`Because you bought from ${supplier.name}, your stock arrived after ${supplier.deliveryDays} days.`);
  if (state.customerStory?.complaintAction) lines.push(`Because you chose to ${state.customerStory.complaintAction} the leaky-lid complaint, ${state.customerStory.complaintAction === 'argue' ? 'you lost some trust you had to rebuild' : 'a buyer saw you take it seriously'}.`);
  if (state.customerStory?.batchChoice) lines.push(`Your batch call was to ${({ stop: 'stop it', fix: 'fix it first', ship: 'ship with a warning', recall: 'ship and recall' })[state.customerStory.batchChoice]}.`);
  const errands = ERRANDS.filter((e) => errandProgress(state, e.id).done);
  lines.push(errands.length
    ? `Side stories you finished: ${errands.map((e) => e.title).join('; ')}. Small favours were part of why people trusted you (trust ${state.trust}).`
    : 'You did not stop for any side stories. The town has more to give if you help it first.');
  if (s.doneEvents.length) lines.push(`${s.doneEvents.length} surprise${s.doneEvents.length === 1 ? '' : 's'} came your way, and each one left a mark.`);
  return lines;
}
