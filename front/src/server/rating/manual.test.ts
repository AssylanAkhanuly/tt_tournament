import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { ratingRatingprofile as profiles, tournamentsMatch, tournamentsTournamentparticipant as parts, usersUser } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson, type Route } from '../testing/http';
import { card, knownParams, RATING_TABLES, reload, tournament, x } from '../testing/rating';
import * as manual from './manual';
import * as r from './routes';
import * as s from './services';

/* Перенос back/rating/tests/test_manual.py ✳ (29.11.2026): турнир протоколом вручную — завести, спортсмены,
   матчи, утверждение, возврат на доработку, дата и число партий до победы. */

withTestDatabase(RATING_TABLES);

let chair = '';
beforeEach(async () => {
  await knownParams();
  chair = (await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] })).id;
});

const api = (route: Route, body?: unknown, params: Record<string, string> = {}, method?: string) =>
  callJson(route, { user: chair, body, params, method });

async function athlete(name: string, legacy = 20) {
  const u = await makeUser({ name });
  await s.getOrCreateProfile(x(), u.id, { origin: 'legacy', legacy });
  return u;
}
async function create(name = 'Кубок проверки', level = 'republic', extra: Record<string, unknown> = {}) {
  const res = await api(r.protocolCreateRoute, { name, date: '2026-09-10', level, ...extra });
  expect(res.status).toBe(201);
  return res.data;
}
async function add(tid: string, userId: string) {
  const res = await api(r.participantAddRoute, { user_id: userId }, { pk: tid });
  expect(res.status).toBe(200);
  return res.data;
}
const match = (tid: string, a: string, b: string, sa = 3, sb = 1) => api(r.matchAddRoute, { a, b, score_a: sa, score_b: sb }, { pk: tid });
/** Утверждение и возврат — теперь только расчёт, без ручек председателя ✳ (30.11.2026, RATING.md §5): проверяем
    те же правила вызовом сервиса, ответ — как у прежней ручки. */
async function service(work: () => Promise<unknown>, tid: string) {
  try {
    await work();
  } catch (e) {
    if (e instanceof s.RatingError) return { status: 400, data: { detail: e.message } };
    throw e;
  }
  return api(r.protocolRoute, undefined, { pk: tid });
}
const approve = async (tid: string) =>
  service(async () => manual.approve(x(), (await reload(tid))!, { level: 'republic', places: {}, noThirdPlaceMatch: false }), tid);
const rework = async (tid: string) => service(async () => manual.returnForRework(x(), (await reload(tid))!), tid);
const preview = async (tid: string) => ({ status: 200, data: await manual.preview(x(), (await reload(tid))!, { level: 'republic', places: {}, noThirdPlaceMatch: false }) });
const value = async (id: string) => (await card(id)).value;

describe('create', () => {
  it('creates a manual tournament, visible in the protocol list', async () => {
    const t = await create('Кубок Павлодара', 'region');
    expect([t.name, t.level, t.applied, t.editable]).toEqual(['Кубок Павлодара', 'region', false, true]);
    const tour = await reload(t.id);
    expect([tour.format, tour.status, tour.isRating]).toEqual(['manual', 'open', true]);
    expect((await api(r.protocolsRoute)).data.some((p: { id: string }) => p.id === t.id)).toBe(true);
  });
  it('not without a name', async () => {
    expect((await api(r.protocolCreateRoute, { name: ' ', date: '2026-09-10', level: 'top' })).status).toBe(400);
  });
  it('only the chairman creates', async () => {
    const body = { name: 'Кубок', date: '2026-09-10', level: 'top' };
    expect((await callJson(r.protocolCreateRoute, { body })).status).toBe(401);
    const staff = await makeUser({ isStaff: true });
    expect((await callJson(r.protocolCreateRoute, { user: staff.id, body })).status).toBe(403);
  });
  it('the date is not later than today', async () => {
    const res = await api(r.protocolCreateRoute, { name: 'Будущий', date: '2099-01-01', level: 'republic' });
    expect(res.status).toBe(400);
    expect(res.data.detail.toLowerCase()).toContain('дат');
  });
  it('games to win from the allowed set', async () => {
    for (const n of [1, 8, 'x']) {
      expect((await api(r.protocolCreateRoute, { name: 'Странный', date: '2026-09-10', level: 'republic', games_to_win: n })).status).toBe(400);
    }
  });
});

describe('participants and matches → approval', () => {
  it('athletes, a match and approval give the rating', async () => {
    const a = await athlete('Победитель');
    const b = await athlete('Соперник');
    const t = await create();
    await add(t.id, a.id);
    await add(t.id, b.id);
    const res = await match(t.id, a.id, b.id);
    expect(res.status).toBe(200);
    const [m] = res.data.matches;
    expect([m.a_name, m.score, m.b_name, m.counted]).toEqual(['Победитель', '3:1', 'Соперник', false]);
    const d = await approve(t.id);
    expect(d.status).toBe(200);
    expect([d.data.applied, d.data.editable]).toEqual([true, false]);
    expect(await value(a.id)).toBe('20.30');
    expect((await reload(t.id)).status).toBe('finished');
  });

  it('a new athlete with and without a legacy rating', async () => {
    const t = await create();
    let res = await api(r.participantAddRoute, { new: { name: 'Новиков Пётр', region: 'Павлодарская область', sex: 'm', birth_year: 2005, legacy: '30' } }, { pk: t.id });
    expect(res.status).toBe(200);
    res = await api(r.participantAddRoute, { new: { name: 'Первая Анна', sex: 'f' } }, { pk: t.id });
    expect(res.status).toBe(200);
    const byName = async (name: string) =>
      (await db().select({ p: profiles }).from(profiles).innerJoin(usersUser, eq(usersUser.id, profiles.userId)).where(eq(usersUser.name, name)))[0].p;
    const nov = await byName('Новиков Пётр');
    expect([nov.value, nov.origin, nov.region]).toEqual(['30.00', 'legacy', 'Павлодарская область']);
    const first = await byName('Первая Анна');
    expect([first.value, first.origin]).toEqual(['1.00', 'new']);
    expect(new Set(res.data.participants.map((p: { name: string }) => p.name))).toEqual(new Set(['Новиков Пётр', 'Первая Анна']));
  });

  it('a match only between participants and without a draw', async () => {
    const a = await athlete('А');
    const b = await athlete('Б');
    const stranger = await athlete('Чужой');
    const t = await create();
    await add(t.id, a.id);
    await add(t.id, b.id);
    expect((await match(t.id, a.id, stranger.id)).status).toBe(400);
    expect((await match(t.id, a.id, a.id)).status).toBe(400);
    const draw = await match(t.id, a.id, b.id, 2, 2);
    expect(draw.status).toBe(400);
    expect(draw.data.detail).toContain('ничь');
  });

  it('a participant with matches cannot be removed', async () => {
    const a = await athlete('А');
    const b = await athlete('Б');
    const t = await create();
    await add(t.id, a.id);
    await add(t.id, b.id);
    const m = (await match(t.id, a.id, b.id)).data.matches[0];
    expect((await api(r.participantRemoveRoute, undefined, { pk: t.id, userId: a.id }, 'DELETE')).status).toBe(400);
    expect((await api(r.matchRemoveRoute, undefined, { pk: t.id, mid: m.id }, 'DELETE')).status).toBe(200);
    const res = await api(r.participantRemoveRoute, undefined, { pk: t.id, userId: a.id }, 'DELETE');
    expect(res.status).toBe(200);
    expect(res.data.participants.map((p: { name: string }) => p.name)).toEqual(['Б']);
  });

  it('an approved protocol is closed until returned for rework', async () => {
    const a = await athlete('А');
    const b = await athlete('Б');
    const t = await create();
    await add(t.id, a.id);
    await add(t.id, b.id);
    await match(t.id, a.id, b.id);
    await approve(t.id);
    const closed = await match(t.id, b.id, a.id);
    expect(closed.status).toBe(400);
    expect(closed.data.detail).toContain('доработку');
    const res = await rework(t.id);
    expect(res.status).toBe(200);
    expect([res.data.applied, res.data.editable]).toEqual([false, true]);
    expect(await value(a.id)).toBe('20.00');
    expect((await match(t.id, b.id, a.id)).status).toBe(200);
  });

  it('an empty protocol cannot be approved', async () => {
    const a = await athlete('А');
    const t = await create();
    await add(t.id, a.id);
    const res = await approve(t.id);
    expect(res.status).toBe(400);
    expect(res.data.detail).toContain('матч');
  });

  it('a bracket tournament cannot be edited manually', async () => {
    const a = await athlete('А');
    const bracket = await tournament(a.id, { name: 'Из сетки', format: 'single_elimination' });
    expect((await api(r.participantAddRoute, { user_id: a.id }, { pk: bracket.id })).status).toBe(400);
    expect(await db().select().from(parts).where(eq(parts.tournamentId, bracket.id))).toHaveLength(0);
    expect(await db().select().from(tournamentsMatch)).toHaveLength(0);
  });
});

describe('preview and rework', () => {
  it('a draft preview shows changes and counts nothing', async () => {
    const a = await athlete('А');
    const b = await athlete('Б');
    const t = await create();
    await add(t.id, a.id);
    await add(t.id, b.id);
    expect((await match(t.id, a.id, b.id)).status).toBe(200);
    const res = await preview(t.id);
    expect(res.status).toBe(200);
    expect(res.data.blocked).toBeNull();
    const row = res.data.participants.find((p: { name: string }) => p.name === 'А');
    expect([row!.change, row!.after]).toEqual(['0.30', '20.30']);
    const d = (await api(r.protocolRoute, undefined, { pk: t.id })).data;
    expect([d.applied, d.editable, d.status]).toEqual([false, true, 'open']);
    expect(await value(a.id)).toBe('20.00');
  });

  it('an empty draft preview names the reason', async () => {
    const t = await create();
    const res = await preview(t.id);
    expect(res.status).toBe(200);
    expect(res.data.blocked).toContain('матч');
  });

  it('a bracket tournament does not go back for rework', async () => {
    const owner = await makeUser({ name: 'Организатор' });
    const t = await tournament(owner.id, { name: 'Турнир из сетки', format: 'single_elimination' });
    const res = await rework(t.id);
    expect(res.status).toBe(400);
    expect(res.data.detail).toContain('вручную');
  });

  it('rework is refused if a participant had later changes', async () => {
    const a = await athlete('А');
    const b = await athlete('Б');
    const t = await create();
    await add(t.id, a.id);
    await add(t.id, b.id);
    await match(t.id, a.id, b.id);
    expect((await approve(t.id)).status).toBe(200);
    await s.registerCorrection(x(), a.id, 25, 'Техническая ошибка');
    const res = await rework(t.id);
    expect(res.status).toBe(400);
    expect(res.data.detail).toBeTruthy();
    const d = (await api(r.protocolRoute, undefined, { pk: t.id })).data;
    expect([d.applied, d.editable]).toEqual([true, false]);
    expect(await value(a.id)).toBe('25.00');
  });
});

describe('dates and games to win', () => {
  it('a tournament earlier than one already counted for a participant is not approved', async () => {
    const a = await athlete('А');
    const b = await athlete('Б');
    const c = await athlete('В');
    const late = await create('Поздний');
    await add(late.id, a.id);
    await add(late.id, b.id);
    await match(late.id, a.id, b.id);
    expect((await approve(late.id)).status).toBe(200);
    const afterLate = await value(a.id);
    const early = (await api(r.protocolCreateRoute, { name: 'Ранний', date: '2026-09-01', level: 'republic' })).data;
    await add(early.id, a.id);
    await add(early.id, c.id);
    await match(early.id, a.id, c.id);
    const res = await approve(early.id);
    expect(res.status).toBe(400);
    expect(res.data.detail).toContain('после даты');
    expect(res.data.detail).toContain('А');
    expect(await value(a.id)).toBe(afterLate);
    expect((await preview(early.id)).data.blocked).toContain('после даты');
  });

  it('the score follows the number of games to win', async () => {
    const a = await athlete('А');
    const b = await athlete('Б');
    const t = await create();
    expect(t.games_to_win).toBe(3);
    await add(t.id, a.id);
    await add(t.id, b.id);
    for (const [sa, sb] of [[2, 1], [4, 1], [3, 3], [5, 2]]) expect((await match(t.id, a.id, b.id, sa, sb)).status).toBe(400);
    expect((await match(t.id, a.id, b.id, 2, 1)).data.detail).toContain('до 3');
    expect((await match(t.id, a.id, b.id, 1, 3)).status).toBe(200);
    expect((await create('До семи', 'amateur', { games_to_win: 7 })).games_to_win).toBe(7);
    const five = await create('До пяти', 'amateur', { games_to_win: 5 });
    expect(five.games_to_win).toBe(5);
    await add(five.id, a.id);
    await add(five.id, b.id);
    expect((await match(five.id, a.id, b.id, 5, 3)).status).toBe(200);
    expect((await match(five.id, a.id, b.id, 4, 3)).status).toBe(400);
    const two = await create('До двух', 'amateur', { games_to_win: 2 });
    expect(two.games_to_win).toBe(2);
    await add(two.id, a.id);
    await add(two.id, b.id);
    expect((await match(two.id, a.id, b.id, 2, 0)).status).toBe(200);
    expect((await match(two.id, a.id, b.id, 3, 0)).status).toBe(400);
  });
});
