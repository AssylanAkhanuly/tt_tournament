import { describe, expect, it } from 'vitest';

import { tableError, tableFinal } from './tablePools';

/* Подгруппы таблицей ✳ (31.12.2026, просьба федерации) — чистая часть: кто из подгруппы куда встаёт в финале. */

const SINGLE = { pools: 4, advance: 2, finalFormat: 'single_elimination' as const, third: true, places: true, lowerFinal: false };

describe('финал после подгрупп таблицей', () => {
  it('пределы: в подгруппе до десяти и больше, чем выходит', () => {
    expect(tableError(41, SINGLE)).not.toBeNull();
    expect(tableError(8, SINGLE)).not.toBeNull();
    expect(tableError(40, SINGLE)).toBeNull();
  });

  it('в финал попадает каждый вышедший и ровно один раз', () => {
    for (const advance of [2, 3, 4, 5, 6]) {
      const { seat } = tableFinal([8, 8, 8, 8], { ...SINGLE, advance });
      const seats = Array.from({ length: 128 }, (_, i) => seat(i + 1)).filter(Boolean).map((s) => JSON.stringify(s));
      expect(seats).toHaveLength(4 * advance);
      expect(new Set(seats).size).toBe(4 * advance);
    }
  });
});
