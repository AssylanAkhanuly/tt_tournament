import { describe, expect, it } from 'vitest';

import { fromCents, quantize, toCents } from './decimal';

/* Десятичные значения ✳ (29.11.2026) — как Decimal(str(x)).quantize() Python. */

describe('decimal', () => {
  it('quantizes from the shortest repr with half-even', () => {
    expect(quantize(0.345)).toBe('0.34'); // кратчайшая запись 0.345 → ровно половина → к чётному
    expect(quantize(0.355)).toBe('0.36');
    expect(quantize(2.675)).toBe('2.68');
    expect(quantize(-0.125)).toBe('-0.12');
    expect(quantize(1)).toBe('1.00');
    expect(quantize(0.123456, 4)).toBe('0.1235');
    expect(quantize(1e-7, 4)).toBe('0.0000');
    expect(quantize(-0.001)).toBe('0.00');
    expect(quantize(0.6, 3)).toBe('0.600');
  });

  it('cents round-trip', () => {
    expect(toCents('82.01')).toBe(8201);
    expect(toCents('-0.30')).toBe(-30);
    expect(fromCents(8201)).toBe('82.01');
    expect(fromCents(-5)).toBe('-0.05');
    expect(fromCents(0)).toBe('0.00');
  });
});
