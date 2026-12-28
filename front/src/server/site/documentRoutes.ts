import 'server-only';

import path from 'node:path';

import { db, type Exec } from '../db/client';
import { isSiteAdmin, siteAdminOnly } from '../users/admin';
import { withUser } from '../auth/session';
import { json, noContent, notFound, readData } from '../http/drf';
import { read, remove, save } from '../files/storage';
import { refreshLanding } from './landing';
import {
  adminDocument,
  adminDocuments,
  checkDocumentFile,
  cleanDocument,
  createDocument,
  deleteDocument,
  DOCUMENT_DIR,
  DocumentError,
  documentRow,
  isStored,
  reorderDocuments,
  replaceDocumentFile,
  setDocumentPublished,
  updateDocument,
  versionRow,
  type StoredFile,
} from './documents';

/* Ручки документов сайта ✳ (03.12.2026, SITE.md «Документы и галерея»). Ведёт — только администратор
   федерации. Гостю нужна одна ручка — скачать файл опубликованного документа (страница `/documents` читает
   базу на сервере). */

type IdCtx = { params: Promise<{ id: string }> };

const failed = (e: unknown) => {
  if (e instanceof DocumentError) return json(e.errors, { status: 400 });
  throw e;
};

const tx = <T>(run: (x: Exec) => Promise<T>) => db().transaction((raw) => run(raw as unknown as Exec));

/** Файл из формы → проверка → хранилище. Ошибка — ответ 400 для поля `file`. */
async function storeUpload(form: FormData): Promise<StoredFile | Response> {
  const file = form.get('file');
  if (!(file instanceof File)) return json({ file: ['Выберите файл.'] }, { status: 400 });
  const data = new Uint8Array(await file.arrayBuffer());
  const problem = checkDocumentFile(file.name, data);
  if (problem) return json({ file: [problem] }, { status: 400 });
  const fileName = path.basename(file.name.split('\\').join('/')).slice(0, 255);
  return { file: await save(DOCUMENT_DIR, file.name, data), fileName, fileSize: data.length };
}

const formOf = (request: Request) => request.formData().then((f) => f, () => null);

/** GET /api/site/documents/ — все документы с версиями. */
export const listRoute = siteAdminOnly(async () => json(await adminDocuments(db())));

/** POST /api/site/documents/ (форма: title, category, year, published_on, file) — новый документ, черновик. */
export const createRoute = siteAdminOnly(async (request) => {
  const form = await formOf(request);
  if (!form) return json({ file: ['Ожидалась форма с файлом.'] }, { status: 400 });
  const fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string'));
  try {
    // Поля проверяются до записи файла: иначе неверная дата оставила бы в хранилище сироту.
    cleanDocument(fields, false);
  } catch (e) {
    return failed(e);
  }
  const stored = await storeUpload(form);
  if (stored instanceof Response) return stored;
  const row = await createDocument(db(), fields, stored);
  return json(await adminDocument(db(), row), { status: 201 });
});

/** POST /api/site/documents/order/ `{ids}` — новый порядок показанных документов; ответ — весь список. */
export const orderRoute = siteAdminOnly(async (request) => {
  const { ids } = await readData(request);
  try {
    await tx((x) => reorderDocuments(x, ids));
  } catch (e) {
    return failed(e);
  }
  refreshLanding();
  return json(await adminDocuments(db()));
});

/** GET /api/site/documents/<id>/ — документ для формы. */
export const detailRoute = siteAdminOnly<IdCtx>(async (_request, { params }) => {
  const row = await documentRow(db(), (await params).id);
  return row ? json(await adminDocument(db(), row)) : notFound();
});

/** PATCH /api/site/documents/<id>/ — название, категория, год, дата. */
export const updateRoute = siteAdminOnly<IdCtx>(async (request, { params }) => {
  const row = await documentRow(db(), (await params).id);
  if (!row) return notFound();
  try {
    const saved = await updateDocument(db(), row, await readData(request));
    return json(await adminDocument(db(), saved));
  } catch (e) {
    return failed(e);
  }
});

/** DELETE /api/site/documents/<id>/ — вместе с файлами версий. */
export const deleteRoute = siteAdminOnly<IdCtx>(async (_request, { params }, user) => {
  const row = await documentRow(db(), (await params).id);
  if (!row) return notFound();
  const files = await tx((x) => deleteDocument(x, user, row));
  await Promise.all(files.map((f) => remove(f)));
  return noContent();
});

/** POST /api/site/documents/<id>/publish/ `{published}` — «Опубликовать» / «Снять». */
export const publishRoute = siteAdminOnly<IdCtx>(async (request, { params }, user) => {
  const row = await documentRow(db(), (await params).id);
  if (!row) return notFound();
  const on = (await readData(request)).published;
  if (typeof on !== 'boolean') return json({ published: ['Укажите true или false.'] }, { status: 400 });
  const saved = await tx((x) => setDocumentPublished(x, user, row, on));
  refreshLanding();
  return json(await adminDocument(db(), saved));
});

/** POST /api/site/documents/<id>/file/ (форма, поле `file`) — заменить файл; прежний уходит в версии. */
export const replaceRoute = siteAdminOnly<IdCtx>(async (request, { params }, user) => {
  const row = await documentRow(db(), (await params).id);
  if (!row) return notFound();
  const form = await formOf(request);
  if (!form) return json({ file: ['Ожидалась форма с файлом.'] }, { status: 400 });
  const stored = await storeUpload(form);
  if (stored instanceof Response) return stored;
  const saved = await tx((x) => replaceDocumentFile(x, user, row, stored));
  return json(await adminDocument(db(), saved));
});

const TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

/** GET /api/site/documents/<id>/file/[?version=<id>] — скачать файл (или прежнюю версию). Гостю — только у
 *  опубликованного документа; администратору — и у черновика. Имя файла — как его загрузили. */
export const downloadRoute = withUser<IdCtx>(async (request, { params }, user) => {
  const row = await documentRow(db(), (await params).id);
  if (!row || (!row.isPublished && !(await isSiteAdmin(user)))) return notFound();
  const versionId = new URL(request.url).searchParams.get('version');
  const v = versionId ? await versionRow(db(), row.id, versionId) : null;
  if (versionId && !v) return notFound();
  const file = v ? v.file : row.file;
  const name = (v ? v.fileName : row.fileName) || path.basename(file);
  if (!isStored(file)) return Response.redirect(file, 302);
  const data = await read(file);
  if (!data) return notFound();
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  // Потоком: целым ответом функция Vercel отдаёт не больше 4,5 МБ, а положения федерации бывают и по 11.
  return new Response(new Blob([data as BlobPart]).stream(), {
    headers: {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=0, must-revalidate',
    },
  });
});
