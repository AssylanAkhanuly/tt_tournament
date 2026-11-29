import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { ratingRatingprofile as profiles } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson, type Route } from '../testing/http';
import { knownParams, RATING_TABLES, x } from '../testing/rating';
import * as r from './routes';
import * as s from './services';

/* Перенос back/rating/tests: test_age_categories, test_regions ✳ (29.11.2026) — возрастные категории
   соревнования (диапазоны дат рождения, без даты — по году) и закреплённый список регионов. */

withTestDatabase(RATING_TABLES);

let chair = '';
beforeEach(async () => {
  await knownParams();
  chair = (await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] })).id;
});
const api = (route: Route, body?: unknown, params: Record<string, string> = {}, url?: string) => callJson(route, { user: chair, body, params, url });

async function athlete(name: string, legacy: number, over: Partial<typeof profiles.$inferInsert> = {}) {
  const u = await makeUser({ name });
  const p = await s.getOrCreateProfile(x(), u.id, { origin: 'legacy', legacy });
  if (Object.keys(over).length) await db().update(profiles).set(over).where(eq(profiles.id, p.id));
  return u;
}

const CATEGORIES = [
  { name: '2009 г.р. и моложе', born_from: '2009-01-01', born_to: '2026-09-14' },
  { name: 'Ветераны 40–49', born_from: '1977-01-01', born_to: '1986-12-31' },
];
async function create(categories: unknown = CATEGORIES) {
  const res = await api(r.protocolCreateRoute, { name: 'Кубок', date: '2026-09-14', level: 'republic', age_categories: categories });
  expect(res.status).toBe(201);
  return res.data;
}
async function candidates(tid: string, query = '') {
  const res = await api(r.candidatesRoute, undefined, { pk: tid }, `http://test/api/rating/protocols/${tid}/candidates/?${query}`);
  expect(res.status).toBe(200);
  return res.data.map((p: { name: string }) => p.name);
}

describe('age categories', () => {
  it('an athlete is created with a birth date; the year comes from it', async () => {
    const res = await api(r.athletesRoute, { name: 'Иванов Иван Иванович', birth_date: '2010-05-01', sex: 'm', origin: 'new' });
    expect(res.status).toBe(201);
    expect([res.data.birth_date, res.data.birth_year]).toEqual(['2010-05-01', 2010]);
    const list = (await callJson(r.listRoute, { url: 'http://test/api/rating/?all=1' })).data.results;
    expect(list.map((p: { name: string; birth_date: string }) => [p.name, p.birth_date])).toEqual([['Иванов Иван Иванович', '2010-05-01']]);
  });

  it('the birth date is real and not in the future', async () => {
    for (const bad of ['2099-01-01', '2010-13-40', 'вчера']) {
      expect((await api(r.athletesRoute, { name: 'Кто-то', birth_date: bad, origin: 'new' })).status).toBe(400);
    }
  });

  it('a tournament with several categories; an unnamed one is labelled by its range', async () => {
    const t = await create();
    expect(t.age_categories.map((c: { name: string; born_from: string; born_to: string }) => [c.name, c.born_from, c.born_to])).toEqual([
      ['2009 г.р. и моложе', '2009-01-01', '2026-09-14'],
      ['Ветераны 40–49', '1977-01-01', '1986-12-31'],
    ]);
    expect(t.age_categories.every((c: { id: number }) => c.id)).toBe(true);
    expect((await create([{ name: ' ', born_from: '1977-01-01', born_to: '1986-12-31' }])).age_categories[0].name).toBe('01.01.1977 — 31.12.1986');
    expect((await create([])).age_categories).toEqual([]);
  });

  it('the range is checked; duplicate labels are refused', async () => {
    for (const bad of [
      [{ born_from: '2010-01-01', born_to: '2009-01-01' }],
      [{ born_from: '', born_to: '2009-01-01' }],
      [{ born_from: '2009-01-01' }],
      'не список',
    ]) {
      expect((await api(r.protocolCreateRoute, { name: 'Кубок', date: '2026-09-14', level: 'republic', age_categories: bad })).status).toBe(400);
    }
    for (const dup of [
      [{ name: 'Ветераны', born_from: '1977-01-01', born_to: '1986-12-31' }, { name: ' Ветераны ', born_from: '1967-01-01', born_to: '1976-12-31' }],
      [{ name: '', born_from: '1977-01-01', born_to: '1986-12-31' }, { name: '', born_from: '1977-01-01', born_to: '1986-12-31' }],
    ]) {
      const res = await api(r.protocolCreateRoute, { name: 'Кубок', date: '2026-09-14', level: 'republic', age_categories: dup });
      expect(res.status).toBe(400);
      expect(res.data.detail).toContain('назван');
    }
  });

  it('candidates fit by age and sex; without a date — by year', async () => {
    await athlete('Юниор', 30, { sex: 'm', birthDate: '2010-05-01', birthYear: 2010 });
    await athlete('Ветеранша', 25, { sex: 'f', birthDate: '1980-03-03', birthYear: 1980 });
    await athlete('Без даты', 20, { sex: 'm', birthYear: 2009 });
    await athlete('Взрослый', 40, { sex: 'm', birthDate: '1995-01-01', birthYear: 1995 });
    await athlete('Неизвестный', 10);
    const t = await create();
    const [u17, vet] = t.age_categories.map((c: { id: number }) => c.id);
    expect(await candidates(t.id)).toEqual(['Юниор', 'Ветеранша', 'Без даты']);
    expect(await candidates(t.id, `category=${u17}`)).toEqual(['Юниор', 'Без даты']);
    expect(await candidates(t.id, `category=${vet}`)).toEqual(['Ветеранша']);
    expect(await candidates(t.id, 'sex=m')).toEqual(['Юниор', 'Без даты']);
    expect(await candidates(t.id, `sex=f&category=${u17}`)).toEqual([]);
    expect(await candidates(t.id, `q=${encodeURIComponent('Юни')}`)).toEqual(['Юниор']);
    expect((await api(r.candidatesRoute, undefined, { pk: t.id }, `http://test/x/?category=999999`)).status).toBe(400);
  });

  it('range bounds are inclusive', async () => {
    await athlete('В последний день', 30, { sex: 'm', birthDate: '1986-12-31', birthYear: 1986 });
    await athlete('На день позже', 20, { sex: 'm', birthDate: '1987-01-01', birthYear: 1987 });
    await athlete('В первый день', 10, { sex: 'm', birthDate: '1977-01-01', birthYear: 1977 });
    const t = await create([{ name: 'Вет', born_from: '1977-01-01', born_to: '1986-12-31' }]);
    expect(await candidates(t.id)).toEqual(['В последний день', 'В первый день']);
  });

  it('without categories everyone but those already added', async () => {
    const a = await athlete('А', 30, { sex: 'm', birthYear: 1990 });
    await athlete('Б', 20);
    const t = await create([]);
    expect(await candidates(t.id)).toEqual(['А', 'Б']);
    expect((await api(r.participantAddRoute, { user_id: a.id }, { pk: t.id })).status).toBe(200);
    expect(await candidates(t.id)).toEqual(['Б']);
  });

  it('participants carry sex, year and categories', async () => {
    const y = await athlete('Юниор', 20, { sex: 'm', birthDate: '2010-05-01', birthYear: 2010, region: 'Павлодар' });
    const v = await athlete('Ветеранша', 20, { sex: 'f', birthDate: '1980-03-03', birthYear: 1980 });
    const t = await create();
    const [u17, vet] = t.age_categories.map((c: { id: number }) => c.id);
    for (const u of [y, v]) await api(r.participantAddRoute, { user_id: u.id }, { pk: t.id });
    const d = (await api(r.protocolRoute, undefined, { pk: t.id })).data;
    const byName = Object.fromEntries(d.participants.map((p: { name: string }) => [p.name, p]));
    const j = byName['Юниор'];
    expect([j.sex, j.birth_year, j.birth_date, j.region, j.categories]).toEqual(['m', 2010, '2010-05-01', 'Павлодар', [u17]]);
    expect(byName['Ветеранша'].categories).toEqual([vet]);
  });

  it('only the chairman sees candidates', async () => {
    const t = await create();
    expect((await callJson(r.candidatesRoute as Route, { params: { pk: t.id } })).status).toBe(401);
  });
});

describe('regions', () => {
  it('the list for the screen: 20 Kazakhstan regions, then 9 CIS countries', async () => {
    const d = (await callJson(r.regionsRoute as Route)).data;
    expect(d).toHaveLength(29);
    expect(d.slice(0, 3)).toEqual(['Астана', 'Алматы', 'Шымкент']);
    expect(d.slice(20)).toEqual(['Азербайджан', 'Армения', 'Беларусь', 'Кыргызстан', 'Молдова', 'Россия', 'Таджикистан', 'Туркменистан', 'Узбекистан']);
    expect(d).toContain('Улытауская область');
  });

  it('a region only from the list — also for a new tournament participant', async () => {
    const create = (region: string) => api(r.athletesRoute, { name: 'Спортсмен ' + region, region, origin: 'new' });
    expect((await create('Павлодарская область')).status).toBe(201);
    expect((await create('')).status).toBe(201);
    for (const bad of ['Павлодар', 'БҚО', 'Московская область']) {
      const res = await create(bad);
      expect(res.status).toBe(400);
      expect(res.data.detail.toLowerCase()).toContain('регион');
    }
    const t = (await api(r.protocolCreateRoute, { name: 'Кубок', date: '2026-09-16', level: 'republic' })).data;
    const res = await api(r.participantAddRoute, { new: { name: 'Новичок', region: 'Павлодар', origin: 'new' } }, { pk: t.id });
    expect(res.status).toBe(400);
    expect(res.data.detail.toLowerCase()).toContain('регион');
  });

  it('an athlete from a CIS country is created', async () => {
    const res = await api(r.athletesRoute, { name: 'Гость Из Ташкента', region: 'Узбекистан', sex: 'm' });
    expect(res.status).toBe(201);
    expect(res.data.region).toBe('Узбекистан');
  });
});
