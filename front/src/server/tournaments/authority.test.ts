import { and, asc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsAuthoritylog as authorityLog, tournamentsGroupmatch as groupMatches, tournamentsTournament as tournaments, tournamentsTournamentgroup as groups, usersRole, usersUser } from '../db/schema';
import type { User } from '../auth/session';
import { withTestDatabase } from '../testing/db';
import { grant, makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { enroll, RATING_TABLES, reload, tournament } from '../testing/rating';
import * as authority from './authority';
import { participantAddRoute, participantsRoute, refereeAddRoute, refereeProfileRoute, refereesRoute } from './roster';
import * as schedule from './schedule';
import * as routes from './scheduleRoutes';
import { scoringPostRoute, scoringRoute } from './scoring';

/* Перенос back/tournaments/tests/test_authority.py ✳ (29.11.2026) — полномочия главного судьи и работа
   секретаря: кто передаёт и возвращает, счёт правит один, секретарь собирает, но не отправляет. */

withTestDatabase(RATING_TABLES);

const DAY = [{ date: '2026-11-14', start: '10:00', end: '18:00' }];

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const admin = await makeUser({ name: 'Админ', roles: ['federation_admin'] });
  const t = await tournament(admin.id, { name: 'Кубок', status: 'open', format: 'group_playoff', groupSize: 4, poolCount: 1, gamesToWin: 3, startsAt: '2026-11-14T12:00:00+05:00' });
  const chief = await makeUser({ name: 'Главный', roles: ['referee'] });
  const secretary = await makeUser({ name: 'Секретарь', roles: ['referee'] });
  const deputy = await makeUser({ name: 'Заместитель', roles: ['referee'] });
  const stranger = await makeUser({ name: 'Чужой', roles: ['referee'] });
  await grant(chief.id, 'chief_referee', 'tournament', t.id);
  await grant(secretary.id, 'chief_secretary', 'tournament', t.id);
  await grant(deputy.id, 'deputy_chief_referee', 'tournament', t.id);
  for (let i = 0; i < 2; i++) await grant((await makeUser({ name: `Судья ${i}`, roles: ['referee'] })).id, 'referee', 'tournament', t.id);
  for (let i = 0; i < 4; i++) await enroll(t.id, (await makeUser({ name: `Игрок ${i}` })).id);
  return { t, admin, chief, secretary, deputy, stranger };
}
beforeEach(async () => { w = await makeWorld(); });

const asUser = (u: { id: string }) => u as User;
const fresh = () => reload(w.t.id);
const authGet = (user: string) => callJson(authority.authorityRoute, { user, params: { pk: w.t.id } });
const authPost = (user: string, body: Record<string, unknown>) => callJson(authority.authorityPostRoute, { user, body, params: { pk: w.t.id } });

/** Отправленное расписание и один подтверждённый матч. */
async function finishedMatch() {
  await db().transaction(async (tx) => {
    const read = async () => (await tx.select().from(tournaments).where(eq(tournaments.id, w.t.id)))[0];
    await schedule.build(tx, await read(), { tables: 2, matchMinutes: 30, days: DAY });
    await schedule.finalize(tx, await read());
  });
  const [{ m }] = await db().select({ m: groupMatches }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId))
    .where(eq(groups.tournamentId, w.t.id)).orderBy(asc(groupMatches.scheduledAt), asc(groupMatches.id)).limit(1);
  const params = { pk: w.t.id, matchId: String(m.id) };
  expect((await callJson(scoringPostRoute, { user: m.refereeId!, body: { action: 'submit', score1: 3, score2: 1 }, params })).status).toBe(200);
  return { m, params };
}

describe('transfer and return', () => {
  it('by default the powers are with the chief', async () => {
    const r = await authGet(w.chief.id);
    expect(r.status).toBe(200);
    expect([r.data.holder.name, r.data.transferred, r.data.can_transfer]).toEqual(['Главный', false, true]);
    expect(new Set(r.data.candidates.map((c: { name: string }) => c.name))).toEqual(new Set(['Секретарь', 'Заместитель']));
    expect(await authority.canRun(db(), await fresh(), asUser(w.chief))).toBe(true);
    expect(await authority.canRun(db(), await fresh(), asUser(w.deputy))).toBe(false);
  });

  it('only the chief transfers, only to the secretary or deputy', async () => {
    expect((await authPost(w.deputy.id, { action: 'transfer', user_id: w.deputy.id })).status).toBe(403);
    expect((await authPost(w.chief.id, { action: 'transfer', user_id: w.stranger.id })).status).toBe(400);
    const r = await authPost(w.chief.id, { action: 'transfer', user_id: w.deputy.id });
    expect(r.status).toBe(200);
    expect([r.data.transferred, r.data.holder.name, r.data.holder.position]).toEqual([true, 'Заместитель', 'deputy_chief_referee']);
    expect(r.data.since).toMatch(/\+00:00$/);
    expect((await fresh()).authorityHolderId).toBe(w.deputy.id);
    expect((await authPost(w.chief.id, { action: 'transfer', user_id: w.secretary.id })).status).toBe(400);
  });

  it('holder or chief takes back, everything is logged', async () => {
    await authority.transfer(db(), await fresh(), asUser(w.chief), w.secretary.id);
    expect((await authPost(w.deputy.id, { action: 'return' })).status).toBe(403);
    const r = await authPost(w.secretary.id, { action: 'return' });
    expect([r.status, r.data.transferred]).toEqual([200, false]);
    await authority.transfer(db(), await fresh(), asUser(w.chief), w.deputy.id);
    await authority.takeBack(db(), await fresh(), asUser(w.chief));
    const names = new Map((await db().select().from(usersUser)).map((u) => [u.id, u.name]));
    const log = (await db().select().from(authorityLog).orderBy(asc(authorityLog.at), asc(authorityLog.id))).map((e) => [e.action, names.get(e.holderId!), names.get(e.byId!)]);
    expect(log).toEqual([
      ['transfer', 'Секретарь', 'Главный'], ['return', 'Секретарь', 'Секретарь'], ['transfer', 'Заместитель', 'Главный'], ['return', 'Заместитель', 'Главный'],
    ]);
    expect((await authGet(w.chief.id)).data.log[0].action).toBe('return');
  });

  it('a holder removed from the brigade loses the powers', async () => {
    await authority.transfer(db(), await fresh(), asUser(w.chief), w.deputy.id);
    await db().delete(usersRole).where(and(eq(usersRole.userId, w.deputy.id), eq(usersRole.scopeId, w.t.id)));
    expect(await authority.canRun(db(), await fresh(), asUser(w.deputy))).toBe(false);
    expect(await authority.canRun(db(), await fresh(), asUser(w.chief))).toBe(true);
  });

  it('outsiders do not see the powers', async () => {
    expect((await authGet(w.stranger.id)).status).toBe(403);
    for (const who of [w.secretary, w.deputy, w.admin]) expect((await authGet(who.id)).status).toBe(200);
  });
});

describe('one person corrects the score', () => {
  it('score correction follows the powers', async () => {
    const { m, params } = await finishedMatch();
    const fix = { action: 'correct', score1: 3, score2: 2, reason: 'опечатка' };
    const post = (user: string, body = fix) => callJson(scoringPostRoute, { user, body, params });
    const get = (user: string) => callJson(scoringRoute, { user, params });
    expect((await post(w.deputy.id)).status).toBe(403);
    expect((await post(w.secretary.id)).status).toBe(403);
    expect((await get(w.chief.id)).data.can_correct).toBe(true);
    await authority.transfer(db(), await fresh(), asUser(w.chief), w.deputy.id);
    expect((await get(w.chief.id)).data.can_correct).toBe(false);
    expect((await post(w.chief.id)).status).toBe(403);
    const r = await post(w.deputy.id);
    expect([r.status, r.data.score1, r.data.score2]).toEqual([200, 3, 2]);
    expect((await db().select().from(groupMatches).where(eq(groupMatches.id, m.id)))[0].resultById).toBe(w.deputy.id);
    await authority.takeBack(db(), await fresh(), asUser(w.deputy));
    expect((await post(w.deputy.id)).status).toBe(403);
    expect((await post(w.chief.id, { action: 'correct', score1: 3, score2: 0, reason: 'опечатка' })).status).toBe(200);
  });

  it('the schedule snapshot says who runs the tournament', async () => {
    await finishedMatch();
    await authority.transfer(db(), await fresh(), asUser(w.chief), w.secretary.id);
    expect((await callJson(routes.scheduleRoute, { user: w.secretary.id, params: { pk: w.t.id } })).data.can_run).toBe(true);
    expect((await callJson(routes.scheduleRoute, { user: w.chief.id, params: { pk: w.t.id } })).data.can_run).toBe(false);
  });
});

describe('schedule: the secretary builds once given the powers, the GSK approves', () => {
  const act = (a: 'build' | 'submit' | 'finalize', user: string, body: Record<string, unknown> = {}) =>
    callJson(routes.scheduleActionRoute(a), { user, body, params: { pk: w.t.id } });
  beforeEach(async () => { await authority.transfer(db(), await fresh(), asUser(w.chief), w.secretary.id); });

  it('the secretary builds and sends to the GSK but does not approve', async () => {
    const snap = (await callJson(routes.scheduleRoute, { user: w.secretary.id, params: { pk: w.t.id } })).data;
    expect([snap.can_build, snap.can_approve]).toEqual([true, false]);
    let r = await act('build', w.secretary.id, { tables: 2, match_minutes: 30, days: DAY });
    expect([r.status, r.data.status, r.data.can_submit, r.data.submitted_at]).toEqual([200, 'draft', true, null]);
    expect((await act('finalize', w.secretary.id)).status).toBe(403);
    r = await act('submit', w.secretary.id);
    expect(r.status).toBe(200);
    expect(r.data.submitted_at).toBeTruthy();
    expect(r.data.can_submit).toBe(false);
    const chief = (await callJson(routes.scheduleRoute, { user: w.chief.id, params: { pk: w.t.id } })).data;
    expect(chief.submitted_at).toBeTruthy();
    expect(chief.can_approve).toBe(false);
    expect((await callJson(routes.scheduleRoute, { user: w.admin.id, params: { pk: w.t.id } })).data.can_approve).toBe(true);
  });

  it('rebuilding recalls the handed-over schedule', async () => {
    await act('build', w.secretary.id, { tables: 2, match_minutes: 30, days: DAY });
    await act('submit', w.secretary.id);
    const r = await act('build', w.secretary.id, { tables: 2, match_minutes: 30, days: DAY });
    expect([r.status, r.data.submitted_at]).toEqual([200, null]);
  });

  it('the deputy does not edit the schedule', async () => {
    expect((await callJson(routes.scheduleRoute, { user: w.deputy.id, params: { pk: w.t.id } })).status).toBe(200);
    expect((await act('build', w.deputy.id, { tables: 2, match_minutes: 30, days: DAY })).status).toBe(403);
    expect((await act('submit', w.deputy.id)).status).toBe(403);
  });
});

describe('brigade and referee profile', () => {
  it('the brigade reads but does not edit the roster', async () => {
    for (const who of [w.secretary, w.deputy]) {
      const players = await callJson(participantsRoute, { user: who.id, params: { pk: w.t.id } });
      expect([players.status, players.data.length]).toEqual([200, 4]);
      const refs = await callJson(refereesRoute, { user: who.id, params: { pk: w.t.id } });
      expect(refs.data.map((r: { name: string }) => r.name)).toEqual(expect.arrayContaining(['Секретарь', 'Заместитель']));
      expect((await callJson(participantAddRoute, { user: who.id, body: { user_id: w.stranger.id }, params: { pk: w.t.id } })).status).toBe(403);
      expect((await callJson(refereeAddRoute, { user: who.id, body: { user_id: w.stranger.id, position: 'referee' }, params: { pk: w.t.id } })).status).toBe(403);
    }
    expect((await callJson(participantsRoute, { user: w.stranger.id, params: { pk: w.t.id } })).status).toBe(403);
  });

  it('the referee profile lists positions and refereed matches', async () => {
    const { m } = await finishedMatch();
    const profile = (user: string, of: string) => callJson(refereeProfileRoute, { user, params: { userId: of } });
    const r = await profile(w.admin.id, m.refereeId!);
    expect(r.status).toBe(200);
    expect([r.data.tournaments, r.data.matches, r.data.as_chief]).toEqual([1, 1, 0]);
    expect([r.data.history[0].position, r.data.history[0].matches]).toEqual(['referee', 1]);
    const chief = (await profile(w.admin.id, w.chief.id)).data;
    expect([chief.as_chief, chief.history[0].position_label]).toEqual([1, 'Главный судья соревнований']);
    expect((await profile(m.refereeId!, m.refereeId!)).status).toBe(200);
    expect((await profile(w.stranger.id, m.refereeId!)).status).toBe(403);
  });
});
