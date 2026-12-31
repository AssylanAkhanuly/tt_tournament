import { describe, expect, it } from 'vitest';

import { GROUP_SHEET_SIZES, groupSheetRounds } from './groupSheet';

/* Порядок встреч группы по протоколам федерации — чистая часть, по TDD ✳ (07.12.2026, решение владельца продукта:
   «форматы — ровно как в книге»). Спецификация — листы книги docs/refs/setki-minus2-8-48-2026-12-04.xlsx:
   «Ш4» (группа из четырёх, столбцы C:D строк 7…12, туры — столбец BK) и «Ш6» / «Лист3» (группа из шести, столбец
   AD строк 3…17; туры по три встречи). Первая цифра пары — левый игрок, как на листе. */

const SHEET_4 = [
  [[1, 3], [2, 4]],
  [[1, 4], [2, 3]],
  [[1, 2], [3, 4]],
];
const SHEET_6 = [
  [[2, 4], [1, 5], [3, 6]],
  [[4, 1], [6, 2], [5, 3]],
  [[1, 3], [2, 5], [4, 6]],
  [[3, 2], [6, 1], [5, 4]],
  [[1, 2], [3, 4], [5, 6]],
];

describe('group order follows the federation protocols Ш4 and Ш6', () => {
  it('groups are 4 to 10', () => {
    expect([...GROUP_SHEET_SIZES]).toEqual([4, 5, 6, 7, 8, 9, 10]);
    expect(() => groupSheetRounds([1, 2, 3], 3)).toThrow(/от 4 до 10/);
    expect(() => groupSheetRounds([1, 2, 3], 11)).toThrow(/от 4 до 10/);
  });

  it('nobody plays twice in a round, an odd size plays the next even sheet', () => {
    for (const size of GROUP_SHEET_SIZES) {
      const rounds = groupSheetRounds(Array.from({ length: size }, (_, i) => i + 1), size);
      expect(rounds).toHaveLength(size % 2 ? size : size - 1);
      for (const r of rounds) expect(new Set(r.flat()).size).toBe(r.length * 2);
    }
  });

  it('a full group of 4 plays the Ш4 order', () => {
    expect(groupSheetRounds([1, 2, 3, 4], 4)).toEqual(SHEET_4);
  });

  it('a full group of 6 plays the Ш6 order', () => {
    expect(groupSheetRounds([1, 2, 3, 4, 5, 6], 6)).toEqual(SHEET_6);
  });

  it('players stand on positions in the given order', () => {
    expect(groupSheetRounds(['a', 'b', 'c', 'd'], 4)[0]).toEqual([['a', 'c'], ['b', 'd']]);
  });

  it('every pair meets exactly once', () => {
    for (const size of GROUP_SHEET_SIZES) {
      const pairs = groupSheetRounds(Array.from({ length: size }, (_, i) => i + 1), size).flat().map(([a, b]) => [a, b].sort().join('-'));
      expect(new Set(pairs).size).toBe((size * (size - 1)) / 2);
      expect(pairs).toHaveLength((size * (size - 1)) / 2);
    }
  });

  it('a short group (fewer players than the sheet) skips meetings with empty positions, rounds stay', () => {
    // Группа из шести, в которой пятеро: позиция 6 пуста — без её встреч, туров по-прежнему пять.
    const rounds = groupSheetRounds([1, 2, 3, 4, 5], 6);
    expect(rounds).toEqual(SHEET_6.map((r) => r.filter(([a, b]) => a !== 6 && b !== 6)));
    expect(rounds.flat()).toHaveLength(10);
  });

  it('more players than the sheet — refused', () => {
    expect(() => groupSheetRounds([1, 2, 3, 4, 5], 4)).toThrow();
  });
});
