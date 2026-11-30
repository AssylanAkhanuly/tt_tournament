import 'server-only';

import path from 'node:path';

import { db, type Exec } from '../db/client';
import { json, noContent, notFound, readData } from '../http/drf';
import { remove, save } from '../files/storage';
import { adminOnly } from '../users/admin';
import { refreshLanding } from './landing';
import { adminNews, createNews, deleteNews, editWire, newsRow, NewsError, setCover, setPublished, updateNews } from './news';

/* Ручки новостей сайта ✳ (30.11.2026, flows/01 Э1.8, Э1.14; SITE.md «Новости»). Только администратору
   федерации: он один ведёт публичную часть сайта. Гостю ручки не нужны — страницы `/news` читают базу
   на сервере, как главная. */

type IdCtx = { params: Promise<{ id: string }> };

const failed = (e: unknown) => {
  if (e instanceof NewsError) return json(e.errors, { status: 400 });
  throw e;
};

const tx = <T>(run: (x: Exec) => Promise<T>) => db().transaction((raw) => run(raw as unknown as Exec));

/** GET /api/site/news/?q=&state=published|draft&page=&page_size= — все новости, новые первыми. */
export const listRoute = adminOnly(async (request) => {
  const p = new URL(request.url).searchParams;
  const state = p.get('state');
  return json(await adminNews(db(), {
    q: p.get('q') ?? undefined,
    state: state === 'published' || state === 'draft' ? state : undefined,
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

/** GET /api/site/news/<id>/ — новость для формы. */
export const detailRoute = adminOnly<IdCtx>(async (_request, { params }) => {
  const row = await newsRow(db(), (await params).id);
  return row ? json(editWire(row)) : notFound();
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
  refreshLanding();
  return noContent();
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
