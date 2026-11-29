import { describe, expect, it } from 'vitest';

import { DEFAULT_RULES as RULES, movements, noShowResult, rubberOrder, RubberError, standings, teamMatchResult, type PlayedMatch } from './engine';

/* Перенос back/league/tests/test_engine.py ✳ (29.11.2026) — движок Лиги по TDD: порядок встреч, счёт
   командной встречи до трёх побед, таблица с тай-брейками, переходы между лигами. */

describe('rubber order', () => {
  it('Swaythling order by default', () => {
    expect(rubberOrder(RULES)).toEqual([[0, 0], [1, 1], [2, 2], [0, 1], [1, 0]]);
  });
  it('the order is a setting', () => {
    expect(rubberOrder({ order: 'A-X,B-Y' })).toEqual([[0, 0], [1, 1]]);
  });
});

describe('team match score', () => {
  it('ends on the third win', () => {
    const r = teamMatchResult([[3, 1], [3, 0], [3, 2]], RULES);
    expect([r.rubbersA, r.rubbersB, r.winner, r.finished]).toEqual([3, 0, 'a', true]);
  });
  it('goes to the fifth rubber', () => {
    const r = teamMatchResult([[3, 1], [0, 3], [3, 2], [1, 3], [3, 0]], RULES);
    expect([r.rubbersA, r.rubbersB, r.winner, r.gamesA, r.gamesB]).toEqual([3, 2, 'a', 10, 9]);
  });
  it('an unfinished match has no winner', () => {
    const r = teamMatchResult([[3, 1], [0, 3]], RULES);
    expect([r.finished, r.winner]).toEqual([false, null]);
  });
  it('a rubber after the decision is refused', () => {
    expect(() => teamMatchResult([[3, 0], [3, 0], [3, 0], [0, 3]], RULES)).toThrow(RubberError);
  });
  it.each([[[3, 3]], [[2, 1]], [[4, 0]], [[3, -1]]] as [[number, number]][])('a rubber score must be won to three: %j', (score) => {
    expect(() => teamMatchResult([score], RULES)).toThrow(RubberError);
  });
  it('a no-show is a technical 0:3', () => {
    const r = noShowResult('b', RULES);
    expect([r.rubbersA, r.rubbersB, r.winner, r.noShow]).toEqual([3, 0, 'a', 'b']);
  });
});

const match = (a: string, b: string, rubbers: [number, number][], noShow: 'a' | 'b' | null = null): PlayedMatch<string> => ({ teamA: a, teamB: b, rubbers, noShow });
const by = <T extends { team: string }>(rows: T[]) => Object.fromEntries(rows.map((r) => [r.team, r]));

describe('division table', () => {
  it('points: win two, loss one, no-show zero', () => {
    const rows = by(standings(['A', 'B', 'C'], [match('A', 'B', [[3, 0], [3, 0], [3, 0]]), match('C', 'A', [], 'b')], RULES));
    expect([rows.A.points, rows.B.points, rows.C.points]).toEqual([2, 1, 2]);
    expect([rows.A.won, rows.A.lost, rows.A.noShows]).toEqual([1, 1, 1]);
    expect([rows.C.rubbersFor, rows.C.rubbersAgainst]).toEqual([3, 0]);
  });

  it('three tied teams — mini-table equal too, rubber difference decides', () => {
    const rows = standings(['A', 'B', 'C'], [
      match('A', 'B', [[3, 2], [2, 3], [3, 2], [2, 3], [3, 2]]),
      match('B', 'C', [[3, 0], [3, 0], [3, 0]]),
      match('C', 'A', [[3, 0], [3, 0], [3, 0]]),
    ], RULES);
    expect(rows.map((r) => r.points)).toEqual([3, 3, 3]);
    expect(rows.map((r) => r.team)).toEqual(['B', 'C', 'A']);
    expect(rows.map((r) => r.place)).toEqual([1, 2, 3]);
  });

  it('head-to-head between two tied teams beats the rubber difference', () => {
    const rows = standings(['A', 'B', 'C', 'D'], [
      match('A', 'B', [[3, 2], [2, 3], [3, 2], [2, 3], [3, 2]]),
      match('B', 'C', [[3, 0], [3, 0], [3, 0]]),
      match('A', 'D', [[0, 3], [0, 3], [0, 3]]),
    ], RULES);
    const order = rows.map((r) => r.team);
    expect(by(rows).A.points).toBe(by(rows).B.points);
    expect(order.indexOf('A')).toBeLessThan(order.indexOf('B'));
  });

  it('then rubber, then games difference', () => {
    const rows = standings(['A', 'B'], [
      match('A', 'B', [[3, 0], [0, 3], [3, 0], [0, 3], [3, 1]]),
      match('B', 'A', [[3, 0], [0, 3], [3, 0], [0, 3], [3, 2]]),
    ], RULES);
    expect(rows.map((r) => r.team)).toEqual(['A', 'B']);
  });

  it('unfinished matches do not count', () => {
    expect(standings(['A', 'B'], [match('A', 'B', [[3, 0]])], RULES).every((r) => r.played === 0 && r.points === 0)).toBe(true);
  });
});

describe('movements', () => {
  it('two up, two down', () => {
    expect(movements(['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'], RULES, { topDivision: false, bottomDivision: false })).toEqual([['T1', 'T2'], ['T7', 'T8']]);
  });
  it('no promotion from the top, no relegation from the bottom', () => {
    const t = ['T1', 'T2', 'T3', 'T4'];
    expect(movements(t, RULES, { topDivision: true, bottomDivision: false })).toEqual([[], ['T3', 'T4']]);
    expect(movements(t, RULES, { topDivision: false, bottomDivision: true })).toEqual([['T1', 'T2'], []]);
  });
});
