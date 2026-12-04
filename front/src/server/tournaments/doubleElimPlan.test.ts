import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  DOUBLE_ELIMINATION_SIZES, doubleEliminationPlan, doubleEliminationSize, planGraph, type PlanMatch, type Source,
} from './doubleElimPlan';

/* Сетки «до двух поражений» федерации — чистая часть, по TDD ✳ (04.12.2026, ENGINE.md «Двойное выбывание»).
   Спецификация — листы книги docs/refs/setki-minus2-8-48-2026-12-04.xlsx, переведённые в JSON скриптом
   front/scripts/minus2_extract.py (fixtures/net-*.json). Движок строит сетку своими правилами (верхняя сетка,
   нижняя кругами, встречи за места), а тест сверяет её с листом встреча за встречей: номер, оба входа,
   места, ветвь. Совпало — значит правила движка и есть нумерация федерации. */

type Fixture = { net: string; kind: string; size: number; matches: (PlanMatch & { cell: string })[] };
const fixture = (net: string): Fixture =>
  JSON.parse(readFileSync(path.join(__dirname, 'fixtures', `net-${net}.json`), 'utf8'));

const text = (s: Source) => ('seed' in s ? `поз.${s.seed}` : 'winner' in s ? `W${s.winner}` : `L${s.loser}`);
const row = (m: PlanMatch) => `${m.n}: ${text(m.a)} — ${text(m.b)} | ${m.winnerPlace ?? '·'}/${m.loserPlace ?? '·'} | ${m.branch}`;

describe('double elimination plan follows the federation sheets', () => {
  it('supports exactly the sizes of the workbook', () => {
    expect([...DOUBLE_ELIMINATION_SIZES]).toEqual([8, 12, 16, 24, 32, 48]);
    expect(() => doubleEliminationPlan(20)).toThrow();
  });

  it.each(DOUBLE_ELIMINATION_SIZES.map((n) => [n]))('net %i-2: every match equals the sheet', (size) => {
    const doc = fixture(`${size}-2`);
    expect(doc.size).toBe(size);
    expect(doubleEliminationPlan(size).map(row)).toEqual(doc.matches.map(row));
  });

  it('the 16 net has no match 28 and two third places, as on the sheet', () => {
    const plan = doubleEliminationPlan(16);
    expect(plan.some((m) => m.n === 28)).toBe(false);
    expect(plan.filter((m) => m.winnerPlace === 3).map((m) => m.n)).toEqual([26, 27]);
    expect(plan.some((m) => m.loserPlace === 4)).toBe(false);
  });

  it('there is no grand final: the upper final gives places 1 and 2, the lower bracket — 3', () => {
    for (const size of DOUBLE_ELIMINATION_SIZES) {
      const plan = doubleEliminationPlan(size);
      const final = plan.find((m) => m.winnerPlace === 1)!;
      expect([final.branch, final.loserPlace]).toEqual(['upper', 2]);
      expect(plan.filter((m) => m.winnerPlace === 3).every((m) => m.branch === 'lower')).toBe(true);
    }
  });
});

describe('plan graph for the database', () => {
  it('links every input back to its source with the slot it fills', () => {
    const g = planGraph(doubleEliminationPlan(8), (k) => `p${k}`);
    const by = new Map(g.map((m) => [m.number, m]));
    // 10 = L6 — W8: проигравший 6 — первое место 10, победитель 8 — второе.
    expect(by.get(6)!.loserTo).toEqual([10, 1]);
    expect(by.get(8)!.winnerTo).toEqual([10, 2]);
    expect(by.get(1)!.players).toEqual(['p1', 'p8']);
    expect(by.get(7)!.winnerTo).toBeNull();
    expect(by.get(7)!.loserTo).toBeNull();
  });

  it('a terminal winner gets placeLo, a terminal loser placeHi', () => {
    for (const size of DOUBLE_ELIMINATION_SIZES) {
      const plan = doubleEliminationPlan(size);
      const g = new Map(planGraph(plan, () => null).map((m) => [m.number, m]));
      for (const m of plan) {
        const node = g.get(m.n)!;
        if (m.winnerPlace !== null) expect([m.n, node.placeLo]).toEqual([m.n, m.winnerPlace]);
        if (m.loserPlace !== null) expect([m.n, node.placeHi]).toEqual([m.n, m.loserPlace]);
      }
      expect(g.get(1)!.placeLo).toBe(1);
      expect(g.get(1)!.placeHi).toBe(size);
    }
  });

  it('rounds are a topological order: every match comes after what feeds it', () => {
    const g = planGraph(doubleEliminationPlan(48), () => null);
    const round = new Map(g.map((m) => [m.number, m.round]));
    for (const m of g) {
      if (m.winnerTo) expect(round.get(m.winnerTo[0])!).toBeGreaterThan(m.round);
      if (m.loserTo) expect(round.get(m.loserTo[0])!).toBeGreaterThan(m.round);
    }
  });
});

describe('net size for a number of entries', () => {
  it.each([[2, 8], [8, 8], [9, 12], [12, 12], [13, 16], [17, 24], [25, 32], [33, 48], [48, 48]])('%i entries → %i', (n, size) => {
    expect(doubleEliminationSize(n)).toBe(size);
  });

  it('refuses fewer than two and more than 48', () => {
    expect(() => doubleEliminationSize(1)).toThrow();
    expect(() => doubleEliminationSize(49)).toThrow();
  });
});
