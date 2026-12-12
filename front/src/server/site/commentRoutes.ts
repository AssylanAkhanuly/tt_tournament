import 'server-only';

import { hasRole, withLogin, withUser } from '../auth/session';
import { db, type Exec } from '../db/client';
import { json, noContent, notFound, readData } from '../http/drf';
import { addComment, CommentError, commentedNews, deleteComment, listComments } from './comments';

/* Ручки комментариев под новостью ✳ (12.12.2026, SITE.md «Комментарии»): читают все, пишут вошедшие. */

type IdCtx = { params: Promise<{ id: string }> };

/** GET /api/site/comments/?news=<uuid> — комментарии новости. */
export const listRoute = withUser(async (request, _ctx, user) => {
  const admin = await hasRole(user, 'federation_admin');
  const news = await commentedNews(db(), new URL(request.url).searchParams.get('news') ?? '', admin);
  return news ? json(await listComments(db(), news.id, { user, admin })) : notFound();
});

/** POST /api/site/comments/ `{news, text, parent?}` — комментарий или ответ; в ответе — весь список. */
export const createRoute = withLogin(async (request, _ctx, user) => {
  const data = await readData(request);
  const news = await commentedNews(db(), String(data.news ?? ''), false);
  if (!news) return notFound();
  try {
    await addComment(db(), user, news.id, data);
  } catch (e) {
    if (e instanceof CommentError) return json({ detail: e.message }, { status: e.status });
    throw e;
  }
  return json(await listComments(db(), news.id, { user, admin: await hasRole(user, 'federation_admin') }), { status: 201 });
});

/** DELETE /api/site/comments/<id>/ — свой; администратору федерации — любой. */
export const deleteRoute = withLogin<IdCtx>(async (_request, { params }, user) => {
  const { id } = await params;
  const admin = await hasRole(user, 'federation_admin');
  return (await db().transaction((x) => deleteComment(x as unknown as Exec, user, admin, id))) ? noContent() : notFound();
});
