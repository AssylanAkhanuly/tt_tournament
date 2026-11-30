import { randomUUID } from 'node:crypto';

import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsTournament as tournaments, tournamentsTournamentparticipant as parts, usersRole } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { grant, makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { RATING_TABLES, tournament } from '../testing/rating';
import { myEntryRoute } from './myEntry';
import * as r from './roster';

/* «Моя заявка» спортсмена ✳ (30.11.2026, flows/14 Э14.3–Э14.4): что со мной на турнире и можно ли подать
   или отозвать — тем же правилом, что ручки заявки и отзыва. */

withTestDatabase([...RATING_TABLES, 'tournaments_publication']);

const OPEN = { status: 'open', applicantKinds: ['self'], playerRecruitmentOpen: true } as const;

let admin: Awaited<ReturnType<typeof makeUser>>;
let me: Awaited<ReturnType<typeof makeUser>>;
beforeEach(async () => {
  admin = await makeUser({ name: 'Администратор', roles: ['federation_admin'] });
  me = await makeUser({ name: 'Спортсменов Сергей', roles: ['player'] });
});

const mine = (tid: string, user = me.id) => callJson(myEntryRoute, { user, params: { pk: tid } });
const applySelf = (tid: string, user = me.id) => callJson(r.applicationsRoute, { user, params: { pk: tid }, body: { as: 'self', athlete_ids: [user] } });
const withdraw = (tid: string, user = me.id) => callJson(r.entryRemoveRoute, { user, method: 'DELETE', params: { pk: tid, athleteId: me.id } });

describe('my entry', () => {
  it('open tournament: can apply, then the entry is mine and withdrawable, withdrawing returns to «can apply»', async () => {
    const t = await tournament(admin.id, OPEN);
    expect((await mine(t.id)).data).toMatchObject({ entry: null, self_allowed: true, can_apply: true, closed: null, recruitment: { active: true } });

    expect((await applySelf(t.id)).status).toBe(201);
    const after = (await mine(t.id)).data;
    expect(after.can_apply).toBe(false);
    expect(after.entry).toMatchObject({ entered_as: 'self', by_me: true, can_withdraw: true, entered_by: { id: me.id }, medical: { required: false, status: '' } });

    expect((await withdraw(t.id)).status).toBe(204);
    expect((await mine(t.id)).data).toMatchObject({ entry: null, can_apply: true });
  });

  it('closed recruitment: no applying, the reason comes from the admission gate', async () => {
    const t = await tournament(admin.id, { ...OPEN, playerRecruitmentOpen: false });
    expect((await mine(t.id)).data).toMatchObject({ can_apply: false, closed: 'Приём заявок игроков закрыт.', recruitment: { active: false } });
    expect((await applySelf(t.id)).status).toBe(400);
  });

  it('a tournament the coach applies to: self not allowed, who applies is named', async () => {
    const t = await tournament(admin.id, { ...OPEN, applicantKinds: ['regional_head_coach'] });
    const res = (await mine(t.id)).data;
    expect([res.self_allowed, res.can_apply, res.applicants_label]).toEqual([false, false, 'старший тренер региона']);
  });

  it('entered by a coach: visible to me with who entered, but only the coach withdraws', async () => {
    const coach = await makeUser({ name: 'Тренеров Тимур' });
    const t = await tournament(admin.id, OPEN);
    await db().insert(parts).values({
      tournamentId: t.id, userId: me.id, joinedAt: new Date().toISOString(), isAbsent: false, enteredAs: 'regional_head_coach', enteredById: coach.id,
      medicalStatus: 'denied', medicalNote: 'Справка просрочена', place: null, ratingBefore: null, ratingChange: null, medicalAt: null, medicalById: null,
    });
    const doctor = await makeUser({ name: 'Врач' });
    await grant(doctor.id, 'competition_doctor', 'tournament', t.id);
    const entry = (await mine(t.id)).data.entry;
    expect(entry).toMatchObject({ entered_as: 'regional_head_coach', entered_by: { name: 'Тренеров Тимур' }, by_me: false, can_withdraw: false });
    expect(entry.medical).toEqual({ required: true, status: 'denied', note: 'Справка просрочена' });
    expect((await withdraw(t.id)).status).toBe(400);
  });

  it('a started tournament cannot be withdrawn from', async () => {
    const t = await tournament(admin.id, OPEN);
    expect((await applySelf(t.id)).status).toBe(201);
    await db().update(tournaments).set({ status: 'in_progress' });
    expect((await mine(t.id)).data.entry.can_withdraw).toBe(false);
  });

  it('a draft is not visible to an athlete', async () => {
    const t = await tournament(admin.id, OPEN, { draft: true });
    expect((await mine(t.id)).status).toBe(404);
    // Судьи черновики видят — и ответ им приходит, но заявку черновик не принимает.
    const ref = await makeUser({ name: 'Судья' });
    await db().insert(usersRole).values({ id: randomUUID(), userId: ref.id, kind: 'referee', scope: 'system', scopeId: null, region: '', ageGroup: '', grantedById: null, createdAt: new Date().toISOString() });
    expect((await mine(t.id, ref.id)).data).toMatchObject({ can_apply: false, closed: 'Турнир ещё не опубликован — заявки не принимаются.' });
  });

  it('only logged in', async () => {
    const t = await tournament(admin.id, OPEN);
    expect((await callJson(myEntryRoute, { params: { pk: t.id } })).status).toBe(401);
  });
});
