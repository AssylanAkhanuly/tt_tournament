import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { cleanValues, pyRound, table, UmoError, type ExamInput } from './umo';

/* УМО — чистая часть ✳ (29.11.2026): перенос расчётных проверок back/national/tests/test_umo.py и сверка
   с Python на случайных осмотрах (`umo.parity.json`, записан back/national/tools/dump_umo_catalog.py). */

const row = (blocks: ReturnType<typeof table>, code: string) => {
  for (const b of blocks) for (const p of b.params) if (p.code === code) return p;
  throw new Error(code);
};

describe('UMO table', () => {
  it('derived parameters, deltas and status', () => {
    const exams: ExamInput[] = [
      { values: { weight: '65', sessions: '11', session_hours: '3', ldl: '1.7', cortisol: '300', testosterone: '0.5' }, height: 163 },
      { values: { weight: '63.7', sessions: '12', session_hours: '3', ldl: '2.8' }, height: 163 },
    ];
    const blocks = table(exams, 'f');
    const bmi = row(blocks, 'bmi');
    expect([bmi.values[0], bmi.calc]).toEqual([pyRound(65 / 1.63 ** 2, 4), true]);
    const vol = row(blocks, 'load_volume');
    expect([vol.values, vol.delta_prev]).toEqual([[33, 36], 3]);
    const w = row(blocks, 'weight');
    expect([w.last, w.delta_base_pct, pyRound(w.delta_prev!, 1)]).toEqual([63.7, -2, -1.3]);
    const ldl = row(blocks, 'ldl');
    expect([ldl.statuses, ldl.status]).toEqual([['low', 'ok'], 'ok']);
    expect(row(blocks, 'cortisol_testosterone').values).toEqual([600, null]);
    expect(row(blocks, 'water_target').last).toBe(pyRound(63.7 * 30, 4));
    expect(blocks[0].summary).toEqual({ numeric: 4, low: 0, high: 0 });
  });

  it('female references hidden for men; the cycle only for women', () => {
    const blocks = table([{ values: { hemoglobin: '100', crp: '9' }, height: null }], 'm');
    const hb = row(blocks, 'hemoglobin');
    expect([hb.ref_min, hb.status]).toEqual([null, null]);
    expect(row(blocks, 'crp').status).toBe('high');
    expect(blocks[0].params.some((p) => p.code === 'menstrual')).toBe(false);
    expect(table([], 'f')[0].params.some((p) => p.code === 'menstrual')).toBe(true);
  });

  it('clean values refuse text in a number and unknown codes', () => {
    expect(cleanValues({ weight: '64,5', appetite: ' нормальный ' })).toEqual({ weight: '64.5', appetite: 'нормальный' });
    expect(() => cleanValues({ weight: 'много' })).toThrow(UmoError);
    expect(() => cleanValues({ bmi: '20' })).toThrow(UmoError);
    expect(() => cleanValues({ nope: '1' })).toThrow(UmoError);
  });

  it('pyRound rounds the exact binary value half to even like Python', () => {
    expect([pyRound(0.125, 2), pyRound(0.375, 2), pyRound(2.675, 2), pyRound(-1.25, 1), pyRound(1.00005, 4)]).toEqual([0.12, 0.38, 2.67, -1.2, 1.0001]);
  });
});

type ParityCase = { exams: ExamInput[]; sex: string; table: { code: string; summary: unknown; params: Record<string, unknown>[] }[] };
const cases: ParityCase[] = JSON.parse(readFileSync(path.join(__dirname, 'umo.parity.json'), 'utf8'));
const KEYS = ['code', 'values', 'last', 'delta_base_pct', 'delta_prev', 'status', 'statuses', 'ref_min', 'ref_max'] as const;

describe('UMO matches Python', () => {
  it.each(cases.map((c, i) => [i, c] as const))('case %i', (_i, c) => {
    const mine = table(c.exams, c.sex).map((b) => ({
      code: b.code, summary: b.summary, params: b.params.map((p) => Object.fromEntries(KEYS.map((k) => [k, p[k]]))),
    }));
    expect(mine).toEqual(c.table);
  });
});
