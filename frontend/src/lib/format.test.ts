import { describe, expect, it } from 'vitest';
import {
  formatCount,
  formatDateTime,
  formatPrice,
  localDayEndIso,
  localDayStartIso,
  rupeesToPaise,
  toDateTimeLocal,
} from './format';

describe('formatPrice (TC-UNIT-UI-03)', () => {
  it('formats paise as INR with two decimals', () => {
    expect(formatPrice(149900)).toBe('₹1,499.00');
  });

  it('uses Indian digit grouping', () => {
    expect(formatPrice(10_000_000)).toBe('₹1,00,000.00');
  });

  it('renders zero as Free', () => {
    expect(formatPrice(0)).toBe('Free');
  });

  it('formats the largest possible booking total (10^12 paise) exactly', () => {
    expect(formatPrice(1_000_000_000_000)).toBe('₹10,00,00,00,000.00');
  });

  it('keeps single paise exact', () => {
    expect(formatPrice(29)).toBe('₹0.29');
    expect(formatPrice(149950)).toBe('₹1,499.50');
  });
});

describe('formatCount', () => {
  it('formats counts with Indian digit grouping', () => {
    expect(formatCount(100000)).toBe('1,00,000');
    expect(formatCount(34)).toBe('34');
  });
});

// Vitest runs with TZ=Asia/Kolkata (vitest.config.ts).
describe('formatDateTime (TC-UNIT-UI-06)', () => {
  it('formats in the local zone with the zone abbreviation (en-IN)', () => {
    // ICU versions differ on the comma after the month; the content is what matters.
    expect(formatDateTime('2027-03-14T14:00:00.000Z', 'en-IN')).toMatch(
      /^Sun, 14 Mar,? 2027, 7:30\spm IST$/,
    );
  });

  it('uses the browser locale by default and always names the zone', () => {
    expect(formatDateTime('2027-03-14T14:00:00.000Z')).toMatch(/(IST|GMT\+5:30)$/);
  });
});

describe('toDateTimeLocal', () => {
  it('converts an ISO instant to a local datetime-local value (minute precision)', () => {
    expect(toDateTimeLocal('2027-03-14T14:00:00.000Z')).toBe('2027-03-14T19:30');
  });

  it('round-trips through new Date(value).toISOString()', () => {
    const iso = '2027-01-16T14:05:00.000Z';
    expect(new Date(toDateTimeLocal(iso)).toISOString()).toBe(iso);
  });
});

describe('local day bounds (TC-UNIT-UI-05, DEC-061)', () => {
  it('converts the local start of a day to ISO UTC', () => {
    expect(localDayStartIso('2027-03-14')).toBe('2027-03-13T18:30:00.000Z');
  });

  it('converts the local end of a day (23:59:59.999) to ISO UTC', () => {
    expect(localDayEndIso('2027-03-14')).toBe('2027-03-14T18:29:59.999Z');
  });
});

describe('rupeesToPaise (TC-UNIT-UI-04)', () => {
  it.each([
    ['0.29', 29],
    ['1499', 149900],
    ['1499.5', 149950],
    ['1000.50', 100050],
    ['0', 0],
    [' 1499.00 ', 149900],
  ])('converts %j to %i paise without float artefacts', (input, paise) => {
    expect(rupeesToPaise(input)).toBe(paise);
  });

  it.each(['1499.999', '0.001'])('rejects more than 2 decimals (%j)', (input) => {
    expect(rupeesToPaise(input)).toBeNull();
  });

  it.each(['', '  ', 'abc', '-1', '1e3', '1,499', '.', '12.'])(
    'rejects input that is not a plain amount (%j)',
    (input) => {
      expect(rupeesToPaise(input)).toBeNull();
    },
  );
});
