import { describe, expect, it } from 'vitest';

import type { SectionFrom, SectionMatch } from '@/server/tournaments/bracketGraph';

import { layoutSections } from './sections';

/* Раскладка сетки «до двух поражений» по разделам ✳ (04.12.2026, ENGINE.md «Двойное выбывание»). Сетка 8-2 по
   листу федерации: верхняя 1–7, нижняя 8–12, места 13 (5–6) и 14 (7–8). Колонка — сколько встреч раздела до
   неё по линии победителя; встреча стоит посередине тех, чьих победителей принимает; встречи за места без общей
   линии — отдельные деревья со своей полосой мест. */

const side = (from: SectionFrom) => ({ from, player: null });
const m = (number: number, section: SectionMatch<null>['section'], a: SectionFrom, b: SectionFrom, lo: number, hi: number): SectionMatch<null> => ({
  number, pool: null, section, a: side(a), b: side(b), score1: null, score2: null, winner: null, status: 'pending', at: null, table: null,
  placeLo: lo, placeHi: hi, winnerPlace: null, loserPlace: null,
});
const W = (n: number) => ({ winner: n });
const L = (n: number) => ({ loser: n });

const NET: SectionMatch<null>[] = [
  m(1, 'upper', null, null, 1, 8), m(2, 'upper', null, null, 1, 8), m(3, 'upper', null, null, 1, 8), m(4, 'upper', null, null, 1, 8),
  m(5, 'upper', W(1), W(2), 1, 6), m(6, 'upper', W(3), W(4), 1, 6), m(7, 'upper', W(5), W(6), 1, 2),
  m(8, 'lower', L(1), L(2), 3, 8), m(9, 'lower', L(3), L(4), 3, 8), m(10, 'lower', L(6), W(8), 3, 6), m(11, 'lower', L(5), W(9), 3, 6),
  m(12, 'lower', W(10), W(11), 3, 4), m(13, 'places', L(10), L(11), 5, 6), m(14, 'places', L(8), L(9), 7, 8),
];

describe('layoutSections', () => {
  const out = layoutSections(NET);
  const at = (n: number) => out.flatMap((s) => s.trees.flatMap((t) => t.cells)).find((c) => c.match.number === n)!;

  it('sections in order upper, lower, places; the places trees are separate, each with its band', () => {
    expect(out.map((s) => [s.section, s.trees.length])).toEqual([['upper', 1], ['lower', 1], ['places', 2]]);
    expect(out[2].trees.map((t) => [t.placeLo, t.placeHi])).toEqual([[5, 6], [7, 8]]);
  });

  it('columns follow the winner line: 10 takes the winner of 8 — one column right', () => {
    expect([1, 5, 7].map((n) => at(n).col)).toEqual([0, 1, 2]);
    expect([8, 10, 12].map((n) => at(n).col)).toEqual([0, 1, 2]);
    expect(at(13).col).toBe(0);
  });

  it('a match sits between the winners it takes; with one winner — level with it', () => {
    expect([1, 2, 3, 4].map((n) => at(n).y)).toEqual([0.5, 1.5, 2.5, 3.5]);
    expect([at(5).y, at(6).y, at(7).y]).toEqual([1, 3, 2]);
    expect([at(10).y, at(11).y, at(12).y]).toEqual([0.5, 1.5, 1]);
    expect(out[0].trees[0].rows).toBe(4);
  });

  it('links run from the winner feeding a match, inside the section only', () => {
    expect(out[1].trees[0].links).toEqual([[8, 10], [9, 11], [10, 12], [11, 12]]);
  });
});

/* Пустые встречи не рисуются ✳ (07.12.2026, просьба владельца продукта): проход без соперника на листе 32-1 и
   встречи за места, куда никто не пришёл. Колонка остаётся кругом сетки, пустой первый круг уходит целиком. */
describe('layoutSections with hidden matches', () => {
  const cellsOf = (out: ReturnType<typeof layoutSections<null>>) => out.flatMap((s) => s.trees.flatMap((t) => t.cells));

  it('a hidden pair leaves its winner in its own round; the leaves follow the bracket from the top', () => {
    const out = layoutSections(NET, (x) => x.number === 1 || x.number === 2);
    const at = (n: number) => cellsOf(out).find((c) => c.match.number === n)!;
    expect(at(1)).toBeUndefined();
    expect([5, 3, 4, 6, 7].map((n) => at(n).col)).toEqual([1, 0, 0, 1, 2]);
    expect([5, 3, 4, 6].map((n) => at(n).y)).toEqual([0.5, 1.5, 2.5, 2]);
    expect(out[0].trees[0].links).toEqual([[3, 6], [4, 6], [5, 7], [6, 7]]);
    expect(out[0].trees[0].rows).toBe(3);
  });

  it('a whole empty first round goes away and the columns shift left', () => {
    const out = layoutSections(NET, (x) => x.number <= 4);
    const at = (n: number) => cellsOf(out).find((c) => c.match.number === n)!;
    expect([5, 6, 7].map((n) => at(n).col)).toEqual([0, 0, 1]);
    expect([at(5).y, at(6).y, at(7).y]).toEqual([0.5, 1.5, 1]);
    expect([out[0].trees[0].rows, out[0].trees[0].cols]).toEqual([2, 2]);
  });

  it('a tree with nothing to show is dropped', () => {
    const out = layoutSections(NET, (x) => x.number === 14);
    expect(out[2].trees.map((t) => [t.placeLo, t.placeHi])).toEqual([[5, 6]]);
  });
});
