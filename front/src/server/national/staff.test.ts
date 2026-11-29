import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { issue } from '../auth/jwt';
import { withTestDatabase } from '../testing/db';
import { grant, makeUser } from '../testing/factories';
import { as, athlete, dayFrom as D, NATIONAL_TABLES } from '../testing/national';
import { db } from '../db/client';
import { usersRole } from '../db/schema';
import { eq } from 'drizzle-orm';
import * as r from './routes';

/* Перенос back/national/tests/test_staff.py ✳ (29.11.2026) — штаб сборной: консультант равен главному
   тренеру, тренер сборной видит свою группу, личный тренер ведёт план до согласования, спортивная карточка —
   только психологам, календарь подготовки, рапорты с возвратом и файлом. */

withTestDatabase(NATIONAL_TABLES);

async function role(name: string, kind: string, fields: { ageGroup?: string; region?: string } = {}) {
  const u = await makeUser({ name });
  await grant(u.id, kind, fields.region ? 'region' : 'system');
  if (fields.ageGroup || fields.region) await db().update(usersRole).set({ ageGroup: fields.ageGroup ?? '', region: fields.region ?? '' }).where(eq(usersRole.userId, u.id));
  return u;
}

let w: Awaited<ReturnType<typeof makeWorld>>;
async function makeWorld() {
  const p = {
    head: await role('Главный', 'national_head_coach'),
    consultant: await role('Консультант', 'national_consultant'),
    junior_coach: await role('Тренер юношей', 'national_team_coach', { ageGroup: 'junior' }),
    personal: await role('Личный тренер', 'personal_coach'),
    other_personal: await role('Другой личный', 'personal_coach'),
    psych: await role('Психолог', 'national_psychologist'),
    doctor: await role('Врач', 'national_doctor'),
    regional: await role('Старший тренер', 'regional_head_coach', { region: 'Астана' }),
  };
  const c = Object.fromEntries(Object.entries(p).map(([k, u]) => [k, as(u.id)])) as Record<keyof typeof p, ReturnType<typeof as>>;
  const junior = await athlete('Юниор Астана', '500.00', { birthYear: 2008 });
  const adult = await athlete('Взрослый Алматы', '500.00', { birthYear: 2008, region: 'Алматы' });
  const mj = await c.consultant.post(r.memberAddRoute, { user_id: junior.id, age_group: 'junior' });
  expect(mj.status).toBe(201);
  const ma = await c.head.post(r.memberAddRoute, { user_id: adult.id, age_group: 'adult' });
  const coach = await c.head.patch(r.memberPatchRoute, { personal_coach_id: p.personal.id }, { pk: mj.data.id });
  expect([coach.status, coach.data.personal_coach.name]).toEqual([200, 'Личный тренер']);
  return { p, c, junior: mj.data.id as string, adult: ma.data.id as string, juniorUser: junior, adultUser: adult };
}
beforeEach(async () => { w = await makeWorld(); });

const names = async (client: ReturnType<typeof as>) => (await client.get(r.membersRoute)).data.map((m: { person: { name: string } }) => m.person.name).sort();

describe('national staff', () => {
  it('who sees whom', async () => {
    const c = w.c;
    expect(await names(c.head)).toEqual(['Взрослый Алматы', 'Юниор Астана']);
    expect(await names(c.junior_coach)).toEqual(['Юниор Астана']);
    expect(await names(c.personal)).toEqual(['Юниор Астана']);
    expect(await names(c.other_personal)).toEqual([]);
    expect(await names(c.psych)).toEqual(['Взрослый Алматы', 'Юниор Астана']);
    expect((await c.junior_coach.get(r.memberRoute, { pk: w.adult })).status).toBe(403);
    expect((await c.regional.get(r.membersRoute)).status).toBe(403);
    expect((await c.head.patch(r.memberPatchRoute, { personal_coach_id: w.p.doctor.id }, { pk: w.adult })).status).toBe(400);
    expect((await c.junior_coach.patch(r.memberPatchRoute, { squad: 'extended' }, { pk: w.junior })).status).toBe(403);
  });

  it('the plan is written by the personal coach and approved by the head', async () => {
    const c = w.c;
    const member = { pk: w.junior };
    expect((await c.other_personal.post(r.planCreateRoute, { starts_on: D(0), ends_on: D(90) }, member)).status).toBe(403);
    const plan = (await c.personal.post(r.planCreateRoute, { starts_on: D(0), ends_on: D(90), goal: 'Первенство Азии' }, member)).data;
    expect([plan.can_edit, plan.can_submit, plan.can_review]).toEqual([true, true, false]);
    const id = { pk: plan.id };
    expect((await c.personal.post(r.planSubmitRoute, {}, id)).status).toBe(400);
    await c.personal.post(r.planItemAddRoute, { kind: 'work', title: 'Приём подачи' }, id);
    expect((await c.head.post(r.planSubmitRoute, {}, id)).status).toBe(403);
    expect((await c.personal.post(r.planSubmitRoute, {}, id)).data.status).toBe('submitted');
    expect((await c.personal.post(r.planItemAddRoute, { title: 'Ещё' }, id)).status).toBe(403);
    expect((await c.junior_coach.post(r.planReviewRoute, { approve: true }, id)).status).toBe(403);
    expect((await c.head.post(r.planReviewRoute, { approve: false }, id)).status).toBe(400);
    const back = (await c.head.post(r.planReviewRoute, { approve: false, comment: 'Добавьте сбор' }, id)).data;
    expect([back.status, back.review_comment, back.reviewed_by]).toEqual(['returned', 'Добавьте сбор', 'Главный']);
    expect((await c.personal.post(r.planSubmitRoute, {}, id)).data.status).toBe('submitted');
    const ok = (await c.consultant.post(r.planReviewRoute, { approve: true }, id)).data;
    expect([ok.status, ok.review_comment]).toEqual(['approved', '']);
    expect((await c.personal.patch(r.planItemPatchRoute, { done: true }, { pk: ok.items[0].id })).data.done).toBe(true);
    const seen = (await c.junior_coach.get(r.plansRoute, member)).data[0];
    expect([seen.status, seen.can_edit, seen.can_mark]).toEqual(['approved', false, false]);
    expect((await c.junior_coach.get(r.plansRoute, { pk: w.adult })).status).toBe(403);
  });

  it('a medical summary for those who train the athlete', async () => {
    const c = w.c;
    await c.doctor.post(r.medicalAddRoute, { kind: 'injury', date: D(0), title: 'Надрыв', load_limit: 'Без бега', until: D(5) }, { pk: w.junior });
    for (const who of ['personal', 'junior_coach', 'consultant'] as const) {
      const res = (await c[who].get(r.medicalRoute, { pk: w.junior })).data;
      expect([res.full, res.limits[0].load_limit, JSON.stringify(res).includes('Надрыв')]).toEqual([false, 'Без бега', false]);
    }
    expect((await c.psych.get(r.medicalRoute, { pk: w.junior })).status).toBe(403);
    expect((await c.other_personal.get(r.medicalRoute, { pk: w.junior })).status).toBe(403);
  });

  it('the sport card is only for psychologists', async () => {
    const c = w.c;
    const member = { pk: w.junior };
    expect((await c.head.post(r.sportAddRoute, { date: D(0), text: 'x' }, member)).status).toBe(403);
    const rec = await c.psych.post(r.sportAddRoute, { date: D(0), text: 'Тревожность перед финалами' }, member);
    expect(rec.status).toBe(201);
    expect((await c.psych.post(r.sportAddRoute, { date: D(0), text: ' ' }, member)).status).toBe(400);
    for (const who of ['head', 'consultant', 'doctor', 'personal', 'junior_coach'] as const) expect((await c[who].get(r.sportRoute, member)).status).toBe(403);
    expect((await c.psych.get(r.sportRoute, member)).data.map((x: { text: string }) => x.text)).toEqual(['Тревожность перед финалами']);
    expect((await c.psych.delete(r.sportDeleteRoute, { pk: rec.data.id })).status).toBe(204);
  });

  it('the training calendar', async () => {
    const c = w.c;
    expect((await c.head.post(r.eventCreateRoute, { kind: 'camp', title: 'УТС', starts_on: D(5), ends_on: D(1) })).status).toBe(400);
    expect((await c.junior_coach.post(r.eventCreateRoute, { kind: 'camp', title: 'УТС', starts_on: D(1), ends_on: D(5) })).status).toBe(403);
    const ev = (await c.head.post(r.eventCreateRoute, { kind: 'camp', title: 'УТС', city: 'Щучинск', age_group: 'junior', starts_on: D(1), ends_on: D(5) })).data;
    const listed = (await c.regional.get(r.eventsRoute)).data;
    expect([listed.can_edit, listed.events.map((e: { title: string }) => e.title)]).toEqual([false, ['УТС']]);
    expect((await c.head.get(r.eventsRoute)).data.can_edit).toBe(true);
    expect((await c.head.patch(r.eventPatchRoute, { starts_on: D(2), ends_on: D(6) }, { pk: ev.id })).data.starts_on).toBe(D(2));
  });
});

const eventFor = async (c: Record<string, ReturnType<typeof as>>) =>
  (await c.head.post(r.eventCreateRoute, { kind: 'camp', title: 'УТС, Алматы', city: 'Алматы', starts_on: D(10), ends_on: D(20) })).data.id as string;

describe('travel reports', () => {
  it('by a regional coach, through return and approval', async () => {
    const c = w.c;
    const event = await eventFor(c);
    expect((await c.regional.post(r.reportCreateRoute, { event_id: event, age_group: 'adult', text: 'Прошу', athlete_ids: [w.adultUser.id] })).status).toBe(400);
    expect((await c.regional.get(r.reportCandidatesRoute)).data.map((x: { name: string }) => x.name)).toEqual(['Юниор Астана']);
    expect((await c.regional.post(r.reportCreateRoute, { event_id: event, age_group: 'junior' })).status).toBe(400);
    const rep = await c.regional.post(r.reportCreateRoute, { event_id: event, age_group: 'junior', text: 'Прошу командировать', athlete_ids: [w.juniorUser.id] });
    expect(rep.status).toBe(201);
    const id = { pk: rep.data.id };
    expect((await c.junior_coach.post(r.reportDecideRoute, { decision: 'approve' }, id)).status).toBe(403);
    expect((await c.head.post(r.reportDecideRoute, { decision: 'reject' }, id)).status).toBe(400);
    expect((await c.head.post(r.reportDecideRoute, { decision: 'return', comment: 'Нет приказа' }, id)).data.status).toBe('returned');
    expect((await c.junior_coach.get(r.reportsRoute)).data.map((x: { id: string }) => x.id)).toEqual([rep.data.id]);
    expect((await c.personal.get(r.reportsRoute)).status).toBe(403);
    expect((await c.head.patch(r.reportPatchRoute, { text: 'x' }, id)).status).toBe(403);
    expect((await c.regional.patch(r.reportPatchRoute, { text: 'Прошу, приказ приложен' }, id)).data.status).toBe('submitted');
    const done = (await c.head.post(r.reportDecideRoute, { decision: 'approve' }, id)).data;
    expect(done.status).toBe('approved');
    expect(done.history.map((h: { action: string }) => h.action)).toEqual(['submitted', 'returned', 'resubmitted', 'approved']);
    expect(done.history[1].comment).toBe('Нет приказа');
    expect(done.athletes.map((a: { name: string }) => a.name)).toEqual(['Юниор Астана']);
    const hist = (await c.head.get(r.historyRoute, { pk: w.junior })).data;
    expect(hist.map((h: { kind: string; title: string }) => [h.kind, h.title])).toEqual([['camp', 'УТС, Алматы']]);
  });

  describe('report files', () => {
    let media: string;
    beforeEach(() => { media = mkdtempSync(path.join(os.tmpdir(), 'national-')); vi.stubEnv('MEDIA_ROOT', media); });
    afterEach(() => { vi.unstubAllEnvs(); });

    it('the file is served only to those who see the report', async () => {
      const c = w.c;
      const event = await eventFor(c);
      const form = new FormData();
      form.set('event_id', event);
      form.set('age_group', 'junior');
      form.set('file', new File([new TextEncoder().encode('%PDF-1.4 test')], 'raport.pdf', { type: 'application/pdf' }));
      const req = new Request('http://test/api/national/reports/', {
        method: 'POST', body: form, headers: { Cookie: `access_token=${await issue(w.p.regional.id, 'access')}` },
      });
      const res = await r.reportCreateRoute(req, { params: Promise.resolve({}) } as never);
      const rep = await res.json();
      expect([res.status, rep.file_name]).toEqual([201, 'raport.pdf']);
      const file = await r.reportFileRoute(new Request('http://test/x/', { headers: { Cookie: `access_token=${await issue(w.p.head.id, 'access')}` } }), { params: Promise.resolve({ pk: rep.id }) } as never);
      expect([file.status, await file.text(), file.headers.get('Content-Type'), file.headers.get('Content-Disposition')]).toEqual([200, '%PDF-1.4 test', 'application/pdf', 'inline; filename="raport.pdf"']);
      expect((await c.personal.get(r.reportFileRoute, { pk: rep.id })).status).toBe(403);
      const outsider = await role('Другой регион', 'regional_head_coach', { region: 'Алматы' });
      expect((await as(outsider.id).get(r.reportFileRoute, { pk: rep.id })).status).toBe(404);
    });
  });
});
