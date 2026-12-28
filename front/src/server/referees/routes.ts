import 'server-only';

import path from 'node:path';

import { eq } from 'drizzle-orm';

import { db } from '../db/client';
import { refereeDocument as docs } from '../db/schema';
import { denied, GSK_MESSAGE, withLogin, type User } from '../auth/session';
import { read, remove, save } from '../files/storage';
import { isUuid, json, noContent, notFound, readData } from '../http/drf';
import { isFederation } from '../tournaments/roles';
import { CATEGORIES, KINDS, OUTSIDE_REGION_COEFF } from './catalog';
import {
  createDraft, decide, deleteDraft, DocumentError, documentsOf, FILE_TYPES, isRegisteredReferee, readDecision, readNewDocument, submitDraft,
  wireDocuments, type Upload,
} from './documents';
import { ratingList } from './ratingData';
import { registry } from './registry';

/* Ручки реестра судей и документов ✳ (30.11.2026; REFEREES.md «Ручки»). Реестр, карточка и очередь — председателю
   ГСК и администратору федерации (`isFederation`); свои документы — судье из реестра. */

type PkCtx = { params: Promise<{ pk: string }> };

const refused = (e: unknown) => {
  if (e instanceof DocumentError) return json(e.fields ?? { detail: e.message }, { status: e.status });
  throw e;
};

/** Председатель ГСК или администратор федерации. */
const chair = <C>(handler: (request: Request, ctx: C, user: User) => Promise<Response>) =>
  withLogin<C>(async (request, ctx, user) => ((await isFederation(user)) ? handler(request, ctx, user) : denied(user, GSK_MESSAGE)));

const pkOf = async (ctx: PkCtx) => {
  const { pk } = await ctx.params;
  return isUuid(pk) ? pk : null;
};

/** GET /api/referees/catalog/ — категории и виды документов с баллами Положения. */
export const catalogRoute = withLogin(async () => json({
  categories: CATEGORIES, kinds: KINDS, outsideRegionCoeff: OUTSIDE_REGION_COEFF, fileTypes: FILE_TYPES,
}));

/** GET /api/referees/ — реестр судей. */
export const registryRoute = chair(async () => json(await registry(db())));

/** GET /api/referees/<id>/ — строка реестра и документы судьи (без черновиков). */
export const refereeCardRoute = chair<PkCtx>(async (_request, ctx) => {
  const id = await pkOf(ctx);
  const [row] = id ? await registry(db(), [id]) : [];
  if (!row) return notFound();
  return json({ ...row, documents: await wireDocuments(db(), await documentsOf(db(), { userId: id! })) });
});

/** GET /api/referees/documents/ — очередь документов: все поданные, новые сверху. */
export const queueRoute = chair(async () => json(await wireDocuments(db(), await documentsOf(db(), {}))));

/** POST /api/referees/documents/<id>/decide/ {decision: accept|reject, points?, category?, reason?} */
export const decideRoute = chair<PkCtx>(async (request, ctx, user) => {
  const id = await pkOf(ctx);
  if (!id) return notFound();
  const d = readDecision(await readData(request));
  if ('errors' in d) return json(d.errors, { status: 400 });
  try {
    const saved = await decide(db(), user, id, d);
    return json((await wireDocuments(db(), [saved]))[0]);
  } catch (e) {
    return refused(e);
  }
});

const MIME: Record<string, string> = { '.pdf': 'application/pdf', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };

/** GET /api/referees/documents/<id>/file/ — файл документа: самому судье и комиссии. По `/media` его не
 *  отдать — папка `referees/` не в списке открытых (`files/routes.ts`). */
export const fileRoute = withLogin<PkCtx>(async (_request, ctx, user) => {
  const id = await pkOf(ctx);
  const [row] = id ? await db().select().from(docs).where(eq(docs.id, id)) : [];
  if (!row) return notFound();
  if (row.userId !== user.id && !(await isFederation(user))) return denied(user);
  const bytes = await read(row.file);
  if (!bytes) return notFound();
  const name = path.basename(row.file);
  const ascii = /^[\x20-\x7e]*$/.test(name) && !/["\\]/.test(name);
  return new Response(Uint8Array.from(bytes).buffer, {
    headers: {
      'Content-Type': MIME[path.extname(name).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': String(bytes.length),
      'Content-Disposition': ascii ? `inline; filename="${name}"` : `inline; filename*=utf-8''${encodeURIComponent(name)}`,
      'X-Content-Type-Options': 'nosniff',
    },
  });
});

// ── Кабинет судьи ────────────────────────────────────────────────────

/** GET /api/referees/me/ — своя строка реестра и свои документы с черновиками; не в реестре — 404. */
export const myCardRoute = withLogin(async (_request, _ctx, user) => {
  const [row] = await registry(db(), [user.id]);
  if (!row) return json({ detail: 'Вас нет в реестре судей.' }, { status: 404 });
  return json({ ...row, documents: await wireDocuments(db(), await documentsOf(db(), { userId: user.id, withDrafts: true })) });
});

async function uploadOf(request: Request): Promise<{ data: Record<string, unknown>; file: Upload | null }> {
  const form = await request.formData().catch(() => null);
  if (!form) return { data: {}, file: null };
  const data: Record<string, unknown> = {};
  for (const [k, v] of form.entries()) if (typeof v === 'string') data[k] = v;
  const f = form.get('file');
  const file = f && typeof f !== 'string' && f.size ? { name: f.name, data: new Uint8Array(await f.arrayBuffer()) } : null;
  return { data, file };
}

const store = (userId: string, f: Upload) => save(`referees/documents/${userId}`, f.name, f.data);

/** POST /api/referees/me/documents/ — форма: kind, title, event_date?, category?, outside_region?, file. */
export const myDocumentCreateRoute = withLogin(async (request, _ctx, user) => {
  if (!(await isRegisteredReferee(db(), user.id))) return denied(user, 'Документы подают судьи из реестра.');
  const { data, file } = await uploadOf(request);
  const read = readNewDocument(data, file);
  if (!read.ok) return json(read.errors, { status: 400 });
  try {
    const row = await createDraft(db(), user, read.value, file!, store);
    return json((await wireDocuments(db(), [row]))[0], { status: 201 });
  } catch (e) {
    return refused(e);
  }
});

/** POST /api/referees/me/documents/<id>/submit/ — подать черновик. */
export const myDocumentSubmitRoute = withLogin<PkCtx>(async (_request, ctx, user) => {
  const id = await pkOf(ctx);
  if (!id) return notFound();
  try {
    return json((await wireDocuments(db(), [await submitDraft(db(), user, id)]))[0]);
  } catch (e) {
    return refused(e);
  }
});

/** DELETE /api/referees/me/documents/<id>/ — удалить черновик вместе с файлом. */
export const myDocumentDeleteRoute = withLogin<PkCtx>(async (_request, ctx, user) => {
  const id = await pkOf(ctx);
  if (!id) return notFound();
  try {
    await remove(await deleteDraft(db(), user, id));
    return noContent();
  } catch (e) {
    return refused(e);
  }
});

// ── Рейтинг судей ✳ (07.12.2026; TZ.md §7.2, REFEREES.md «Рейтинг судей») ─────────────────────────────────

/** Рейтинг открыт судьям (TZ §7.2: «судья видит рейтинг-лист всех судей и карточку любого») и комиссии. Контактов
    и документов в ответе нет — только рейтинговое. */
const ratingReader = <C>(handler: (request: Request, ctx: C, user: User) => Promise<Response>) =>
  withLogin<C>(async (request, ctx, user) =>
    (await isFederation(user)) || (await isRegisteredReferee(db(), user.id)) ? handler(request, ctx, user) : denied(user, 'Рейтинг судей видят судьи и комиссия.'));

/** Год рейтинга из `?year=`; без него — текущий по времени Казахстана (UTC+5). */
const ratingYear = (request: Request) => {
  const asked = Number(new URL(request.url).searchParams.get('year'));
  return Number.isInteger(asked) && asked >= 2000 && asked <= 2100 ? asked : new Date(Date.now() + 5 * 3600_000).getUTCFullYear();
};

/** GET /api/referees/rating/?year= — рейтинг-лист судей за год. */
export const ratingRoute = ratingReader(async (request, _ctx, user) => {
  const year = ratingYear(request);
  const rows = await ratingList(db(), year);
  // Документы судьи видят он сам и комиссия (REFEREES.md): число поданных — только комиссии ✳ (08.12.2026).
  const commission = await isFederation(user);
  // Журнал — только в карточке: в листе он лишний вес.
  return json({ year, rows: rows.map((r) => ({ ...r, lines: undefined, pending: commission ? r.pending : undefined })) });
});

/** GET /api/referees/<id>/rating/?year= — карточка рейтинга судьи: слагаемые, место и журнал начислений. */
export const refereeRatingRoute = ratingReader<PkCtx>(async (request, ctx, user) => {
  const id = await pkOf(ctx);
  const year = ratingYear(request);
  const row = id ? (await ratingList(db(), year, user.id)).find((r) => r.id === id) : undefined;
  if (!row) return notFound();
  return json({ year, ...row, pending: (await isFederation(user)) || user.id === id ? row.pending : undefined });
});
