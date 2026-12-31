import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, count, desc, eq, ilike, ne, not, or, sql, type SQL } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteNews, usersUser } from '../db/schema';
import type { User } from '../auth/session';
import { actingRole, audit, type Change } from '../audit/log';
import { SITE_ROLES } from '../users/admin';
import { fileUrl } from '../files/storage';
import { commentCounts, dropComments } from './comments';
import { decodeEntities, excerpt, htmlToText, sanitizeHtml, textToHtml } from './html';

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
   - Одна новость на нескольких языках ✳ 28.12.2026 (просьба владельца продукта) — строки с общим `story_id`, на язык одна: у
     версии свои текст, адрес, обложка и состояние. В списке администратора это одна новость (`HEAD`): русская, нет её —
     казахская, потом английская. Из списка новость публикуют и снимают целиком, в редакторе — открытую версию.
   - Опубликовал, снял, удалил — строка журнала действий (ACCESS.md «Журнал»), в той же транзакции. */

export type NewsRow = typeof siteNews.$inferSelect;

export class NewsError extends Error {
  constructor(public readonly errors: Record<string, string[]>) {
    super(Object.values(errors)[0]?.[0] ?? 'Ошибка');
  }
}

const LANGS = ['ru', 'kz', 'en'] as const;
const LANG_RANK = sql`array_position(array['ru', 'kz', 'en'], ${siteNews.lang}::text)`;
// Имя таблицы — словом: в списке полей Drizzle пишет колонку без таблицы, и внутри подзапроса она стала бы колонкой `o`.
/** Строка, которой новость показывается в списке: одна на все её языки. */
const HEAD = sql`not exists (select 1 from site_news o where o.story_id = site_news.story_id and array_position(array['ru', 'kz', 'en'], o.lang::text) < array_position(array['ru', 'kz', 'en'], site_news.lang::text))`;
/** Хотя бы одна версия новости опубликована. */
const LIVE = sql<boolean>`exists (select 1 from site_news o where o.story_id = site_news.story_id and o.is_published)`;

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
  // Из редактора с форматированием приходит готовый HTML (`body_html`) — в базу только очищенным ✳ 12.12.2026.
  if (has('body_html')) out.body = sanitizeHtml(String(data.body_html ?? ''));
  else if (has('body')) out.body = textToHtml(String(data.body ?? ''));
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
  audit(x, { actor: user, role: await actingRole(x, user, SITE_ROLES), action, object: object(n), details });

const now = () => new Date().toISOString();

/** Новая новость — черновик. `story` — id новости, к которой это версия на другом языке: обложка для начала — её. */
export async function createNews(x: Exec, user: User, data: Record<string, unknown>): Promise<NewsRow> {
  const v = cleanNews(data, false) as NewsInput;
  const base = data.story === undefined || data.story === null ? null : await newsRow(x, String(data.story));
  if (data.story && !base) throw new NewsError({ story: ['Новость не найдена.'] });
  if (base) await freeLang(x, base, v.lang ?? 'ru');
  const [row] = await x.insert(siteNews).values({
    id: randomUUID(), slug: await uniqueSlug(x, slugify(v.title)), title: v.title, lead: v.lead ?? '', body: v.body ?? '',
    publishedOn: v.publishedOn, lang: v.lang ?? 'ru', isPublished: false, authorId: user.id, authorName: user.name,
    ...(base ? { storyId: base.storyId, cover: base.cover } : {}),
  }).returning();
  return row;
}

/** Версия на этом языке у новости уже есть — второй не бывает. */
async function freeLang(x: Exec, row: NewsRow, lang: string) {
  const [taken] = await x.select({ id: siteNews.id }).from(siteNews).where(and(eq(siteNews.storyId, row.storyId), eq(siteNews.lang, lang))).limit(1);
  if (taken) throw new NewsError({ lang: ['Версия на этом языке уже есть.'] });
}

/** Все версии новости: русская, казахская, английская. */
export const versionsOf = async (x: Exec, row: NewsRow): Promise<NewsRow[]> => x.select().from(siteNews).where(eq(siteNews.storyId, row.storyId)).orderBy(LANG_RANK);

export async function updateNews(x: Exec, row: NewsRow, data: Record<string, unknown>): Promise<NewsRow> {
  const v = cleanNews(data, true);
  if (!Object.keys(v).length) return row;
  if (v.lang && v.lang !== row.lang) await freeLang(x, row, v.lang);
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
  await dropComments(x, row.id);
  await logNews(x, user, 'news_deleted', row, row.isPublished ? [{ label: 'Состояние', before: 'опубликована', after: null }] : []);
}

/** Загруженные картинки текста удалённой новости, которых больше нет ни в одной другой: их файлы можно стирать. */
export async function ownImages(x: Exec, body: string): Promise<string[]> {
  const names = [...new Set([...body.matchAll(/<img src="\/media\/(news\/[^"]+)"/g)].map((m) => decodeEntities(m[1])))];
  const free: string[] = [];
  for (const name of names) {
    const [used] = await x.select({ id: siteNews.id }).from(siteNews).where(or(ilike(siteNews.body, like(name)), eq(siteNews.cover, name))).limit(1);
    if (!used) free.push(name);
  }
  return free;
}

export const coverUsed = async (x: Exec, cover: string) =>
  (await x.select({ id: siteNews.id }).from(siteNews).where(or(eq(siteNews.cover, cover), ilike(siteNews.body, like(cover)))).limit(1)).length > 0;

export async function setCover(x: Exec, row: NewsRow, cover: string): Promise<NewsRow> {
  const [saved] = await x.update(siteNews).set({ cover, updatedAt: now() }).where(eq(siteNews.id, row.id)).returning();
  return saved;
}

export const newsRow = async (x: Exec, id: string): Promise<NewsRow | null> =>
  /^[0-9a-f-]{36}$/i.test(id) ? ((await x.select().from(siteNews).where(eq(siteNews.id, id)))[0] ?? null) : null;

/** Ещё один читатель ✳ 12.12.2026: только у опубликованной; `updated_at` не трогаем — новость не правили. */
export async function countReader(x: Exec, slug: string) {
  await x.update(siteNews).set({ readers: sql`${siteNews.readers} + 1` }).where(and(eq(siteNews.slug, slug), eq(siteNews.isPublished, true)));
}

// ── Чтение ───────────────────────────────────────────────────────────

/** Обложка: загруженная — из хранилища (`/media/news/…`), перенесённая без файла — адрес старого сайта. */
export const coverUrl = (cover: string) => (!cover ? null : /^https?:\/\//.test(cover) ? cover : `/media/${cover}`);

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;

/** Строка списка у администратора. */
const adminWire = (n: NewsRow) => ({
  id: n.id, slug: n.slug, title: n.title, published_on: n.publishedOn, is_published: n.isPublished, lang: n.lang,
  cover_url: coverUrl(n.cover), source: n.source, updated_at: new Date(n.updatedAt).toISOString(), readers: n.readers,
  // Карточка списка ✳ 12.12.2026: своего анонса нет — начало текста; автор — кто завёл (у перенесённых — как там).
  lead: n.lead || excerpt(n.body), author: n.authorName || null,
});

/** Новость целиком для формы: текст — HTML для редактора и простым. */
export const editWire = (n: NewsRow) => ({
  ...adminWire(n), lead: n.lead, body: htmlToText(n.body), body_html: n.body, author: n.authorName || null,
});

/** Карточка автора сбоку от редактора ✳ 12.12.2026: снимок, сколько новостей и черновиков, другие его новости. У
 *  перенесённых автора нет — «автор» общий, старый сайт. */
export async function authorCard(x: Exec, n: NewsRow) {
  const own = n.authorId ? eq(siteNews.authorId, n.authorId) : n.source ? eq(siteNews.source, n.source) : eq(siteNews.id, n.id);
  const states = await x.select({ on: LIVE, n: count() }).from(siteNews).where(and(own, HEAD)).groupBy(LIVE);
  const of = (on: boolean) => states.find((s) => s.on === on)?.n ?? 0;
  const others = await x.select().from(siteNews).where(and(own, HEAD, ne(siteNews.storyId, n.storyId))).orderBy(...ORDER.published).limit(4);
  const [user] = n.authorId ? await x.select({ avatar: usersUser.avatar }).from(usersUser).where(eq(usersUser.id, n.authorId)) : [];
  return {
    avatar: user?.avatar ? fileUrl(user.avatar) : null,
    published: of(true),
    drafts: of(false),
    others: others.map((o) => ({ id: o.id, title: o.title, published_on: o.publishedOn, cover_url: coverUrl(o.cover) })),
  };
}

export const NEWS_SORTS = ['published', 'updated', 'title'] as const;
export type NewsSort = (typeof NEWS_SORTS)[number];
/** `sort`: по дате публикации (обычный), по последней правке, по названию. */
export type AdminNewsQuery = { q?: string; state?: 'published' | 'draft'; lang?: NewsInput['lang']; sort?: NewsSort; page: number; pageSize: number };

const ORDER: Record<NewsSort, SQL[]> = {
  published: [desc(siteNews.publishedOn), desc(siteNews.createdAt), desc(siteNews.id)],
  updated: [desc(siteNews.updatedAt), desc(siteNews.id)],
  title: [asc(siteNews.title), desc(siteNews.id)],
};

/** Все новости, включая черновики, — новые первыми; новость на нескольких языках — одной строкой. Отбор по языку показывает
 *  версии на нём, поиск находит новость по заголовку на любом языке. Черновик — когда не опубликована ни одна версия. */
export async function adminNews(x: Exec, query: AdminNewsQuery) {
  const where: SQL[] = [query.lang ? eq(siteNews.lang, query.lang) : HEAD];
  if (query.state) where.push(query.state === 'published' ? LIVE : not(LIVE));
  const q = (query.q ?? '').trim();
  if (q) where.push(sql`exists (select 1 from site_news o where o.story_id = site_news.story_id and o.title ilike ${like(q)})`);
  const cond = and(...where);
  const [{ n }] = await x.select({ n: count() }).from(siteNews).where(cond);
  const rows = await x.select({ n: siteNews, live: LIVE }).from(siteNews).where(cond).orderBy(...ORDER[query.sort ?? 'published'])
    .limit(query.pageSize).offset((query.page - 1) * query.pageSize);
  // Карточки состояний над списком: всего, без поиска и отбора.
  const states = await x.select({ on: LIVE, n: count() }).from(siteNews).where(HEAD).groupBy(LIVE);
  const of = (on: boolean) => states.find((s) => s.on === on)?.n ?? 0;
  const comments = await commentCounts(x, rows.map((r) => r.n.id));
  return { count: n, results: rows.map((r) => ({ ...adminWire(r.n), is_published: r.live, comments: comments.get(r.n.id) ?? 0 })), totals: { published: of(true), draft: of(false) } };
}

/** `readMin` — минут чтения ✳ (10.12.2026, строка «N мин чтения» на главной по образцу «Shot News»): слов текста на
 *  `READ_WPM` слов в минуту, не меньше одной. Скорость — наша, в ТЗ сайта её нет. */
/** Новостей в ленте сайта за раз: первая порция — страница `/news`, дальше — `GET /api/site/news/feed/`. */
export const NEWS_PAGE_SIZE = 12;

export type NewsCard = { slug: string; title: string; lead: string; cover: string | null; publishedOn: string; readMin: number };
export type NewsArticle = NewsCard & {
  id: string;
  body: string;
  author: string | null;
  lang: string;
  /** Опубликованные версии новости: язык → адрес. */
  versions: Record<string, string>;
};

const READ_WPM = 180;
const readMin = (body: string) => Math.max(1, Math.round(htmlToText(body).split(/\s+/).filter(Boolean).length / READ_WPM));

const card = (n: NewsRow): NewsCard => ({ slug: n.slug, title: n.title, lead: n.lead || excerpt(n.body), cover: coverUrl(n.cover), publishedOn: n.publishedOn, readMin: readMin(n.body) });

/** Лента сайта: только опубликованные и только на языке сайта, по дате публикации, новые первыми; поиск —
 *  по заголовку. ✳ 31.12.2026 — и казахские (`lang=kz`): сайт на казахском показывает их ленту (SITE.md «Языки»). */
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
  return n ? { ...card(n), id: n.id, lead: n.lead, body: n.body, author: n.authorName || null, lang: n.lang, versions: Object.fromEntries((await versionsOf(x, n)).filter((v) => v.isPublished).map((v) => [v.lang, v.slug])) } : null;
}

/** Соседние новости под статьёй — последние опубликованные, кроме этой. */
export async function moreNews(x: Exec, slug: string, n = 3, lang = 'ru'): Promise<NewsCard[]> {
  const rows = await x.select().from(siteNews).where(and(eq(siteNews.isPublished, true), eq(siteNews.lang, lang), ne(siteNews.slug, slug)))
    .orderBy(desc(siteNews.publishedOn), desc(siteNews.createdAt), desc(siteNews.id)).limit(n);
  return rows.map(card);
}
