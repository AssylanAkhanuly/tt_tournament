import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { ratingRatingentry as entries, ratingRatingprofile as profiles } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { card, knownParams, RATING_TABLES, x } from '../testing/rating';
import { toCents } from './decimal';
import * as r from './routes';
import * as s from './services';

/* Перенос back/rating/tests/test_api.py ✳ (29.11.2026): порядок строк листа, отбор, страницы, карточка,
   неявка и исправление — с конкретными числами и правами. */

withTestDatabase(RATING_TABLES);
beforeEach(knownParams);

async function athlete(name: string, legacy: number, over: Partial<typeof profiles.$inferInsert> = {}) {
  const u = await makeUser({ name });
  const p = await s.getOrCreateProfile(x(), u.id, { origin: 'legacy', legacy });
  if (Object.keys(over).length) await db().update(profiles).set(over).where(eq(profiles.id, p.id));
  return u;
}
const list = async (query = '') => (await callJson(r.listRoute, { url: `http://test/api/rating/?${query}` })).data;
const chairman = () => makeUser({ name: 'Федерация', roles: ['gsk_chairman'] });

describe('rating list', () => {
  it('is sorted by rating, descending', async () => {
    await athlete('Слабый', 12);
    await athlete('Сильный', 55);
    await athlete('Средний', 33);
    const d = await list();
    expect(d.results.map((p: { name: string }) => p.name)).toEqual(['Сильный', 'Средний', 'Слабый']);
    expect(d.results[0].value).toBe('55.00');
    expect(d.count).toBe(3);
  });

  it('sorts by a column on the server; an unknown column gives the default', async () => {
    await athlete('Ярмуханбетов Асхат', 12, { birthYear: 2005, region: 'Астана' });
    await athlete('Абдиров Ерлан', 55, { birthYear: 1999, region: 'Шымкент' });
    await athlete('Иванов Пётр', 33, { birthYear: 2012, region: 'Алматы' });
    const names = (await list('sort=name')).results.map((p: { name: string }) => p.name);
    expect(names).toEqual(['Абдиров Ерлан', 'Иванов Пётр', 'Ярмуханбетов Асхат']);
    expect((await list('sort=-name')).results.map((p: { name: string }) => p.name)).toEqual([...names].reverse());
    expect((await list('sort=birth_year')).results.map((p: { birth_year: number }) => p.birth_year)).toEqual([1999, 2005, 2012]);
    expect((await list('sort=region')).results.map((p: { region: string }) => p.region)).toEqual(['Алматы', 'Астана', 'Шымкент']);
    expect((await list('sort=value')).results.map((p: { value: string }) => p.value)).toEqual(['12.00', '33.00', '55.00']);
    for (const bad of ['', encodeURIComponent('; drop table'), 'unknown']) {
      expect((await list(`sort=${bad}`)).results.map((p: { value: string }) => p.value)).toEqual(['55.00', '33.00', '12.00']);
    }
  });

  it('filters by country derived from the region', async () => {
    await athlete('Казахстанский', 30, { region: 'Алматы' });
    await athlete('Бишкекский', 20, { region: 'Бишкек' });
    await athlete('Кыргызский', 10, { region: 'Кыргызстан' });
    await athlete('Без региона', 5, { region: '' });
    const names = async (q: string) => (await list(q)).results.map((p: { name: string }) => p.name);
    expect(await names('country=' + encodeURIComponent('Кыргызстан'))).toEqual(['Бишкекский', 'Кыргызский']);
    expect(await names('country=' + encodeURIComponent('Казахстан'))).toEqual(['Казахстанский']);
    expect(await names('country=' + encodeURIComponent('Атлантида'))).toEqual([]);
    expect((await callJson(r.countriesRoute, {})).data[0]).toBe('Казахстан');
  });

  it('is open without signing in', async () => {
    await athlete('Кто угодно', 20);
    expect((await callJson(r.listRoute, { url: 'http://test/api/rating/' })).status).toBe(200);
  });

  it('filters by sex', async () => {
    await athlete('Он', 20, { sex: 'm' });
    await athlete('Она', 30, { sex: 'f' });
    expect((await list('sex=f')).results.map((p: { name: string }) => p.name)).toEqual(['Она']);
  });

  it('an age step is a subset of the general list', async () => {
    const year = new Date().getFullYear();
    await athlete('Юниор', 25, { birthYear: year - 14 });
    await athlete('Взрослый', 40, { birthYear: year - 30 });
    const d = await list('age=U15');
    expect(d.results.map((p: { name: string }) => p.name)).toEqual(['Юниор']);
    expect(d.results[0].value).toBe('25.00');
  });

  it('inactive athletes are not in the current list', async () => {
    await athlete('Активный', 20, { status: 'active' });
    await athlete('Пауза', 44, { status: 'inactive' });
    expect((await list()).results.map((p: { name: string }) => p.name)).toEqual(['Активный']);
    const d = await list('status=inactive');
    expect(d.results.map((p: { name: string }) => p.name)).toEqual(['Пауза']);
    expect(d.results[0].value).toBe('44.00');
  });

  it('pages', async () => {
    for (let i = 0; i < 5; i++) await athlete(`И${i}`, 10 + i);
    const d = await list('page_size=2&page=2');
    expect(d.count).toBe(5);
    expect(d.results.map((p: { name: string }) => p.name)).toEqual(['И2', 'И1']);
  });

  it('the page size is capped at 500', async () => {
    await athlete('Один', 20);
    expect((await list('page_size=100000')).page_size).toBe(500);
  });
});

describe('athlete card', () => {
  it('returns the history with its terms', async () => {
    const u = await athlete('Игрок', 20);
    await athlete('Соперник', 20);
    await s.registerNoShow(x(), u.id, { reason: 'не явился' });
    expect((await callJson(r.cardRoute, { params: { userId: u.id } })).status).toBe(401); // гостю — только лист
    const d = (await callJson(r.cardRoute, { user: u.id, params: { userId: u.id } })).data;
    expect(d.profile.name).toBe('Игрок');
    const kinds = new Set(d.history.map((h: { kind: string }) => h.kind));
    expect(kinds.has('start') && kinds.has('no_show')).toBe(true);
    const ns = d.history.find((h: { kind: string }) => h.kind === 'no_show');
    expect([ns.delta, ns.reason]).toEqual(['-0.20', 'не явился']);
  });

  it('shows the place in the list', async () => {
    await athlete('Первый', 60);
    const second = await athlete('Второй', 30);
    const d = (await callJson(r.cardRoute, { user: second.id, params: { userId: second.id } })).data;
    expect([d.place, d.of]).toEqual([2, 2]);
  });

  it('no card for someone without a rating', async () => {
    const u = await makeUser({ name: 'Без карточки' });
    expect((await callJson(r.cardRoute, { user: u.id, params: { userId: u.id } })).status).toBe(404);
  });
});

describe('no-show and correction', () => {
  it('only the chairman records a no-show; a reason is required', async () => {
    const u = await athlete('Игрок', 20);
    expect((await callJson(r.noShowRoute, { user: u.id, body: { user_id: u.id, reason: 'х' } })).status).toBe(403);
    const ch = await chairman();
    expect((await callJson(r.noShowRoute, { user: ch.id, body: { user_id: u.id } })).status).toBe(400);
    expect((await card(u.id)).value).toBe('20.00');
  });

  it('a no-show takes points and is written to the history', async () => {
    const u = await athlete('Игрок', 20);
    const ch = await chairman();
    const res = await callJson(r.noShowRoute, { user: ch.id, body: { user_id: u.id, reason: 'снялся после закрытия приёма' } });
    expect(res.status).toBe(201);
    expect(res.data.delta).toBe('-0.20');
    expect((await card(u.id)).value).toBe('19.80');
  });

  it('correction: chairman only, with a reason', async () => {
    const u = await athlete('Игрок', 20);
    expect((await callJson(r.correctionRoute, { user: u.id, body: { user_id: u.id, value: 25, reason: 'хочу' } })).status).toBe(403);
    const ch = await chairman();
    expect((await callJson(r.correctionRoute, { user: ch.id, body: { user_id: u.id, value: 25 } })).status).toBe(400);
    expect((await card(u.id)).value).toBe('20.00');
  });

  it('a correction appends the difference and leaves past rows alone', async () => {
    const u = await athlete('Игрок', 20);
    const profile = await card(u.id);
    const before = (await db().select().from(entries).where(eq(entries.profileId, profile.id))).length;
    const ch = await chairman();
    const res = await callJson(r.correctionRoute, { user: ch.id, body: { user_id: u.id, value: '20.15', reason: 'перенос прежнего значения с опечаткой' } });
    expect(res.status).toBe(201);
    expect([res.data.kind, res.data.delta]).toEqual(['correction', '0.15']);
    expect((await card(u.id)).value).toBe('20.15');
    const rows = await db().select().from(entries).where(eq(entries.profileId, profile.id));
    expect(rows).toHaveLength(before + 1);
    expect(rows.some((e) => e.isReverted)).toBe(false);
    expect(rows.reduce((sum, e) => sum + toCents(e.delta), 0)).toBe(2015);
  });

  it('a correction never makes the rating negative', async () => {
    const u = await athlete('Игрок', 20);
    const ch = await chairman();
    await callJson(r.correctionRoute, { user: ch.id, body: { user_id: u.id, value: -5, reason: 'ошибка ввода' } });
    expect((await card(u.id)).value).toBe('0.00');
  });

  it('a system admin without the role does not edit the rating', async () => {
    const admin = await makeUser({ name: 'Сисадмин', isStaff: true });
    const u = await athlete('Игрок', 20);
    expect((await callJson(r.noShowRoute, { user: admin.id, body: { user_id: u.id, reason: 'х' } })).status).toBe(403);
    expect((await callJson(r.correctionRoute, { user: admin.id, body: { user_id: u.id, value: 25, reason: 'х' } })).status).toBe(403);
    expect((await card(u.id)).value).toBe('20.00');
  });
});

