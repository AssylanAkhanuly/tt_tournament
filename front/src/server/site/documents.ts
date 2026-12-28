import 'server-only';

import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { and, asc, desc, eq, ilike, inArray, sql, type SQL } from 'drizzle-orm';

import { DIVISIONS, divisionOfTitle, type Division } from '../../shared/lib/divisions';
import { placeInOrder } from '../../shared/lib/reorder';
import type { Exec } from '../db/client';
import { siteDocument, siteDocumentVersion } from '../db/schema';
import type { User } from '../auth/session';
import { actingRole, audit, type Change } from '../audit/log';
import { SITE_ROLES } from '../users/admin';
import {
  DOCUMENT_CATEGORY_LABEL,
  DOCUMENT_EXTENSIONS,
  fileFormat,
  isDocumentCategory,
  type DocumentCategory,
} from '../../shared/lib/siteMedia';

/* Документы сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Документы»; SITE.md «Документы и галерея»).

   - Ведёт администратор федерации. Новый документ — черновик: гостю его нет, пока не опубликуют.
   - Документ — заголовок, категория (список ТЗ), год (для отбора «по году»; не указан — год даты), дата и файл
     PDF/DOC/DOCX/XLS/XLSX. Файл проверяется по расширению и по первым байтам: PDF начинается с `%PDF`, DOCX и
     XLSX — архивы ZIP (`PK`), DOC и XLS — составной файл OLE. Переименованная картинка не пройдёт.
   - «Заменить файл» не стирает прежний: его строка уходит в `site_document_version` (кто и когда заменил), и
     гость видит прежние версии списком под документом (ТЗ: «замены документа с сохранением истории
     изменений»). Удаление документа удаляет и его версии.
   - Порядок — свой (`sort`, меньше — выше) ✳ (28.12.2026): администратор перетаскивает документы, гость видит их в том
     же порядке. Новый документ встаёт первым.
   - Опубликовал, снял, заменил файл, удалил — строка журнала действий в той же транзакции.
   - Перенесённые со старого сайта (`source = 'ttfrk'`) держат файл адресом старого сайта: самих файлов в
     копии старого сайта нет. Замена кладёт новый файл к нам, адрес старого уходит в версии. */

export type DocumentRow = typeof siteDocument.$inferSelect;
export type VersionRow = typeof siteDocumentVersion.$inferSelect;

export class DocumentError extends Error {
  constructor(public readonly errors: Record<string, string[]>) {
    super(Object.values(errors)[0]?.[0] ?? 'Ошибка');
  }
}

/** Наш предел, подлежит утверждению: положение или протокол сканом помещается, видео в PDF — нет. */
export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;

/** Где лежат загруженные файлы документов в хранилище. */
export const DOCUMENT_DIR = 'site/documents';

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z'));

// ── Файл ─────────────────────────────────────────────────────────────

const startsWith = (data: Uint8Array, bytes: number[]) => bytes.every((b, i) => data[i] === b);
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const PDF = [0x25, 0x50, 0x44, 0x46];

/** Файл документа годится? Ошибка — текстом для поля `file`, годится — `null`. */
export function checkDocumentFile(name: string, data: Uint8Array): string | null {
  const ext = path.extname(name).toLowerCase();
  if (!(DOCUMENT_EXTENSIONS as readonly string[]).includes(ext)) return 'Файл — PDF, DOC, DOCX, XLS или XLSX.';
  if (data.length > MAX_DOCUMENT_BYTES) return 'Файл — не больше 20 МБ.';
  if (!data.length) return 'Файл пустой.';
  const ok = ext === '.pdf' ? startsWith(data, PDF) : ext === '.docx' || ext === '.xlsx' ? startsWith(data, ZIP) : startsWith(data, OLE);
  return ok ? null : `Файл не похож на ${ext.slice(1).toUpperCase()}.`;
}

/** Загруженный файл лежит у нас (`site/documents/…`), перенесённый — адресом старого сайта. */
export const isStored = (file: string) => !!file && !/^https?:\/\//i.test(file);

// ── Поля ─────────────────────────────────────────────────────────────

export type DocumentInput = { title: string; category: DocumentCategory; year: number | null; publishedOn: string };

/** Поля формы → значения документа; `partial` — правка: проверяется только присланное. */
export function cleanDocument(data: Record<string, unknown>, partial: boolean): Partial<DocumentInput> {
  const errors: Record<string, string[]> = {};
  const out: Partial<DocumentInput> = {};
  const has = (k: string) => k in data && data[k] !== undefined;
  if (has('title') || !partial) {
    const title = String(data.title ?? '').replace(/\s+/g, ' ').trim();
    if (!title) errors.title = ['Укажите название.'];
    else if (title.length > 500) errors.title = ['Название — не длиннее 500 знаков.'];
    else out.title = title;
  }
  if (has('category') || !partial) {
    if (!isDocumentCategory(data.category)) errors.category = ['Выберите категорию.'];
    else out.category = data.category;
  }
  if (has('published_on') || !partial) {
    if (!isDate(data.published_on)) errors.published_on = ['Укажите дату.'];
    else out.publishedOn = data.published_on;
  }
  if (has('year')) {
    const raw = data.year;
    if (raw === null || raw === '') out.year = null;
    else {
      const y = Number(raw);
      if (!Number.isInteger(y) || y < 1990 || y > 2100) errors.year = ['Год — четыре цифры.'];
      else out.year = y;
    }
  }
  if (Object.keys(errors).length) throw new DocumentError(errors);
  return out;
}

// ── Действия администратора ─────────────────────────────────────────

type Action = 'document_published' | 'document_unpublished' | 'document_replaced' | 'document_deleted';
const log = async (x: Exec, user: User, action: Action, d: DocumentRow, details: Change[] = []) =>
  audit(x, { actor: user, role: await actingRole(x, user, SITE_ROLES), action, object: { type: 'site_document', id: d.id, label: d.title }, details });

const now = () => new Date().toISOString();
const yearOf = (iso: string) => Number(iso.slice(0, 4));

export type StoredFile = { file: string; fileName: string; fileSize: number };

/** Новый документ — черновик, сразу с файлом: документ без файла гостю нечего показать. */
export async function createDocument(x: Exec, data: Record<string, unknown>, file: StoredFile): Promise<DocumentRow> {
  const v = cleanDocument(data, false) as DocumentInput;
  const [{ first }] = await x.select({ first: sql<number>`coalesce(min(${siteDocument.sort}), 1)::int` }).from(siteDocument);
  const [row] = await x.insert(siteDocument).values({
    id: randomUUID(), sort: first - 1, title: v.title, category: v.category, year: v.year ?? yearOf(v.publishedOn), publishedOn: v.publishedOn,
    file: file.file, fileName: file.fileName, fileSize: file.fileSize, isPublished: false,
  }).returning();
  return row;
}

export async function updateDocument(x: Exec, row: DocumentRow, data: Record<string, unknown>): Promise<DocumentRow> {
  const v = cleanDocument(data, true);
  if (!Object.keys(v).length) return row;
  // Год стёрли — снова год даты: документ без года выпал бы из отбора «по году».
  const year = 'year' in v ? (v.year ?? yearOf(v.publishedOn ?? row.publishedOn)) : undefined;
  const [saved] = await x.update(siteDocument).set({ ...v, ...(year !== undefined ? { year } : {}), updatedAt: now() }).where(eq(siteDocument.id, row.id)).returning();
  return saved;
}

/** «Заменить файл»: прежний файл — в версии, новый — у документа. */
export async function replaceDocumentFile(x: Exec, user: User, row: DocumentRow, file: StoredFile): Promise<DocumentRow> {
  if (row.file) {
    await x.insert(siteDocumentVersion).values({ id: randomUUID(), documentId: row.id, file: row.file, fileName: row.fileName, fileSize: row.fileSize, replacedById: user.id });
  }
  const [saved] = await x.update(siteDocument).set({ ...file, updatedAt: now() }).where(eq(siteDocument.id, row.id)).returning();
  await log(x, user, 'document_replaced', saved, [{ label: 'Файл', before: row.fileName || null, after: file.fileName }]);
  return saved;
}

export async function setDocumentPublished(x: Exec, user: User, row: DocumentRow, on: boolean): Promise<DocumentRow> {
  if (row.isPublished === on) return row;
  const [saved] = await x.update(siteDocument).set({ isPublished: on, updatedAt: now() }).where(eq(siteDocument.id, row.id)).returning();
  await log(x, user, on ? 'document_published' : 'document_unpublished', saved, [{ label: 'Категория', before: null, after: DOCUMENT_CATEGORY_LABEL[saved.category as DocumentCategory] ?? saved.category }]);
  return saved;
}

/** Новый порядок показанных документов (весь список или отбор — папка, год): они занимают те же места, что занимали,
 *  остальные не двигаются. Список перенумеровывается подряд. Звать в транзакции: строки держатся до её конца. */
export async function reorderDocuments(x: Exec, ids: unknown): Promise<void> {
  const rows = await x.select({ id: siteDocument.id, sort: siteDocument.sort }).from(siteDocument).orderBy(...order).for('update');
  const known = new Set(rows.map((r) => r.id));
  const moved = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string' && known.has(id)) : [];
  if (!Array.isArray(ids) || moved.length !== ids.length || new Set(moved).size !== moved.length) {
    throw new DocumentError({ ids: ['Список документов изменился — обновите страницу.'] });
  }
  const was = new Map(rows.map((r) => [r.id, r.sort]));
  const changed = placeInOrder(rows.map((r) => r.id), moved).flatMap((id, i) => (was.get(id) === i + 1 ? [] : [sql`(${id}::uuid, ${i + 1}::int)`]));
  if (changed.length) await x.execute(sql`update site_document d set sort = v.n from (values ${sql.join(changed, sql`, `)}) as v(id, n) where d.id = v.id`);
}

/** Удалить документ; возвращает файлы хранилища (свой и версий), которые после транзакции надо стереть. */
export async function deleteDocument(x: Exec, user: User, row: DocumentRow): Promise<string[]> {
  const versions = await x.select({ file: siteDocumentVersion.file }).from(siteDocumentVersion).where(eq(siteDocumentVersion.documentId, row.id));
  await x.delete(siteDocument).where(eq(siteDocument.id, row.id));
  await log(x, user, 'document_deleted', row, row.isPublished ? [{ label: 'Состояние', before: 'опубликован', after: null }] : []);
  return [row.file, ...versions.map((v) => v.file)].filter(isStored);
}

export const documentRow = async (x: Exec, id: string): Promise<DocumentRow | null> =>
  /^[0-9a-f-]{36}$/i.test(id) ? ((await x.select().from(siteDocument).where(eq(siteDocument.id, id)))[0] ?? null) : null;

export const versionRow = async (x: Exec, documentId: string, id: string): Promise<VersionRow | null> =>
  /^[0-9a-f-]{36}$/i.test(id)
    ? ((await x.select().from(siteDocumentVersion).where(and(eq(siteDocumentVersion.id, id), eq(siteDocumentVersion.documentId, documentId))))[0] ?? null)
    : null;

// ── Чтение ───────────────────────────────────────────────────────────

/** Адрес скачивания: свой файл — ручкой документа (имя файла как загружено), перенесённый — адрес старого сайта. */
export const documentFileUrl = (documentId: string, file: string, versionId?: string) =>
  !file ? null : !isStored(file) ? file : `/api/site/documents/${documentId}/file/${versionId ? `?version=${versionId}` : ''}`;

export type DocumentVersionItem = { id: string; fileName: string; format: string; size: number; replacedAt: string; url: string | null };

export type DocumentItem = {
  id: string;
  title: string;
  category: DocumentCategory;
  /** Команда — по названию (`divisionOfTitle`): значок «Пара» / «Сурдо» и отбор «Команда». */
  division: Division;
  year: number | null;
  publishedOn: string;
  fileName: string;
  format: string;
  size: number;
  url: string | null;
  versions: DocumentVersionItem[];
};

const versionItem = (v: VersionRow): DocumentVersionItem => ({
  id: v.id, fileName: v.fileName, format: fileFormat(v.fileName || v.file), size: v.fileSize, replacedAt: new Date(v.replacedAt).toISOString(), url: documentFileUrl(v.documentId, v.file, v.id),
});

const item = (d: DocumentRow, versions: VersionRow[]): DocumentItem => ({
  id: d.id, title: d.title, category: d.category as DocumentCategory, division: divisionOfTitle(d.title), year: d.year, publishedOn: d.publishedOn, fileName: d.fileName,
  format: fileFormat(d.fileName || d.file), size: d.fileSize, url: documentFileUrl(d.id, d.file), versions: versions.map(versionItem),
});

async function withVersions(x: Exec, rows: DocumentRow[]): Promise<DocumentItem[]> {
  const ids = rows.map((r) => r.id);
  const versions = ids.length
    ? await x.select().from(siteDocumentVersion).where(inArray(siteDocumentVersion.documentId, ids)).orderBy(desc(siteDocumentVersion.replacedAt), desc(siteDocumentVersion.id))
    : [];
  return rows.map((r) => item(r, versions.filter((v) => v.documentId === r.id)));
}

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
const order = [asc(siteDocument.sort), desc(siteDocument.publishedOn), desc(siteDocument.createdAt), asc(siteDocument.title)];

export type AdminDocument = DocumentItem & { isPublished: boolean; source: string; updatedAt: string };

/** Все документы для кабинета (их десятки, а не тысячи — отбор и поиск считает таблица). */
export async function adminDocuments(x: Exec): Promise<AdminDocument[]> {
  const rows = await x.select().from(siteDocument).orderBy(...order);
  const items = await withVersions(x, rows);
  return items.map((d, i) => ({ ...d, isPublished: rows[i].isPublished, source: rows[i].source, updatedAt: new Date(rows[i].updatedAt).toISOString() }));
}

export const adminDocument = async (x: Exec, row: DocumentRow): Promise<AdminDocument> =>
  ({ ...(await withVersions(x, [row]))[0], isPublished: row.isPublished, source: row.source, updatedAt: new Date(row.updatedAt).toISOString() });

export type DocumentQuery = { category?: string; year?: number; q?: string; division?: Division };

export type DocumentsPage = {
  documents: DocumentItem[];
  /** Категории, в которых есть опубликованные документы, — в порядке ТЗ. */
  categories: DocumentCategory[];
  /** Те же категории с числом и общим размером опубликованных документов — «Папки» ✳ 12.12.2026. Отбор их не меняет. */
  folders: { category: DocumentCategory; count: number; size: number }[];
  /** Годы опубликованных документов, новые первыми. */
  years: number[];
  /** Команды, у которых есть опубликованные документы (по названию), — в порядке «основная, пара, сурдо». */
  divisions: Division[];
};

/** Раздел «Документы» сайта: только опубликованные, отбор по категории, году и команде, поиск по названию. */
export async function publicDocuments(x: Exec, query: DocumentQuery): Promise<DocumentsPage> {
  const where: SQL[] = [eq(siteDocument.isPublished, true)];
  if (query.category && isDocumentCategory(query.category)) where.push(eq(siteDocument.category, query.category));
  if (query.year) where.push(eq(siteDocument.year, query.year));
  const q = (query.q ?? '').trim();
  if (q) where.push(ilike(siteDocument.title, like(q)));
  // (команда — из названия, поля нет: документов десятки, отбор после выборки)
  const rows = (await x.select().from(siteDocument).where(and(...where)).orderBy(...order)).filter((r) => !query.division || divisionOfTitle(r.title) === query.division);
  // Папки и годы — по документам страницы: у страницы команды — только её (команда — из названия, поэтому считаем здесь, а не в базе).
  const published = await x.select({ title: siteDocument.title, category: siteDocument.category, year: siteDocument.year, size: siteDocument.fileSize }).from(siteDocument).where(eq(siteDocument.isPublished, true));
  const present = new Set(published.map((t) => divisionOfTitle(t.title)));
  const facets = published.filter((d) => !query.division || divisionOfTitle(d.title) === query.division).map((d) => ({ category: d.category, year: d.year, count: 1, size: d.size }));
  const folders = (Object.keys(DOCUMENT_CATEGORY_LABEL) as DocumentCategory[]).flatMap((category) => {
    const own = facets.filter((f) => f.category === category);
    return own.length ? [{ category, count: own.reduce((n, f) => n + f.count, 0), size: own.reduce((n, f) => n + f.size, 0) }] : [];
  });
  return {
    documents: await withVersions(x, rows),
    categories: folders.map((f) => f.category),
    folders,
    years: [...new Set(facets.map((f) => f.year).filter((y): y is number => y !== null))].sort((a, b) => b - a),
    divisions: DIVISIONS.filter((d) => present.has(d)),
  };
}
