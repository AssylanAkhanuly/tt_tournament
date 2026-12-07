import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { SINGLE_ELIMINATION_SIZE, planGraph, singleEliminationPlan, singleEliminationSize, type PlanMatch, type Source } from './doubleElimPlan';

/* Сетка «до одного поражения с розыгрышем мест» федерации — чистая часть, по TDD ✳ (07.12.2026, решение владельца
   продукта: «форматы — ровно как в книге, своих не держим»). Спецификация — лист «32-1» книги
   docs/refs/setki-minus2-8-48-2026-12-04.xlsx (fixtures/net-32-1.json, тот же скрипт, что у сеток «до двух
   поражений»). Тест сверяет план движка с листом встреча за встречей. */

type Fixture = { size: number; matches: PlanMatch[] };
const sheet: Fixture = JSON.parse(readFileSync(path.join(__dirname, 'fixtures', 'net-32-1.json'), 'utf8'));
const text = (s: Source) => ('seed' in s ? `поз.${s.seed}` : 'winner' in s ? `W${s.winner}` : `L${s.loser}`);
const row = (m: PlanMatch) => `${m.n}: ${text(m.a)} — ${text(m.b)} | ${m.winnerPlace ?? '·'}/${m.loserPlace ?? '·'} | ${m.branch}`;

describe('single elimination with all places follows sheet 32-1', () => {
  it('there is exactly one net in the workbook — on 32 positions', () => {
    expect(SINGLE_ELIMINATION_SIZE).toBe(32);
    expect(sheet.size).toBe(32);
  });

  it('every match equals the sheet: number, both inputs, places, branch', () => {
    expect(singleEliminationPlan().map(row)).toEqual(sheet.matches.map(row));
  });

  it('80 matches, every place from 1 to 32 is played out once', () => {
    const plan = singleEliminationPlan();
    expect(plan).toHaveLength(80);
    const places = plan.flatMap((m) => [m.winnerPlace, m.loserPlace]).filter((p): p is number => p !== null).sort((a, b) => a - b);
    expect(places).toEqual(Array.from({ length: 32 }, (_, i) => i + 1));
  });

  it('up to 32 entries fit the sheet; more — there is no sheet', () => {
    expect(singleEliminationSize(2)).toBe(32);
    expect(singleEliminationSize(32)).toBe(32);
    expect(() => singleEliminationSize(33)).toThrow(/32/);
    expect(() => singleEliminationSize(1)).toThrow();
  });

  it('empty positions pass the opponent on; places span is known for every match', () => {
    const graph = planGraph(singleEliminationPlan(), (k) => (k <= 20 ? `p${k}` : null));
    const first = graph.filter((m) => m.round === 1);
    expect(first).toHaveLength(16);
    // Позиции 21…32 пусты: в встречах 11…16 сидит не больше одного игрока.
    expect(first.filter((m) => m.number >= 11).every((m) => m.players.filter(Boolean).length === 0)).toBe(true);
    expect(graph.find((m) => m.number === 31)).toMatchObject({ placeLo: 1, placeHi: 2 });
    expect(graph.find((m) => m.number === 1)).toMatchObject({ placeLo: 1, placeHi: 32 });
  });
});
