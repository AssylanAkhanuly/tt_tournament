import { describe, expect, it } from 'vitest';

import {
  activityStatus, ageCategory, applyNoShow, DEFAULT_PARAMS, expectedScore, fromIttfPosition, fromLegacyRating,
  matchDelta, newPlayerRating, noShowPenalty, params, prizeFactor, runSeries,
  type LabMatch, type LabPlayer, type LabTournament, type Params,
} from './engine';

/* Спецификация движка Национального рейтинга ✳ (перенос back/rating/tests/test_engine.py один в один,
   29.11.2026). Источник — Положение о Национальном рейтинге (проект 28.08.2026), пункты — в названиях. */

const BASE = { d: 15, k: 0.6, c: 1.0, p: 1.0, maxDelta: 1.0 };

describe('expected score E (п. 9.3)', () => {
  it('equal ratings give one half', () => expect(expectedScore(20, 20, 15)).toBeCloseTo(0.5));
  it('both expectations sum to one', () => expect(expectedScore(40, 12, 15) + expectedScore(12, 40, 15)).toBeCloseTo(1));
  it('a gap of exactly D gives the weaker one eleventh', () => {
    expect(expectedScore(20, 35, 15)).toBeCloseTo(1 / 11);
    expect(expectedScore(35, 20, 15)).toBeCloseTo(10 / 11);
  });
  it('a stronger opponent lowers the expectation', () => {
    expect(expectedScore(30, 20, 15)).toBeGreaterThan(expectedScore(30, 30, 15));
    expect(expectedScore(30, 30, 15)).toBeGreaterThan(expectedScore(30, 45, 15));
  });
  it('a wider scale pulls towards equality', () => {
    const narrow = expectedScore(30, 45, 10);
    const wide = expectedScore(30, 45, 40);
    expect(narrow).toBeLessThan(wide);
    expect(wide).toBeLessThan(0.5);
  });
});

describe('match delta (п. 9.2, п. 12)', () => {
  const d = (o: Partial<typeof BASE> & { rating: number; opponent: number; won: boolean }) => matchDelta({ ...BASE, ...o });
  it('multiplies P × K × C by the result difference', () => {
    expect(d({ rating: 20, opponent: 20, won: true })).toBeCloseTo(0.3);
    expect(d({ rating: 20, opponent: 20, won: false })).toBeCloseTo(-0.3);
  });
  it('a win over a stronger opponent weighs more', () => {
    expect(d({ rating: 20, opponent: 45, won: true })).toBeGreaterThan(d({ rating: 20, opponent: 5, won: true }));
    expect(d({ rating: 20, opponent: 5, won: true })).toBeGreaterThan(0);
  });
  it('a loss to a weaker opponent hurts more', () => {
    expect(d({ rating: 45, opponent: 20, won: false })).toBeLessThan(d({ rating: 45, opponent: 60, won: false }));
    expect(d({ rating: 45, opponent: 60, won: false })).toBeLessThan(0);
  });
  it('the level coefficient multiplies', () => {
    expect(d({ rating: 20, opponent: 20, won: true, c: 1.2 })).toBeCloseTo(0.36);
    expect(d({ rating: 20, opponent: 20, won: true, c: 0.6 })).toBeCloseTo(0.18);
  });
  it('the place coefficient multiplies', () => expect(d({ rating: 20, opponent: 20, won: true, p: 1.2 })).toBeCloseTo(0.36));
  it('the cap cuts both growth and fall', () => {
    expect(d({ rating: 20, opponent: 45, won: true, k: 5, maxDelta: 0.5 })).toBeCloseTo(0.5);
    expect(d({ rating: 45, opponent: 20, won: false, k: 5, maxDelta: 0.5 })).toBeCloseTo(-0.5);
  });
  it('a zero cap means no cap', () => expect(d({ rating: 20, opponent: 45, won: true, k: 5, maxDelta: 0 })).toBeGreaterThan(4));
});

describe('place coefficient P (п. 10)', () => {
  it('the scale from the Положение', () => {
    expect(prizeFactor(1, DEFAULT_PARAMS)).toBe(1.2);
    expect(prizeFactor(2, DEFAULT_PARAMS)).toBe(1.15);
    expect(prizeFactor(3, DEFAULT_PARAMS)).toBe(1.1);
  });
  it('fourth place and lower get none', () => {
    expect(prizeFactor(4, DEFAULT_PARAMS)).toBe(1.0);
    expect(prizeFactor(17, DEFAULT_PARAMS)).toBe(1.0);
    expect(prizeFactor(null, DEFAULT_PARAMS)).toBe(1.0);
  });
  it('without a third-place match there are two bronzes (п. 10.4)', () => {
    expect(prizeFactor(3, DEFAULT_PARAMS, true)).toBe(1.1);
    expect(prizeFactor(4, DEFAULT_PARAMS, true)).toBe(1.1);
    expect(prizeFactor(5, DEFAULT_PARAMS, true)).toBe(1.0);
  });
});

describe('start values (п. 6.1, 6.3, 17)', () => {
  it('a new athlete starts at one', () => expect(newPlayerRating()).toBe(1.0));
  it('a legacy value carries over one to one', () => {
    expect(fromLegacyRating(40)).toBe(40);
    expect(fromLegacyRating(82)).toBe(82);
  });
  it('ITTF conversion reproduces all three examples of п. 17.12', () => {
    expect(fromIttfPosition(100, 90, 10)).toBe(43.95);
    expect(fromIttfPosition(50, 90, 10)).toBe(50.88);
    expect(fromIttfPosition(500, 90, 10)).toBe(27.85);
  });
  it('world number one gets the upper bound', () => expect(fromIttfPosition(1, 90, 10)).toBe(90));
  it('the ITTF start never drops below one', () => expect(fromIttfPosition(10000, 90, 10)).toBe(1));
});

describe('no-show (п. 15.4–15.6, 15.15)', () => {
  it('penalty sizes', () => {
    expect([1, 2, 3, 7].map(noShowPenalty)).toEqual([0.2, 0.3, 0.5, 0.5]);
  });
  it('is applied to the rating', () => {
    expect(applyNoShow(20, 1)).toBe(19.8);
    expect(applyNoShow(20, 3)).toBe(19.5);
  });
  it('never goes negative', () => {
    expect(applyNoShow(0.1, 1)).toBe(0);
    expect(applyNoShow(0, 3)).toBe(0);
  });
});

describe('inactivity (п. 18) and age steps (п. 7.4)', () => {
  const NOW = '2026-09-10';
  const ago = (n: number) => {
    const total = 2026 * 12 + 8 - n;
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-10`;
  };
  it('active below 24 months', () => expect(activityStatus(ago(23), NOW).status).toBe('active'));
  it('inactive from 24 months, rating kept', () => expect(activityStatus(ago(24), NOW)).toMatchObject({ status: 'inactive', ratingKept: true }));
  it('can come back with the rating up to 60 months', () => expect(activityStatus(ago(59), NOW)).toMatchObject({ status: 'inactive', ratingKept: true }));
  it('void after 60 months', () => expect(activityStatus(ago(60), NOW)).toMatchObject({ status: 'void', ratingKept: false }));
  it('no matches at all is its own status', () => expect(activityStatus(null, NOW).status).toBe('no_matches'));
  it('age steps', () => {
    expect([2016, 2014, 2012, 2010, 2008, 2006, 2000].map((y) => ageCategory(2026, y))).toEqual(['U11', 'U13', 'U15', 'U17', 'U19', 'U21', null]);
  });
  it('steps move with the competition year', () => {
    expect(ageCategory(2026, 2012)).toBe('U15');
    expect(ageCategory(2027, 2012)).toBe('U17');
    expect(ageCategory(2026, 2011)).toBe('U17'); // ⚠ порог по правилу ITTF, в Положении его нет
  });
});

const player = (id: string, start: number, origin = 'legacy', played = 0): LabPlayer => ({ id, name: id, origin, start, played });
const match = (id: string, a: string, b: string, games: [number, number] = [3, 1], tournament = 't1'): LabMatch => ({ id, tournament, a, b, games });
const tournament = (level = 'republic', places: Record<string, number> = {}, noThirdPlaceMatch = false): LabTournament =>
  ({ id: 't1', name: 'Чемпионат РК', level, places, noThirdPlaceMatch });
const p = (o: Partial<Params> = {}) => params(o);
const row = (r: ReturnType<typeof runSeries>, id: string) => r.table.find((x) => x.id === id)!;

describe('series run (п. 8, 9, 11, 20)', () => {
  it('the winner rises and the loser falls by the same amount', () => {
    const r = runSeries([player('A', 20), player('B', 20)], [tournament()], [match('m1', 'A', 'B')], p());
    expect(row(r, 'A').rating).toBeGreaterThan(20);
    expect(row(r, 'B').rating).toBeLessThan(20);
    expect(row(r, 'A').rating - 20).toBeCloseTo(20 - row(r, 'B').rating);
  });

  it('in the history before plus delta equals after', () => {
    const r = runSeries([player('A', 20), player('B', 31)], [tournament()], [match('m1', 'A', 'B'), match('m2', 'B', 'A', [3, 2])], p());
    expect(r.history).toHaveLength(4);
    for (const h of r.history) {
      expect(h.before + h.delta).toBeCloseTo(h.after);
      expect(h.after).toBe(Math.round(h.after * 100) / 100);
    }
  });

  it('the score is recorded but does not change the size of the delta', () => {
    const common = [[player('A', 20), player('B', 20)], [tournament()]] as const;
    const dry = runSeries([...common[0]], [...common[1]], [match('m1', 'A', 'B', [3, 0])], p());
    const five = runSeries([...common[0]], [...common[1]], [match('m1', 'A', 'B', [3, 2])], p());
    expect(dry.history[0].score).toBe('3:0');
    expect(five.history[0].score).toBe('3:2');
    expect(dry.table[0].rating).toBe(five.table[0].rating);
  });

  it('the competition level multiplies the delta', () => {
    const run = (level: string) => runSeries([player('A', 20), player('B', 20)], [tournament(level)], [match('m1', 'A', 'B')], p()).history[0].delta;
    expect(Math.abs(run('top') - run('republic') * 1.2)).toBeLessThan(0.005 + 1e-9);
    expect(Math.abs(run('amateur') - run('republic') * 0.6)).toBeLessThan(0.005 + 1e-9);
  });

  const newcomer = (n: number, prm: Params) => {
    const players = [player('N', 1, 'new')];
    const matches: LabMatch[] = [];
    for (let i = 0; i < n; i++) {
      players.push(player(`S${i}`, 40));
      matches.push(match(`m${i}`, 'N', `S${i}`));
    }
    return runSeries(players, [tournament()], matches, prm);
  };

  it('the first twenty matches use the transition K', () => {
    const own = newcomer(21, p({ kTransition: 3, kStandard: 0.6, maxDelta: 0 })).history.filter((h) => h.player === 'N');
    expect(own.slice(0, 20).every((h) => h.transition)).toBe(true);
    expect(own[20].transition).toBe(false);
    expect(own[19].k).toBe(3);
    expect(own[20].k).toBe(0.6);
  });

  it('a newcomer wins with the transition K and loses with the standard one', () => {
    // Решение владельца продукта ✳ (07.12.2026): «новичок выигрывает с K 3,0, а проигрывает с 0,6».
    const r = runSeries(
      [player('N', 20, 'new'), player('S', 20)],
      [tournament()],
      [match('m1', 'N', 'S', [3, 1]), match('m2', 'N', 'S', [1, 3])],
      p({ kTransition: 3, kStandard: 0.6, maxDelta: 0 }),
    );
    const own = r.history.filter((h) => h.player === 'N');
    expect(own.map((h) => [h.won, h.transition, h.k])).toEqual([[true, true, 3], [false, true, 0.6]]);
  });

  it('over the transition period a newcomer catches up with opponents', () => {
    expect(row(newcomer(20, p({ kTransition: 3, kStandard: 0.6, maxDelta: 0 })), 'N').rating).toBeGreaterThan(30);
  });

  it('a cap keeps a newcomer from reaching their level', () => {
    expect(row(newcomer(20, p({ kTransition: 3, kStandard: 0.6, maxDelta: 1, capInTransition: true })), 'N').rating).toBeLessThanOrEqual(21);
  });

  it('a carried-over rating has no transition period', () => {
    const r = runSeries([player('P', 40, 'legacy'), player('S', 40)], [tournament()], [match('m1', 'P', 'S')], p({ kTransition: 3, kStandard: 0.6 }));
    expect(r.history.find((h) => h.player === 'P')!.k).toBe(0.6);
  });

  it('already played matches count towards the transition period', () => {
    const r = runSeries([player('N', 12, 'new', 19), player('S', 40)], [tournament()], [match('m1', 'N', 'S'), match('m2', 'N', 'S')], p({ kTransition: 3, kStandard: 0.6 }));
    const own = r.history.filter((h) => h.player === 'N');
    expect(own[0].transition).toBe(true);
    expect(own[1].transition).toBe(false);
  });

  const PRIZE: [LabPlayer[], LabTournament[], LabMatch[]] = [
    [player('A', 20), player('B', 20), player('C', 20)],
    [tournament('republic', { A: 1, B: 2, C: 3 })],
    [match('m1', 'A', 'B'), match('m2', 'A', 'C'), match('m3', 'B', 'C')],
  ];

  it('per-match mode puts P into every match', () => {
    expect(runSeries(...PRIZE, p({ prizeMode: 'match' })).history.find((h) => h.player === 'A')!.p).toBe(1.2);
  });

  it('per-tournament mode multiplies the total; P in matches is one', () => {
    const r = runSeries(...PRIZE, p({ prizeMode: 'tournament' }));
    expect(r.history.filter((h) => h.player === 'A').every((h) => h.p === 1.0)).toBe(true);
    const none = row(runSeries(...PRIZE, p({ prizeMode: 'none' })), 'A');
    expect(Math.abs((row(r, 'A').rating - 20) - (none.rating - 20) * 1.2)).toBeLessThan(0.01 + 1e-9);
  });

  it('without a cap both readings give the same number', () => {
    const common = { baseline: 'pre_tournament', maxDelta: 0 };
    const byMatch = runSeries(...PRIZE, p({ prizeMode: 'match', ...common }));
    const byTournament = runSeries(...PRIZE, p({ prizeMode: 'tournament', ...common }));
    for (const id of ['A', 'B', 'C']) expect(Math.abs(row(byMatch, id).rating - row(byTournament, id).rating)).toBeLessThan(0.05);
  });

  it('with a cap the two readings differ', () => {
    const common = { baseline: 'pre_tournament', maxDelta: 0.25 };
    expect(row(runSeries(...PRIZE, p({ prizeMode: 'tournament', ...common })), 'A').rating)
      .toBeGreaterThan(row(runSeries(...PRIZE, p({ prizeMode: 'match', ...common })), 'A').rating);
  });

  const BASELINE: [LabPlayer[], LabTournament[], LabMatch[]] = [
    [player('A', 20), player('B', 20), player('C', 20)], [tournament()], [match('m1', 'A', 'B'), match('m2', 'A', 'C')],
  ];

  it('sequentially the second match starts from the rating after the first', () => {
    const own = runSeries(...BASELINE, p({ baseline: 'sequential' })).history.filter((h) => h.player === 'A');
    expect(own[1].before).toBe(own[0].after);
  });

  it('from the pre-tournament rating both matches start at the opening value', () => {
    const r = runSeries(...BASELINE, p({ baseline: 'pre_tournament' }));
    const own = r.history.filter((h) => h.player === 'A');
    expect(own[0].before).toBe(20);
    expect(own[1].before).toBe(20);
    expect(row(r, 'A').rating).toBeCloseTo(20 + own[0].delta + own[1].delta);
  });

  it('the rating never drops below zero', () => {
    const r = runSeries([player('N', 0.1), player('S', 3)], [tournament()], [0, 1, 2].map((i) => match(`m${i}`, 'S', 'N')), p({ kStandard: 5, maxDelta: 0 }));
    expect(row(r, 'N').rating).toBe(0);
    for (const h of r.history.filter((x) => x.player === 'N')) expect(h.before + h.delta).toBeCloseTo(h.after);
  });

  it('through losses the lower bound is unreachable (the delta rounds to zero)', () => {
    const r = runSeries([player('N', 0.1), player('S', 60)], [tournament()], [...Array(10).keys()].map((i) => match(`m${i}`, 'S', 'N')), p({ kStandard: 5, maxDelta: 0 }));
    expect(row(r, 'N').rating).toBe(0.1);
  });

  it('a repeated run gives the same result', () => {
    const input: [LabPlayer[], LabTournament[], LabMatch[], Params] = [[player('A', 20), player('B', 25)], [tournament()], [match('m1', 'A', 'B'), match('m2', 'B', 'A')], p()];
    expect(runSeries(...input).table).toEqual(runSeries(...input).table);
  });

  it('counts wins and losses', () => {
    const r = runSeries([player('A', 20), player('B', 20)], [tournament()], [match('m1', 'A', 'B'), match('m2', 'A', 'B'), match('m3', 'B', 'A')], p());
    const a = row(r, 'A');
    expect([a.wins, a.losses, a.matches]).toEqual([2, 1, 3]);
  });

  it('shows how many points the scale created', () => {
    const r = runSeries([player('N', 1, 'new'), player('S', 40)], [tournament()], [match('m1', 'N', 'S')], p({ kTransition: 3, kStandard: 0.6, maxDelta: 0 }));
    expect(r.injected).toBeGreaterThan(1);
  });

  it('a match with an unknown athlete is skipped, not fatal', () => {
    const r = runSeries([player('A', 20)], [tournament()], [match('m1', 'A', 'X')], p());
    expect(r.history).toEqual([]);
    expect(r.skipped).toHaveLength(1);
  });
});
