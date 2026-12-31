import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsGroupparticipant as groupParts, tournamentsTournament as tournaments, tournamentsTournamentgroup as groups } from '../db/schema';
import type { User } from '../auth/session';
import { withTestDatabase } from '../testing/db';
import { grant, makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { enroll, RATING_TABLES, reload, tournament } from '../testing/rating';
import * as medical from './medical';
import { myApplicationPostRoute, refereeAddRoute } from './roster';
import * as schedule from './schedule';

/* Перенос back/tournaments/tests/test_medical.py ✳ (29.11.2026) — допуск врача соревнований: врач —
   одна должность турнира, решает только он, недопуск — с причиной, с врачом играют только допущенные. */

withTestDatabase([...RATING_TABLES, 'tournaments_refereeapplication']);

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const t = await tournament(chair.id, { name: 'Кубок', status: 'open', poolCount: 1 });
  const players = [];
  for (let i = 0; i < 4; i++) {
    const p = await makeUser({ name: `Игрок ${i}` });
    await enroll(t.id, p.id);
    players.push(p);
  }
  const doctor = await makeUser({ name: 'Врач соревнований' });
  return { t, chair, players, doctor };
}
beforeEach(async () => { w = await makeWorld(); });

const addDoctor = (who = w.doctor.id) =>
  callJson(refereeAddRoute, { user: w.chair.id, body: { user_id: who, position: 'competition_doctor' }, params: { pk: w.t.id } });
const url = { pk: '' };
const get = (user: string) => callJson(medical.medicalRoute, { user, params: { ...url, pk: w.t.id } });
const post = (user: string, body: Record<string, unknown>) => callJson(medical.medicalPostRoute, { user, body, params: { pk: w.t.id } });
const asUser = (u: { id: string }) => u as User;

describe('medical admission', () => {
  it('the doctor is a single tournament position; referees do not apply as doctor', async () => {
    expect((await addDoctor()).status).toBe(201);
    const t = await reload(w.t.id);
    expect(await medical.isDoctor(db(), t, asUser(w.doctor))).toBe(true);
    expect(await medical.requiresAdmission(db(), t)).toBe(true);
    expect((await addDoctor((await makeUser({ name: 'Второй врач' })).id)).status).toBe(400);
    await db().update(tournaments).set({ refereeRecruitmentOpen: true }).where(eq(tournaments.id, w.t.id));
    const applicant = await makeUser({ name: 'Судья', roles: ['referee'] });
    const r = await callJson(myApplicationPostRoute, { user: applicant.id, body: { positions: ['competition_doctor'] }, params: { pk: w.t.id } });
    expect(r.status).toBe(400);
  });

  it('only the tournament doctor decides; a denial needs a reason', async () => {
    await addDoctor();
    const p0 = w.players[0].id;
    let r = await get(w.doctor.id);
    expect([r.status, r.data.can_decide, r.data.participants.length]).toEqual([200, true, 4]);
    expect((await post(w.doctor.id, { user_id: p0, status: 'denied', note: '' })).status).toBe(400);
    r = await post(w.doctor.id, { user_id: p0, status: 'denied', note: 'Нет справки' });
    expect(r.status).toBe(200);
    const row = r.data.participants.find((x: { user_id: string }) => x.user_id === p0);
    expect([row.status, row.note, row.by]).toEqual(['denied', 'Нет справки', 'Врач соревнований']);
    expect(row.at).toMatch(/\+00:00$/);
    expect((await get(w.chair.id)).data.can_decide).toBe(false);
    expect((await post(w.chair.id, { user_id: p0, status: 'admitted' })).status).toBe(403);
    expect((await get((await makeUser({ name: 'Посторонний' })).id)).status).toBe(403);
  });

  it('with a doctor only the admitted play; without — everyone', async () => {
    const x = db();
    expect(await medical.playing(x, await reload(w.t.id))).toHaveLength(4);
    await addDoctor();
    expect(await medical.playing(x, await reload(w.t.id))).toHaveLength(0);
    for (const p of w.players.slice(0, 3)) await medical.decide(x, await reload(w.t.id), p.id, 'admitted', '', asUser(w.doctor));
    await medical.decide(x, await reload(w.t.id), w.players[3].id, 'denied', 'Травма', asUser(w.doctor));
    expect(new Set((await medical.playing(x, await reload(w.t.id))).map((p) => p.userId))).toEqual(new Set(w.players.slice(0, 3).map((p) => p.id)));
    await x.update(tournaments).set({ format: 'group_playoff', groupSize: 4 }).where(eq(tournaments.id, w.t.id));
    await grant((await makeUser({ name: 'Судья стола' })).id, 'referee', 'tournament', w.t.id);
    await x.transaction(async (tx) => schedule.build(tx, (await tx.select().from(tournaments).where(eq(tournaments.id, w.t.id)))[0], { tables: 2, matchMinutes: 30 }));
    const inGroups = (await x.select({ u: groupParts.userId }).from(groupParts).innerJoin(groups, eq(groups.id, groupParts.groupId)).where(eq(groups.tournamentId, w.t.id))).map((r) => r.u);
    expect(new Set(inGroups)).toEqual(new Set(w.players.slice(0, 3).map((p) => p.id)));
  });
});
