import { randomUUID } from 'node:crypto';

import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { refereeDocument, usersRole } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { RATING_TABLES, tournament } from '../testing/rating';
import { refereeProfileRoute } from '../tournaments/roster';
import * as r from './referees';

/* Председатель судейской коллегии региона ✳ (30.11.2026, роль 15, flows/15 Э15.1–Э15.3): судьи своего
   региона, карточка своего судьи, наряд — сам на региональные старты своего региона до начала, у
   республиканских только смотрит своих. */

withTestDatabase([...RATING_TABLES, 'tournaments_publication', 'referee_document']);

/** Роль с регионом: у председателя — область «регион», у судьи — регион учёта (как пишет регистрация судьи). */
async function regionRole(userId: string, kind: string, region: string) {
  await db().insert(usersRole).values({
    id: randomUUID(), userId, kind, scope: kind === 'referee' ? 'system' : 'region', scopeId: null, region, ageGroup: '', grantedById: null,
    createdAt: new Date().toISOString(),
  });
}

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const gsk = await makeUser({ name: 'Председатель ГСК', roles: ['gsk_chairman'] });
  const chair = await makeUser({ name: 'Председатель Караганды' });
  await regionRole(chair.id, 'regional_referee_chair', 'Карагандинская область');
  const ours = await makeUser({ name: 'Абенов Судья' });
  await regionRole(ours.id, 'referee', 'Карагандинская область');
  const ours2 = await makeUser({ name: 'Борисов Судья' });
  await regionRole(ours2.id, 'referee', 'Карагандинская область');
  const foreign = await makeUser({ name: 'Чужой Судья' });
  await regionRole(foreign.id, 'referee', 'Алматы');
  const regional = await tournament(gsk.id, { name: 'Первенство области', level: 'region', region: 'Карагандинская область', status: 'open' });
  const republic = await tournament(gsk.id, { name: 'Чемпионат РК', level: 'republic', region: 'Карагандинская область', status: 'open' });
  const elsewhere = await tournament(gsk.id, { name: 'Первенство Алматы', level: 'region', region: 'Алматы', status: 'open' });
  return { gsk, chair, ours, ours2, foreign, regional, republic, elsewhere };
}
beforeEach(async () => { w = await makeWorld(); });

const add = (pk: string, userId: string, position = 'referee', user = w.chair.id) =>
  callJson(r.brigadeAddRoute, { user, body: { user_id: userId, position }, params: { pk } });
const remove = (pk: string, userId: string, user = w.chair.id) => callJson(r.brigadeRemoveRoute, { user, method: 'DELETE', params: { pk, userId } });
const inBrigade = async (tournamentId: string, userId: string) =>
  (await db().select().from(usersRole).where(and(eq(usersRole.scopeId, tournamentId), eq(usersRole.userId, userId)))).map((x) => x.kind);
const tournaments = async () => (await callJson(r.tournamentsRoute, { user: w.chair.id })).data.tournaments as {
  name: string; editable: boolean; brigade: { name: string; position: string }[];
}[];

describe('referees of the region', () => {
  it('lists only referees registered in his region; others are refused', async () => {
    const res = await callJson(r.refereesRoute, { user: w.chair.id });
    expect(res.status).toBe(200);
    expect(res.data.region).toBe('Карагандинская область');
    expect(res.data.referees.map((x: { name: string }) => x.name)).toEqual(['Абенов Судья', 'Борисов Судья']);
    expect(res.data.counts).toEqual({ total: 2, active: 0, upcoming: 0 });
    expect((await callJson(r.refereesRoute, { user: w.chair.id, url: 'http://test/x/?region=' + encodeURIComponent('Алматы') })).status).toBe(403);
    expect((await callJson(r.refereesRoute, { user: w.gsk.id })).status).toBe(403);
    expect((await callJson(r.refereesRoute, {})).status).toBe(401);
  });

  it('the category comes from the referee registry: the last accepted certificate, otherwise none', async () => {
    await db().insert(refereeDocument).values({
      id: randomUUID(), userId: w.ours.id, kind: 'category', title: 'Удостоверение', category: 'national', file: 'x.pdf', status: 'accepted', points: '4.00',
      decidedAt: new Date().toISOString(),
    });
    const rows = (await callJson(r.refereesRoute, { user: w.chair.id })).data.referees as { name: string; category: string | null }[];
    expect(rows.map((x) => [x.name, x.category])).toEqual([['Абенов Судья', 'Судья национальной категории'], ['Борисов Судья', null]]);
  });

  it('an assignment shows up as the referee’s upcoming brigade and in the counters', async () => {
    expect((await add(w.regional.id, w.ours.id, 'chief_referee')).status).toBe(201);
    const res = (await callJson(r.refereesRoute, { user: w.chair.id })).data;
    const first = res.referees.find((x: { name: string }) => x.name === 'Абенов Судья');
    expect([first.current.tournament.name, first.current.position_label, first.tournaments]).toEqual(['Первенство области', 'Главный судья соревнований', 1]);
    expect(res.counts).toEqual({ total: 2, active: 0, upcoming: 1 });
  });

  it('opens the card of his own referee, not of another region', async () => {
    expect((await callJson(refereeProfileRoute, { user: w.chair.id, params: { userId: w.ours.id } })).status).toBe(200);
    expect((await callJson(refereeProfileRoute, { user: w.chair.id, params: { userId: w.foreign.id } })).status).toBe(403);
  });
});

describe('brigades of the region', () => {
  it('shows tournaments of his region only; he builds regional starts, not republican ones', async () => {
    const list = await tournaments();
    expect(list.map((t) => [t.name, t.editable])).toEqual([['Первенство области', true], ['Чемпионат РК', false]]);
  });

  it('puts his referee into a regional start and takes him out before the start', async () => {
    expect((await add(w.regional.id, w.ours.id)).status).toBe(201);
    expect(await inBrigade(w.regional.id, w.ours.id)).toEqual(['referee']);
    expect((await tournaments())[0].brigade.map((b) => b.name)).toEqual(['Абенов Судья']);
    expect((await remove(w.regional.id, w.ours.id)).status).toBe(204);
    expect(await inBrigade(w.regional.id, w.ours.id)).toEqual([]);
  });

  it('refuses referees of another region, republican starts, other regions and started tournaments', async () => {
    expect((await add(w.regional.id, w.foreign.id)).status).toBe(400);
    expect((await add(w.republic.id, w.ours.id)).status).toBe(403);
    expect((await add(w.elsewhere.id, w.ours.id)).status).toBe(403);
    expect((await add(w.regional.id, w.ours.id, 'boss')).status).toBe(400);
    const started = await tournament(w.gsk.id, { name: 'Идёт', level: 'region', region: 'Карагандинская область', status: 'in_progress' });
    expect((await add(started.id, w.ours.id)).status).toBe(403);
    expect(await inBrigade(w.republic.id, w.ours.id)).toEqual([]);
    expect(await inBrigade(w.regional.id, w.foreign.id)).toEqual([]);
  });

  it('single positions stay single', async () => {
    expect((await add(w.regional.id, w.ours.id, 'chief_referee')).status).toBe(201);
    const second = await add(w.regional.id, w.ours2.id, 'chief_referee');
    expect([second.status, second.data.detail]).toEqual([400, '«Главный судья соревнований» уже назначен: Абенов Судья.']);
  });

  it('in a republican start he sees only his own referees, the rest of the brigade is the GSK’s', async () => {
    await db().insert(usersRole).values([
      { id: randomUUID(), userId: w.ours.id, kind: 'referee', scope: 'tournament', scopeId: w.republic.id, region: '', ageGroup: '', grantedById: null, createdAt: new Date().toISOString() },
      { id: randomUUID(), userId: w.foreign.id, kind: 'chief_referee', scope: 'tournament', scopeId: w.republic.id, region: '', ageGroup: '', grantedById: null, createdAt: new Date().toISOString() },
    ]);
    const republic = (await tournaments()).find((t) => t.name === 'Чемпионат РК')!;
    expect(republic.brigade.map((b) => b.name)).toEqual(['Абенов Судья']);
    expect((await remove(w.republic.id, w.ours.id)).status).toBe(403);
  });
});
