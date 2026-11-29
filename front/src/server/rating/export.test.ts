import { inflateRawSync } from 'node:zlib';

import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { ratingRatingentry, ratingRatingprofile as profiles } from '../db/schema';
import { localToday } from '../http/drf';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { call, callJson } from '../testing/http';
import { knownParams, RATING_TABLES, x } from '../testing/rating';
import { insights, matchesToLevel, winShare } from './calibration';
import { params as engineParams } from './engine';
import * as r from './routes';
import * as s from './services';

/* Перенос back/rating/tests: test_export, test_calibration, test_analysis ✳ (29.11.2026). */

withTestDatabase(RATING_TABLES);
beforeEach(knownParams);

async function athlete(name: string, legacy: number, over: Partial<typeof profiles.$inferInsert> = {}) {
  const u = await makeUser({ name });
  const p = await s.getOrCreateProfile(x(), u.id, { origin: 'legacy', legacy });
  if (Object.keys(over).length) await db().update(profiles).set(over).where(eq(profiles.id, p.id));
  return u;
}

/** Книга из ответа: строки первого листа — значения ячеек (число, текст или null) и стиль числа. */
function sheet(file: Buffer) {
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const read = (name: string) => {
    let at = file.readUInt32LE(end + 16);
    for (let i = file.readUInt16LE(end + 10); i > 0; i--) {
      const len = file.readUInt16LE(at + 28);
      if (file.toString('utf8', at + 46, at + 46 + len) === name) {
        const local = file.readUInt32LE(at + 42);
        const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
        return inflateRawSync(file.subarray(start, start + file.readUInt32LE(at + 20))).toString('utf8');
      }
      at += 46 + len + file.readUInt16LE(at + 30) + file.readUInt16LE(at + 32);
    }
    throw new Error('no ' + name);
  };
  const xml = read('xl/worksheets/sheet1.xml');
  const unesc = (t: string) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const rows = [...xml.matchAll(/<row r="(\d+)">([\s\S]*?)<\/row>/g)].map(([, , body]) => {
    const cells: Record<string, { value: string | number; styled: boolean }> = {};
    for (const [, ref, attrs, inner] of body.matchAll(/<c r="([A-Z]+)\d+"([^>]*)>([\s\S]*?)<\/c>/g)) {
      const v = /<v>([^<]*)<\/v>/.exec(inner);
      const t = /<t[^>]*>([^<]*)<\/t>/.exec(inner);
      cells[ref] = { value: v ? Number(v[1]) : unesc(t ? t[1] : ''), styled: /s="2"/.test(attrs) };
    }
    return ['A', 'B', 'C', 'D', 'E'].map((c) => cells[c]?.value ?? null);
  });
  return { rows, xml, styles: read('xl/styles.xml') };
}

async function download(query = '') {
  const res = await call(r.exportRoute, { url: `http://test/api/rating/export/?${query}` });
  return { res, book: sheet(Buffer.from(await res.arrayBuffer())) };
}
const body = async (query = '') => (await download(query)).book.rows.slice(1);

describe('export to Excel', () => {
  it('repeats the columns and order of the list', async () => {
    await athlete('Ярмуханбетов Асхат', 12, { birthYear: 2005, region: 'Астана' });
    await athlete('Абдиров Ерлан Серикович', 55, { birthYear: 1999, region: 'Шымкент' });
    await athlete('Иванов Пётр', 33.5, { birthYear: 2012, region: 'Алматы' });
    const { res, book } = await download();
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(res.headers.get('Content-Disposition')).toBe(`attachment; filename="rating-${localToday()}.xlsx"`);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(book.rows[0]).toEqual(['№', 'Рейтинг', 'Фамилия Имя Отчество', 'Год рождения', 'Регион']);
    expect(book.rows.slice(1)).toEqual([
      [1, 55, 'АБДИРОВ Ерлан Серикович', 1999, 'Шымкент'],
      [2, 33.5, 'ИВАНОВ Пётр', 2012, 'Алматы'],
      [3, 12, 'ЯРМУХАНБЕТОВ Асхат', 2005, 'Астана'],
    ]);
  });

  it('the rating is a number with a two-decimal format', async () => {
    await athlete('Иванов Пётр', 33.5);
    const { book } = await download();
    expect(book.xml).toMatch(/<c r="B2" s="2"><v>33.5<\/v><\/c>/);
    expect(book.styles).toContain('formatCode="0.00"');
  });

  it('the screen filter reaches the file', async () => {
    await athlete('Он Первый', 20, { sex: 'm', region: 'Астана' });
    await athlete('Она Первая', 30, { sex: 'f', region: 'Алматы' });
    await athlete('Она Вторая', 10, { sex: 'f', region: 'Астана' });
    await athlete('Пауза Долгая', 44, { sex: 'f', status: 'inactive' });
    const names = async (q = '') => (await body(q)).map((row) => row[2]);
    expect(await names()).toEqual(['ОНА Первая', 'ОН Первый', 'ОНА Вторая']);
    expect(await names('sex=f')).toEqual(['ОНА Первая', 'ОНА Вторая']);
    expect(await names(`q=${encodeURIComponent('Астана')}`)).toEqual(['ОН Первый', 'ОНА Вторая']);
    expect(await names('status=inactive')).toEqual(['ПАУЗА Долгая']);
    expect(await names('all=1')).toEqual(['ПАУЗА Долгая', 'ОНА Первая', 'ОН Первый', 'ОНА Вторая']);
  });

  it('the screen sort reaches the file', async () => {
    await athlete('Ярмуханбетов Асхат', 12);
    await athlete('Абдиров Ерлан', 55);
    await athlete('Иванов Пётр', 33);
    const byName = await body('sort=-name');
    expect(byName.map((row) => row[2])).toEqual(['ЯРМУХАНБЕТОВ Асхат', 'ИВАНОВ Пётр', 'АБДИРОВ Ерлан']);
    expect(byName.map((row) => row[0])).toEqual([1, 2, 3]);
    expect((await body('sort=value')).map((row) => row[1])).toEqual([12, 33, 55]);
  });

  it('the whole selection goes to the file, not a page', async () => {
    for (let i = 0; i < 103; i++) await athlete(`Игрок${String(i).padStart(3, '0')} Имя`, 10 + i);
    const all = await body('page=2&page_size=2');
    expect(all).toHaveLength(103);
    expect(all[0].slice(0, 3)).toEqual([1, 112, 'ИГРОК102 Имя']);
    expect(all.at(-1)!.slice(0, 3)).toEqual([103, 10, 'ИГРОК000 Имя']);
  });

  it('empty year and region stay empty cells; an empty selection gives headers only', async () => {
    await athlete('Безродный Иван', 20, { sex: 'm' });
    expect(await body()).toEqual([[1, 20, 'БЕЗРОДНЫЙ Иван', null, null]]);
    const { res, book } = await download('sex=f');
    expect(res.status).toBe(200);
    expect(book.rows).toHaveLength(1);
    expect(book.rows[0][2]).toBe('Фамилия Имя Отчество');
  });

  it.each([
    ['Ахметов Ерлан Серикович', 'АХМЕТОВ Ерлан Серикович'],
    ['Әбдіқадыр Нұрлан', 'ӘБДІҚАДЫР Нұрлан'],
    ['Ким', 'КИМ'],
    ['  Ли Александр ', 'ЛИ Александр'],
    ['[e2e] Проверочный', '[e2e] Проверочный'],
    ['', ''],
  ])('surname in capitals: %s', (name, expected) => expect(r.fio(name)).toBe(expected));
});

const BASE = {
  players: [{ id: 'a', name: 'А', origin: 'legacy', start: 20 }, { id: 'b', name: 'Б', origin: 'legacy', start: 20 }],
  tournaments: [{ id: 't', name: 'Т', level: 'republic' }],
  matches: [{ id: 'm', tournament: 't', a: 'a', b: 'b', games: [3, 1] }],
};
const preview = (data: unknown) => callJson(r.calibrationPreviewRoute, { body: data });
const rowOf = (d: { table: { id: string; rating: number }[] }, id: string) => d.table.find((t) => t.id === id)!;

describe('calibration', () => {
  it('coefficients are readable by everyone and carry their source', async () => {
    const d = (await callJson(r.paramsRoute)).data;
    expect(d.d).toBe('15.00');
    expect(d.sources.d).toEqual({ fixed: false, clause: 'п. 9.4' });
    expect(d.sources.transition_matches.fixed).toBe(true);
    expect(d.sources.c_top).toEqual({ fixed: true, clause: 'п. 13' });
  });

  it('only the chairman edits; a new value applies to the preview', async () => {
    const plain = await makeUser();
    expect((await callJson(r.paramsPatchRoute, { user: plain.id, method: 'PATCH', body: { d: 20 } })).status).toBe(403);
    expect((await callJson(r.paramsRoute)).data.d).toBe('15.00');
    const ch = await makeUser({ roles: ['gsk_chairman'] });
    const res = await callJson(r.paramsPatchRoute, { user: ch.id, method: 'PATCH', body: { k_standard: '1.200' } });
    expect(res.status).toBe(200);
    expect(res.data.k_standard).toBe('1.200');
    expect(rowOf((await preview(BASE)).data, 'a').rating).toBe(20.6);
    expect((await callJson(r.paramsPatchRoute, { user: ch.id, method: 'PATCH', body: { d: '1.234' } })).status).toBe(400);
  });

  it('the preview counts and saves nothing', async () => {
    const res = await preview({ ...BASE, tournaments: [{ id: 't', name: 'Чемпионат', level: 'top' }] });
    expect(res.status).toBe(200);
    expect(rowOf(res.data, 'a').rating).toBe(20.36);
    expect([res.data.history[0].c, res.data.history[0].score]).toEqual([1.2, '3:1']);
    expect(await db().select().from(profiles)).toHaveLength(0);
    expect(await db().select().from(ratingRatingentry)).toHaveLength(0);
  });

  it('the preview takes its own coefficients', async () => {
    const two = [{ id: 'a', name: 'А', origin: 'legacy', start: 20 }, { id: 'b', name: 'Б', origin: 'legacy', start: 35 }];
    const wide = rowOf((await preview({ ...BASE, players: two, params: { d: 40 } })).data, 'a').rating;
    const narrow = rowOf((await preview({ ...BASE, players: two, params: { d: 10 } })).data, 'a').rating;
    expect(narrow).toBeGreaterThan(wide);
    const k = await preview({ ...BASE, tournaments: [{ id: 't', name: 'Тест', level: 'top' }], params: { k_standard: 1.2 } });
    expect(rowOf(k.data, 'a').rating).toBe(20.72);
  });

  it('rejects broken input', async () => {
    expect((await preview({ players: [], tournaments: [] })).status).toBe(400);
  });

  it('derives the start value itself', async () => {
    const res = await preview({
      players: [
        { id: 'n', name: 'Новичок', origin: 'new' },
        { id: 'l', name: 'Легионер', origin: 'ittf', ittf_position: 100 },
        { id: 'p', name: 'Перенос', origin: 'legacy', start: 50 },
      ],
      tournaments: [{ id: 't', name: 'Т', level: 'republic' }],
      matches: [],
    });
    const starts = Object.fromEntries(res.data.table.map((t: { id: string; start: number }) => [t.id, t.start]));
    expect(starts).toEqual({ n: 1, l: 43.95, p: 50 });
  });

  it('returns insights; win share works without athletes', async () => {
    const narrow = await preview({ ...BASE, params: { d: 10 } });
    const wide = await preview({ ...BASE, params: { d: 30 } });
    expect(narrow.data.insights.win_share_ms_over_kms).toBeGreaterThan(0.9);
    expect(wide.data.insights.win_share_ms_over_kms).toBeLessThan(0.7);
    expect(narrow.data.insights.matches_new_to_kms).not.toBeNull();
    const empty = await preview({ players: [], tournaments: [], matches: [], params: { d: 10 } });
    expect(empty.status).toBe(200);
    expect(empty.data.table).toEqual([]);
    expect(empty.data.insights.win_share_ms_over_kms).toBe(0.9091);
  });
});

describe('analysis', () => {
  it('the win share grows on a narrow scale; equal ratings give a half', () => {
    expect(winShare(50, 40, 10)).toBeGreaterThan(winShare(50, 40, 30));
    expect(winShare(40, 40, 15)).toBeCloseTo(0.5);
  });
  it('the path of a newcomer to КМС', () => {
    const free = matchesToLevel(1, 40, engineParams({ maxDelta: 0 }))!;
    expect(free).toBeLessThan(60);
    expect(matchesToLevel(1, 40, engineParams({ maxDelta: 1, capInTransition: true }))!).toBeGreaterThan(free);
    expect(matchesToLevel(1, 40, engineParams({ kStandard: 0, kTransition: 0 }))).toBeNull();
    expect(matchesToLevel(40, 40, engineParams())).toBe(0);
  });
  it('insights together', () => {
    const out = insights(engineParams());
    expect(out.win_share_ms_over_kms).toBeGreaterThan(0.5);
    expect(out.win_share_ms_over_kms).toBeLessThan(1);
    expect(out.matches_new_to_kms).not.toBeNull();
  });
});
