import 'server-only';

import path from 'node:path';

import { db, type Exec } from '../db/client';
import { json, noContent, notFound, readData } from '../http/drf';
import { read, remove, save } from '../files/storage';
import { adminOnly } from '../users/admin';
import { commentCounts } from './comments';
import { refreshLanding } from './landing';
import { adminNews, authorCard, createNews, deleteNews, editWire, NEWS_SORTS, newsRow, NewsError, ownImages, setCover, setPublished, updateNews, type NewsSort } from './news';
import { translateArticle, TranslateError, type TranslateLang } from './translate';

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
export const listRoute = adminOnly(async (request) => {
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

/** POST /api/site/news/ — новая новость (черновик). */
export const createRoute = adminOnly(async (request, _ctx, user) => {
  try {
    const row = await createNews(db(), user, await readData(request));
    return json(editWire(row), { status: 201 });
  } catch (e) {
    return failed(e);
  }
});

/** GET /api/site/news/<id>/ — новость для формы и карточка её автора. */
export const detailRoute = adminOnly<IdCtx>(async (_request, { params }) => {
  const row = await newsRow(db(), (await params).id);
  return row ? json({ ...editWire(row), comments: (await commentCounts(db(), 'news', [row.id])).get(row.id) ?? 0, author_card: await authorCard(db(), row) }) : notFound();
});

/** PATCH /api/site/news/<id>/ — правка полей; присланы не все — меняется присланное. */
export const updateRoute = adminOnly<IdCtx>(async (request, { params }) => {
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
export const deleteRoute = adminOnly<IdCtx>(async (_request, { params }, user) => {
  const row = await newsRow(db(), (await params).id);
  if (!row) return notFound();
  await tx((x) => deleteNews(x, user, row));
  if (row.cover.startsWith('news/')) await remove(row.cover);
  for (const name of await ownImages(db(), row.body)) await remove(name);
  refreshLanding();
  return noContent();
});

/** POST /api/site/news/<id>/translate/ {to} ✳ (12.12.2026) — перевод новым черновиком: дата и обложка те же, исходная
 *  новость не меняется. Перевод машинный, поэтому сам не публикуется — его читает администратор. */
export const translateRoute = adminOnly<IdCtx>(async (request, { params }, user) => {
  const row = await newsRow(db(), (await params).id);
  if (!row) return notFound();
  const to = (await readData(request)).to;
  if ((to !== 'ru' && to !== 'kz' && to !== 'en') || to === row.lang) return json({ to: ['Выберите другой язык.'] }, { status: 400 });
  try {
    const t = await translateArticle(request, { title: row.title, lead: row.lead, body: row.body }, row.lang as TranslateLang, to);
    let created = await createNews(db(), user, { title: t.title.slice(0, 300), lead: t.lead.slice(0, 1000), body_html: t.body, published_on: row.publishedOn, lang: to });
    if (row.cover) {
      // Загруженная обложка — своей копией: удалят одну новость — у другой она останется.
      const file = row.cover.startsWith('news/') ? await read(row.cover) : null;
      const cover = file ? await save('news', path.basename(row.cover), file) : row.cover.startsWith('news/') ? '' : row.cover;
      if (cover) created = await setCover(db(), created, cover);
    }
    return json(editWire(created), { status: 201 });
  } catch (e) {
    if (e instanceof TranslateError) return json({ detail: e.message }, { status: 502 });
    return failed(e);
  }
});

/** POST /api/site/news/<id>/publish/ `{published: true|false}` — «Опубликовать» / «Снять». */
export const publishRoute = adminOnly<IdCtx>(async (request, { params }, user) => {
  const row = await newsRow(db(), (await params).id);
  if (!row) return notFound();
  const on = (await readData(request)).published;
  if (typeof on !== 'boolean') return json({ published: ['Укажите true или false.'] }, { status: 400 });
  const saved = await tx((x) => setPublished(x, user, row, on));
  refreshLanding();
  return json(editWire(saved));
});

const IMAGE = new Set(['.jpg', '.jpeg', '.png', '.webp']);
/** Наш предел, подлежит утверждению: снимок с телефона помещается, исходник фотоаппарата — нет. */
const MAX_COVER = 8 * 1024 * 1024;

const startsWith = (data: Uint8Array, bytes: number[], at = 0) => bytes.every((b, i) => data[at + i] === b);
/** Картинка по первым байтам: JPG, PNG, WebP — переименованный файл не пройдёт. */
const isImage = (d: Uint8Array) => startsWith(d, [0xff, 0xd8, 0xff]) || startsWith(d, [0x89, 0x50, 0x4e, 0x47]) || (startsWith(d, [0x52, 0x49, 0x46, 0x46]) && startsWith(d, [0x57, 0x45, 0x42, 0x50], 8));

/** POST /api/site/news/images/ (форма, поле `image`) — картинка внутрь текста; в ответе — её адрес. Материала ещё может не
 *  быть (новая новость), поэтому к новости не привязана; с удалением новости уходит и она (`deleteRoute`). */
export const imageRoute = adminOnly(async (request) => {
  const file = await request.formData().then((f) => f.get('image'), () => null);
  if (!(file instanceof File)) return json({ image: ['Файл не передан.'] }, { status: 400 });
  if (file.size > MAX_COVER) return json({ image: ['Картинка — не больше 8 МБ.'] }, { status: 400 });
  const data = new Uint8Array(await file.arrayBuffer());
  if (!IMAGE.has(path.extname(file.name).toLowerCase()) || !isImage(data)) return json({ image: ['Картинка — JPG, PNG или WebP.'] }, { status: 400 });
  return json({ url: `/media/${await save('news', file.name, data)}` }, { status: 201 });
});

/** POST /api/site/news/<id>/cover/ (форма, поле `cover`) — обложка; прежняя загруженная удаляется. */
export const coverPostRoute = adminOnly<IdCtx>(async (request, { params }) => {
  const row = await newsRow(db(), (await params).id);
  if (!row) return notFound();
  const file = await request.formData().then((f) => f.get('cover'), () => null);
  if (!(file instanceof File)) return json({ cover: ['Файл не передан.'] }, { status: 400 });
  if (!IMAGE.has(path.extname(file.name).toLowerCase())) return json({ cover: ['Обложка — JPG, PNG или WebP.'] }, { status: 400 });
  if (file.size > MAX_COVER) return json({ cover: ['Обложка — не больше 8 МБ.'] }, { status: 400 });
  const name = await save('news', file.name, new Uint8Array(await file.arrayBuffer()));
  if (row.cover.startsWith('news/')) await remove(row.cover);
  return json(editWire(await setCover(db(), row, name)));
});

/** DELETE /api/site/news/<id>/cover/ — убрать обложку. */
export const coverDeleteRoute = adminOnly<IdCtx>(async (_request, { params }) => {
  const row = await newsRow(db(), (await params).id);
  if (!row) return notFound();
  if (row.cover.startsWith('news/')) await remove(row.cover);
  return json(editWire(await setCover(db(), row, '')));
});
