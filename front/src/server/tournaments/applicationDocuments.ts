import 'server-only';

/* Документы к заявке ✳ (09.12.2026; TZ.md «флаги турнира» — «документы к заявке — нужны или нет», flows/12 Э12.3
   «Приложить документы», карта ролей r12 k3; ADMISSION.md «Документы к заявке»).

   Документ — у каждого спортсмена заявки ✳ (09.12.2026, решение владельца продукта: «к каждому игроку, а не пачкой»):
   турнир, заявитель (кто приложил) и спортсмен (за кого). Прикладывает заявитель, который подаёт за других (сейчас — старший тренер региона), пока приём
   открыт и заявка не подана (после подачи — только смотреть, ✳ 09.12.2026); у турнира с флагом `documents_required` без файлов заявка не проходит (`apply` в `admission.ts`). Смотрят:
   сам заявитель — свои; председатель ГСК, администратор федерации, менеджеры (роли 3–4), главный судья и врач турнира —
   все. Какие документы нужны, федерация не назвала (QUESTIONS 25.1) — файлы свободные, с названием. */

import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { and, asc, eq, inArray } from 'drizzle-orm';

import { actingRole, audit } from '../audit/log';
import { hasRole, withLogin, type User } from '../auth/session';
import { db, type Exec } from '../db/client';
import { tournamentsApplicationdocument as docs, tournamentsTournament as tournaments, tournamentsTournamentparticipant as participants, usersUser } from '../db/schema';
import { read, save } from '../files/storage';
import { isoPy, isUuid, json, noContent, notFound } from '../http/drf';
import { mainId, scopeOf } from './events';
import { actingKinds, kindsOf, playersOpen, type Tournament } from './admission';
import { isDoctor } from './medical';
import { isChief, isFederation, OBSERVERS } from './roles';

type PkCtx = { params: Promise<{ pk: string }> };
type DocCtx = { params: Promise<{ pk: string; docId: string }> };

const MIME: Record<string, string> = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const FILE_MAX = 10 * 1024 * 1024; // 10 МБ на файл — значение наше

const bad = (detail: string, status = 400) => json({ detail }, { status });

/** Видит все документы турнира: федерация, наблюдатели, главный судья и врач этого турнира. */
async function readsAll(x: Exec, t: Tournament, user: User) {
  return (await isFederation(user)) || (await hasRole(user, ...OBSERVERS)) || (await isChief(x, t.id, user)) || (await isDoctor(x, t, user));
}

/** Прикладывает тот, кто подаёт заявку за других: заявитель турнира, кроме «спортсмен сам», и роль у него есть. */
async function applies(x: Exec, t: Tournament, user: User) {
  const mine = await actingKinds(x, user, t);
  return kindsOf(t).some((k) => k !== 'self' && mine.includes(k));
}

/** Подал ли заявитель заявку на турнир — после подачи документы не меняются ✳ (09.12.2026). */
async function submitted(x: Exec, tournamentId: string, applicantId: string) {
  return (await x.select({ id: participants.id }).from(participants).where(and(eq(participants.tournamentId, tournamentId), eq(participants.enteredById, applicantId))).limit(1)).length > 0;
}

/** Спортсмены заявки, к которым заявитель ничего не приложил, — для проверки заявки. */
export async function missingFor(x: Exec, tournamentId: string, applicantId: string, athleteIds: string[]): Promise<Set<string>> {
  if (!athleteIds.length) return new Set();
  const have = new Set(
    (await x.select({ a: docs.athleteId }).from(docs).where(and(eq(docs.tournamentId, scopeOf(tournamentId)), eq(docs.applicantId, applicantId), inArray(docs.athleteId, athleteIds)))).map((r) => r.a),
  );
  return new Set(athleteIds.filter((a) => !have.has(a)));
}

const wire = (d: typeof docs.$inferSelect, names: Map<string, string>) => ({
  id: d.id,
  name: d.name,
  applicant: { id: d.applicantId, name: names.get(d.applicantId) ?? '' },
  athlete: { id: d.athleteId, name: names.get(d.athleteId) ?? '' },
  uploadedAt: isoPy(d.createdAt),
  url: `/api/tournaments/application-documents/${d.id}/file/`,
});

async function load(params: Promise<{ pk: string }>) {
  const { pk } = await params;
  if (!isUuid(pk)) return null;
  return (await db().select().from(tournaments).where(eq(tournaments.id, pk)))[0] ?? null;
}

/** GET /api/tournaments/<pk>/application-documents/ — свои; федерации, наблюдателям, главному судье и врачу — все. */
export const listRoute = withLogin<PkCtx>(async (_request, { params }, user) => {
  const t = await load(params);
  if (!t) return notFound();
  const x = db();
  const all = await readsAll(x, t, user);
  const rows = await x
    .select()
    .from(docs)
    .where(all ? eq(docs.tournamentId, mainId(t)) : and(eq(docs.tournamentId, mainId(t)), eq(docs.applicantId, user.id)))
    .orderBy(asc(docs.createdAt));
  const ids = [...new Set(rows.flatMap((r) => [r.applicantId, r.athleteId]))];
  const names = new Map(ids.length ? (await x.select({ id: usersUser.id, name: usersUser.name }).from(usersUser).where(inArray(usersUser.id, ids))).map((u) => [u.id, u.name]) : []);
  const canUpload = playersOpen(t) && (await applies(x, t, user)) && !(await submitted(x, t.id, user.id));
  return json({ required: t.documentsRequired, canUpload, documents: rows.map((r) => wire(r, names)) });
});

/** POST /api/tournaments/<pk>/application-documents/ (form-data `athlete`, `file`, `name`?) — приложить файл к
 *  спортсмену своей заявки. */
export const uploadRoute = withLogin<PkCtx>(async (request, { params }, user) => {
  const t = await load(params);
  if (!t) return notFound();
  const x = db();
  if (!(await applies(x, t, user))) return bad('Документы прикладывает тот, кто подаёт заявку.', 403);
  if (!playersOpen(t)) return bad('Приём заявок закрыт.');
  if (await submitted(x, t.id, user.id)) return bad('Заявка подана — документы не меняются.');
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) return bad('Файл не передан.');
  if (!MIME[path.extname(file.name).toLowerCase()]) return bad('Нужен PDF или картинка (PNG, JPG, WebP).');
  if (file.size > FILE_MAX) return bad('Файл больше 10 МБ.');
  const athleteId = String(form?.get('athlete') ?? '');
  if (!isUuid(athleteId)) return bad('Выберите спортсмена.');
  const [athlete] = await x.select({ id: usersUser.id, name: usersUser.name }).from(usersUser).where(eq(usersUser.id, athleteId));
  if (!athlete) return bad('Спортсмен не найден.');
  const name = (String(form?.get('name') ?? '').trim() || file.name).slice(0, 300);
  const stored = await save('tournaments/application-documents', file.name, new Uint8Array(await file.arrayBuffer()));
  const [row] = await x.transaction(async (tx) => {
    const created = await tx.insert(docs).values({ id: randomUUID(), tournamentId: mainId(t), applicantId: user.id, athleteId: athlete.id, name, file: stored }).returning();
    await audit(tx, {
      actor: user,
      role: await actingRole(tx, user, kindsOf(t).filter((k) => k !== 'self')),
      action: 'application_document_uploaded',
      object: { type: 'tournament', id: t.id, label: t.name },
      subjectId: athlete.id,
      details: [{ label: 'Документ', before: null, after: `${athlete.name}: ${name}` }],
    });
    return created;
  });
  return json(wire(row, new Map([[user.id, user.name], [athlete.id, athlete.name]])), { status: 201 });
});

/** DELETE /api/tournaments/<pk>/application-documents/<docId>/ — свой файл, пока приём открыт. */
export const deleteRoute = withLogin<DocCtx>(async (_request, { params }, user) => {
  const { pk, docId } = await params;
  if (!isUuid(pk) || !isUuid(docId)) return notFound();
  const x = db();
  const [t] = await x.select().from(tournaments).where(eq(tournaments.id, pk));
  const [d] = await x.select().from(docs).where(and(eq(docs.id, docId), eq(docs.tournamentId, scopeOf(pk))));
  if (!t || !d || d.applicantId !== user.id) return notFound();
  if (!playersOpen(t)) return bad('Приём заявок закрыт.');
  if (await submitted(x, t.id, user.id)) return bad('Заявка подана — документы не меняются.');
  await x.delete(docs).where(eq(docs.id, d.id));
  return noContent();
});

/** GET /api/tournaments/application-documents/<docId>/file/ — файл: заявителю и тем, кто видит все документы турнира. */
export const fileRoute = withLogin<{ params: Promise<{ docId: string }> }>(async (_request, { params }, user) => {
  const { docId } = await params;
  if (!isUuid(docId)) return notFound();
  const x = db();
  const [d] = await x.select().from(docs).where(eq(docs.id, docId));
  if (!d) return notFound();
  const [t] = await x.select().from(tournaments).where(eq(tournaments.id, d.tournamentId));
  if (d.applicantId !== user.id && !(t && (await readsAll(x, t, user)))) return notFound();
  const bytes = await read(d.file);
  if (!bytes) return notFound();
  return new Response(bytes as BodyInit, {
    headers: { 'Content-Type': MIME[path.extname(d.file).toLowerCase()] ?? 'application/octet-stream', 'Content-Disposition': `inline; filename="${path.basename(d.file)}"`, 'Cache-Control': 'private, no-store' },
  });
});
