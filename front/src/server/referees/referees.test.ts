import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { issue } from '../auth/jwt';
import { db } from '../db/client';
import { auditEntry, notificationsNotification, refereeDocument, usersRole } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { cookieHeader, grant, makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { tournament } from '../testing/rating';
import { refereeProfileRoute } from '../tournaments/roster';
import { createDraft, readNewDocument, type Upload } from './documents';
import { registry } from './registry';
import * as r from './routes';

/* Реестр судей и документы на проверке ✳ (30.11.2026; REFEREES.md, flows/05 Э5.5, Э5.6, Э5.12, flows/00j
   Э0.8, Э0.11): из чего собирается строка реестра, путь документа черновик → подан → принят / отклонён, права,
   журнал и уведомление судье. */

withTestDatabase(['users_user', 'users_role', 'referee_document', 'audit_entry', 'notifications_notification', 'tournaments_tournament', 'clubs_clubadmin']);

const PDF: Upload = { name: 'udostoverenie.pdf', data: new TextEncoder().encode('%PDF-1.4 test') };
const memoryStore = async (userId: string, f: Upload) => `referees/documents/${userId}/${f.name}`;

async function referee(name: string, region = 'Алматы') {
  const u = await makeUser({ name, roles: [] });
  await db().insert(usersRole).values({ id: randomUUID(), userId: u.id, kind: 'referee', scope: 'system', scopeId: null, region, ageGroup: '', grantedById: null, createdAt: new Date().toISOString() });
  return u;
}

async function draft(user: Awaited<ReturnType<typeof makeUser>>, fields: Record<string, unknown>) {
  const read = readNewDocument(fields, PDF);
  if (!read.ok) throw new Error(JSON.stringify(read.errors));
  return createDraft(db(), user, read.value, PDF, memoryStore);
}

const submit = (user: string, pk: string) => callJson(r.myDocumentSubmitRoute, { user, method: 'POST', params: { pk } });
const decideAs = (user: string, pk: string, body: Record<string, unknown>) => callJson(r.decideRoute, { user, method: 'POST', body, params: { pk } });

describe('referee registry', () => {
  it('a row is the system referee role: region from the role, category from the last accepted certificate, judged tournaments', async () => {
    const chair = await makeUser({ roles: ['gsk_chairman'] });
    const a = await referee('Ахметов Арман', 'Астана');
    await referee('Борисова Белла', 'Шымкент');
    await makeUser({ name: 'Просто спортсмен', roles: ['player'] });
    const past = await tournament(chair.id, { name: 'Кубок РК', startsAt: '2026-05-01T05:00:00Z' });
    const later = await tournament(chair.id, { name: 'Чемпионат РК', startsAt: '2026-10-01T05:00:00Z' });
    const cancelled = await tournament(chair.id, { name: 'Отменённый', status: 'cancelled', startsAt: '2026-11-01T05:00:00Z' });
    const doctorOnly = await tournament(chair.id, { name: 'Врачом', startsAt: '2026-11-10T05:00:00Z' });
    await grant(a.id, 'referee', 'tournament', past.id);
    await grant(a.id, 'chief_referee', 'tournament', later.id);
    await grant(a.id, 'referee', 'tournament', cancelled.id);
    await grant(a.id, 'competition_doctor', 'tournament', doctorOnly.id);

    const old = await draft(a, { kind: 'category', title: 'Удостоверение 2019', category: 'first' });
    await submit(a.id, old.id);
    expect((await decideAs(chair.id, old.id, { decision: 'accept' })).status).toBe(200);
    const fresh = await draft(a, { kind: 'category', title: 'Удостоверение 2026', category: 'national' });
    await submit(a.id, fresh.id);
    await decideAs(chair.id, fresh.id, { decision: 'accept', category: 'national_high' });
    const pending = await draft(a, { kind: 'award', title: 'Грамота' });
    await submit(a.id, pending.id);

    const res = await callJson(r.registryRoute, { user: chair.id });
    expect(res.status).toBe(200);
    expect(res.data.map((row: { name: string }) => row.name)).toEqual(['Ахметов Арман', 'Борисова Белла']);
    const [row, other] = res.data;
    expect([row.region, row.category.id, row.category.label, row.category.documentTitle, row.tournaments, row.last.name, row.pending])
      .toEqual(['Астана', 'national_high', 'Судья высшей национальной категории', 'Удостоверение 2026', 2, 'Чемпионат РК', 1]);
    expect([other.region, other.category, other.tournaments, other.last, other.pending]).toEqual(['Шымкент', null, 0, null, 0]);

    // Карточка судьи считает «турниров» тем же правилом, что и реестр.
    const profile = await callJson(refereeProfileRoute, { user: chair.id, params: { userId: a.id } });
    expect([profile.data.tournaments, profile.data.as_chief, profile.data.history.length]).toEqual([2, 1, 4]);
  });

  it('only the GSK chairman and the federation admin read the registry, a card and the queue', async () => {
    const a = await referee('Судья');
    const admin = await makeUser({ roles: ['federation_admin'] });
    expect((await callJson(r.registryRoute, { user: admin.id })).status).toBe(200);
    for (const route of [r.registryRoute, r.queueRoute]) expect((await callJson(route, { user: a.id })).status).toBe(403);
    expect((await callJson(r.refereeCardRoute, { user: a.id, params: { pk: a.id } })).status).toBe(403);
    expect((await callJson(r.registryRoute, {})).status).toBe(401);
    const card = await callJson(r.refereeCardRoute, { user: admin.id, params: { pk: a.id } });
    expect([card.status, card.data.name, card.data.documents]).toEqual([200, 'Судья', []]);
    const notReferee = await makeUser({ roles: ['player'] });
    expect((await callJson(r.refereeCardRoute, { user: admin.id, params: { pk: notReferee.id } })).status).toBe(404);
  });
});

describe('documents on review', () => {
  it('draft → submitted → accepted with points: journal, notification, the judge sees the decision', async () => {
    const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
    const a = await referee('Ахметов Арман');
    const doc = await draft(a, { kind: 'seminar_offline', title: 'Семинар ITTF, Алматы', event_date: '2026-10-12', outside_region: 'true' });

    // Черновик видит только сам судья, в очереди его нет, решить его нельзя.
    const mine = await callJson(r.myCardRoute, { user: a.id });
    expect(mine.data.documents.map((d: { status: string; suggested: number }) => [d.status, d.suggested])).toEqual([['draft', 4.5]]);
    expect((await callJson(r.queueRoute, { user: chair.id })).data).toEqual([]);
    expect((await decideAs(chair.id, doc.id, { decision: 'accept' })).status).toBe(404);

    expect((await submit(a.id, doc.id)).data.status).toBe('submitted');
    expect((await submit(a.id, doc.id)).data).toEqual({ detail: 'Документ уже подан.' });
    const queue = (await callJson(r.queueRoute, { user: chair.id })).data;
    expect(queue.map((d: { title: string; referee: { name: string }; component: string }) => [d.title, d.referee.name, d.component]))
      .toEqual([['Семинар ITTF, Алматы', 'Ахметов Арман', 'S3']]);

    const res = await decideAs(chair.id, doc.id, { decision: 'accept' });
    expect([res.status, res.data.status, res.data.points, res.data.decidedBy.name]).toEqual([200, 'accepted', 4.5, 'Председатель']);
    expect((await decideAs(chair.id, doc.id, { decision: 'reject', reason: 'поздно' })).data).toEqual({ detail: 'По документу уже есть решение.' });

    const [e] = await db().select().from(auditEntry);
    expect([e.action, e.category, e.actorRole, e.subjectId, e.objectType]).toEqual(['referee_document_accepted', 'referees', 'gsk_chairman', a.id, 'referee']);
    expect(e.details).toEqual([
      { label: 'Документ', before: null, after: 'Семинар ITTF, Алматы' },
      { label: 'Вид', before: null, after: 'Офлайн-семинар или курс Федерации' },
      { label: 'Баллы', before: null, after: '4,5' },
    ]);
    const [n] = await db().select().from(notificationsNotification).where(eq(notificationsNotification.userId, a.id));
    expect([n.type, n.title, n.body]).toEqual(['referee_document', 'Документ принят', 'Семинар ITTF, Алматы — баллов: 4,5']);
  });

  it('the chairman may set other points; a certificate takes the category he sets and logs was → became', async () => {
    const chair = await makeUser({ roles: ['gsk_chairman'] });
    const a = await referee('Ахметов Арман');
    const award = await draft(a, { kind: 'award', title: 'Грамота акимата' });
    await submit(a.id, award.id);
    expect((await decideAs(chair.id, award.id, { decision: 'accept', points: '0' })).data).toEqual({ points: ['Баллы — от 0 до 14.'] });
    expect((await decideAs(chair.id, award.id, { decision: 'accept', points: '2,5' })).data.points).toBe(2.5);

    const first = await draft(a, { kind: 'category', title: 'Первая', category: 'sport' });
    await submit(a.id, first.id);
    await decideAs(chair.id, first.id, { decision: 'accept' });
    const cert = await draft(a, { kind: 'category', title: 'Национальная', category: 'national' });
    await submit(a.id, cert.id);
    expect((await decideAs(chair.id, cert.id, { decision: 'accept', category: 'nope' })).data).toEqual({ category: ['Выберите категорию.'] });
    const res = await decideAs(chair.id, cert.id, { decision: 'accept', category: 'first', points: 9 });
    expect([res.data.category, res.data.categoryLabel, res.data.points]).toEqual(['first', 'Судья первой категории', 2]);
    const last = (await db().select().from(auditEntry).orderBy(auditEntry.id)).at(-1)!;
    expect(last.details).toContainEqual({ label: 'Категория', before: 'Судья по спорту', after: 'Судья первой категории' });
    expect((await registry(db(), [a.id]))[0].category!.id).toBe('first');
  });

  it('a rejection needs a reason; it is logged and sent to the judge; the category stays as it was', async () => {
    const chair = await makeUser({ roles: ['gsk_chairman'] });
    const a = await referee('Ахметов Арман');
    const cert = await draft(a, { kind: 'category', title: 'Скан нечитаемый', category: 'national' });
    await submit(a.id, cert.id);
    expect((await decideAs(chair.id, cert.id, { decision: 'reject', reason: '  ' })).data).toEqual({ reason: ['Укажите причину — она уйдёт судье.'] });
    const res = await decideAs(chair.id, cert.id, { decision: 'reject', reason: 'Не видно печати' });
    expect([res.data.status, res.data.reason, res.data.points]).toEqual(['rejected', 'Не видно печати', null]);
    const [e] = await db().select().from(auditEntry);
    expect([e.action, (e.details as { label: string; after: string }[]).at(-1)]).toEqual(['referee_document_rejected', { label: 'Причина', before: null, after: 'Не видно печати' }]);
    const [n] = await db().select().from(notificationsNotification);
    expect([n.title, n.body]).toEqual(['Документ отклонён', 'Скан нечитаемый — Не видно печати']);
    expect((await registry(db(), [a.id]))[0].category).toBeNull();
  });

  it('a draft can be deleted, a submitted one cannot; someone else’s document is not found', async () => {
    const a = await referee('Ахметов Арман');
    const b = await referee('Борисова Белла');
    const doc = await draft(a, { kind: 'award', title: 'Грамота' });
    expect((await callJson(r.myDocumentDeleteRoute, { user: b.id, method: 'DELETE', params: { pk: doc.id } })).status).toBe(404);
    expect((await submit(b.id, doc.id)).status).toBe(404);
    const kept = await draft(a, { kind: 'award', title: 'Вторая' });
    await submit(a.id, kept.id);
    expect((await callJson(r.myDocumentDeleteRoute, { user: a.id, method: 'DELETE', params: { pk: kept.id } })).data).toEqual({ detail: 'Поданный документ не удаляется.' });
    expect((await callJson(r.myDocumentDeleteRoute, { user: a.id, method: 'DELETE', params: { pk: doc.id } })).status).toBe(204);
    expect((await db().select().from(refereeDocument)).map((d) => d.title)).toEqual(['Вторая']);
  });

  it('a chairman who is also a judge does not decide his own document', async () => {
    const chair = await referee('Председатель-судья');
    await grant(chair.id, 'gsk_chairman');
    const doc = await draft(chair, { kind: 'award', title: 'Своя грамота' });
    await submit(chair.id, doc.id);
    expect((await decideAs(chair.id, doc.id, { decision: 'accept' })).status).toBe(403);
  });

  it('upload: fields are checked per field, only registry judges upload, the file is read by the owner and the commission', async () => {
    expect(readNewDocument({ kind: 'x', title: '' }, null)).toEqual({ ok: false, errors: {
      kind: ['Выберите вид документа.'], title: ['Назовите документ.'], file: ['Приложите скан или фото документа.'],
    } });
    expect(readNewDocument({ kind: 'category', title: 'Удостоверение', event_date: '2026-13-01' }, { name: 'a.exe', data: new Uint8Array(1) })).toEqual({ ok: false, errors: {
      event_date: ['Дата — в виде ГГГГ-ММ-ДД.'], category: ['Выберите категорию из удостоверения.'], file: ['Файл — PDF, JPG или PNG.'],
    } });
    // Отметка «вне региона учёта» держится только у офлайн-семинара.
    const read = readNewDocument({ kind: 'award', title: 'Грамота', outside_region: 'true' }, PDF);
    expect(read.ok && read.value.outsideRegion).toBe(false);

    const player = await makeUser({ roles: ['player'] });
    const a = await referee('Ахметов Арман');
    const chair = await makeUser({ roles: ['gsk_chairman'] });
    const upload = async (user: string) => {
      const form = new FormData();
      form.append('kind', 'award');
      form.append('title', 'Грамота');
      form.append('file', new Blob([PDF.data as BlobPart], { type: 'application/pdf' }), 'gramota.pdf');
      const request = new Request('http://test/api/referees/me/documents/', {
        method: 'POST', body: form, headers: { Cookie: cookieHeader({ access_token: await issue(user, 'access') }) },
      });
      return r.myDocumentCreateRoute(request, { params: Promise.resolve({}) } as never);
    };
    expect((await upload(player.id)).status).toBe(403);
    const created = await upload(a.id);
    expect(created.status).toBe(201);
    const body = await created.json();
    expect([body.status, body.fileName, body.kindLabel]).toEqual(['draft', 'gramota.pdf', 'Награда: благодарственное письмо, грамота']);
    const file = (user: string) => callJson(r.fileRoute, { user, params: { pk: body.id } }).catch(() => null);
    const own = await r.fileRoute(new Request('http://test/x', { headers: { Cookie: cookieHeader({ access_token: await issue(a.id, 'access') }) } }), { params: Promise.resolve({ pk: body.id }) } as never);
    expect([own.status, await own.text(), own.headers.get('Content-Type')]).toEqual([200, '%PDF-1.4 test', 'application/pdf']);
    const byChair = await r.fileRoute(new Request('http://test/x', { headers: { Cookie: cookieHeader({ access_token: await issue(chair.id, 'access') }) } }), { params: Promise.resolve({ pk: body.id }) } as never);
    expect(byChair.status).toBe(200);
    expect((await file(player.id))?.status).toBe(403);
  });
});
