import 'server-only';

import path from 'node:path';

import { db, type Exec } from '../db/client';
import { json, noContent, notFound, readData } from '../http/drf';
import { read, remove, save } from '../files/storage';
import { siteAdminOnly } from '../users/admin';
import { commentCounts } from './comments';
import { refreshLanding } from './landing';
import { adminNews, authorCard, coverUsed, createNews, deleteNews, editWire, NEWS_SORTS, newsRow, NewsError, ownImages, setCover, setPublished, updateNews, versionsOf, type NewsSort } from './news';

/* Ручки новостей сайта ✳ (30.11.2026, flows/01 Э1.8, Э1.14; SITE.md «Новости»). Только администратору
   федерации: он один ведёт публичную часть сайта. Гостю ручки не нужны — страницы `/news` читают базу
   на сервере, как главная. */

type IdCtx = { params: Promise<{ id: string }> };

const failed = (e: unknown) => {
  if (e instanceof NewsError) return json(e.errors, { status: 400 });
  throw e;
};

const tx = <T>(run: (x: Exec) => Promise<T>) => db().transaction((raw) => run(raw as unknown as Exec));

/** GET /api/site/news/?q=&state=published|draft&lang=&sort=published|updated|title&page=&page_size= — все новости, новые первыми. */
export const listRoute = siteAdminOnly(async (request) => {
  const p = new URL(request.url).searchParams;
  const state = p.get('state');
  const lang = p.get('lang');
  const sort = p.get('sort') as NewsSort;
  return json(await adminNews(db(), {
    q: p.get('q') ?? undefined,
    state: state === 'published' || state === 'draft' ? state : undefined,
    lang: lang === 'ru' || lang === 'kz' || lang === 'en' ? lang : undefined,
    sort: NEWS_SORTS.includes(sort) ? sort : undefined,
    page: Math.max(Number(p.get('page')) || 1, 1),
    pageSize: Math.min(Math.max(Number(p.get('page_size')) || 20, 1), 100),
  }));
});

/** POST /api/site/news/ — новая новость (черновик); `story` — id новости, версия которой заводится. */
export const createRoute = siteAdminOnly(async (request, _ctx, user) => {
  try {
    const row = await createNews(db(), user, await readData(request));
    return json(editWire(row), { status: 201 });
  } catch (e) {
    return failed(e);
  }
});

/** GET /api/site/news/<id>/ — новость для формы, её версии на других языках и карточка автора. */
export const detailRoute = siteAdminOnly<IdCtx>(async (_request, { params }) => {
  const row = await newsRow(db(), (await params).id);
  return row ? json({ ...editWire(row), versions: (await versionsOf(db(), row)).map((v) => ({ id: v.id, lang: v.lang, title: v.title })), comments: (await commentCounts(db(), [row.id])).get(row.id) ?? 0, author_card: await authorCard(db(), row) }) : notFound();
});

/** PATCH /api/site/news/<id>/ — правка полей; присланы не все — меняется присланное. */
export const updateRoute = siteAdminOnly<IdCtx>(async (request, { params }) => {
  const row = await newsRow(db(), (await params).id);
  if (!row) return notFound();
  try {
    const saved = await updateNews(db(), row, await readData(request));
    if (saved.isPublished) refreshLanding();
    return json(editWire(saved));
  } catch (e) {
    return failed(e);
  }
});

/** DELETE /api/site/news/<id>/ — удалить вместе с обложкой. */
export const deleteRoute = siteAdminOnly<IdCtx>(async (_request, { params }, user) => {
  const row = await newsRow(db(), (await params).id);
  if (!row) return notFound();
  await tx((x) => deleteNews(x, user, row));
  await dropCover(row.cover);
  for (const name of await ownImages(db(), row.body)) await remove(name);
  refreshLanding();
  return noContent();
});

/** POST /api/site/news/<id>/publish/ `{published: true|false, all?: true}` — «Опубликовать» / «Снять»; `all` — новость целиком, на всех языках. */
export const publishRoute = siteAdminOnly<IdCtx>(async (request, { params }, user) => {
  const row = await newsRow(db(), (await params).id);
  if (!row) return notFound();
  const data = await readData(request);
  const on = data.published;
  if (typeof on !== 'boolean') return json({ published: ['Укажите true или false.'] }, { status: 400 });
  const saved = await tx(async (x) => {
    let out = row;
    for (const v of data.all === true ? await versionsOf(x, row) : [row]) {
      const next = await setPublished(x, user, v, on);
      if (v.id === row.id) out = next;
    }
    return out;
  });
  refreshLanding();
  return json(editWire(saved));
});

/** Файл обложки стирается, когда его не показывает ни одна новость: у версий на разных языках он бывает общим. */
async function dropCover(cover: string) {
  if (cover.startsWith('news/') && !(await coverUsed(db(), cover))) await remove(cover);
}

const IMAGE = new Set(['.jpg', '.jpeg', '.png', '.webp']);
/** Наш предел, подлежит утверждению: снимок с телефона помещается, исходник фотоаппарата — нет. */
const MAX_COVER = 8 * 1024 * 1024;

const startsWith = (data: Uint8Array, bytes: number[], at = 0) => bytes.every((b, i) => data[at + i] === b);
/** Картинка по первым байтам: JPG, PNG, WebP — переименованный файл не пройдёт. */
const isImage = (d: Uint8Array) => startsWith(d, [0xff, 0xd8, 0xff]) || startsWith(d, [0x89, 0x50, 0x4e, 0x47]) || (startsWith(d, [0x52, 0x49, 0x46, 0x46]) && startsWith(d, [0x57, 0x45, 0x42, 0x50], 8));

/** POST /api/site/news/images/ (форма, поле `image`) — картинка внутрь текста; в ответе — её адрес. Материала ещё может не
 *  быть (новая новость), поэтому к новости не привязана; с удалением новости уходит и она (`deleteRoute`). */
export const imageRoute = siteAdminOnly(async (request) => {
  const file = await request.formData().then((f) => f.get('image'), () => null);
  if (!(file instanceof File)) return json({ image: ['Файл не передан.'] }, { status: 400 });
  if (file.size > MAX_COVER) return json({ image: ['Картинка — не больше 8 МБ.'] }, { status: 400 });
  const data = new Uint8Array(await file.arrayBuffer());
  if (!IMAGE.has(path.extname(file.name).toLowerCase()) || !isImage(data)) return json({ image: ['Картинка — JPG, PNG или WebP.'] }, { status: 400 });
  return json({ url: `/media/${await save('news', file.name, data)}` }, { status: 201 });
});

/** POST /api/site/news/<id>/cover/ (форма, поле `cover`) — обложка; прежняя загруженная удаляется. */
export const coverPostRoute = siteAdminOnly<IdCtx>(async (request, { params }) => {
  const row = await newsRow(db(), (await params).id);
  if (!row) return notFound();
  const file = await request.formData().then((f) => f.get('cover'), () => null);
  if (!(file instanceof File)) return json({ cover: ['Файл не передан.'] }, { status: 400 });
  if (!IMAGE.has(path.extname(file.name).toLowerCase())) return json({ cover: ['Обложка — JPG, PNG или WebP.'] }, { status: 400 });
  if (file.size > MAX_COVER) return json({ cover: ['Обложка — не больше 8 МБ.'] }, { status: 400 });
  const name = await save('news', file.name, new Uint8Array(await file.arrayBuffer()));
  const saved = await setCover(db(), row, name);
  await dropCover(row.cover);
  return json(editWire(saved));
});

/** GET /api/site/news/<id>/cover/ — файл обложки для обрезки: у перенесённых он на старом сайте, а чужую картинку браузер
 *  обрезать не даёт, поэтому её отдаёт сервер. Адрес берётся только из базы (его пишет перенос), не из запроса. */
export const coverGetRoute = siteAdminOnly<IdCtx>(async (_request, { params }) => {
  const row = await newsRow(db(), (await params).id);
  if (!row?.cover) return notFound();
  const data = /^https?:\/\//.test(row.cover)
    ? await fetch(row.cover, { signal: AbortSignal.timeout(15_000) }).then(async (r) => (r.ok ? new Uint8Array(await r.arrayBuffer()) : null), () => null)
    : await read(row.cover);
  if (!data || !isImage(data)) return notFound();
  const type = data[0] === 0xff ? 'image/jpeg' : data[0] === 0x89 ? 'image/png' : 'image/webp';
  return new Response(data as BodyInit, { headers: { 'Content-Type': type, 'Cache-Control': 'private, no-store' } });
});

/** DELETE /api/site/news/<id>/cover/ — убрать обложку. */
export const coverDeleteRoute = siteAdminOnly<IdCtx>(async (_request, { params }) => {
  const row = await newsRow(db(), (await params).id);
  if (!row) return notFound();
  const saved = await setCover(db(), row, '');
  await dropCover(row.cover);
  return json(editWire(saved));
});
