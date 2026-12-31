import { describe, expect, it } from 'vitest';

import { planGraph } from './doubleElimPlan';
import { poolOf, poolsError, poolSplit, poolsPlan, type PoolsOptions } from './poolsPlan';

/* «Подгруппы и финал» ✳ (30.12.2026; ENGINE.md). Образец — протокол чемпионата РК: 8 подгрупп по 16 → финал на 32 «до двух
   поражений»; 2 подгруппы → финал «до одного» и сетка за 9–16. Играем план целиком: сильнейший побеждает. */

const CHAMPIONSHIP: PoolsOptions = { pools: 8, advance: 4, finalFormat: 'double_elimination', lowerFinal: false, third: false, places: true };
const TEAMS: PoolsOptions = { pools: 2, advance: 4, finalFormat: 'single_elimination', lowerFinal: true, third: false, places: true };

/** Сыграть план: участник — номер по силе, меньший побеждает. */
function play(entries: number, o: PoolsOptions) {
  const { plan, seat } = poolsPlan(entries, o);
  const graph = planGraph(plan, (k) => { const i = seat(k); return i === null ? null : String(i); });
  const at = new Map(graph.map((m) => [m.number, { ...m, players: [...m.players] as (string | null)[] }]));
  const place = new Map<string, number>();
  let played = 0;
  for (const { number } of [...graph].sort((a, b) => a.round - b.round)) {
    const m = at.get(number)!;
    const [a, b] = m.players;
    if (a && b) played += 1;
    const [win, lose] = a && b ? (Number(a) < Number(b) ? [a, b] : [b, a]) : [a ?? b, null];
    if (m.winnerTo) at.get(m.winnerTo[0])!.players[m.winnerTo[1] - 1] = win;
    else if (win) place.set(win, m.placeLo);
    if (m.loserTo) at.get(m.loserTo[0])!.players[m.loserTo[1] - 1] = lose;
    else if (lose) place.set(lose, m.placeHi);
  }
  const holders = (p: number) => [...place.values()].filter((v) => v === p).length;
  return { place, played, holders };
}

describe('подгруппы и финал', () => {
  it('чемпионат: 126 участников, 8 подгрупп — у каждого место, 1–32 разыграны', () => {
    const r = play(126, CHAMPIONSHIP);
    expect(r.place.size).toBe(126);
    expect(r.played).toBe(297);
    expect([r.holders(3), r.holders(4), r.holders(32), r.holders(33), r.holders(97)]).toEqual([2, 0, 1, 16, 30]);
    expect([r.place.get('0'), r.place.get('1')]).toEqual([1, 2]);
  });

  it('команды: 19 участников, 2 подгруппы — финал на 8, отдельно 9–16, трое без игр ниже', () => {
    const r = play(19, TEAMS);
    expect(r.played).toBe(49);
    expect([r.holders(1), r.holders(3), r.holders(9), r.holders(16), r.holders(17)]).toEqual([1, 2, 1, 1, 3]);
  });

  it('выходят 8, лист подгруппы на 12: в сетку ниже идут те, кто есть, — у каждого своё место', () => {
    const r = play(20, { ...TEAMS, advance: 8 });
    expect(r.place.size).toBe(20);
    expect([r.holders(1), r.holders(16), r.holders(17), r.holders(20)]).toEqual([1, 1, 1, 1]);
  });

  it('вышедшие из одной подгруппы в первом круге финала не встречаются', () => {
    const { plan } = poolsPlan(126, CHAMPIONSHIP);
    const from = (s: unknown) => poolOf(Object.values(s as Record<string, number>)[0]);
    const opening = plan.filter((m) => poolOf(m.n) === null && from(m.a) !== null && from(m.b) !== null);
    expect(opening).toHaveLength(16);
    expect(opening.every((m) => from(m.a) !== from(m.b))).toBe(true);
  });

  it('деление змейкой', () => {
    expect(poolSplit([1, 2, 3, 4, 5, 6, 7], 3)).toEqual([[1, 6, 7], [2, 5], [3, 4]]);
  });

  it('трое на листе 16 не выходят: лист оставляет четверых', () => {
    expect(poolsError(32, { ...TEAMS, pools: 2, advance: 3 })).not.toBeNull();
    expect(poolsError(24, { ...TEAMS, pools: 2, advance: 3 })).toBeNull();
  });

  it('невозможные настройки называют причину', () => {
    expect(poolsError(8, TEAMS)).toContain('подгрупп нужно меньше');
    expect(poolsError(100, TEAMS)).toContain('подгрупп нужно больше');
    expect(poolsError(200, { ...CHAMPIONSHIP, pools: 16 })).toContain('больше чем на 48');
    expect(poolsError(126, CHAMPIONSHIP)).toBeNull();
  });
});
