import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, count, desc, eq, ilike, ne, or, type SQL } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteNews } from '../db/schema';
import type { User } from '../auth/session';
import { actingRole, audit, type Change } from '../audit/log';
import { excerpt, htmlToText, textToHtml } from './html';

/* Новости сайта ✳ (30.11.2026, решение владельца продукта: «контент сайта — своими таблицами внутри
   платформы, без внешней CMS»; SITE.md «Новости»; flows/01 Э1.8, Э1.14; «ТЗ новый сайт» — «Новости»).

   - Новость ведёт только администратор федерации (ROLES.md §1: единственная роль, что ведёт публичную
     часть сайта). Новая — черновик: на сайте её нет, пока не опубликуют. «Снять» возвращает в черновик,
     содержимое сохраняется.
   - Гость видит только опубликованные, новые первыми — по дате публикации, которую задаёт администратор
     (у перенесённых со старого сайта — дата оттуда).
   - Адрес новости — `/news/<slug>`: slug собирается из заголовка латиницей один раз, при заведении, и
     дальше не меняется (правка заголовка не ломает ссылки, которые уже разошлись). У перенесённых — slug
     старого сайта, поэтому старые адреса `ttfrk.kz/ru/news/<slug>` переводятся на новые одной заменой.
   - Опубликовал, снял, удалил — строка журнала действий (ACCESS.md «Журнал»), в той же транзакции. */

export type NewsRow = typeof siteNews.$inferSelect;

export class NewsError extends Error {
  constructor(public readonly errors: Record<string, string[]>) {
    super(Object.values(errors)[0]?.[0] ?? 'Ошибка');
  }
}

const LANGS = ['ru', 'kz', 'en'] as const;

// ── slug ─────────────────────────────────────────────────────────────

const LATIN: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n',
  о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '',
  э: 'e', ю: 'yu', я: 'ya',
  // Казахские буквы.
  ә: 'a', ғ: 'g', қ: 'q', ң: 'n', ө: 'o', ұ: 'u', ү: 'u', һ: 'h', і: 'i',
};

/** Заголовок → адрес латиницей: «Кубок РК — 2026» → `kubok-rk-2026`. Не длиннее 80 знаков, по границе слова. */
export function slugify(title: string): string {
  const latin = [...title.toLowerCase()].map((c) => LATIN[c] ?? c).join('');
  const words = latin.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  let out = '';
  for (const w of words) {
    if ((out ? out.length + 1 : 0) + w.length > 80) break;
    out = out ? `${out}-${w}` : w;
  }
  return out || 'news';
}

/** Свободный адрес: занят — к нему добавляется `-2`, `-3`… */
export async function uniqueSlug(x: Exec, base: string): Promise<string> {
  const taken = new Set((await x.select({ slug: siteNews.slug }).from(siteNews).where(or(eq(siteNews.slug, base), ilike(siteNews.slug, `${base}-%`)))).map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

// ── Поля ─────────────────────────────────────────────────────────────

export type NewsInput = { title: string; lead: string; body: string; publishedOn: string; lang: (typeof LANGS)[number] };

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z'));

/** Поля формы → значения новости. `body` — простой текст (абзацы — пустой строкой); `partial` — правка:
 *  проверяется только присланное. */
export function cleanNews(data: Record<string, unknown>, partial: boolean): Partial<NewsInput> {
  const errors: Record<string, string[]> = {};
  const out: Partial<NewsInput> = {};
  const has = (k: string) => k in data && data[k] !== undefined;
  if (has('title') || !partial) {
    const title = String(data.title ?? '').trim();
    if (!title) errors.title = ['Укажите заголовок.'];
    else if (title.length > 300) errors.title = ['Заголовок — не длиннее 300 знаков.'];
    else out.title = title;
  }
  if (has('lead')) {
    const lead = String(data.lead ?? '').trim();
    if (lead.length > 1000) errors.lead = ['Анонс — не длиннее 1000 знаков.'];
    else out.lead = lead;
  }
  if (has('body')) out.body = textToHtml(String(data.body ?? ''));
  if (has('published_on') || !partial) {
    if (!isDate(data.published_on)) errors.published_on = ['Укажите дату публикации.'];
    else out.publishedOn = data.published_on;
  }
  if (has('lang')) {
    if (!LANGS.includes(data.lang as NewsInput['lang'])) errors.lang = ['Язык — ru, kz или en.'];
    else out.lang = data.lang as NewsInput['lang'];
  }
  if (Object.keys(errors).length) throw new NewsError(errors);
  return out;
}

// ── Действия администратора ─────────────────────────────────────────

const object = (n: NewsRow) => ({ type: 'news', id: n.id, label: n.title });
const logNews = async (x: Exec, user: User, action: 'news_published' | 'news_unpublished' | 'news_deleted', n: NewsRow, details: Change[] = []) =>
  audit(x, { actor: user, role: await actingRole(x, user, ['federation_admin']), action, object: object(n), details });

const now = () => new Date().toISOString();

/** Новая новость — черновик. */
export async function createNews(x: Exec, user: User, data: Record<string, unknown>): Promise<NewsRow> {
  const v = cleanNews(data, false) as NewsInput;
  const [row] = await x.insert(siteNews).values({
    id: randomUUID(), slug: await uniqueSlug(x, slugify(v.title)), title: v.title, lead: v.lead ?? '', body: v.body ?? '',
    publishedOn: v.publishedOn, lang: v.lang ?? 'ru', isPublished: false, authorId: user.id, authorName: user.name,
  }).returning();
  return row;
}

export async function updateNews(x: Exec, row: NewsRow, data: Record<string, unknown>): Promise<NewsRow> {
  const v = cleanNews(data, true);
  if (!Object.keys(v).length) return row;
  const [saved] = await x.update(siteNews).set({ ...v, updatedAt: now() }).where(eq(siteNews.id, row.id)).returning();
  return saved;
}

/** «Опубликовать» / «Снять». Повтор того же состояния — без изменений и без строки журнала. */
export async function setPublished(x: Exec, user: User, row: NewsRow, on: boolean): Promise<NewsRow> {
  if (row.isPublished === on) return row;
  const [saved] = await x.update(siteNews).set({ isPublished: on, updatedAt: now() }).where(eq(siteNews.id, row.id)).returning();
  await logNews(x, user, on ? 'news_published' : 'news_unpublished', saved, [{ label: 'Дата', before: null, after: saved.publishedOn.split('-').reverse().join('.') }]);
  return saved;
}

export async function deleteNews(x: Exec, user: User, row: NewsRow) {
  await x.delete(siteNews).where(eq(siteNews.id, row.id));
  await logNews(x, user, 'news_deleted', row, row.isPublished ? [{ label: 'Состояние', before: 'опубликована', after: null }] : []);
}

export async function setCover(x: Exec, row: NewsRow, cover: string): Promise<NewsRow> {
  const [saved] = await x.update(siteNews).set({ cover, updatedAt: now() }).where(eq(siteNews.id, row.id)).returning();
  return saved;
}

export const newsRow = async (x: Exec, id: string): Promise<NewsRow | null> =>
  /^[0-9a-f-]{36}$/i.test(id) ? ((await x.select().from(siteNews).where(eq(siteNews.id, id)))[0] ?? null) : null;

// ── Чтение ───────────────────────────────────────────────────────────

/** Обложка: загруженная — из хранилища (`/media/news/…`), перенесённая без файла — адрес старого сайта. */
export const coverUrl = (cover: string) => (!cover ? null : /^https?:\/\//.test(cover) ? cover : `/media/${cover}`);

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;

/** Строка списка у администратора. */
const adminWire = (n: NewsRow) => ({
  id: n.id, slug: n.slug, title: n.title, published_on: n.publishedOn, is_published: n.isPublished, lang: n.lang,
  cover_url: coverUrl(n.cover), source: n.source, updated_at: new Date(n.updatedAt).toISOString(),
});

/** Новость целиком для формы: текст — простым, как его правят. */
export const editWire = (n: NewsRow) => ({
  ...adminWire(n), lead: n.lead, body: htmlToText(n.body), author: n.authorName || null,
});

export type AdminNewsQuery = { q?: string; state?: 'published' | 'draft'; page: number; pageSize: number };

/** Все новости, включая черновики, — новые первыми. */
export async function adminNews(x: Exec, query: AdminNewsQuery) {
  const where: SQL[] = [];
  if (query.state) where.push(eq(siteNews.isPublished, query.state === 'published'));
  const q = (query.q ?? '').trim();
  if (q) where.push(ilike(siteNews.title, like(q)));
  const cond = where.length ? and(...where) : undefined;
  const [{ n }] = await x.select({ n: count() }).from(siteNews).where(cond);
  const rows = await x.select().from(siteNews).where(cond).orderBy(desc(siteNews.publishedOn), desc(siteNews.createdAt), desc(siteNews.id))
    .limit(query.pageSize).offset((query.page - 1) * query.pageSize);
  return { count: n, results: rows.map(adminWire) };
}

export type NewsCard = { slug: string; title: string; lead: string; cover: string | null; publishedOn: string };
export type NewsArticle = NewsCard & { body: string; author: string | null };

const card = (n: NewsRow): NewsCard => ({ slug: n.slug, title: n.title, lead: n.lead || excerpt(n.body), cover: coverUrl(n.cover), publishedOn: n.publishedOn });

/** Лента сайта: только опубликованные и только на языке сайта, по дате публикации, новые первыми; поиск —
 *  по заголовку. Сайт пока только русский (SITE.md «Языки»), поэтому казахские новости старого сайта
 *  перенесены, но в ленту не выходят — их место в будущей версии `/kz/`. */
export async function newsFeed(x: Exec, query: { q?: string; page: number; pageSize: number; lang?: string }) {
  const where: SQL[] = [eq(siteNews.isPublished, true), eq(siteNews.lang, query.lang ?? 'ru')];
  const q = (query.q ?? '').trim();
  if (q) where.push(ilike(siteNews.title, like(q)));
  const [{ n }] = await x.select({ n: count() }).from(siteNews).where(and(...where));
  const rows = await x.select().from(siteNews).where(and(...where)).orderBy(desc(siteNews.publishedOn), desc(siteNews.createdAt), desc(siteNews.id))
    .limit(query.pageSize).offset((query.page - 1) * query.pageSize);
  return { count: n, results: rows.map(card) };
}

/** Новость сайта по адресу; черновика и чужого адреса нет — `null` (страница отвечает 404). */
export async function newsArticle(x: Exec, slug: string): Promise<NewsArticle | null> {
  const [n] = await x.select().from(siteNews).where(and(eq(siteNews.slug, slug), eq(siteNews.isPublished, true)));
  // Анонс — только свой: начало текста под заголовком повторило бы первый абзац.
  return n ? { ...card(n), lead: n.lead, body: n.body, author: n.authorName || null } : null;
}

/** Соседние новости под статьёй — последние опубликованные, кроме этой. */
export async function moreNews(x: Exec, slug: string, n = 3, lang = 'ru'): Promise<NewsCard[]> {
  const rows = await x.select().from(siteNews).where(and(eq(siteNews.isPublished, true), eq(siteNews.lang, lang), ne(siteNews.slug, slug)))
    .orderBy(desc(siteNews.publishedOn), desc(siteNews.createdAt), desc(siteNews.id)).limit(n);
  return rows.map(card);
}
