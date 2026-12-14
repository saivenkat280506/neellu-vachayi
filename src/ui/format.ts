/** Indian rupee amounts, written the way they are written in India. */
const RUPEE = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

/** Format a plain rupee amount, e.g. 15000 -> "₹15,000". */
export function formatRupees(amount: number): string {
  return RUPEE.format(amount);
}
