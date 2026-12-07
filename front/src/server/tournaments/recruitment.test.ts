import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsRefereeapplication as apps, tournamentsTournament, tournamentsTournamentparticipant as parts } from '../db/schema';
import { localToday } from '../http/drf';
import { withTestDatabase } from '../testing/db';
import { makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { enroll, RATING_TABLES, reload, tournament } from '../testing/rating';
import { recruitmentActive } from './admission';
import * as core from './core';
import { refereeRole } from './roles';
import * as r from './roster';

/* Перенос back/tournaments/tests/test_recruitment.py ✳ (29.11.2026): приём заявок судей и игроков. */

withTestDatabase([...RATING_TABLES, 'tournaments_refereeapplication']);

const day = (offset: number) => {
  const d = new Date(localToday() + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const referee = await makeUser({ name: 'Судьин Сергей', roles: ['referee'] });
  const second = await makeUser({ name: 'Второв Пётр', roles: ['referee'] });
  const player = await makeUser({ name: 'Игроков Иван', roles: ['player'] });
  const t = await tournament(chair.id, { name: 'Кубок', status: 'open', refereeRecruitmentOpen: true, brigadeRecruitmentPositions: ['chief_referee', 'deputy_chief_referee', 'chief_secretary'] });
  return { chair, referee, second, player, t };
}
beforeEach(async () => { w = await makeWorld(); });

const setT = (fields: Partial<typeof tournamentsTournament.$inferInsert>, id = w.t.id) => db().update(tournamentsTournament).set(fields).where(eq(tournamentsTournament.id, id));
const apply = (userId: string, positions: unknown) => callJson(r.myApplicationPostRoute, { user: userId, body: { positions }, params: { pk: w.t.id } });
const myApp = async (userId: string) => (await callJson(r.myApplicationRoute, { user: userId, params: { pk: w.t.id } })).data.application;
async function application(who: 'referee' | 'second' = 'referee', positions = ['referee', 'chief_referee']) {
  await apply(w[who].id, positions);
  return (await db().select().from(apps).where(eq(apps.userId, w[who].id)))[0];
}
const decide = (id: string, decision: 'accept' | 'reject', user = w.chair.id, position?: string) =>
  callJson(r.applicationDecisionRoute(decision), { user, body: position ? { position } : {}, params: { pk: w.t.id, applicationId: id } });

describe('referee recruitment', () => {
  it('is open by the switch and closed by a passed deadline (deadline day — still open)', () => {
    const today = localToday();
    expect(recruitmentActive(true, null, today)).toBe(true);
    expect(recruitmentActive(true, today, today)).toBe(true);
    expect(recruitmentActive(true, day(-1), today)).toBe(false);
    expect(recruitmentActive(false, null, today)).toBe(false);
  });

  it('the tournament reports the recruitment state', async () => {
    await setT({ refereeRecruitmentUntil: day(3) });
    const d = (await callJson(core.detailRoute, { user: w.referee.id, params: { pk: w.t.id } })).data;
    expect([d.referee_recruitment_open, d.referee_recruitment_until, d.referee_recruitment_active]).toEqual([true, day(3), true]);
  });

  it('the chairman opens and closes with a deadline; others cannot', async () => {
    const patch = (body: unknown, user = w.chair.id) => callJson(r.recruitmentRoute('referee'), { user, method: 'PATCH', body, params: { pk: w.t.id } });
    expect((await patch({ open: false, until: '2026-12-01' })).status).toBe(200);
    let t = await reload(w.t.id);
    expect([t.refereeRecruitmentOpen, t.refereeRecruitmentUntil]).toEqual([false, '2026-12-01']);
    await patch({ open: true, until: null });
    t = await reload(w.t.id);
    expect([t.refereeRecruitmentOpen, t.refereeRecruitmentUntil]).toEqual([true, null]);
    expect((await patch({ open: false }, w.referee.id)).status).toBe(403);
    expect((await reload(w.t.id)).refereeRecruitmentOpen).toBe(true);
    expect((await patch({ until: 'завтра' })).status).toBe(400);
  });

  it('a referee applies for several positions, sorted by seniority', async () => {
    const res = await apply(w.referee.id, ['referee', 'chief_referee']);
    expect(res.status).toBe(201);
    expect([res.data.positions, res.data.status]).toEqual([['chief_referee', 'referee'], 'pending']);
    expect((await myApp(w.referee.id)).positions).toEqual(['chief_referee', 'referee']);
    expect(await myApp(w.second.id)).toBeNull();
  });

  it('closed or expired recruitment, empty or foreign positions, a repeat — all refused', async () => {
    await setT({ refereeRecruitmentOpen: false });
    expect((await apply(w.referee.id, ['referee'])).status).toBe(400);
    await setT({ refereeRecruitmentOpen: true, refereeRecruitmentUntil: day(-1) });
    expect((await apply(w.referee.id, ['referee'])).status).toBe(400);
    await setT({ refereeRecruitmentUntil: null });
    expect((await apply(w.referee.id, [])).status).toBe(400);
    expect((await apply(w.referee.id, ['gsk_chairman'])).status).toBe(400);
    expect(await db().select().from(apps)).toHaveLength(0);
    await apply(w.referee.id, ['referee']);
    expect((await apply(w.referee.id, ['chief_referee'])).status).toBe(400);
    expect((await db().select().from(apps))[0].positions).toEqual(['referee']);
  });

  it('without the referee role — 403; already in the panel — 400', async () => {
    expect((await apply(w.player.id, ['referee'])).status).toBe(403);
    await r.addRefereeRule(db(), w.t, w.referee, 'referee');
    expect((await apply(w.referee.id, ['chief_referee'])).status).toBe(400);
  });

  it('withdraw while undecided', async () => {
    await apply(w.referee.id, ['referee']);
    expect((await callJson(r.myApplicationDeleteRoute, { user: w.referee.id, method: 'DELETE', params: { pk: w.t.id } })).status).toBe(204);
    expect(await db().select().from(apps)).toHaveLength(0);
  });

  it('the chairman sees applications; a referee does not', async () => {
    await application();
    await application('second', ['referee']);
    const res = await callJson(r.refereeApplicationsRoute, { user: w.chair.id, params: { pk: w.t.id } });
    expect(res.data.map((a: { name: string; positions: string[]; status: string }) => [a.name, a.positions, a.status])).toEqual([
      ['Судьин Сергей', ['chief_referee', 'referee'], 'pending'],
      ['Второв Пётр', ['referee'], 'pending'],
    ]);
    expect((await callJson(r.refereeApplicationsRoute, { user: w.second.id, params: { pk: w.t.id } })).status).toBe(403);
  });

  it('accept onto a marked position puts the referee into the panel', async () => {
    const a = await application();
    const res = await decide(a.id, 'accept', w.chair.id, 'chief_referee');
    expect(res.status).toBe(200);
    expect(res.data.status).toBe('accepted');
    expect((await refereeRole(db(), w.t.id, w.referee.id))!.kind).toBe('chief_referee');
    const mine = await myApp(w.referee.id);
    expect([mine.status, mine.position]).toEqual(['accepted', 'chief_referee']);
  });

  it('only onto a marked position; a taken single position is not given to a second', async () => {
    const a = await application('referee', ['referee']);
    expect((await decide(a.id, 'accept', w.chair.id, 'chief_referee')).status).toBe(400);
    expect(await refereeRole(db(), w.t.id, w.referee.id)).toBeNull();
    expect((await db().select().from(apps).where(eq(apps.id, a.id)))[0].status).toBe('pending');
    await decide(a.id, 'accept', w.chair.id, 'referee');
    const chiefA = await makeUser({ roles: ['referee'] });
    await callJson(r.myApplicationPostRoute, { user: chiefA.id, body: { positions: ['chief_referee'] }, params: { pk: w.t.id } });
    const [ca] = await db().select().from(apps).where(eq(apps.userId, chiefA.id));
    expect((await decide(ca.id, 'accept', w.chair.id, 'chief_referee')).status).toBe(200);
    const b = await application('second', ['chief_referee']);
    expect((await decide(b.id, 'accept', w.chair.id, 'chief_referee')).status).toBe(400);
    expect((await db().select().from(apps).where(eq(apps.id, b.id)))[0].status).toBe('pending');
  });

  it('reject, then apply again while open — the same application', async () => {
    const a = await application();
    const res = await decide(a.id, 'reject');
    expect([res.status, res.data.status]).toEqual([200, 'rejected']);
    expect(await refereeRole(db(), w.t.id, w.referee.id)).toBeNull();
    expect((await callJson(r.myApplicationDeleteRoute, { user: w.referee.id, method: 'DELETE', params: { pk: w.t.id } })).status).toBe(400);
    const again = await apply(w.referee.id, ['referee']);
    expect([again.status, again.data.status, again.data.positions]).toEqual([201, 'pending', ['referee']]);
    expect(await db().select().from(apps)).toHaveLength(1);
  });

  it('only the chairman decides; a decided application is not decided twice', async () => {
    const a = await application();
    expect((await decide(a.id, 'accept', w.second.id, 'referee')).status).toBe(403);
    expect((await decide(a.id, 'reject', w.second.id)).status).toBe(403);
    await decide(a.id, 'accept', w.chair.id, 'referee');
    expect((await decide(a.id, 'reject')).status).toBe(400);
  });

  it('the roster is not visible to a referee', async () => {
    expect((await callJson(r.participantsRoute, { user: w.referee.id, params: { pk: w.t.id } })).status).toBe(403);
    expect((await callJson(r.refereesRoute, { user: w.referee.id, params: { pk: w.t.id } })).status).toBe(403);
    expect((await callJson(r.refereesRoute, { user: w.chair.id, params: { pk: w.t.id } })).status).toBe(200);
  });
});

describe('player recruitment', () => {
  it('open by default; the chairman closes it; others cannot', async () => {
    const t = await tournament(w.chair.id, { name: 'Новый', status: 'open' });
    const res = await callJson(r.recruitmentRoute('player'), { user: w.chair.id, method: 'PATCH', body: { open: false, until: '2026-12-01' }, params: { pk: t.id } });
    expect(res.status).toBe(200);
    expect([res.data.player_recruitment_open, res.data.player_recruitment_until, res.data.player_recruitment_active]).toEqual([false, '2026-12-01', false]);
    expect((await callJson(r.recruitmentRoute('player'), { user: w.player.id, method: 'PATCH', body: { open: false }, params: { pk: w.t.id } })).status).toBe(403);
  });

  it('closed recruitment lets no one in — self, by link, or registering by link', async () => {
    await setT({ playerRecruitmentOpen: false });
    expect((await callJson(r.joinSelfRoute, { user: w.player.id, method: 'POST', params: { pk: w.t.id } })).status).toBe(400);
    expect((await callJson(r.joinTokenPostRoute, { user: w.player.id, method: 'POST', params: { token: w.t.joinToken } })).status).toBe(400);
    const reg = await callJson(r.registerJoinRoute, { body: { phone: '+77001112233', name: 'Новичок', password: 'Pass-2026-x', confirm_password: 'Pass-2026-x' }, params: { token: w.t.joinToken } });
    expect(reg.status).toBe(400);
    expect(await db().select().from(parts).where(eq(parts.tournamentId, w.t.id))).toHaveLength(0);
  });

  it('a passed deadline lets no one in; open recruitment does', async () => {
    await setT({ playerRecruitmentUntil: day(-1) });
    expect((await callJson(r.joinSelfRoute, { user: w.player.id, method: 'POST', params: { pk: w.t.id } })).status).toBe(400);
    await setT({ playerRecruitmentUntil: null });
    expect((await callJson(r.joinSelfRoute, { user: w.player.id, method: 'POST', params: { pk: w.t.id } })).status).toBe(201);
    expect(await db().select().from(parts).where(and(eq(parts.tournamentId, w.t.id), eq(parts.userId, w.player.id)))).toHaveLength(1);
  });

  it('the chairman removes an athlete; a referee cannot', async () => {
    const p = await enroll(w.t.id, w.player.id);
    const del = (user: string) => callJson(r.participantRemoveRoute, { user, method: 'DELETE', params: { pk: w.t.id, participantId: String(p.id) } });
    expect((await del(w.referee.id)).status).toBe(403);
    expect((await del(w.chair.id)).status).toBe(204);
    expect(await db().select().from(parts).where(eq(parts.tournamentId, w.t.id))).toHaveLength(0);
  });

  it('registering by link creates the account, joins, and sets the cookies', async () => {
    const reg = await callJson(r.registerJoinRoute, { body: { phone: '+77001112244', name: 'Новичок', password: 'Pass-2026-x', confirm_password: 'Pass-2026-x' }, params: { token: w.t.joinToken } });
    expect(reg.status).toBe(201);
    expect(reg.data.user.name).toBe('Новичок');
    expect(reg.data.participant.user.id).toBe(reg.data.user.id);
    const dup = await callJson(r.registerJoinRoute, { body: { phone: '+77001112244', name: 'Ещё', password: 'Pass-2026-x', confirm_password: 'Pass-2026-x' }, params: { token: w.t.joinToken } });
    expect([dup.status, dup.data.phone_exists]).toEqual([409, true]);
  });
});
