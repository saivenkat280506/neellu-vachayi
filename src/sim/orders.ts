/**
 * Chapter 6: selling lunch boxes week by week.
 *
 * Pure rules only: no DOM, no three.js, no randomness. All prices, demand
 * figures and costs are invented teaching examples, not real market data.
 */

export interface DemandInput {
  /** Selling price for one lunch box, in rupees. */
  price: number;
  /** Facts the founder has gathered; more evidence brings more buyers. */
  evidence: number;
  /** How much people believe in the founder; more trust brings more buyers. */
  trust: number;
  /** Week number, starting at 1. */
  week: number;
}

export interface WeekResult {
  /** Boxes sold this week. */
  sold: number;
  /** Sales lost because the stock ran out. */
  missed: number;
  /** Boxes still on the shelf after the week. */
  left: number;
  /** Money taken from customers, in rupees. */
  revenue: number;
  /** Unit cost of the boxes sold plus packing and shipping, in rupees. */
  cost: number;
  /** Revenue minus cost, in rupees. Negative means the week lost money. */
  profit: number;
}

/** Fixed cost of packing and shipping for one week, in rupees. */
export const PACK_AND_SHIP = 60;

const BASE_DEMAND = 40;
const REFERENCE_PRICE = 120;
const PRICE_RANGE = 200;
const WEEK_FACTORS = [1, 1.1, 0.95, 1.05, 0.9] as const;

const RUPEES = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

function rupees(amount: number): string {
  return `₹${RUPEES.format(Math.round(amount))}`;
}

function count(value: number, one: string, many: string): string {
  return `${value} ${value === 1 ? one : many}`;
}

function nonNegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function wholeUnits(value: number): number {
  return Math.floor(nonNegative(value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * How many boxes people want in a given week.
 *
 * At the reference price of ₹120, with no evidence or trust, the town wants
 * 40 boxes. Demand falls steadily as the price rises and reaches zero at
 * ₹320. Each point of evidence adds 6% and each point of trust adds 4%.
 * A repeating five-week pattern adds a little seasonal variation. The answer
 * is always a whole, non-negative number and never uses randomness.
 */
export function demand({ price, evidence, trust, week }: DemandInput): number {
  const safePrice = nonNegative(price);
  const safeEvidence = nonNegative(evidence);
  const safeTrust = nonNegative(trust);
  const safeWeek = Math.max(1, wholeUnits(week));
  const weekIndex = (safeWeek - 1) % WEEK_FACTORS.length;
  const weekFactor = WEEK_FACTORS[weekIndex]!;

  const priceFactor = Math.max(0, 1 - (safePrice - REFERENCE_PRICE) / PRICE_RANGE);
  const reputation = 1 + safeEvidence * 0.06 + safeTrust * 0.04;

  return Math.max(0, Math.round(BASE_DEMAND * priceFactor * reputation * weekFactor));
}

/**
 * Sell one week's stock at `price`.
 *
 * Boxes that are not sold stay in `left` for next week; boxes people wanted
 * but could not buy are counted in `missed`. Cost covers the unit cost of the
 * boxes actually sold plus the fixed packing and shipping charge, so leftover
 * stock is not charged twice when it is offered again next week.
 */
export function sellWeek(
  stock: number,
  demandUnits: number,
  price: number,
  unitCost: number,
): WeekResult {
  const safeStock = wholeUnits(stock);
  const safeDemand = wholeUnits(demandUnits);
  const safePrice = nonNegative(price);
  const safeUnitCost = nonNegative(unitCost);

  const sold = Math.min(safeStock, safeDemand);
  const missed = Math.max(0, safeDemand - safeStock);
  const left = Math.max(0, safeStock - safeDemand);
  const revenue = round2(sold * safePrice);
  const cost = round2(sold * safeUnitCost + PACK_AND_SHIP);
  const profit = round2(revenue - cost);

  return { sold, missed, left, revenue, cost, profit };
}

/**
 * Plain English warnings about a week's result. An empty list means no
 * warning applies; it is not a promise that the business is healthy.
 */
export function advice(result: WeekResult): string[] {
  const warnings: string[] = [];

  if (result.missed > 0) {
    warnings.push(
      `You ran out of stock and missed ${count(result.missed, 'sale', 'sales')}. Order more boxes next week.`,
    );
  }

  // Half or more of the stock still on the shelf counts as a large leftover.
  if (result.left > 0 && result.left >= result.sold) {
    warnings.push(
      `You have a large leftover stock of ${count(result.left, 'box', 'boxes')}. That is money sitting on a shelf; order fewer next week or lower the price.`,
    );
  }

  if (result.profit < 0) {
    warnings.push(
      `You are losing money this week: ${rupees(Math.abs(result.profit))} down after costs. Raise the price, cut costs, or sell more.`,
    );
  }

  return warnings;
}
