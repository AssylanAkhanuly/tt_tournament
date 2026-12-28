import 'server-only';

import { withLogin, withUser } from '../auth/session';
import { db, type Exec } from '../db/client';
import { json, noContent, notFound, readData } from '../http/drf';
import { isSiteAdmin } from '../users/admin';
import { addComment, CommentError, commentedNews, deleteComment, listComments } from './comments';

/* Ручки комментариев под новостью ✳ (12.12.2026, SITE.md «Комментарии»): читают все, пишут вошедшие. */

type IdCtx = { params: Promise<{ id: string }> };

/** GET /api/site/comments/?news=<uuid> — комментарии новости. */
export const listRoute = withUser(async (request, _ctx, user) => {
  const admin = await isSiteAdmin(user);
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
  return json(await listComments(db(), news.id, { user, admin: await isSiteAdmin(user) }), { status: 201 });
});

/** DELETE /api/site/comments/<id>/ — свой; тому, кто ведёт сайт, — любой. */
export const deleteRoute = withLogin<IdCtx>(async (_request, { params }, user) => {
  const { id } = await params;
  const admin = await isSiteAdmin(user);
  return (await db().transaction((x) => deleteComment(x as unknown as Exec, user, admin, id))) ? noContent() : notFound();
});
