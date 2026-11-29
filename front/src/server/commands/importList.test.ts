import { readFileSync } from 'node:fs';
import path from 'node:path';

import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { ratingRatingprofile as profiles, tournamentsTournament, usersUser } from '../db/schema';
import { readFirstSheet } from '../files/xlsxRead';
import * as engine from '../rating/engine';
import { createAthlete } from '../rating/services';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { RATING_TABLES, tournament } from '../testing/rating';
import { CommandError } from './cli';
import { importRatingList } from './importList';

/* Перенос back/rating/tests/test_import_list.py ✳ (29.11.2026) — загрузка рейтинг-листа федерации. Листы —
   настоящие файлы openpyxl (`fixtures/`, записаны back/rating/tools/make_import_fixtures.py). */

withTestDatabase(RATING_TABLES);

const F = (name: string) => path.join(__dirname, 'fixtures', name);
const lines: string[] = [];
const run = (files: string[], args: Record<string, string> = {}) => {
  lines.length = 0;
  return db().transaction((tx) => importRatingList(tx, args, files.map(F), (l) => lines.push(l)));
};
const cards = () => db().select({ p: profiles, name: usersUser.name }).from(profiles).innerJoin(usersUser, eq(usersUser.id, profiles.userId));
const card = async (name: string) => (await cards()).find((c) => c.name === name)!.p;

describe('xlsx reader', () => {
  it('reads shared strings, numbers and date cells from an openpyxl file', () => {
    const rows = readFirstSheet(readFileSync(F('dates.xlsx')));
    expect(rows[5]).toEqual(['Nж', 'Rж', 'Rи', 'N', 'Ф.И.О.', 'Гр', 'Город']);
    expect(rows[6]).toEqual([1, 12.5, 12.5, 3, 'ДАТОВ Дата', new Date(Date.UTC(2004, 2, 14)), 'г. Астана']);
    expect(rows[0]).toEqual([]);
  });
});

describe('import_rating_list', () => {
  it('loads by the Rж column, one card per person', async () => {
    await run(['men.xlsx', 'u17.xlsx']);
    expect(await cards()).toHaveLength(4);
    const g = await card('Герасименко Кирилл');
    expect([g.value, g.region, g.sex, g.birthDate, g.birthYear, g.origin]).toEqual(['79.00', 'Астана', 'm', '1996-12-18', 1996, 'legacy']);
    expect((await card('Курмангалиев Алан')).region).toBe('Карагандинская область');
    expect((await card('Zhumagul Marlen')).region).toBe('Туркестанская область');
    expect((await card('Толебаев Самат')).region).toBe('Туркестанская область');
    expect(lines.at(-1)).toBe('Строк в листах: 5, заведено спортсменов: 4');
  });

  it('a repeated load does not duplicate', async () => {
    await run(['men.xlsx', 'u17.xlsx']);
    await run(['men.xlsx', 'u17.xlsx']);
    expect(await cards()).toHaveLength(4);
  });

  it('an unknown region cancels the whole load', async () => {
    await expect(run(['bad.xlsx'])).rejects.toThrow(/Луна/);
    expect(await cards()).toHaveLength(0);
  });

  it('--wipe removes tournaments and players but not roles or staff', async () => {
    const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
    const admin = await makeUser({ name: 'Суперпользователь', isStaff: true });
    const player = await makeUser({ name: 'Старый игрок' });
    await tournament(chair.id, { name: 'Старый турнир' });
    await run(['men.xlsx', 'u17.xlsx'], { wipe: 'true' });
    expect(await db().select().from(tournamentsTournament)).toHaveLength(0);
    expect(await db().select().from(usersUser).where(eq(usersUser.id, player.id))).toHaveLength(0);
    for (const u of [chair, admin]) expect(await db().select().from(usersUser).where(eq(usersUser.id, u.id))).toHaveLength(1);
    expect(await cards()).toHaveLength(4);
  });

  it('a women list creates female athletes; each list keeps its sex', async () => {
    await run(['women.xlsx', 'girls.xlsx']);
    expect((await cards()).map((c) => c.p.sex)).toEqual(['f', 'f']);
    expect((await card('Акашева Зауреш')).value).toBe('72.00');
  });

  it('men and women together — each with their own sex', async () => {
    await run(['men.xlsx', 'u17.xlsx', 'women-almaty.xlsx']);
    expect([(await card('Герасименко Кирилл')).sex, (await card('Акашева Зауреш')).sex]).toEqual(['m', 'f']);
  });

  it('an unknown sheet title cancels the load', async () => {
    await expect(run(['veterans.xlsx'])).rejects.toThrow(/ветераны/);
    expect(await cards()).toHaveLength(0);
  });

  it('the October sheet is read by its header', async () => {
    await run(['oct-women.xlsx']);
    const [only] = await cards();
    expect([only.name, only.p.value, only.p.sex, only.p.birthDate, only.p.region]).toEqual(['Жармухамбетова Алуа', '25.00', 'f', '2008-09-26', 'Абайская область']);
  });

  it('a foreign city becomes the region; an unknown one still refuses', async () => {
    await run(['oct-foreign.xlsx']);
    expect([(await card('Авазов Шохжахон')).region, (await card('Попов Андрей')).region]).toEqual(['Ташкент', 'Нижний Новгород']);
    await expect(run(['oct-bad.xlsx'])).rejects.toThrow(CommandError);
    await expect(run(['oct-bad.xlsx'])).rejects.toThrow(/Астанаа/);
    expect(await cards()).toHaveLength(2);
  });

  it('the same person in Kazakh letters and another word order is not duplicated', async () => {
    await createAthlete(db(), { name: 'ҚАЛДЫБАЙ Нұртас', region: 'Мангистауская область', sex: 'm', birthDate: '2011-12-31', origin: engine.ORIGIN_LEGACY, legacy: 4 });
    await createAthlete(db(), { name: 'Ёлкин Пётр', region: 'Астана', sex: 'm', birthDate: '2000-01-01', origin: engine.ORIGIN_LEGACY, legacy: 10 });
    await run(['oct-kazakh.xlsx']);
    expect(await cards()).toHaveLength(3);
  });

  it('--dry-run only reports', async () => {
    await run(['oct-dry.xlsx'], { 'dry-run': 'true' });
    expect(await cards()).toHaveLength(0);
    expect(lines.join('\n')).toContain('будет заведено: 2.');
    expect(lines.join('\n')).toContain('Авазов Шохжахон');
  });

  it('a 1900 date is a placeholder — the card has no date; a repeat keeps one card', async () => {
    await run(['oct-1900.xlsx']);
    const [only] = await cards();
    expect([only.name, only.p.birthDate, only.p.birthYear, only.p.value]).toEqual(['Ма Чжен', null, null, '42.00']);
    await run(['oct-1900.xlsx']);
    expect(await cards()).toHaveLength(1);
  });

  it('--update-regions fills an empty region and leaves a filled one', async () => {
    await createAthlete(db(), { name: 'Авазов Шохжахон', region: '', sex: 'm', birthDate: '2013-08-29', origin: engine.ORIGIN_LEGACY, legacy: 30 });
    await createAthlete(db(), { name: 'Иванов Иван', region: 'Алматы', sex: 'm', birthDate: '2000-01-01', origin: engine.ORIGIN_LEGACY, legacy: 20 });
    await run(['oct-regions.xlsx'], { 'update-regions': 'true', 'dry-run': 'true' });
    expect((await card('Авазов Шохжахон')).region).toBe('');
    await run(['oct-regions.xlsx'], { 'update-regions': 'true' });
    const a = await card('Авазов Шохжахон');
    expect([a.region, a.value]).toEqual(['Ташкент', '30.00']);
    expect((await card('Иванов Иван')).region).toBe('Алматы');
    expect(await cards()).toHaveLength(2);
  });

  it('a date cell and a fractional rating load as-is', async () => {
    await run(['dates.xlsx']);
    const d = await card('Датов Дата');
    expect([d.birthDate, d.value]).toEqual(['2004-03-14', '12.50']);
  });
});
