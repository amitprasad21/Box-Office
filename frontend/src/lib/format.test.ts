import { describe, expect, it } from 'vitest';
import { formatCount, formatPrice } from './format';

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
