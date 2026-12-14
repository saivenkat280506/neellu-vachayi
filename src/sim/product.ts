/**
 * Chapter 4: choosing a lunch box supplier.
 *
 * Pure rules only: no DOM, no three.js. All money is in rupees. The supplier
 * names, prices, leak rates and delivery times are invented for this game.
 */

export interface Supplier {
  id: string;
  name: string;
  /** What one lunch box costs us, in rupees. */
  unitCost: number;
  /** Share of boxes expected to come back, from 0 to 1. */
  leakRate: number;
  /** Smallest order we can place, in boxes. */
  minOrder: number;
  /** Days from placing an order to delivery. */
  deliveryDays: number;
}

/** What we pay to ship one returned box back, in rupees. */
export const RETURN_SHIPPING = 60;

export const SUPPLIERS: readonly Supplier[] = [
  {
    id: 'sundar',
    name: 'Sundar Steel & Seal',
    unitCost: 95,
    leakRate: 0.18,
    minOrder: 20,
    deliveryDays: 3,
  },
  {
    id: 'kaveri',
    name: 'Kaveri Insulated Works',
    unitCost: 120,
    leakRate: 0.1,
    minOrder: 30,
    deliveryDays: 2,
  },
  {
    id: 'narmada',
    name: 'Narmada Moulds',
    unitCost: 140,
    leakRate: 0.05,
    minOrder: 50,
    deliveryDays: 7,
  },
];

const RUPEES = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

function rupees(amount: number): string {
  return `₹${RUPEES.format(Math.round(amount))}`;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function supplierById(id: string): Supplier {
  const supplier = SUPPLIERS.find((item) => item.id === id);
  if (!supplier) throw new Error(`Unknown supplier: ${id}`);
  return supplier;
}

function checkUnits(units: number): void {
  if (!Number.isInteger(units) || units < 0) {
    throw new Error(`Order size must be a whole number of boxes, got ${units}.`);
  }
}

function returnsFor(supplier: Supplier, units: number): number {
  return round2(units * supplier.leakRate);
}

function marginFor(supplier: Supplier, units: number, price: number): number {
  const returns = returnsFor(supplier, units);
  return round2(units * price - supplier.unitCost * units - returns * (price + RETURN_SHIPPING));
}

/** What we pay the supplier for `units` boxes. */
export function orderCost(id: string, units: number): number {
  const supplier = supplierById(id);
  checkUnits(units);
  return supplier.unitCost * units;
}

/** Average number of boxes we expect to come back; it may be fractional. */
export function expectedReturns(id: string, units: number): number {
  const supplier = supplierById(id);
  checkUnits(units);
  return returnsFor(supplier, units);
}

/**
 * Money left after selling `units` boxes at `price` each, minus the order,
 * refunds and return shipping. A negative number means the order loses money.
 */
export function margin(id: string, units: number, price: number): number {
  const supplier = supplierById(id);
  checkUnits(units);
  return marginFor(supplier, units, price);
}

/**
 * Plain English warnings for a planned order. An empty list means the order
 * passes the checks we know about; it is not a promise of profit.
 */
export function advice(id: string, units: number, price: number, savings: number): string[] {
  const supplier = supplierById(id);
  checkUnits(units);
  const cost = supplier.unitCost * units;
  const warnings: string[] = [];

  if (units < supplier.minOrder) {
    warnings.push(
      `${supplier.name} needs a minimum order of ${supplier.minOrder} boxes. You have chosen ${units}.`,
    );
  }

  if (cost > savings / 2) {
    warnings.push(
      `This order costs ${rupees(cost)}, more than half of your ${rupees(savings)} savings. Keep some money for surprises.`,
    );
  }

  const profit = marginFor(supplier, units, price);
  if (profit < 0) {
    warnings.push(
      `At ${rupees(price)} a box you would lose about ${rupees(Math.abs(profit))} after refunds and return shipping.`,
    );
  }

  return warnings;
}
