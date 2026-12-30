import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client';
import {
  ratingRatingprofile as profiles, tournamentsTournament as tournaments, tournamentsTournamentagecategory as ageCats,
  tournamentsTournamentparticipant as parts, tournamentsTournamenttemplate as templates, usersRole, usersUser,
} from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { grant, makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { RATING_TABLES, reload } from '../testing/rating';
import * as core from './core';
import * as r from './roster';

/* Перенос back/tournaments/tests/test_admission.py ✳ (29.11.2026; ADMISSION.md) — без проверки команды
   `create_regional_head_coach`: команды переносятся отдельным шагом. */

withTestDatabase([...RATING_TABLES, 'tournaments_tournamenttemplate']);

const COACH = 'regional_head_coach';

/** Виды соревнований — как засевает миграция Django `tournaments/0029`. */
async function seedTemplates() {
  await db().insert(templates).values([
    { code: 'main_start', name: 'Главный республиканский старт', category: 'main', isTeam: false, applicantKinds: [COACH], participantLimit: null, regionQuota: 3, order: 1 },
    { code: 'eurasian_league', name: 'Евразийская лига', category: 'league', isTeam: true, applicantKinds: [], participantLimit: null, regionQuota: null, order: 2 },
    { code: 'open', name: 'Открытый республиканский', category: 'open', isTeam: false, applicantKinds: ['self'], participantLimit: null, regionQuota: null, order: 3 },
  ]);
}

async function person(name: string, region = '', born: string | null = null) {
  const u = await makeUser({ name });
  if (region || born) {
    await db().insert(profiles).values({
      userId: u.id, value: '1.00', origin: 'new', startValue: '1.00', matchesPlayed: 0, wins: 0, losses: 0, noShows: 0, status: 'no_matches',
      sex: '', birthYear: born ? Number(born.slice(0, 4)) : null, birthDate: born, region, updatedAt: new Date().toISOString(), ittfPosition: null, lastMatchAt: null, removedAt: null,
    });
  }
  return u;
}

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  await seedTemplates();
  const chairman = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const coach = await makeUser({ name: 'Тренеров Тимур' });
  await db().insert(usersRole).values({ id: crypto.randomUUID(), userId: coach.id, kind: COACH, scope: 'region', scopeId: null, region: 'Алматы', ageGroup: '', grantedById: null, createdAt: new Date().toISOString() });
  const almaty = [];
  for (let i = 0; i < 4; i++) almaty.push(await person(`Алматинец ${i}`, 'Алматы', `2010-01-0${1 + i}`));
  const astana = await person('Астанин Арман', 'Астана', '2010-05-05');
  const res = await callJson(core.createRoute, { user: chairman.id, body: { name: 'Чемпионат РК', template: 'main_start' } });
  expect(res.status).toBe(201);
  expect((await callJson(core.publishRoute, { user: chairman.id, method: 'POST', body: {}, params: { pk: res.data.id } })).status).toBe(201);
  return { t: await reload(res.data.id), chairman, coach, almaty, astana };
}
beforeEach(async () => { w = await makeWorld(); });

/** Заявки проверяются по опубликованному (publication.ts): правку условий, сделанную тестом напрямую или
 *  через сведения, председатель публикует перед заявкой; без изменений публикация — 400, это не мешает. */
const publish = (tid = w.t.id) => callJson(core.publishRoute, { user: w.chairman.id, method: 'POST', body: {}, params: { pk: tid } });
const submit = async (userId: string, athletes: { id: string }[], as = COACH, tid = w.t.id) => {
  await publish(tid);
  return callJson(r.applicationsRoute, { user: userId, body: { as, athlete_ids: athletes.map((a) => a.id) }, params: { pk: tid } });
};
const entered = async (tid = w.t.id) =>
  new Set((await db().select({ name: usersUser.name }).from(parts).innerJoin(usersUser, eq(usersUser.id, parts.userId)).where(eq(parts.tournamentId, tid))).map((r2) => r2.name));
const update = (payload: unknown) => callJson(core.updateRoute, { user: w.chairman.id, method: 'PATCH', body: payload, params: { pk: w.t.id } });
const setT = (fields: Partial<typeof tournaments.$inferInsert>) => db().update(tournaments).set(fields).where(eq(tournaments.id, w.t.id));
const setProfile = (userId: string, fields: Partial<typeof profiles.$inferInsert>) => db().update(profiles).set(fields).where(eq(profiles.userId, userId));
const joinSelf = async (userId: string) => {
  await publish();
  return callJson(r.joinSelfRoute, { user: userId, method: 'POST', params: { pk: w.t.id } });
};
const withdraw = (userId: string, athleteId: string) => callJson(r.entryRemoveRoute, { user: userId, method: 'DELETE', params: { pk: w.t.id, athleteId } });
const candidates = async (userId: string) => {
  await publish();
  return callJson(r.applicationCandidatesRoute, { user: userId, params: { pk: w.t.id }, url: `http://test/x/?as=${COACH}` });
};
const errorIds = (data: { errors: { athlete_id: string }[] }) => data.errors.map((e) => e.athlete_id);

describe('competition type (template)', () => {
  it('main start seeds applicant, quota and badge; editing the template does not touch the tournament', async () => {
    const [tpl] = await db().select().from(templates).where(eq(templates.code, 'main_start'));
    expect([w.t.templateId, w.t.category, w.t.applicantKinds, w.t.regionQuota]).toEqual([tpl.id, 'main', [COACH], 3]);
    await db().update(templates).set({ regionQuota: 5, applicantKinds: ['self'] }).where(eq(templates.code, 'main_start'));
    const t = await reload(w.t.id);
    expect([t.regionQuota, t.applicantKinds]).toEqual([3, [COACH]]);
  });

  it('without a template the athlete applies alone; a team template and an unknown one are refused', async () => {
    const plain = await callJson(core.createRoute, { user: w.chairman.id, body: { name: 'Турнир' } });
    const t = await reload(plain.data.id);
    expect([t.applicantKinds, t.templateId, t.category]).toEqual([['self'], null, '']);
    const team = await callJson(core.createRoute, { user: w.chairman.id, body: { name: 'ЕЛНТ, 1 тур', template: 'eurasian_league' } });
    expect(team.status).toBe(400);
    expect(JSON.stringify(team.data)).toContain('Командн');
    expect((await callJson(core.createRoute, { user: w.chairman.id, body: { name: 'X', template: 'nope' } })).status).toBe(400);
  });

  it('the template list excludes team types; applicant kinds for settings', async () => {
    const list = (await callJson(core.templatesRoute as never)).data;
    expect(list.map((t: { code: string }) => t.code)).toEqual(['main_start', 'open']);
    expect(list[0]).toEqual({ code: 'main_start', name: 'Главный республиканский старт', category: 'main' });
    expect((await callJson(core.applicantsRoute as never)).data).toEqual([
      { key: 'self', label: 'Спортсмен сам' },
      { key: COACH, label: 'Старший тренер региона' },
      { key: 'region_representative', label: 'Тренер-представитель' },
    ]);
  });

  it('changing the template reseeds; clearing keeps conditions; a resend keeps tuned values; team cannot be set', async () => {
    const res = await update({ template: 'open' });
    expect(res.status).toBe(200);
    let t = await reload(w.t.id);
    expect([t.category, t.applicantKinds, t.regionQuota]).toEqual(['open', ['self'], null]);
    expect(res.data.template).toEqual({ code: 'open', name: 'Открытый республиканский' });
    expect((await update({ template: '' })).status).toBe(200);
    t = await reload(w.t.id);
    expect([t.templateId, t.category, t.applicantKinds]).toEqual([null, '', ['self']]);
    expect((await update({ template: 'eurasian_league' })).status).toBe(400);
    expect((await update({ template: 'main_start' })).status).toBe(200);
    expect((await update({ region_quota: 5 })).status).toBe(200);
    expect((await update({ template: 'main_start', venue: 'Зал' })).status).toBe(200);
    expect((await reload(w.t.id)).regionQuota).toBe(5);
  });
});

describe('applying', () => {
  it('a coach enters their own region as a list', async () => {
    const res = await submit(w.coach.id, w.almaty.slice(0, 2));
    expect(res.status).toBe(201);
    expect(await entered()).toEqual(new Set(['Алматинец 0', 'Алматинец 1']));
    const [p] = await db().select().from(parts).where(and(eq(parts.tournamentId, w.t.id), eq(parts.userId, w.almaty[0].id)));
    expect([p.enteredById, p.enteredAs]).toEqual([w.coach.id, COACH]);
  });

  it('self-join on a main start is refused; without the coach role — 403', async () => {
    const res = await joinSelf(w.almaty[0].id);
    expect(res.status).toBe(400);
    expect(res.data.detail.toLowerCase()).toContain('старший тренер региона');
    expect((await submit(w.almaty[0].id, w.almaty.slice(0, 1))).status).toBe(403);
    expect(await entered()).toEqual(new Set());
  });

  it('a foreign region rejects the whole application, naming the athlete', async () => {
    const res = await submit(w.coach.id, [w.almaty[0], w.astana]);
    expect(res.status).toBe(400);
    expect(errorIds(res.data)).toEqual([w.astana.id]);
    expect(await entered()).toEqual(new Set());
  });

  it('the tournament can also allow self-join; a self applicant enters only themselves', async () => {
    expect((await update({ applicant_kinds: ['self', COACH] })).status).toBe(200);
    expect((await joinSelf(w.astana.id)).status).toBe(201);
    expect(await entered()).toEqual(new Set(['Астанин Арман']));
    await setT({ applicantKinds: ['self'] });
    expect((await submit(w.astana.id, [w.almaty[0]], 'self')).status).toBe(400);
  });

  it('the region quota rejects the extra athlete and counts those already entered', async () => {
    const res = await submit(w.coach.id, w.almaty);
    expect(res.status).toBe(400);
    expect(errorIds(res.data)).toEqual([w.almaty[3].id]);
    expect(res.data.errors[0].detail).toContain('квоты');
    expect(await entered()).toEqual(new Set());
    expect((await submit(w.coach.id, w.almaty.slice(0, 2))).status).toBe(201);
    expect((await submit(w.coach.id, w.almaty.slice(2))).status).toBe(400);
    expect((await entered()).size).toBe(2);
  });

  it('the participant limit', async () => {
    await setT({ regionQuota: null, participantLimit: 2 });
    const res = await submit(w.coach.id, w.almaty.slice(0, 3));
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.data.errors)).toContain('Предел');
    expect((await submit(w.coach.id, w.almaty.slice(0, 2))).status).toBe(201);
  });

  it('age outside the categories names the athlete', async () => {
    await db().insert(ageCats).values({ tournamentId: w.t.id, name: '2010 г.р. и моложе', bornFrom: '2010-01-02', bornTo: '2026-12-31', order: 0 });
    const res = await submit(w.coach.id, w.almaty.slice(0, 2));
    expect(res.status).toBe(400);
    expect(errorIds(res.data)).toEqual([w.almaty[0].id]);
  });

  it('an athlete is not entered twice; closed recruitment refuses', async () => {
    expect((await submit(w.coach.id, w.almaty.slice(0, 1))).status).toBe(201);
    expect((await submit(w.coach.id, w.almaty.slice(0, 1))).status).toBe(400);
    expect((await entered()).size).toBe(1);
    await setT({ playerRecruitmentOpen: false });
    expect((await submit(w.coach.id, w.almaty.slice(1, 2))).status).toBe(400);
  });

  it('the tournament tells a coach how they can apply and reports the lock', async () => {
    expect((await callJson(core.detailRoute, { user: w.coach.id, params: { pk: w.t.id } })).data.can_apply_as).toEqual([COACH]);
    expect((await callJson(core.detailRoute, { user: w.astana.id, params: { pk: w.t.id } })).data.can_apply_as).toEqual([]);
    expect((await callJson(core.detailRoute, { user: w.chairman.id, params: { pk: w.t.id } })).data.admission_locked).toBe(false);
    await submit(w.coach.id, w.almaty.slice(0, 1));
    expect((await callJson(core.detailRoute, { user: w.chairman.id, params: { pk: w.t.id } })).data.admission_locked).toBe(true);
  });

  it('coach candidates — own region, not yet entered', async () => {
    await submit(w.coach.id, w.almaty.slice(0, 1));
    const res = await candidates(w.coach.id);
    expect(res.status).toBe(200);
    expect(res.data.map((a: { name: string }) => a.name).sort()).toEqual(['Алматинец 1', 'Алматинец 2', 'Алматинец 3']);
  });

  it('my entries list only those I entered', async () => {
    await setT({ applicantKinds: ['self', COACH] });
    await submit(w.coach.id, w.almaty.slice(0, 2));
    await joinSelf(w.astana.id);
    const res = await callJson(r.myEntriesRoute, { user: w.coach.id, params: { pk: w.t.id } });
    expect(res.data.map((x: { name: string; region: string; entered_as: string }) => [x.name, x.region, x.entered_as])).toEqual([
      ['Алматинец 0', 'Алматы', COACH], ['Алматинец 1', 'Алматы', COACH],
    ]);
  });
});

describe('settings and conditions', () => {
  it('unknown applicant — 400; settings lock after the first application, other info still editable', async () => {
    expect((await update({ applicant_kinds: ['director'] })).status).toBe(400);
    expect((await submit(w.coach.id, w.almaty.slice(0, 1))).status).toBe(201);
    expect((await update({ region_quota: 5 })).status).toBe(400);
    expect((await reload(w.t.id)).regionQuota).toBe(3);
    expect((await update({ venue: 'Дворец спорта' })).status).toBe(200);
    expect((await update({ sex: 'm' })).status).toBe(400);
    expect((await update({ rating_min: '5' })).status).toBe(400);
    expect((await update({ template: 'open' })).status).toBe(400);
  });

  it('the sex condition rejects the other sex', async () => {
    await setProfile(w.almaty[0].id, { sex: 'm' });
    await setProfile(w.almaty[1].id, { sex: 'f' });
    expect((await update({ sex: 'f' })).status).toBe(200);
    const res = await submit(w.coach.id, w.almaty.slice(0, 2));
    expect(res.status).toBe(400);
    expect(errorIds(res.data)).toEqual([w.almaty[0].id]);
    expect((await submit(w.coach.id, w.almaty.slice(1, 2))).status).toBe(201);
  });

  it('the rating cutoff has inclusive bounds; min above max — 400', async () => {
    for (const [a, v] of w.almaty.map((u, i) => [u, ['9.99', '10.00', '20.00', '20.01'][i]] as const)) await setProfile(a.id, { value: v });
    await setT({ regionQuota: null });
    expect((await update({ rating_min: '10.00', rating_max: '20.00' })).status).toBe(200);
    const res = await submit(w.coach.id, w.almaty);
    expect(res.status).toBe(400);
    expect(new Set(errorIds(res.data))).toEqual(new Set([w.almaty[0].id, w.almaty[3].id]));
    expect((await submit(w.coach.id, w.almaty.slice(1, 3))).status).toBe(201);
    expect((await update({ rating_min: '30', rating_max: '20' })).status).toBe(400);
  });

  it('candidates are only those passing the conditions', async () => {
    await setProfile(w.almaty[0].id, { sex: 'm', value: '5' });
    await setProfile(w.almaty[1].id, { sex: 'f', value: '5' });
    await setProfile(w.almaty[2].id, { sex: 'm', value: '50' });
    await setProfile(w.almaty[3].id, { sex: 'm', value: '5' });
    await db().insert(ageCats).values({ tournamentId: w.t.id, name: '', bornFrom: '2010-01-01', bornTo: '2010-01-03', order: 0 });
    await update({ sex: 'm', rating_max: '10' });
    expect((await candidates(w.coach.id)).data.map((a: { name: string }) => a.name)).toEqual(['Алматинец 0']);
  });
});

describe('withdrawing', () => {
  it('a submitted coach application is final: no withdrawal, no second one', async () => {
    await submit(w.coach.id, w.almaty.slice(0, 2));
    const back = await withdraw(w.coach.id, w.almaty[0].id);
    expect([back.status, back.data.detail]).toEqual([400, 'Заявка подана — состав не меняется.']);
    expect((await submit(w.coach.id, w.almaty.slice(2, 4))).status).toBe(400);
    expect(await entered()).toEqual(new Set(['Алматинец 0', 'Алматинец 1']));
  });

  it('not someone else’s entry', async () => {
    await submit(w.coach.id, w.almaty.slice(0, 1));
    const other = await makeUser({ name: 'Другой тренер' });
    await grant(other.id, COACH, 'region');
    expect((await withdraw(other.id, w.almaty[0].id)).status).toBe(400);
    expect((await withdraw(w.almaty[0].id, w.almaty[0].id)).status).toBe(400);
    expect(await entered()).toEqual(new Set(['Алматинец 0']));
  });

  it('a self applicant cannot withdraw after recruitment closes', async () => {
    await setT({ applicantKinds: ['self'] });
    await joinSelf(w.astana.id);
    await setT({ playerRecruitmentOpen: false });
    const res = await withdraw(w.astana.id, w.astana.id);
    expect(res.status).toBe(400);
    expect(res.data.detail).toContain('закрыт');
    expect((await entered()).size).toBe(1);
  });

  it('a self applicant withdraws their own entry', async () => {
    await setT({ applicantKinds: ['self'] });
    await joinSelf(w.astana.id);
    expect((await withdraw(w.astana.id, w.astana.id)).status).toBe(204);
    expect(await entered()).toEqual(new Set());
  });
});
