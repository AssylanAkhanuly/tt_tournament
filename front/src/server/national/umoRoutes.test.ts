import { randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { issue } from '../auth/jwt';
import { db } from '../db/client';
import { nationalNationalteammember as members, nationalUmoexam } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { as, athlete, NATIONAL_TABLES, person } from '../testing/national';
import * as r from './routes';

/* Перенос ручечной части back/national/tests/test_umo.py ✳ (29.11.2026) — осмотры УМО ведёт врач, штаб читает,
   тренер группы не видит; снимки меняет сам спортсмен; член сборной видит свою карточку только смотреть. */

withTestDatabase(NATIONAL_TABLES);

const row = (blocks: { params: { code: string }[] }[], code: string) => {
  for (const b of blocks) for (const p of b.params) if (p.code === code) return p as Record<string, unknown>;
  throw new Error(code);
};

let w: Awaited<ReturnType<typeof makeSquad>>;
async function makeSquad() {
  const head = await person('Главный тренер', 'national_head_coach');
  const doctor = await person('Врач', 'national_doctor');
  const user = await athlete('Спортсмен');
  const [member] = await db().insert(members).values({
    id: randomUUID(), userId: user.id, squad: 'main', ageGroup: 'adult', personalCoachId: null, addedById: head.id, addedAt: new Date().toISOString(), avatar: '', figure: '',
  }).returning();
  return { head, doctor, user, member };
}
beforeEach(async () => { w = await makeSquad(); });

describe('UMO routes', () => {
  it('the doctor records exams; staff reads; others cannot', async () => {
    const pk = { pk: w.member.id };
    const doc = as(w.doctor.id);
    const first = await doc.post(r.umoAddRoute, { date: '2026-08-27', height_cm: '180', stage: 'УТС', values: { weight: '75', ferritin: '40' } }, pk);
    expect(first.status).toBe(201);
    expect(first.data.next_planned).toBe('2026-11-27');
    expect(row(first.data.blocks, 'weight').values).toEqual([75]);
    expect(first.data.exams[0].height_cm).toBe(180);
    const examId = first.data.exams[0].id;
    expect(row((await doc.post(r.umoAddRoute, { date: '2026-11-27', values: { weight: '77' } }, pk)).data.blocks, 'weight').delta_prev).toBe(2);
    const edited = await doc.patch(r.umoPatchRoute, { values: { weight: '74', ferritin: '' } }, { pk: examId });
    expect(edited.status).toBe(200);
    expect(row(edited.data.blocks, 'weight').values).toEqual([74, 77]);
    expect(row(edited.data.blocks, 'ferritin').values).toEqual([null, null]);
    expect((await doc.patch(r.umoPatchRoute, { values: { weight: 'x' } }, { pk: examId })).status).toBe(400);
    const head = as(w.head.id);
    const seen = await head.get(r.umoRoute, pk);
    expect([seen.status, seen.data.can_edit, seen.data.exams.length]).toEqual([200, false, 2]);
    expect((await head.get(r.medicalRoute, pk)).data.umo).toBe(true);
    expect((await head.post(r.umoAddRoute, { date: '2026-08-27' }, pk)).status).toBe(403);
    expect((await head.patch(r.umoPatchRoute, { values: { weight: '1' } }, { pk: examId })).status).toBe(403);
    expect((await doc.get(r.umoRoute, pk)).data.can_edit).toBe(true);
    const team = await person('Тренер юношей', 'national_team_coach');
    expect((await as(team.id).get(r.umoRoute, pk)).status).toBe(403);
    expect((await doc.delete(r.umoDeleteRoute, { pk: examId })).status).toBe(200);
    expect(await db().select().from(nationalUmoexam).where(eq(nationalUmoexam.memberId, w.member.id))).toHaveLength(1);
  });

  it('the doctor saves the condition card; staff reads it; the athlete does not see it', async () => {
    const pk = { pk: w.member.id };
    const doc = as(w.doctor.id);
    const examId = (await doc.post(r.umoAddRoute, { date: '2026-08-27', values: {} }, pk)).data.exams[0].id;
    expect((await doc.get(r.umoRoute, pk)).data.exams[0].card).toBeNull();
    const body = {
      blocks: { load: { score: '0,5', status: 'act', note: 'КФК, белок' }, oxygen: { score: '1', status: 'ok', note: '' }, heart: { status: 'checkup', note: 'дообследование' } },
      main: 'Допуск не получен', plan: [{ what: 'Холтер', when: 'до допуска' }],
    };
    const saved = await doc.put(r.umoCardRoute, body, { pk: examId });
    expect(saved.status).toBe(200);
    const card = saved.data.exams[0].card;
    // Нагрузка 1,5 × 0,5 и кислород 1 × 1 из весов 2,5: 70 из 100.
    expect([card.total, card.counts, card.blocks.heart.status, card.plan[0].what]).toEqual([70, { ok: 1, watch: 0, act: 1 }, 'checkup', 'Холтер']);
    const again = await doc.put(r.umoCardRoute, { ...body, main: 'Допущен' }, { pk: examId });
    expect(again.data.exams[0].card.main).toBe('Допущен');
    expect((await doc.put(r.umoCardRoute, { blocks: { load: { score: '2', status: 'ok' } } }, { pk: examId })).status).toBe(400);
    expect((await as(w.head.id).put(r.umoCardRoute, body, { pk: examId })).status).toBe(403);
    expect((await as(w.head.id).get(r.umoRoute, pk)).data.exams[0].card.total).toBe(70);
    expect((await as(w.user.id).get(r.umoRoute, pk)).data.exams[0].card).toBeNull();
  });

  it('clearance and the load limit come from the latest card: profile ring and coaches’ limits', async () => {
    const pk = { pk: w.member.id };
    const doc = as(w.doctor.id);
    const examId = (await doc.post(r.umoAddRoute, { date: '2026-08-27', values: {} }, pk)).data.exams[0].id;
    expect((await as(w.head.id).get(r.memberRoute, pk)).data.clearance.status).toBe('none');
    await doc.put(r.umoCardRoute, { clearanceUntil: '2099-01-01', loadLimit: 'Без прыжковой работы', limitUntil: '2099-01-01' }, { pk: examId });
    const card = await as(w.head.id).get(r.memberRoute, pk);
    expect([card.data.clearance.status, card.data.clearance.until, card.data.limits]).toEqual(['ok', '2099-01-01', 1]);
    expect((await as(w.head.id).get(r.medicalRoute, pk)).data.limits).toEqual([{ load_limit: 'Без прыжковой работы', until: '2099-01-01' }]);
    // Истёкший допуск в карте — «истёк»; неверная дата — 400.
    await doc.put(r.umoCardRoute, { clearanceUntil: '2020-01-01' }, { pk: examId });
    expect((await as(w.head.id).get(r.memberRoute, pk)).data.clearance.status).toBe('expired');
    expect((await doc.put(r.umoCardRoute, { clearanceUntil: '01.01.2027' }, { pk: examId })).status).toBe(400);
  });

  it('PDF parse: doctor only, a non-PDF file is refused', async () => {
    const examId = (await as(w.doctor.id).post(r.umoAddRoute, { date: '2026-08-27', values: {} }, { pk: w.member.id })).data.exams[0].id;
    const send = async (userId: string, file: File) => {
      const form = new FormData();
      form.set('file', file);
      const req = new Request('http://test/x/', { method: 'POST', body: form, headers: { Cookie: `access_token=${await issue(userId, 'access')}` } });
      const res = await r.umoCardParseRoute(req, { params: Promise.resolve({ pk: examId }) } as never);
      return { status: res.status, data: await res.json() };
    };
    const notPdf = new File([new TextEncoder().encode('hello')], 'card.pdf', { type: 'application/pdf' });
    const refused = await send(w.doctor.id, notPdf);
    expect([refused.status, refused.data.detail]).toEqual([400, 'Нужен PDF карты UMO6.']);
    expect((await send(w.head.id, notPdf)).status).toBe(403);
  });

  it('the next exam lands on the month end when the day does not exist', async () => {
    const res = await as(w.doctor.id).post(r.umoAddRoute, { date: '2026-11-30', values: {} }, { pk: w.member.id });
    expect(res.data.next_planned).toBe('2027-02-28');
  });
});

describe('member images', () => {
  let media: string;
  beforeEach(() => { media = mkdtempSync(path.join(os.tmpdir(), 'national-img-')); vi.stubEnv('MEDIA_ROOT', media); });
  afterEach(() => { vi.unstubAllEnvs(); });
  const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4DwABAQEABRjYTgAAAABJRU5ErkJggg=='), (ch) => ch.charCodeAt(0));
  const upload = async (userId: string, file: File) => {
    const form = new FormData();
    form.set('file', file);
    const req = new Request('http://test/x/', { method: 'POST', body: form, headers: { Cookie: `access_token=${await issue(userId, 'access')}` } });
    const res = await r.imageUploadRoute(req, { params: Promise.resolve({ pk: w.member.id, kind: 'figure' }) } as never);
    return { status: res.status, data: await res.json() };
  };

  it('the athlete uploads own images; staff cannot', async () => {
    const mine = await upload(w.user.id, new File([PNG], 'fig.png', { type: 'image/png' }));
    expect(mine.status).toBe(200);
    expect(mine.data.figure).toMatch(/^\/media\/national\/figures\//);
    expect(mine.data.access.images).toBe(true);
    for (const who of [w.head.id, w.doctor.id]) expect((await upload(who, new File([PNG], 'a.png', { type: 'image/png' }))).status).toBe(403);
    expect((await as(w.head.id).get(r.memberRoute, { pk: w.member.id })).data.access.images).toBe(false);
    expect((await upload(w.user.id, new File([new TextEncoder().encode('hello')], 'a.txt', { type: 'text/plain' }))).status).toBe(400);
    const params = { pk: w.member.id, kind: 'figure' };
    expect((await as(w.head.id).delete(r.imageDeleteRoute, params)).status).toBe(403);
    expect((await as(w.user.id).delete(r.imageDeleteRoute, params)).data.figure).toBeNull();
  });
});

describe('own card', () => {
  it('a member sees their card read-only, not others', async () => {
    const api = as(w.user.id);
    const otherUser = await athlete('Другой спортсмен');
    const [other] = await db().insert(members).values({
      id: randomUUID(), userId: otherUser.id, squad: 'main', ageGroup: 'adult', personalCoachId: null, addedById: w.head.id, addedAt: new Date().toISOString(), avatar: '', figure: '',
    }).returning();
    const pk = { pk: w.member.id };
    expect((await api.get(r.meRoute)).data.member).toBe(w.member.id);
    const card = await api.get(r.memberRoute, pk);
    expect(card.status).toBe(200);
    const a = card.data.access;
    expect([a.roster, a.plans, a.medical, a.umo, a.sport, a.plan_author]).toEqual([false, true, 'summary', true, false, false]);
    expect((await api.get(r.plansRoute, pk)).status).toBe(200);
    const medical = (await api.get(r.medicalRoute, pk)).data;
    expect([medical.full, 'records' in medical]).toEqual([false, false]);
    const umoRes = await api.get(r.umoRoute, pk);
    expect([umoRes.status, umoRes.data.can_edit]).toEqual([200, false]);
    expect((await api.post(r.umoAddRoute, { date: '2026-08-27' }, pk)).status).toBe(403);
    expect((await api.patch(r.memberPatchRoute, { squad: 'extended' }, pk)).status).toBe(403);
    expect((await api.get(r.sportRoute, pk)).status).toBe(403);
    expect((await api.get(r.memberRoute, { pk: other.id })).status).toBe(403);
    expect((await api.get(r.umoRoute, { pk: other.id })).status).toBe(403);
    expect((await api.get(r.membersRoute)).status).toBe(403);
    expect((await as((await person('Просто спортсмен')).id).get(r.meRoute)).data.member).toBeNull();
  });
});
