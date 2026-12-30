import { describe, expect, it } from 'vitest';

import { placeAround, type PlanJob, type Taken } from './eventPlan';

/* Разряды одного турнира делят столы, судей и игроков (ENGINE.md «Несколько разрядов в одном турнире»). */

const MIN = 60_000;
const starts = Array.from({ length: 12 }, (_, i) => i * 30 * MIN);
const job = (key: string, players: string[], round = 0): PlanJob<string> => ({ key, players, round });
const o = (x: Partial<Parameters<typeof placeAround>[1]> = {}) => ({ starts, length: 30 * MIN, tables: 2, referees: [], taken: [] as Taken[], ...x });

describe('placeAround', () => {
  it('игрок, занятый в другом разряде, играет после, а чужой матч идёт сразу', () => {
    const taken = [{ start: 0, end: 90 * MIN, table: 1, referee: null, players: ['a', 'x'] }];
    expect(placeAround([job('1', ['a', 'b']), job('2', ['c', 'd'])], o({ taken }))).toEqual([
      { key: '1', start: 90 * MIN, table: 1, referee: null },
      { key: '2', start: 0, table: 2, referee: null },
    ]);
  });

  it('стол другого разряда занят на всю длину его матча', () => {
    const taken = [{ start: 0, end: 45 * MIN, table: 1, referee: null, players: ['x'] }];
    expect(placeAround([job('1', ['a', 'b'])], o({ tables: 1, taken }))![0].start).toBe(60 * MIN);
  });

  it('круг сетки начинается после всех матчей прежнего', () => {
    const placed = placeAround([job('1', ['a', 'b']), job('2', ['c', 'd']), job('f', ['a', 'b', 'c', 'd'], 1)], o({ tables: 1 }))!;
    expect(placed.map((p) => p.start / MIN)).toEqual([0, 30, 60]);
  });

  it('судья не судит два матча разом и не судит, пока играет сам', () => {
    const taken = [{ start: 0, end: 30 * MIN, table: 1, referee: 'r1', players: ['x', 'r2'] }];
    expect(placeAround([job('1', ['a', 'b'])], o({ referees: ['r1', 'r2'], taken }))![0].start).toBe(30 * MIN);
  });

  it('не помещается — null', () => {
    expect(placeAround([job('1', ['a', 'b']), job('2', ['a', 'c'])], o({ starts: [0] }))).toBeNull();
  });
});
