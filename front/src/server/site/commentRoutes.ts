import 'server-only';

import { db } from '../db/client';
import { json, noContent, notFound, readData } from '../http/drf';
import { adminOnly } from '../users/admin';
import { addComment, CommentError, deleteComment, isCommentObject, listComments, objectExists } from './comments';

/* Ручки комментариев к материалам сайта ✳ (12.12.2026, SITE.md «Комментарии»). Только администратору федерации. */

type IdCtx = { params: Promise<{ id: string }> };

/** GET /api/site/comments/?type=news|document&id=<uuid> — комментарии материала. */
export const listRoute = adminOnly(async (request, _ctx, user) => {
  const p = new URL(request.url).searchParams;
  const type = p.get('type');
  const id = p.get('id') ?? '';
  if (!isCommentObject(type) || !(await objectExists(db(), type, id))) return notFound();
  return json(await listComments(db(), type, id, user.id));
});

/** POST /api/site/comments/ `{type, id, text, parent?}` — новый комментарий или ответ; в ответе — весь список. */
export const createRoute = adminOnly(async (request, _ctx, user) => {
  const data = await readData(request);
  const { type } = data;
  const id = String(data.id ?? '');
  if (!isCommentObject(type) || !(await objectExists(db(), type, id))) return notFound();
  try {
    await addComment(db(), user, type, id, data);
  } catch (e) {
    if (e instanceof CommentError) return json({ detail: e.message }, { status: 400 });
    throw e;
  }
  return json(await listComments(db(), type, id, user.id), { status: 201 });
});

/** DELETE /api/site/comments/<id>/ — удалить свой. */
export const deleteRoute = adminOnly<IdCtx>(async (_request, { params }, user) => ((await deleteComment(db(), user, (await params).id)) ? noContent() : notFound()));
