/**
 * The only place money, counts and dates are formatted or converted (DEC-015, DEC-017).
 * Money is always integer paise from the API.
 */

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const count = new Intl.NumberFormat('en-IN');

/** Paise → "₹1,499.00"; 0 → "Free" (SCREEN-SPECIFICATIONS §8.2). */
export function formatPrice(paise: number): string {
  return paise === 0 ? 'Free' : inr.format(paise / 100);
}

/** Seat and ticket counts with Indian digit grouping ("1,00,000"). */
export function formatCount(n: number): string {
  return count.format(n);
}

/**
 * ISO instant → "Sun, 14 Mar 2027, 7:30 pm IST" in the browser's locale and zone (DEC-017).
 * dateStyle/timeStyle cannot be combined with timeZoneName, hence the explicit fields.
 */
const dateTimeOptions: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
};
const dateTimeFormatters = new Map<string, Intl.DateTimeFormat>();

export function formatDateTime(iso: string, locale?: string): string {
  const key = locale ?? '';
  let formatter = dateTimeFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, dateTimeOptions);
    dateTimeFormatters.set(key, formatter);
  }
  return formatter.format(new Date(iso));
}

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO instant → local "YYYY-MM-DDTHH:mm" for <input type="datetime-local">. */
export function toDateTimeLocal(iso: string): string {
  const d = new Date(iso);
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}`
  );
}

function localDate(day: string, h: number, m: number, s: number, ms: number): Date {
  const [y, mo, d] = day.split('-').map(Number);
  return new Date(y, mo - 1, d, h, m, s, ms);
}

/** "YYYY-MM-DD" (from <input type="date">) → ISO UTC of local 00:00:00.000 that day. */
export function localDayStartIso(day: string): string {
  return localDate(day, 0, 0, 0, 0).toISOString();
}

/** "YYYY-MM-DD" → ISO UTC of local 23:59:59.999 that day (API ranges are inclusive). */
export function localDayEndIso(day: string): string {
  return localDate(day, 23, 59, 59, 999).toISOString();
}

/**
 * Typed rupees ("1499.5") → integer paise (149950) with string arithmetic, so "0.29"
 * becomes 29 and never 28.999…. Returns null for anything that is not a non-negative
 * amount with at most 2 decimals; range checks are left to the form and the API.
 */
export function rupeesToPaise(input: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  const [, rupees, fraction = ''] = match;
  return Number(rupees) * 100 + Number(fraction.padEnd(2, '0'));
}
