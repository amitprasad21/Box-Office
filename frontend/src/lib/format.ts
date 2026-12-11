/**
 * The only place money, counts and dates are formatted or converted (DEC-015, DEC-017).
 * Money is always integer paise from the API.
 */

/** Paise → "₹1,499.00"; 0 → "Free" (SCREEN-SPECIFICATIONS §8.2). */
export function formatPrice(paise: number): string {
  if (paise === 0) return 'Free';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100);
}

/** Seat and ticket counts with Indian digit grouping ("1,00,000"). */
export function formatCount(n: number): string {
  return new Intl.NumberFormat('en-IN').format(n);
}
