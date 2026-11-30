import { describe, expect, it } from 'vitest';

import {
  DEFAULT_RULES as RULES, movements, noShowResult, rubberOrder, RubberError, rubberPlays, seasonOutcome, standings, teamMatchResult, type PlayedMatch,
} from './engine';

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

/* Итоги сезона ✳ (30.11.2026, LEAGUE.md «Итоги сезона») — по TDD: кто куда переходит и в лигу какого
   уровня. Таблицы дивизионов уже упорядочены по местам (`standings`). */
describe('season outcome', () => {
  const div = (id: string, level: number, table: string[], gender = 'm') => ({ id, gender, level, table });
  const moves = (o: ReturnType<typeof seasonOutcome<string>>) => Object.fromEntries(o.map((r) => [r.team, [r.movement, r.nextLevel]]));

  it('two up from the second league, two down from the Superleague', () => {
    const o = seasonOutcome([div('S', 1, ['T1', 'T2', 'T3', 'T4']), div('L2', 2, ['U1', 'U2', 'U3', 'U4'])], RULES);
    expect(moves(o)).toEqual({
      T1: ['stay', 1], T2: ['stay', 1], T3: ['down', 2], T4: ['down', 2],
      U1: ['up', 1], U2: ['up', 1], U3: ['stay', 2], U4: ['stay', 2],
    });
    expect(o.filter((r) => r.division === 'L2').map((r) => r.place)).toEqual([1, 2, 3, 4]);
  });

  it('men and women are separate draws: a single women league stays put', () => {
    const o = seasonOutcome([div('S', 1, ['T1', 'T2']), div('L2', 2, ['U1', 'U2']), div('W', 1, ['W1', 'W2', 'W3'], 'f')], RULES);
    expect(o.filter((r) => r.division === 'W').every((r) => r.movement === 'stay' && r.nextLevel === 1)).toBe(true);
  });

  it('a promoted team is never relegated in a small middle league', () => {
    const o = seasonOutcome([div('S', 1, ['A', 'B', 'C', 'D']), div('L2', 2, ['M1', 'M2', 'M3']), div('L3', 3, ['Z1', 'Z2', 'Z3', 'Z4'])], RULES);
    const m = moves(o);
    expect([m.M1, m.M2, m.M3]).toEqual([['up', 1], ['up', 1], ['down', 3]]);
  });

  it('skips a missing level: down from 1 goes to the next league that exists', () => {
    const m = moves(seasonOutcome([div('S', 1, ['A', 'B', 'C']), div('L3', 3, ['Z1', 'Z2', 'Z3'])], { ...RULES, promote: 1, relegate: 1 }));
    expect([m.C, m.Z1]).toEqual([['down', 3], ['up', 1]]);
  });

  it('the numbers are settings: nobody down when relegate is 0', () => {
    const o = seasonOutcome([div('S', 1, ['A', 'B', 'C', 'D']), div('L2', 2, ['M1', 'M2', 'M3', 'M4'])], { ...RULES, relegate: 0, promote: 1 });
    expect(o.filter((r) => r.movement === 'down')).toEqual([]);
    expect(o.filter((r) => r.movement === 'up').map((r) => r.team)).toEqual(['M1']);
  });
});

/* Личные встречи → матчи одиночного разряда для рейтинга ✳ (30.11.2026, LEAGUE.md «Личные встречи в
   рейтинг»): игроки по расстановке и порядку встреч, неявка и несыгранные — не матчи (п. 14.3, 16.3). */
describe('rubber plays', () => {
  const m = (rubbers: [number, number][], noShow: 'a' | 'b' | null = null) => ({ lineupA: ['a1', 'a2', 'a3'], lineupB: ['b1', 'b2', 'b3'], rubbers, noShow });

  it('maps each played rubber to the two players of its pair', () => {
    expect(rubberPlays(m([[3, 1], [1, 3], [3, 2], [3, 0]]), RULES)).toEqual([
      { a: 'a1', b: 'b1', games: [3, 1] },
      { a: 'a2', b: 'b2', games: [1, 3] },
      { a: 'a3', b: 'b3', games: [3, 2] },
      { a: 'a1', b: 'b2', games: [3, 0] },
    ]);
  });

  it('a no-show gives no rating matches', () => {
    expect(rubberPlays(m([], 'a'), RULES)).toEqual([]);
  });

  it('follows the order from the rules', () => {
    expect(rubberPlays(m([[3, 0]]), { ...RULES, order: 'C-Y' })).toEqual([{ a: 'a3', b: 'b2', games: [3, 0] }]);
  });
});
