import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, count, eq, gte, inArray } from 'drizzle-orm';

import { actingRole, audit } from '../audit/log';
import { SITE_ROLES } from '../users/admin';
import type { User } from '../auth/session';
import type { Exec } from '../db/client';
import { siteComment, siteNews, usersUser } from '../db/schema';
import { fileUrl } from '../files/storage';
import { isUuid } from '../http/drf';

/* Комментарии читателей под новостью ✳ (12.12.2026, решение владельца продукта: «внутренние убрать, сделать открытые»;
   SITE.md «Комментарии»). Видны всем на странице новости сразу, без проверки; пишет любой вошедший. До того таблица
   держала внутренние заметки администраторов — их на проде не было ни одной, наружу ничего не вышло.

   - Новый — только к опубликованной новости: написанное к черновику вышло бы на сайт вместе с ним.
   - Ответ — на комментарий верхнего уровня: ответ на ответ встаёт в ту же ветку.
   - Удаляет автор — свой, администратор федерации — любой; чужое удаление пишется в журнал с текстом. Ответы уходят
     вместе с комментарием (`parent_id`), комментарии — вместе с новостью (`dropComments`).
   - Наружу — имя и фото учётки; ни id, ни почты, ни ролей. */

/** Пределы наши, подлежат утверждению: реплика, а не статья; пять за пять минут человеку хватает, рассылке — нет. */
export const MAX_COMMENT = 2000;
export const PER_WINDOW = 5;
export const WINDOW_MIN = 5;

export class CommentError extends Error {
  constructor(message: string, public readonly status = 400) {
    super(message);
  }
}

export type CommentWire = {
  id: string;
  parent: string | null;
  author: string;
  avatar: string | null;
  can_delete: boolean;
  text: string;
  created_at: string;
};

/** Кто смотрит: гость — `user: null`. */
export type Reader = { user: User | null; admin: boolean };

const NEWS = 'news';
const of = (id: string) => and(eq(siteComment.objectType, NEWS), eq(siteComment.objectId, id));

/** Новость, чьи комментарии можно смотреть: опубликованная — всем, снятая с сайта — администратору. */
export async function commentedNews(x: Exec, id: string, admin: boolean) {
  if (!isUuid(id)) return null;
  const [n] = await x.select({ id: siteNews.id, title: siteNews.title, isPublished: siteNews.isPublished }).from(siteNews).where(eq(siteNews.id, id));
  return n && (n.isPublished || admin) ? n : null;
}

/** Все комментарии новости, старые первыми; ветки собирает экран по `parent`. */
export async function listComments(x: Exec, id: string, who: Reader): Promise<CommentWire[]> {
  const rows = await x.select({ c: siteComment, name: usersUser.name, avatar: usersUser.avatar }).from(siteComment)
    .leftJoin(usersUser, eq(usersUser.id, siteComment.authorId)).where(of(id)).orderBy(asc(siteComment.createdAt), asc(siteComment.id));
  return rows.map(({ c, name, avatar }) => ({
    id: c.id, parent: c.parentId, author: name || c.authorName, avatar: avatar ? fileUrl(avatar) : null,
    can_delete: who.admin || (!!who.user && c.authorId === who.user.id), text: c.body, created_at: new Date(c.createdAt).toISOString(),
  }));
}

export async function addComment(x: Exec, user: User, id: string, data: { text?: unknown; parent?: unknown }, now = new Date()) {
  const text = String(data.text ?? '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) throw new CommentError('Напишите комментарий.');
  if (text.length > MAX_COMMENT) throw new CommentError(`Комментарий — не длиннее ${MAX_COMMENT} знаков.`);
  const since = new Date(now.getTime() - WINDOW_MIN * 60_000).toISOString();
  const [{ n }] = await x.select({ n: count() }).from(siteComment).where(and(eq(siteComment.authorId, user.id), gte(siteComment.createdAt, since)));
  if (n >= PER_WINDOW) throw new CommentError('Слишком много комментариев подряд. Попробуйте через несколько минут.', 429);
  let parentId: string | null = null;
  if (data.parent) {
    const [p] = isUuid(String(data.parent)) ? await x.select().from(siteComment).where(and(of(id), eq(siteComment.id, String(data.parent)))) : [];
    if (!p) throw new CommentError('Комментария, на который вы отвечаете, уже нет.');
    parentId = p.parentId ?? p.id;
  }
  await x.insert(siteComment).values({ id: randomUUID(), objectType: NEWS, objectId: id, parentId, authorId: user.id, authorName: user.name, body: text, createdAt: now.toISOString() });
}

/** Удалить: свой — автору, любой — администратору; нельзя или уже нет — `false`. */
export async function deleteComment(x: Exec, user: User, admin: boolean, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const [row] = await x.select().from(siteComment).where(eq(siteComment.id, id));
  if (!row || (row.authorId !== user.id && !admin)) return false;
  await x.delete(siteComment).where(eq(siteComment.id, id));
  if (row.authorId !== user.id) {
    const [n] = await x.select({ title: siteNews.title }).from(siteNews).where(eq(siteNews.id, row.objectId));
    await audit(x, { actor: user, role: await actingRole(x, user, SITE_ROLES), action: 'news_comment_deleted', object: { type: 'news', id: row.objectId, label: n?.title ?? '' }, subjectId: row.authorId, details: [{ label: row.authorName || 'Автор', before: row.body.slice(0, 300), after: null }] });
  }
  return true;
}

/** Сколько комментариев у каждой новости списка. */
export async function commentCounts(x: Exec, ids: string[]): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const rows = await x.select({ id: siteComment.objectId, n: count() }).from(siteComment)
    .where(and(eq(siteComment.objectType, NEWS), inArray(siteComment.objectId, ids))).groupBy(siteComment.objectId);
  return new Map(rows.map((r) => [r.id, r.n]));
}

export const dropComments = async (x: Exec, id: string) => {
  await x.delete(siteComment).where(of(id));
};
