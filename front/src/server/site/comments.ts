import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, count, eq, inArray } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteComment, siteDocument, siteNews, usersUser } from '../db/schema';
import type { User } from '../auth/session';
import { fileUrl } from '../files/storage';
import { isUuid } from '../http/drf';

/* Комментарии к материалам сайта ✳ (12.12.2026, просьба владельца продукта; SITE.md «Комментарии»). Обсуждение
   администраторов федерации у новости и у документа; гостю не видно и на сайт не выходит.

   - Ответ — на комментарий верхнего уровня: ответ на ответ встаёт в ту же ветку (один уровень, как у образца).
   - Удалить можно только свой; с комментарием уходят его ответы (внешний ключ `parent_id`).
   - Материал удалили — его комментарии удаляет тот же запрос (`dropComments`).
   - В журнал действий комментарии не пишутся: это переписка, а не изменение материала. */

export const COMMENT_OBJECTS = ['news', 'document'] as const;
export type CommentObject = (typeof COMMENT_OBJECTS)[number];
export const isCommentObject = (v: unknown): v is CommentObject => COMMENT_OBJECTS.includes(v as CommentObject);

/** Наш предел: реплика, а не статья. */
export const MAX_COMMENT = 2000;

export class CommentError extends Error {}

export type CommentWire = {
  id: string;
  parent: string | null;
  author: string;
  avatar: string | null;
  mine: boolean;
  text: string;
  created_at: string;
};

const TABLE = { news: siteNews, document: siteDocument } as const;

/** Есть ли материал: комментарий к удалённому или чужому адресу не заводим. */
export async function objectExists(x: Exec, type: CommentObject, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const t = TABLE[type];
  return (await x.select({ id: t.id }).from(t).where(eq(t.id, id))).length > 0;
}

const at = (type: CommentObject, id: string) => and(eq(siteComment.objectType, type), eq(siteComment.objectId, id));

/** Все комментарии материала, старые первыми; ветки собирает экран по `parent`. */
export async function listComments(x: Exec, type: CommentObject, id: string, me: string): Promise<CommentWire[]> {
  const rows = await x.select({ c: siteComment, name: usersUser.name, avatar: usersUser.avatar }).from(siteComment)
    .leftJoin(usersUser, eq(usersUser.id, siteComment.authorId)).where(at(type, id)).orderBy(asc(siteComment.createdAt), asc(siteComment.id));
  return rows.map(({ c, name, avatar }) => ({
    id: c.id, parent: c.parentId, author: name || c.authorName, avatar: avatar ? fileUrl(avatar) : null, mine: c.authorId === me,
    text: c.body, created_at: new Date(c.createdAt).toISOString(),
  }));
}

export async function addComment(x: Exec, user: User, type: CommentObject, id: string, data: { text?: unknown; parent?: unknown }) {
  const text = String(data.text ?? '').replace(/\r\n?/g, '\n').trim();
  if (!text) throw new CommentError('Напишите комментарий.');
  if (text.length > MAX_COMMENT) throw new CommentError(`Комментарий — не длиннее ${MAX_COMMENT} знаков.`);
  let parentId: string | null = null;
  if (data.parent) {
    const [p] = isUuid(String(data.parent)) ? await x.select().from(siteComment).where(and(at(type, id), eq(siteComment.id, String(data.parent)))) : [];
    if (!p) throw new CommentError('Комментария, на который вы отвечаете, уже нет.');
    parentId = p.parentId ?? p.id;
  }
  await x.insert(siteComment).values({ id: randomUUID(), objectType: type, objectId: id, parentId, authorId: user.id, authorName: user.name, body: text });
}

/** Удалить свой комментарий; чужой и несуществующий — `false`. */
export async function deleteComment(x: Exec, user: User, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  return (await x.delete(siteComment).where(and(eq(siteComment.id, id), eq(siteComment.authorId, user.id))).returning({ id: siteComment.id })).length > 0;
}

/** Сколько комментариев у каждого из материалов списка. */
export async function commentCounts(x: Exec, type: CommentObject, ids: string[]): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const rows = await x.select({ id: siteComment.objectId, n: count() }).from(siteComment)
    .where(and(eq(siteComment.objectType, type), inArray(siteComment.objectId, ids))).groupBy(siteComment.objectId);
  return new Map(rows.map((r) => [r.id, r.n]));
}

export const dropComments = async (x: Exec, type: CommentObject, id: string) => {
  await x.delete(siteComment).where(at(type, id));
};
