/**
 * Chapter 5: the money rules of raising your first money.
 *
 * Pure rules only: no DOM, no three.js. All amounts are in rupees.
 *
 * Every figure in this file is an invented teaching example. The monthly burn,
 * the investors, their cheques, the equity they ask for and every threshold
 * below were made up for this game. They are not real market data and not
 * financial advice.
 */

/** An investor who might write a cheque. */
export interface Offer {
  id: string;
  name: string;
  /** How much money this investor is ready to put in, in rupees. */
  amount: number;
  /** How much of the company they want for that money, in percent. */
  equityPercent: number;
}

/** The investors a player can pitch to. Invented teaching examples. */
export const OFFERS: readonly Offer[] = [
  { id: 'meenakshi', name: 'Meenakshi, family savings', amount: 100000, equityPercent: 10 },
  { id: 'kapoor', name: 'The Kapoor Angel Fund', amount: 200000, equityPercent: 18 },
  { id: 'sriram', name: 'Sriram Family Office', amount: 400000, equityPercent: 30 },
];

/** What the business spends every month, in rupees. */
export const MONTHLY_BURN = 8000;

/** Facts from real conversations an investor expects before a first meeting. */
export const MIN_EVIDENCE = 8;

/**
 * An investor says yes when your ask is at least this share of the cheque they
 * budgeted. A much smaller ask is not worth their meeting.
 */
const MIN_ASK_SHARE = 0.4;

/** The smallest ask worth an investor's meeting, in rupees. */
export const MIN_ASK = Math.min(...OFFERS.map((offer) => offer.amount)) * MIN_ASK_SHARE;

/** The biggest cheque any of our investors can write, in rupees. */
export const MAX_ASK = Math.max(...OFFERS.map((offer) => offer.amount));

/** What a player has in hand before asking for money. */
export interface PitchInput {
  /** Facts collected from real conversations. */
  evidence: number;
  /** How much people believe in you. */
  trust: number;
  /** How much money you are asking for, in rupees. */
  askAmount: number;
  /** True when there is already something built to show. */
  hasProduct: boolean;
}

/** The answer to a pitch: who bites, and what to do next. */
export interface PitchResult {
  accepted: boolean;
  /** The investors who would write a cheque for this ask. Empty when refused. */
  offers: Offer[];
  /** Plain English reasons and next steps. */
  feedback: string[];
}

/** The money situation of the business. */
export interface MoneyState {
  /** Rupees in the bank. */
  cash: number;
  /** How much of the company the founder still owns, in percent. */
  founderPercent: number;
  /** How many months the cash lasts at the monthly burn. */
  runway: number;
}

/** Points for evidence, trust, a product and a sensible ask. */
const SCORE_EVIDENCE = 40;
const SCORE_TRUST = 25;
const SCORE_PRODUCT = 20;
const SCORE_ASK = 15;
const EVIDENCE_FOR_FULL = 16;
const TRUST_FOR_FULL = 15;

/** How much money a given hand of evidence and trust can support asking for. */
const ASK_BASE = 40000;
const ASK_PER_EVIDENCE = 10000;
const ASK_PER_TRUST = 5000;
const ASK_PRODUCT_BONUS = 175000;

const RUPEES = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

function rupees(amount: number): string {
  return `₹${RUPEES.format(Math.round(amount))}`;
}

/** Counts and amounts are never negative, and rubbish becomes zero. */
function safeAmount(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

/** How many months a given cash lasts at the monthly burn. */
export function runwayMonths(cash: number): number {
  return Math.round((safeAmount(cash) / MONTHLY_BURN) * 10) / 10;
}

/**
 * The most money this player can honestly ask for right now. Evidence and
 * trust carry you a long way; a working product carries you further.
 */
export function askCeiling(evidence: number, trust: number, hasProduct: boolean): number {
  const facts = Math.min(safeAmount(evidence), EVIDENCE_FOR_FULL);
  const belief = Math.min(safeAmount(trust), TRUST_FOR_FULL);
  const ceiling =
    ASK_BASE + facts * ASK_PER_EVIDENCE + belief * ASK_PER_TRUST + (hasProduct ? ASK_PRODUCT_BONUS : 0);
  return Math.min(MAX_ASK, Math.round(ceiling));
}

/**
 * How strong the pitch looks to an investor, from 0 to 100. The same input
 * always gives the same number.
 */
export function pitchScore(input: PitchInput): number {
  const evidence = safeAmount(input.evidence);
  const trust = safeAmount(input.trust);
  const ask = safeAmount(input.askAmount);
  const ceiling = askCeiling(evidence, trust, input.hasProduct);

  const evidencePoints = (Math.min(evidence, EVIDENCE_FOR_FULL) / EVIDENCE_FOR_FULL) * SCORE_EVIDENCE;
  const trustPoints = (Math.min(trust, TRUST_FOR_FULL) / TRUST_FOR_FULL) * SCORE_TRUST;
  const productPoints = input.hasProduct ? SCORE_PRODUCT : 0;

  let askPoints = 0;
  if (ceiling > 0) {
    const share = ask / ceiling;
    if (share <= 0.6) askPoints = SCORE_ASK;
    else if (share <= 1) askPoints = SCORE_ASK - 5;
    else if (share <= 1.2) askPoints = SCORE_ASK - 10;
  }

  const total = evidencePoints + trustPoints + productPoints + askPoints;
  return Math.max(0, Math.min(100, Math.round(total)));
}

/** The lowest ask this investor will hear, in rupees. */
function offerFloor(offer: Offer): number {
  return Math.round(offer.amount * MIN_ASK_SHARE);
}

/**
 * Pitch to the investors. A pitch is refused when the evidence is too thin or
 * the ask is too big for what the player has shown; every refusal says why,
 * in plain English, so the player can improve and try again.
 */
export function pitch(input: PitchInput): PitchResult {
  const evidence = safeAmount(input.evidence);
  const trust = safeAmount(input.trust);
  const ask = safeAmount(input.askAmount);
  const ceiling = askCeiling(evidence, trust, input.hasProduct);
  const score = pitchScore({ evidence, trust, askAmount: ask, hasProduct: input.hasProduct });
  const feedback: string[] = [];

  if (evidence < MIN_EVIDENCE) {
    const missing = MIN_EVIDENCE - evidence;
    feedback.push(
      `You have ${evidence} ${evidence === 1 ? 'fact' : 'facts'} from real conversations. ` +
        `Investors want at least ${MIN_EVIDENCE} before they will listen, so talk to ${missing} more ` +
        'people and ask what they actually do, not what they would buy.',
    );
  }

  if (ask > MAX_ASK) {
    feedback.push(
      `Nobody here can write a cheque that large. The largest cheque on the table is ${rupees(MAX_ASK)}.`,
    );
  } else if (ask > ceiling) {
    feedback.push(
      `You are asking for ${rupees(ask)}, but what you have so far only supports about ${rupees(ceiling)}. ` +
        'Ask for less, or come back with more facts, more trust and a working product.',
    );
  }

  if (ask > 0 && ask < MIN_ASK) {
    feedback.push(
      `An ask of ${rupees(ask)} is too small to be worth an investor's meeting. ` +
        'Come back when you need real money.',
    );
  }

  if (feedback.length > 0) {
    feedback.push(`Your pitch scores ${score} out of 100.`);
    return { accepted: false, offers: [], feedback };
  }

  const offers = OFFERS.filter(
    (offer) => ask >= offerFloor(offer) && ask <= offer.amount,
  );

  feedback.push(`Your pitch scores ${score} out of 100.`);
  for (const offer of offers) {
    feedback.push(
      `${offer.name} is ready to write between ${rupees(offerFloor(offer))} and ${rupees(offer.amount)}.`,
    );
  }
  if (score < 60) {
    feedback.push(
      'You can raise this score: more facts from real people, more of their trust, and a working product to show.',
    );
  }
  feedback.push(
    'Every point of equity you give away is yours to keep forever. ' +
      'Take what you need to reach the next milestone, not the biggest cheque you can get.',
  );

  return { accepted: true, offers: [...offers], feedback };
}

/**
 * Start the business with your own savings. You keep all of the company and
 * you carry all of the risk.
 */
export function bootstrap(cash: number): MoneyState {
  const money = safeAmount(cash);
  return { cash: money, founderPercent: 100, runway: runwayMonths(money) };
}

/**
 * Take an investor's cheque. The cash arrives, the equity goes out, and the
 * founder's share never drops below zero.
 */
export function accept(cash: number, offer: Offer, founderPercent: number): MoneyState {
  if (!offer || !Number.isFinite(offer.amount) || offer.amount < 0) {
    throw new Error('An offer needs a cheque amount of zero rupees or more.');
  }
  if (!Number.isFinite(offer.equityPercent) || offer.equityPercent < 0) {
    throw new Error('An offer needs an equity share of zero percent or more.');
  }
  if (!Number.isFinite(founderPercent)) {
    throw new Error('The founder share must be a real number.');
  }

  const money = safeAmount(cash) + offer.amount;
  const founder = Math.max(0, Math.min(100, founderPercent - offer.equityPercent));
  return { cash: money, founderPercent: founder, runway: runwayMonths(money) };
}
