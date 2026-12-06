import { describe, expect, it } from 'vitest';

import { cleanCard, scoreCard, WEIGHTS, type UmoCardInput } from './umoCard';

/* Карта состояния УМО (UMO6) врача сборной ✳ (04.12.2026, NATIONAL.md «Карта состояния»): что врач вводит и что
   из этого считает сервер — общий показатель, потери по блокам, счётчики состояний. */

const full = (score: number, status = 'ok') =>
  Object.fromEntries(Object.keys(WEIGHTS).map((code) => [code, { score: String(score), status, note: '' }]));

describe('scoreCard', () => {
  it('all blocks at 1 give 100 and no losses', () => {
    const s = scoreCard(cleanCard({ blocks: full(1) }));
    expect(s.total).toBe(100);
    expect(s.losses.every((l) => l.points === 0)).toBe(true);
  });

  it('is the weighted average of the eight scored blocks; the heart does not count', () => {
    const blocks = { ...full(1), load: { score: '0,5', status: 'act', note: 'КФК' }, heart: { status: 'checkup', note: 'дообследование' } };
    const s = scoreCard(cleanCard({ blocks }));
    // Нагрузка весит 1,5 из 8,75: теряет 100 × 1,5 × 0,5 / 8,75 = 8,571…
    expect(s.total).toBe(91.4);
    expect(s.losses[0]).toEqual({ code: 'load', points: 8.6 });
    expect(s.counts).toEqual({ ok: 7, watch: 0, act: 1 });
  });

  it('reproduces the loss of the doctor’s card: load 10,7 points at score 0,376', () => {
    const s = scoreCard(cleanCard({ blocks: { ...full(1), load: { score: '0,376', status: 'act', note: '' } } }));
    expect(s.losses.find((l) => l.code === 'load')!.points).toBe(10.7);
  });

  it('counts only blocks with a score; nothing entered gives no total', () => {
    expect(scoreCard(cleanCard({})).total).toBeNull();
    const s = scoreCard(cleanCard({ blocks: { vision: { score: '0,8', status: 'watch', note: '' } } }));
    expect(s.total).toBe(80);
    expect(s.counts).toEqual({ ok: 0, watch: 1, act: 0 });
  });

  it('lists blocks in order with status ok as «in order»', () => {
    const blocks = { oxygen: { score: '1', status: 'ok', note: '' }, liver: { score: '1', status: 'ok', note: '' }, water: { score: '0,7', status: 'watch', note: '' } };
    expect(scoreCard(cleanCard({ blocks })).fine).toEqual(['oxygen', 'liver']);
  });
});

describe('cleanCard', () => {
  it('accepts a comma decimal and trims texts', () => {
    const c = cleanCard({ blocks: { load: { score: ' 0,38 ', status: 'act', note: '  КФК, белок ' } }, main: '  Допуск не получен ' });
    expect(c.blocks.load).toEqual({ score: 0.38, status: 'act', note: 'КФК, белок' });
    expect(c.main).toBe('Допуск не получен');
  });

  it('refuses a score outside 0…1, an unknown status, an unknown block', () => {
    expect(() => cleanCard({ blocks: { load: { score: '1,2', status: 'ok' } } })).toThrow(/от 0 до 1/);
    expect(() => cleanCard({ blocks: { load: { score: 'abc', status: 'ok' } } })).toThrow(/от 0 до 1/);
    expect(() => cleanCard({ blocks: { load: { score: '1', status: 'bad' } } })).toThrow(/состояние/);
    expect(() => cleanCard({ blocks: { spleen: { score: '1', status: 'ok' } } })).toThrow(/блок/);
  });

  it('the heart takes clearance statuses and no score', () => {
    const c = cleanCard({ blocks: { heart: { score: '0,5', status: 'cleared', note: '' } } });
    expect(c.blocks.heart).toEqual({ score: null, status: 'cleared', note: '' });
    expect(() => cleanCard({ blocks: { heart: { status: 'ok' } } })).toThrow(/состояние/);
  });

  it('keeps support details and plan rows; drops empty plan rows', () => {
    const input: UmoCardInput = {
      support: { history: 'moderate', pain: 'none', posture: 'minor', zones: { back: { level: 'moderate', note: 'грыжа диска в анамнезе' } } },
      plan: [{ what: 'Холтер', when: 'до допуска', done: false }, { what: ' ', when: '' }, { what: 'Санация полости рта', when: 'до выездов', done: true }],
    };
    const c = cleanCard(input);
    expect(c.support.history).toBe('moderate');
    expect(c.support.zones.back).toEqual({ level: 'moderate', note: 'грыжа диска в анамнезе' });
    expect(c.support.zones.neck).toEqual({ level: '', note: '' });
    expect(c.plan).toEqual([{ what: 'Холтер', when: 'до допуска', done: false }, { what: 'Санация полости рта', when: 'до выездов', done: true }]);
    expect(() => cleanCard({ support: { pain: 'awful' } })).toThrow(/выраженность/);
  });
});
