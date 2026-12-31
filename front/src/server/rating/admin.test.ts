import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { ratingRatingentry as entries, ratingRatingprofile as profiles, usersUser } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { card, knownParams, RATING_TABLES, x } from '../testing/rating';
import * as r from './routes';
import * as s from './services';

/* Перенос back/rating/tests: test_journal, test_remove, test_merge, test_athletes ✳ (29.11.2026) — правки
   председателя ГСК: журнал, удаление и возврат, объединение дублей, заведение спортсмена. */

withTestDatabase(RATING_TABLES);
beforeEach(knownParams);

async function athlete(name: string, legacy: number) {
  const u = await makeUser({ name });
  await s.getOrCreateProfile(x(), u.id, { origin: 'legacy', legacy });
  return u;
}
const chairman = () => makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
const journal = (user: string | null, query = '') => callJson(r.journalRoute, { user, url: `http://test/api/rating/journal/?${query}` });
const allNames = async () => (await callJson(r.listRoute, { url: 'http://test/api/rating/?all=1' })).data.results.map((p: { name: string }) => p.name);
const entriesOf = async (userId: string) => db().select().from(entries).where(eq(entries.profileId, (await card(userId)).id));

describe('journal', () => {
  it('only for the chairman', async () => {
    expect((await journal(null)).status).toBe(401);
    expect((await journal((await makeUser({ isStaff: true })).id)).status).toBe(403);
    expect((await journal((await chairman()).id)).status).toBe(200);
  });

  it('all athletes, newest first, with the author', async () => {
    const first = await athlete('Первый', 40);
    const second = await athlete('Второй', 30);
    const ch = await chairman();
    await s.registerCorrection(x(), first.id, 41, 'Опечатка', ch.id);
    await s.registerNoShow(x(), second.id, { reason: 'Не явился', actorId: ch.id });
    const d = (await journal(ch.id)).data;
    expect(d.count).toBe(4);
    const top = d.results[0];
    expect([top.kind, top.athlete_name, top.created_by_name, top.delta]).toEqual(['no_show', 'Второй', 'Председатель', '-0.20']);
    expect(d.results[1].kind).toBe('correction');
  });

  it('filters by kind and searches by athlete', async () => {
    const first = await athlete('Первый', 40);
    await athlete('Второй', 30);
    await s.registerCorrection(x(), first.id, 41, 'Опечатка');
    const ch = await chairman();
    expect((await journal(ch.id, 'kind=correction')).data.results.map((e: { athlete_name: string }) => e.athlete_name)).toEqual(['Первый']);
    await athlete('Ахметов Ерлан', 40);
    await athlete('Ким Виктор', 30);
    expect(new Set((await journal(ch.id, `q=${encodeURIComponent('Ким')}`)).data.results.map((e: { athlete_name: string }) => e.athlete_name))).toEqual(new Set(['Ким Виктор']));
  });

  it('reverted rows stay, marked', async () => {
    const u = await athlete('Спортсмен', 40);
    const e = await s.registerCorrection(x(), u.id, 45, 'Опечатка');
    await db().update(entries).set({ isReverted: true }).where(eq(entries.id, e.id));
    const d = (await journal((await chairman()).id, 'kind=correction')).data;
    expect(d.count).toBe(1);
    expect(d.results[0].is_reverted).toBe(true);
  });
});

describe('removal from the rating', () => {
  it('a removed athlete leaves the list and the public card', async () => {
    const gone = await athlete('Удаляемый', 30);
    const stays = await athlete('Остаётся', 20);
    const ch = await chairman();
    const res = await callJson(r.removeRoute, { user: ch.id, body: { reason: 'Дубль из импорта' }, params: { userId: gone.id } });
    expect(res.status).toBe(201);
    expect([res.data.kind, res.data.reason]).toEqual(['remove', 'Дубль из импорта']);
    expect(await allNames()).toEqual(['Остаётся']);
    expect((await callJson(r.cardRoute, { user: ch.id, params: { userId: gone.id } })).data.profile.removed_at).not.toBeNull();
    expect((await callJson(r.cardRoute, { user: stays.id, params: { userId: gone.id } })).status).toBe(404);
    expect((await card(gone.id)).value).toBe('30.00');
    expect((await entriesOf(gone.id)).filter((e) => e.kind === 'remove' && e.createdById === ch.id)).toHaveLength(1);
  });

  it('only by the chairman, no reason needed, not twice', async () => {
    const gone = await athlete('Игрок', 30);
    expect((await callJson(r.removeRoute, { user: gone.id, body: {}, params: { userId: gone.id } })).status).toBe(403);
    expect(await allNames()).toEqual(['Игрок']);
    const ch = await chairman();
    expect((await callJson(r.removeRoute, { user: ch.id, body: {}, params: { userId: gone.id } })).status).toBe(201);
    expect(await allNames()).toEqual([]);
    expect((await callJson(r.removeRoute, { user: ch.id, body: {}, params: { userId: gone.id } })).status).toBe(400);
  });

  it('restore returns the athlete with the same value', async () => {
    const gone = await athlete('Возвращённый', 30);
    const ch = await chairman();
    await callJson(r.removeRoute, { user: ch.id, body: { reason: 'ошибка' }, params: { userId: gone.id } });
    expect((await callJson(r.restoreRoute, { user: ch.id, method: 'DELETE', params: { userId: gone.id } })).status).toBe(200);
    const rows = (await callJson(r.listRoute, { url: 'http://test/api/rating/?all=1' })).data.results;
    expect(rows.map((p: { name: string; value: string }) => [p.name, p.value])).toEqual([['Возвращённый', '30.00']]);
    expect((await callJson(r.restoreRoute, { user: ch.id, method: 'DELETE', params: { userId: gone.id } })).status).toBe(400);
  });
});

describe('merging duplicates (п. 5.3)', () => {
  it('the duplicate history moves over without doubling the start', async () => {
    const main = await athlete('Ким Виктор', 40);
    const dup = await athlete('Ким Виктор (дубль)', 35);
    await s.registerNoShow(x(), dup.id, { reason: 'Не явился' });
    await s.mergeProfiles(x(), main.id, dup.id, 'Один человек, два телефона', (await chairman()).id);
    const k = await card(main.id);
    expect([k.value, k.noShows]).toEqual(['39.80', 1]);
    expect(await db().select().from(profiles).where(eq(profiles.userId, dup.id))).toHaveLength(0);
    const kinds = (await entriesOf(main.id)).map((e) => `${e.kind}:${e.isReverted}`);
    expect(kinds.filter((k2) => k2 === 'start:false')).toHaveLength(1);
    expect(kinds.filter((k2) => k2 === 'start:true')).toHaveLength(1);
    expect(kinds).toContain('no_show:false');
  });

  it('the merge is recorded in the journal', async () => {
    const main = await athlete('Спортсмен', 40);
    const dup = await athlete('Спортсмен (дубль)', 30);
    const ch = await chairman();
    await s.mergeProfiles(x(), main.id, dup.id, 'Документ удостоверения совпал', ch.id);
    const row = (await entriesOf(main.id)).find((e) => e.kind === 'merge')!;
    expect([row.delta, row.createdById]).toEqual(['0.00', ch.id]);
    expect(row.reason).toContain('Документ удостоверения совпал');
    expect(row.reason).toContain('Спортсмен (дубль)');
  });

  it('not with itself, not without a reason', async () => {
    const a = await athlete('А', 40);
    const b = await athlete('Б', 30);
    await expect(s.mergeProfiles(x(), a.id, a.id, 'Ошибка')).rejects.toThrow(/саму с собой/);
    await expect(s.mergeProfiles(x(), a.id, b.id, '  ')).rejects.toThrow(/Основание/);
  });

  it('through the API: chairman only; 400 without a reason', async () => {
    const a = await athlete('Основная', 40);
    const b = await athlete('Дубль', 30);
    const body = { keep_user_id: a.id, drop_user_id: b.id, reason: 'Дубль' };
    expect((await callJson(r.mergeRoute, { body })).status).toBe(401);
    expect((await callJson(r.mergeRoute, { user: (await makeUser({ isStaff: true })).id, body })).status).toBe(403);
    const ch = await chairman();
    const noReason = await callJson(r.mergeRoute, { user: ch.id, body: { ...body, reason: '' } });
    expect(noReason.status).toBe(400);
    expect(noReason.data.detail).toContain('Основание');
    const res = await callJson(r.mergeRoute, { user: ch.id, body });
    expect(res.status).toBe(200);
    expect(res.data.value).toBe('40.00');
    expect((await callJson(r.cardRoute, { user: a.id, params: { userId: b.id } })).status).toBe(404);
  });
});

describe('creating an athlete', () => {
  const create = async (body: Record<string, unknown>) => callJson(r.athletesRoute, { user: (await chairman()).id, body });

  it('a legacy rating carries over', async () => {
    const res = await create({ name: 'Серикбаев Нурлан', region: 'Карагандинская область', sex: 'm', birth_year: 2004, origin: 'legacy', legacy: '42.5' });
    expect(res.status).toBe(201);
    expect([res.data.name, res.data.value, res.data.origin, res.data.region]).toEqual(['Серикбаев Нурлан', '42.50', 'legacy', 'Карагандинская область']);
    const found = (await callJson(r.listRoute, { url: `http://test/api/rating/?q=${encodeURIComponent('Серикбаев')}` })).data.results;
    expect(found.map((p: { name: string }) => p.name)).toEqual(['Серикбаев Нурлан']);
  });

  it('a new athlete starts at one; an ITTF one from the position', async () => {
    const res = await create({ name: 'Жанова Айгерим', sex: 'f', origin: 'new' });
    expect([res.data.value, res.data.origin]).toEqual(['1.00', 'new']);
    const ittf = await create({ name: 'Легионер', origin: 'ittf', ittf_position: 100 });
    expect(ittf.data.value).toBe('43.95');
    const [p] = await db().select({ pos: profiles.ittfPosition }).from(profiles).innerJoin(usersUser, eq(usersUser.id, profiles.userId))
      .where(and(eq(usersUser.name, 'Легионер')));
    expect(p.pos).toBe(100);
  });

  it('not without a name or a starting value', async () => {
    expect((await create({ name: '  ', origin: 'new' })).status).toBe(400);
    const res = await create({ name: 'Кто-то', origin: 'legacy' });
    expect(res.status).toBe(400);
    expect(res.data.detail).toContain('прежн');
    expect((await create({ name: 'Кто-то', origin: 'ittf' })).status).toBe(400);
  });

  it('only the chairman creates athletes', async () => {
    const body = { name: 'Кто-то', origin: 'new' };
    expect((await callJson(r.athletesRoute, { body })).status).toBe(401);
    expect((await callJson(r.athletesRoute, { user: (await makeUser({ isStaff: true })).id, body })).status).toBe(403);
    expect(await db().select().from(usersUser).where(eq(usersUser.name, 'Кто-то'))).toHaveLength(0);
  });
});
