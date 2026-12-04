import { describe, expect, it } from 'vitest';

import { assignPlayoff, graphJobs, playoffJobs, roundLabel, type GraphRow, type PlayoffJob } from './playoffPlan';

/* Раскладка плей-офф по слотам, столам и судьям ✳ (30.11.2026, ENGINE.md «Плей-офф по итогам групп») — чистая
   часть, по TDD. Правила те же, что у групп: в слоте не больше min(столов, судей) матчей, у каждого свой стол
   и свой судья стола — наименее загруженный и не играющий в этом слоте. Отличие одно: пары следующих кругов
   ещё не известны, поэтому «может играть» — любой игрок поддерева матча, а круг не начинается, пока не
   разложен предыдущий. */

const EIGHT = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];

describe('playoff jobs', () => {
  it('a match may be played by anyone from its subtree; rounds go from the first', () => {
    const jobs = playoffJobs(EIGHT);
    expect(jobs.map((j) => [j.round, j.slot])).toEqual([[0, 0], [0, 1], [0, 2], [0, 3], [1, 0], [1, 1], [2, 0]]);
    expect(jobs[0].players).toEqual(['p1', 'p2']);
    expect(jobs[5].players).toEqual(['p5', 'p6', 'p7', 'p8']);
    expect(jobs[6].players).toEqual(EIGHT);
  });

  it('a bye is not a match; the next match still waits for both sides', () => {
    const jobs = playoffJobs(['p1', null, 'p3', 'p4']);
    expect(jobs.map((j) => [j.round, j.slot])).toEqual([[0, 1], [1, 0]]);
    expect(jobs[1].players).toEqual(['p1', 'p3', 'p4']);
  });
});

describe('round labels', () => {
  it.each([[3, 0, '1/4 финала'], [3, 1, '1/2 финала'], [3, 2, 'Финал'], [4, 0, '1/8 финала'], [1, 0, 'Финал']])(
    '%i rounds, round %i — %s',
    (rounds, round, label) => expect(roundLabel(round, rounds)).toBe(label),
  );
});

type Placed = [string, number, number, string | null];
const keyed = (players: (string | null)[]): PlayoffJob<string, string>[] =>
  playoffJobs(players).map((j) => ({ ...j, key: `${j.round}:${j.slot}` }));
const bySlot = (res: Placed[]) => {
  const out = new Map<number, Placed[]>();
  for (const p of res) out.set(p[1], [...(out.get(p[1]) ?? []), p]);
  return out;
};

describe('playoff slot assignment', () => {
  it('a round starts only after the previous one; tables per slot do not exceed', () => {
    const res = assignPlayoff(keyed(EIGHT), 2, ['R1', 'R2', 'R3']);
    expect(res.map(([k, s]) => [k, s])).toEqual([['0:0', 0], ['0:1', 0], ['0:2', 1], ['0:3', 1], ['1:0', 2], ['1:1', 2], ['2:0', 3]]);
    for (const items of bySlot(res).values()) {
      expect(items.map((i) => i[2])).toEqual(items.map((_, i) => i + 1));
      expect(new Set(items.map((i) => i[3])).size).toBe(items.length);
    }
  });

  it('fewer referees than tables — no more matches per slot than referees', () => {
    const res = assignPlayoff(keyed(EIGHT), 4, ['R1', 'R2']);
    expect(Math.max(...[...bySlot(res).values()].map((v) => v.length))).toBe(2);
  });

  it('the load is even together with the group stage', () => {
    const res = assignPlayoff(keyed(EIGHT), 1, ['R1', 'R2', 'R3'], new Map([['R1', 4], ['R2', 3], ['R3', 3]]));
    const total = { R1: 4, R2: 3, R3: 3 } as Record<string, number>;
    for (const [, , , ref] of res) total[ref!] += 1;
    expect(Math.max(...Object.values(total)) - Math.min(...Object.values(total))).toBeLessThanOrEqual(1);
    expect(res[0][3]).not.toBe('R1');
  });

  it('a referee never judges a slot where they may still play', () => {
    const jobs = keyed(EIGHT);
    const res = assignPlayoff(jobs, 4, ['p1', 'R2', 'R3', 'R4']);
    const players = new Map(jobs.map((j) => [j.key, j.players]));
    for (const items of bySlot(res).values()) {
      const busy = new Set(items.flatMap(([k]) => players.get(k)!));
      expect(items.every(([, , , ref]) => ref === null || !busy.has(ref))).toBe(true);
    }
    // p1 играет в первом слоте и может дойти до финала: судит он только четвертьфинал соседнего слота, а ни
    // полуфиналы (в слоте полуфиналов играет его половина), ни финал — нет.
    expect(res.filter(([, , , ref]) => ref === 'p1').map(([k]) => k)).toEqual(['0:3']);
  });

  it('a slot gives up a match rather than seat a playing referee', () => {
    const res = assignPlayoff(keyed(['p1', 'p2', 'p3', 'p4']), 2, ['p1', 'R2']);
    // В первом круге p1 играет — в слоте один свободный судья, значит и матч один.
    expect(res.map(([k, s, , ref]) => [k, s, ref])).toEqual([['0:0', 0, 'R2'], ['0:1', 1, 'p1'], ['1:0', 2, 'R2']]);
  });

  it('nobody can judge — the match keeps no referee', () => {
    const res = assignPlayoff(keyed(['p1', 'p2']), 1, ['p1', 'p2']);
    expect(res).toEqual([['0:0', 0, 1, null]]);
  });

  it('without table referees nothing is seated, matches still get slots and tables', () => {
    const res = assignPlayoff(keyed(['p1', 'p2', 'p3', 'p4']), 2, []);
    expect(res).toEqual([['0:0', 0, 1, null], ['0:1', 0, 2, null], ['1:0', 1, 1, null]]);
  });
});

/* Сетка-граф («до двух поражений») ✳ (04.12.2026): у матча нижней сетки игроки приходят и победителями, и
   проигравшими верхней — «может сыграть» считается по связям `winner_next` / `loser_next`, круг — длина пути. */
describe('graph jobs (double elimination)', () => {
  // 1: a — b, 2: c — d; 3 = W1 — W2; 4 = L1 — L2; 5 = W4 — L3.
  const rows: GraphRow<number, string>[] = [
    { id: 1, round: 1, players: ['a', 'b'], winnerTo: [3, 1], loserTo: [4, 1], finished: false, winnerId: null },
    { id: 2, round: 1, players: ['c', 'd'], winnerTo: [3, 2], loserTo: [4, 2], finished: false, winnerId: null },
    { id: 3, round: 2, players: [null, null], winnerTo: null, loserTo: [5, 2], finished: false, winnerId: null },
    { id: 4, round: 2, players: [null, null], winnerTo: [5, 1], loserTo: null, finished: false, winnerId: null },
    { id: 5, round: 3, players: [null, null], winnerTo: null, loserTo: null, finished: false, winnerId: null },
  ];

  it('anyone who can reach a match may play it, losers included; the round is the depth', () => {
    const jobs = graphJobs(rows);
    expect(jobs.map((j) => [j.key, j.round, [...j.players].sort()])).toEqual([
      [1, 0, ['a', 'b']], [2, 0, ['c', 'd']], [3, 1, ['a', 'b', 'c', 'd']], [4, 1, ['a', 'b', 'c', 'd']], [5, 2, ['a', 'b', 'c', 'd']],
    ]);
  });

  it('a finished match is not a job, and a match that can only be a walkover is not either', () => {
    // 2 — проход (у d нет соперника): закрыт при заведении, его проигравшего нет — встреча 4 будет проходом.
    const jobs = graphJobs([
      { id: 1, round: 1, players: ['a', 'b'], winnerTo: [3, 1], loserTo: [4, 1], finished: false, winnerId: null },
      { id: 2, round: 1, players: [null, 'd'], winnerTo: [3, 2], loserTo: [4, 2], finished: true, winnerId: 'd' },
      { id: 3, round: 2, players: [null, 'd'], winnerTo: null, loserTo: [5, 2], finished: false, winnerId: null },
      { id: 4, round: 2, players: [null, null], winnerTo: [5, 1], loserTo: null, finished: false, winnerId: null },
      { id: 5, round: 3, players: [null, null], winnerTo: null, loserTo: null, finished: false, winnerId: null },
    ]);
    expect(jobs.map((j) => j.key)).toEqual([1, 3, 5]);
  });

  it('a later round is laid out after the earlier one', () => {
    const jobs = graphJobs(rows);
    const placed = new Map(assignPlayoff(jobs, 4, ['r1', 'r2']).map(([k, slot]) => [k, slot]));
    expect(placed.get(3)! > Math.max(placed.get(1)!, placed.get(2)!)).toBe(true);
    expect(placed.get(5)! > Math.max(placed.get(3)!, placed.get(4)!)).toBe(true);
  });
});
