import 'server-only';

import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { and, desc, eq, inArray, ne } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { notificationsNotification as notes, refereeDocument as docs, usersRole, usersUser } from '../db/schema';
import { actingRole, audit, type Change } from '../audit/log';
import type { User } from '../auth/session';
import { fileUrl } from '../files/storage';
import { isoPy, nowMicro } from '../http/drf';
import { categoryOf, isCategory, isKind, kindOf, suggestedPoints, type KindId } from './catalog';

/* Документы судьи на проверке ✳ (30.11.2026; REFEREES.md «Документы», flows/05 Э5.6, Э5.9, flows/00j
   Э0.8, Э0.11; TZ.md §7.2). Судья добавляет документ черновиком и подаёт, когда готов; председатель ГСК
   принимает его с баллами (система подсказывает их по таблицам Положения) или отклоняет с причиной. Принятое
   удостоверение и есть категория судьи (`registry.ts`). Решение пишется в журнал и уходит судье уведомлением
   в той же транзакции. */

export type Doc = typeof docs.$inferSelect;
export type Upload = { name: string; data: Uint8Array };

export class DocumentError extends Error {
  constructor(message: string, readonly status = 400, readonly fields?: Record<string, string[]>) {
    super(message);
  }
}

/** Что можно приложить: скан или фото документа. Предел — 10 МБ (значение наше, подлежит утверждению). */
export const FILE_TYPES = ['.pdf', '.jpg', '.jpeg', '.png'];
export const FILE_MAX = 10 * 1024 * 1024;
/** Баллы документа: больше нуля и не больше высшего балла таблиц с коэффициентом (14). Предел наш. */
const POINTS_MAX = 14;

/** Кто в реестре судей: роль «Судья» на всю систему. */
export async function isRegisteredReferee(x: Exec, userId: string) {
  return (await x.select({ id: usersRole.id }).from(usersRole)
    .where(and(eq(usersRole.userId, userId), eq(usersRole.kind, 'referee'), eq(usersRole.scope, 'system'))).limit(1)).length > 0;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (v: string) => ISO_DAY.test(v) && !Number.isNaN(new Date(v + 'T00:00:00Z').getTime()) && new Date(v + 'T00:00:00Z').toISOString().startsWith(v);

export type NewDocument = { kind: KindId; title: string; eventDate: string | null; category: string | null; outsideRegion: boolean };

/** Поля нового документа и ошибки по полям. */
export function readNewDocument(data: Record<string, unknown>, file: Upload | null): { ok: true; value: NewDocument } | { ok: false; errors: Record<string, string[]> } {
  const errors: Record<string, string[]> = {};
  const kind = String(data.kind ?? '');
  const title = String(data.title ?? '').trim();
  const eventDate = String(data.event_date ?? '').trim();
  const category = String(data.category ?? '').trim();
  if (!isKind(kind)) errors.kind = ['Выберите вид документа.'];
  if (!title) errors.title = ['Назовите документ.'];
  else if (title.length > 300) errors.title = ['Не длиннее 300 знаков.'];
  if (eventDate && !validDay(eventDate)) errors.event_date = ['Дата — в виде ГГГГ-ММ-ДД.'];
  if (kind === 'category' && !isCategory(category)) errors.category = ['Выберите категорию из удостоверения.'];
  if (!file) errors.file = ['Приложите скан или фото документа.'];
  else if (!FILE_TYPES.includes(path.extname(file.name).toLowerCase())) errors.file = ['Файл — PDF, JPG или PNG.'];
  else if (file.data.length > FILE_MAX) errors.file = ['Файл больше 10 МБ.'];
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      kind: kind as KindId, title, eventDate: eventDate || null, category: kind === 'category' ? category : null,
      outsideRegion: kind === 'seminar_offline' && ['1', 'true', 'on'].includes(String(data.outside_region ?? '')),
    },
  };
}

/** Добавить черновик. Файл сохраняет `store` (под папкой судьи) — до вставки строки. */
export async function createDraft(x: Exec, user: User, value: NewDocument, file: Upload, store: (userId: string, f: Upload) => Promise<string>) {
  if (!(await isRegisteredReferee(x, user.id))) throw new DocumentError('Документы подают судьи из реестра.', 403);
  const name = await store(user.id, file);
  const [row] = await x.insert(docs).values({
    id: randomUUID(), userId: user.id, kind: value.kind, title: value.title, eventDate: value.eventDate, category: value.category,
    outsideRegion: value.outsideRegion, file: name, status: 'draft', createdAt: nowMicro(),
  }).returning();
  return row;
}

async function own(x: Exec, user: User, id: string) {
  const [row] = await x.select().from(docs).where(and(eq(docs.id, id), eq(docs.userId, user.id)));
  if (!row) throw new DocumentError('Документ не найден.', 404);
  return row;
}

/** Подать черновик на проверку. */
export async function submitDraft(x: Exec, user: User, id: string) {
  const row = await own(x, user, id);
  if (row.status !== 'draft') throw new DocumentError('Документ уже подан.');
  const [saved] = await x.update(docs).set({ status: 'submitted', submittedAt: nowMicro() }).where(and(eq(docs.id, id), eq(docs.status, 'draft'))).returning();
  return saved;
}

/** Удалить черновик; возвращает имя файла — его убирает вызывающий. Поданный документ не удаляется:
 *  по решению потом идёт апелляция (Э5.7). */
export async function deleteDraft(x: Exec, user: User, id: string) {
  const row = await own(x, user, id);
  if (row.status !== 'draft') throw new DocumentError('Поданный документ не удаляется.');
  await x.delete(docs).where(eq(docs.id, id));
  return row.file;
}

export type Decision =
  | { decision: 'accept'; points: number | null; category: string | null }
  | { decision: 'reject'; reason: string };

export function readDecision(data: Record<string, unknown>): Decision | { errors: Record<string, string[]> } {
  if (data.decision === 'reject') {
    const reason = String(data.reason ?? '').trim();
    if (!reason) return { errors: { reason: ['Укажите причину — она уйдёт судье.'] } };
    if (reason.length > 1000) return { errors: { reason: ['Не длиннее 1000 знаков.'] } };
    return { decision: 'reject', reason };
  }
  if (data.decision === 'accept') {
    const raw = data.points === undefined || data.points === null || data.points === '' ? null : Number(String(data.points).replace(',', '.'));
    if (raw !== null && (!Number.isFinite(raw) || raw <= 0 || raw > POINTS_MAX)) return { errors: { points: [`Баллы — от 0 до ${POINTS_MAX}.`] } };
    return { decision: 'accept', points: raw === null ? null : Math.round(raw * 100) / 100, category: data.category ? String(data.category) : null };
  }
  return { errors: { decision: ['Решение — принять или отклонить.'] } };
}

const num = (v: string | null) => (v === null ? null : Number(v));
const pointsText = (n: number) => String(n).replace('.', ',');

/** Решение председателя по поданному документу. Удостоверение: категория — та, что проставил председатель
 *  (по умолчанию заявленная), баллы — S2 этой категории. Остальные — баллы председателя или подсказка. */
export async function decide(x: Exec, chair: User, id: string, d: Decision) {
  return x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    const [row] = await tx.select().from(docs).where(eq(docs.id, id)).for('update');
    if (!row || row.status === 'draft') throw new DocumentError('Документ не найден.', 404);
    if (row.status !== 'submitted') throw new DocumentError('По документу уже есть решение.');
    if (row.userId === chair.id) throw new DocumentError('Свой документ решает другой член комиссии.', 403);
    const [referee] = await tx.select().from(usersUser).where(eq(usersUser.id, row.userId));
    const details: Change[] = [{ label: 'Документ', before: null, after: row.title }, { label: 'Вид', before: null, after: kindOf(row.kind).label }];
    let saved: Doc;
    if (d.decision === 'accept') {
      let category = row.category;
      if (row.kind === 'category') {
        category = d.category ?? row.category;
        if (!isCategory(category)) throw new DocumentError('Выберите категорию.', 400, { category: ['Выберите категорию.'] });
        const before = (await previousCategory(tx, row.userId, row.id))?.label ?? null;
        details.push({ label: 'Категория', before, after: categoryOf(category)!.label });
      }
      const points = row.kind === 'category'
        ? categoryOf(category)!.points
        : d.points ?? suggestedPoints({ kind: row.kind as KindId, outsideRegion: row.outsideRegion })!;
      details.push({ label: 'Баллы', before: null, after: pointsText(points) });
      [saved] = await tx.update(docs).set({ status: 'accepted', category, points: points.toFixed(2), decidedAt: nowMicro(), decidedById: chair.id, reason: '' })
        .where(eq(docs.id, id)).returning();
    } else {
      details.push({ label: 'Причина', before: null, after: d.reason });
      [saved] = await tx.update(docs).set({ status: 'rejected', reason: d.reason, decidedAt: nowMicro(), decidedById: chair.id })
        .where(eq(docs.id, id)).returning();
    }
    await audit(tx, {
      actor: chair, role: await actingRole(tx, chair, ['gsk_chairman', 'federation_admin']),
      action: d.decision === 'accept' ? 'referee_document_accepted' : 'referee_document_rejected',
      object: { type: 'referee', id: row.userId, label: referee?.name ?? '' }, subjectId: row.userId, details,
    });
    const accepted = d.decision === 'accept';
    await tx.insert(notes).values({
      userId: row.userId, type: 'referee_document', title: accepted ? 'Документ принят' : 'Документ отклонён',
      body: (accepted ? `${row.title} — баллов: ${pointsText(num(saved.points)!)}` : `${row.title} — ${d.decision === 'reject' ? d.reason : ''}`).slice(0, 400),
      matchKind: '', matchId: null, tableNumber: null, tournamentId: null, isRead: false, createdAt: nowMicro(),
    });
    return saved;
  });
}

/** Категория судьи до этого решения — последнее другое принятое удостоверение. */
async function previousCategory(x: Exec, userId: string, except: string) {
  const [prev] = await x.select({ category: docs.category }).from(docs)
    .where(and(eq(docs.userId, userId), eq(docs.kind, 'category'), eq(docs.status, 'accepted'), ne(docs.id, except)))
    .orderBy(desc(docs.decidedAt)).limit(1);
  return categoryOf(prev?.category);
}

// ── Чтение ──────────────────────────────────────────────────────────

/** Документы одного судьи (свои — с черновиками) или очередь всех поданных. */
export async function documentsOf(x: Exec, opts: { userId?: string; withDrafts?: boolean }) {
  return x.select().from(docs)
    .where(and(opts.userId ? eq(docs.userId, opts.userId) : undefined, opts.withDrafts ? undefined : ne(docs.status, 'draft')))
    .orderBy(desc(docs.createdAt));
}

export const documentFileUrl = (id: string) => `/api/referees/documents/${id}/file/`;

/** Документ для ответа: подписи вида и категории, подсказка баллов, кто решил и кто подал. */
export async function wireDocuments(x: Exec, rows: Doc[]) {
  const ids = [...new Set(rows.flatMap((r) => [r.userId, r.decidedById]).filter((v): v is string => !!v))];
  const people = new Map(ids.length
    ? (await x.select({ id: usersUser.id, name: usersUser.name, avatar: usersUser.avatar }).from(usersUser).where(inArray(usersUser.id, ids))).map((u) => [u.id, u])
    : []);
  return rows.map((r) => {
    const kind = kindOf(r.kind);
    const who = people.get(r.userId);
    const by = r.decidedById ? people.get(r.decidedById) : null;
    return {
      id: r.id,
      kind: r.kind,
      kindLabel: kind.label,
      component: kind.component,
      title: r.title,
      eventDate: r.eventDate,
      category: r.category,
      categoryLabel: categoryOf(r.category)?.label ?? null,
      outsideRegion: r.outsideRegion,
      fileName: path.basename(r.file),
      fileUrl: documentFileUrl(r.id),
      status: r.status,
      points: num(r.points),
      suggested: suggestedPoints({ kind: r.kind as KindId, category: r.category, outsideRegion: r.outsideRegion }),
      reason: r.reason,
      createdAt: isoPy(r.createdAt),
      submittedAt: isoPy(r.submittedAt),
      decidedAt: isoPy(r.decidedAt),
      decidedBy: by ? { id: by.id, name: by.name } : null,
      referee: { id: r.userId, name: who?.name ?? '', avatar: fileUrl(who?.avatar ?? null) },
    };
  });
}
