import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import * as e from './engine';

interface Case {
  params: Omit<e.Params, 'prizeP'> & { prizeP: Record<string, number> };
  players: e.LabPlayer[];
  tournaments: e.LabTournament[];
  matches: e.LabMatch[];
  result: { history: Record<string, unknown>[]; table: Record<string, unknown>[]; injected: number; skipped: e.RunResult['skipped'] };
}
// Читается с диска, а не импортом: тип полуторамегабайтного JSON tsc выводил бы минутами.
const data = JSON.parse(readFileSync(new URL('./engine.parity.json', import.meta.url), 'utf-8')) as {
  series: Case[];
  scalars: { fn: string; args: (number | string)[]; out: unknown }[];
};

/* Сверка с Python-движком ✳ (29.11.2026): `engine.parity.json` записан back/rating/tools/
   dump_engine_parity.py — вход и ответ Python на 200 случайных серий и полторы тысячи мелких случаев.
   TS обязан совпасть до второго знака (а округлённые значения — точно). С 07.12.2026 новичок проигрывает со
   стандартным K (решение владельца продукта), а Python считал поражение с K переходного периода: сверка идёт с
   прежним правилом (`transitionKOnLoss`), остальной расчёт обязан совпасть по-прежнему. */

const camel = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k.replace(/_(\w)/g, (_, c: string) => c.toUpperCase()), v]));

describe('engine parity with Python', () => {
  it.each(data.series.map((c, i) => [i, c] as const))('series #%i', (_i, c) => {
    const p: e.Params = { ...c.params, prizeP: Object.fromEntries(Object.entries(c.params.prizeP).map(([k, v]) => [Number(k), v])), transitionKOnLoss: true };
    const r = e.runSeries(c.players, c.tournaments, c.matches, p);
    expect(r.skipped).toEqual(c.result.skipped);
    expect(r.injected).toBe(c.result.injected);
    expect(r.table).toEqual(c.result.table.map(camel));
    expect(r.history.length).toBe(c.result.history.length);
    r.history.forEach((h, i) => {
      const py = camel(c.result.history[i]) as unknown as e.HistoryRow;
      const { expected, ...rest } = h;
      const { expected: pyExpected, ...pyRest } = py;
      expect({ ...rest, date: undefined }).toEqual({ ...pyRest, date: undefined });
      expect(expected).toBeCloseTo(pyExpected, 12);
    });
  });

  it('scalar functions', () => {
    for (const s of data.scalars) {
      const a = s.args as never[];
      if (s.fn === 'expected') expect(e.expectedScore(a[0], a[1], a[2])).toBeCloseTo(s.out as number, 12);
      if (s.fn === 'round2') expect(e.round2(a[0])).toBe(s.out);
      if (s.fn === 'ittf') expect(e.fromIttfPosition(a[0], a[1], a[2])).toBe(s.out);
      if (s.fn === 'noShow') expect(e.applyNoShow(a[0], a[1])).toBe(s.out);
      if (s.fn === 'activity') {
        const r = e.activityStatus(a[0], a[1]);
        expect([r.status, r.months, r.ratingKept]).toEqual(s.out);
      }
      if (s.fn === 'age') expect(e.ageCategory(a[0], a[1])).toBe(s.out);
    }
  });
});
