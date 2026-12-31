/* Новости сайта ✳ (30.11.2026, SITE.md «Новости») — транспорт и модель кабинета администратора федерации.
   Единственное место, где фронт ходит в `/api/site/news/`. Гостевые страницы (`/news`) читают базу на
   сервере и сюда не ходят. */

import { shrinkImage } from '@/shared/lib/shrinkImage';

export type NewsLang = 'ru' | 'kz' | 'en';

export type NewsListItem = {
  id: string;
  slug: string;
  title: string;
  publishedOn: string;
  isPublished: boolean;
  lang: NewsLang;
  coverUrl: string | null;
  /** Откуда перенесена (`ttfrk` — старый сайт); набранная в платформе — пусто. */
  source: string;
  updatedAt: string;
  /** В списке у новости без анонса — начало текста. */
  lead: string;
  author: string | null;
  /** Комментариев администраторов; в ответе одной новости не считается. */
  comments: number;
  /** Сколько браузеров открыли новость на сайте. */
  readers: number;
};

/** `body` — HTML (очищенный сервером): его открывает редактор. */
export type NewsItem = NewsListItem & { body: string; authorCard: AuthorCard | null; versions: NewsVersion[] };

/** Новость на одном из языков: у одной новости их до трёх; приходят только с чтением новости. */
export type NewsVersion = { id: string; lang: NewsLang; title: string };

/** Автор сбоку от редактора: приходит только с чтением новости. */
export type AuthorCard = { avatar: string | null; published: number; drafts: number; others: { id: string; title: string; publishedOn: string; coverUrl: string | null }[] };

/** `totals` — сколько опубликованных и черновиков всего, без поиска и отбора. */
export type NewsPage = { count: number; results: NewsListItem[]; totals: { published: number; draft: number } };

export const LANG_LABEL: Record<NewsLang, string> = { ru: 'Русский', kz: 'Қазақша', en: 'English' };

type RawItem = {
  id: string;
  slug: string;
  title: string;
  published_on: string;
  is_published: boolean;
  lang: NewsLang;
  cover_url: string | null;
  source: string;
  updated_at: string;
  lead?: string;
  body_html?: string;
  author?: string | null;
  comments?: number;
  readers?: number;
  versions?: NewsVersion[];
  author_card?: { avatar: string | null; published: number; drafts: number; others: { id: string; title: string; published_on: string; cover_url: string | null }[] };
};

const toItem = (r: RawItem): NewsItem => ({
  id: r.id,
  slug: r.slug,
  title: r.title,
  publishedOn: r.published_on,
  isPublished: r.is_published,
  lang: r.lang,
  coverUrl: r.cover_url,
  source: r.source,
  updatedAt: r.updated_at,
  lead: r.lead ?? '',
  body: r.body_html ?? '',
  author: r.author ?? null,
  comments: r.comments ?? 0,
  readers: r.readers ?? 0,
  versions: r.versions ?? [],
  authorCard: r.author_card
    ? { ...r.author_card, others: r.author_card.others.map((o) => ({ id: o.id, title: o.title, publishedOn: o.published_on, coverUrl: o.cover_url })) }
    : null,
});

/** Ошибка сервера: `detail` или первая ошибка поля; поля — для подсветки формы. */
export class NewsRequestError extends Error {
  constructor(message: string, public readonly fields: Record<string, string>) {
    super(message);
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { credentials: 'include', ...init });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) {
    const body = (data ?? {}) as Record<string, unknown>;
    const fields = Object.fromEntries(
      Object.entries(body).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, String((v as unknown[])[0])]),
    );
    throw new NewsRequestError(typeof body.detail === 'string' ? body.detail : Object.values(fields)[0] ?? 'Не выполнено (' + res.status + ')', fields);
  }
  return data as T;
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export type NewsSort = 'published' | 'updated' | 'title';
export type NewsQuery = { q?: string; state?: 'published' | 'draft' | null; lang?: NewsLang | null; sort?: NewsSort; page: number; pageSize: number };

export async function fetchNews(query: NewsQuery): Promise<NewsPage> {
  const p = new URLSearchParams({ page: String(query.page), page_size: String(query.pageSize) });
  if (query.q?.trim()) p.set('q', query.q.trim());
  if (query.lang) p.set('lang', query.lang);
  if (query.sort) p.set('sort', query.sort);
  if (query.state) p.set('state', query.state);
  const r = await request<{ count: number; results: RawItem[]; totals: NewsPage['totals'] }>('/api/site/news/?' + p.toString());
  return { count: r.count, results: r.results.map(toItem), totals: r.totals };
}

export const fetchNewsItem = async (id: string) => toItem(await request<RawItem>(`/api/site/news/${id}/`));

/** Поля формы: текст — HTML редактора, сервер его чистит. */
export type NewsFields = { title: string; publishedOn: string; lead: string; body: string; lang: NewsLang };

const wireFields = (f: Partial<NewsFields>) => ({
  ...(f.title !== undefined ? { title: f.title } : {}),
  ...(f.publishedOn !== undefined ? { published_on: f.publishedOn } : {}),
  ...(f.lead !== undefined ? { lead: f.lead } : {}),
  ...(f.body !== undefined ? { body_html: f.body } : {}),
  ...(f.lang !== undefined ? { lang: f.lang } : {}),
});

/** `story` — id новости, версия которой на другом языке заводится. */
export const createNews = async (f: NewsFields, story?: string) =>
  toItem(await request<RawItem>('/api/site/news/', jsonInit('POST', { ...wireFields(f), ...(story ? { story } : {}) })));

/** Правка: уходят только изменённые поля — текст перенесённой новости без правки не переписывается. */
export const updateNews = async (id: string, f: Partial<NewsFields>) => toItem(await request<RawItem>(`/api/site/news/${id}/`, jsonInit('PATCH', wireFields(f))));

/** `all` — новость целиком, на всех языках. */
export const setNewsPublished = async (id: string, published: boolean, all = false) =>
  toItem(await request<RawItem>(`/api/site/news/${id}/publish/`, jsonInit('POST', { published, all })));

export const deleteNews = (id: string) => request<null>(`/api/site/news/${id}/`, { method: 'DELETE' });

export async function uploadNewsCover(id: string, file: File): Promise<NewsItem> {
  const form = new FormData();
  form.set('cover', await shrinkImage(file));
  return toItem(await request<RawItem>(`/api/site/news/${id}/cover/`, { method: 'POST', body: form }));
}

/** Файл нынешней обложки — чтобы её обрезать. */
export async function fetchNewsCover(id: string): Promise<File> {
  const res = await fetch(`/api/site/news/${id}/cover/`, { credentials: 'include', cache: 'no-store' });
  if (!res.ok) throw new Error('Обложка не загрузилась');
  const blob = await res.blob();
  return new File([blob], 'cover.' + (blob.type.split('/')[1] ?? 'jpg').replace('jpeg', 'jpg'), { type: blob.type });
}

/** Картинка внутрь текста: возвращает адрес файла. */
export async function uploadNewsImage(file: File): Promise<string> {
  const form = new FormData();
  form.set('image', await shrinkImage(file));
  return (await request<{ url: string }>('/api/site/news/images/', { method: 'POST', body: form })).url;
}


/* ── Лента сайта для кабинетов ✳ (13.12.2026) ─────────────────────────────────────────────────────────────────────
   Та же лента, что `/news` у гостя (`GET /api/site/news/feed/?page=`): только опубликованные, новые первыми. */

/** Новость в ленте: обложка, заголовок, анонс, дата, минут чтения. */
export type FeedNews = { slug: string; title: string; lead: string; cover: string | null; publishedOn: string; readMin: number };

export const fetchNewsFeed = (page: number) => request<{ count: number; results: FeedNews[] }>(`/api/site/news/feed/?page=${page}`);

/** Трансляция стола ✳ (14.12.2026): видео сайта с отметкой «трансляция»; стол — в названии. */
export type StreamPlayer = { id: string | null; name: string; avatar: string | null; figure: string | null; sex: string };
/** Матч стола трансляции ✳ (14.12.2026): идущий или ближайший по расписанию. */
export type StreamMatch = { label: string; live: boolean; at: string | null; score1: number | null; score2: number | null; player1: StreamPlayer; player2: StreamPlayer };
export type LiveStream = {
  id: string;
  youtubeId: string;
  title: string;
  publishedOn: string;
  tournament: { id: string; name: string } | null;
  /** Стол — число из названия видео. */
  table: number | null;
  venue: string;
  match: StreamMatch | null;
};

export const fetchStreams = () => request<LiveStream[]>('/api/site/streams/');
