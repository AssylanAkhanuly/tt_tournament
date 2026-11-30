/* Новости сайта ✳ (30.11.2026, SITE.md «Новости») — транспорт и модель кабинета администратора федерации.
   Единственное место, где фронт ходит в `/api/site/news/`. Гостевые страницы (`/news`) читают базу на
   сервере и сюда не ходят. */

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
};

export type NewsItem = NewsListItem & { lead: string; body: string; author: string | null };

export type NewsPage = { count: number; results: NewsListItem[] };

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
  body?: string;
  author?: string | null;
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
  body: r.body ?? '',
  author: r.author ?? null,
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

export type NewsQuery = { q: string; state: 'published' | 'draft' | null; page: number; pageSize: number };

export async function fetchNews(query: NewsQuery): Promise<NewsPage> {
  const p = new URLSearchParams({ page: String(query.page), page_size: String(query.pageSize) });
  if (query.q.trim()) p.set('q', query.q.trim());
  if (query.state) p.set('state', query.state);
  const r = await request<{ count: number; results: RawItem[] }>('/api/site/news/?' + p.toString());
  return { count: r.count, results: r.results.map(toItem) };
}

export const fetchNewsItem = async (id: string) => toItem(await request<RawItem>(`/api/site/news/${id}/`));

/** Поля формы: текст — простым, абзацы через пустую строку. */
export type NewsFields = { title: string; publishedOn: string; lead: string; body: string; lang: NewsLang };

const wireFields = (f: Partial<NewsFields>) => ({
  ...(f.title !== undefined ? { title: f.title } : {}),
  ...(f.publishedOn !== undefined ? { published_on: f.publishedOn } : {}),
  ...(f.lead !== undefined ? { lead: f.lead } : {}),
  ...(f.body !== undefined ? { body: f.body } : {}),
  ...(f.lang !== undefined ? { lang: f.lang } : {}),
});

export const createNews = async (f: NewsFields) => toItem(await request<RawItem>('/api/site/news/', jsonInit('POST', wireFields(f))));

/** Правка: уходят только изменённые поля — текст перенесённой новости без правки не переписывается. */
export const updateNews = async (id: string, f: Partial<NewsFields>) => toItem(await request<RawItem>(`/api/site/news/${id}/`, jsonInit('PATCH', wireFields(f))));

export const setNewsPublished = async (id: string, published: boolean) =>
  toItem(await request<RawItem>(`/api/site/news/${id}/publish/`, jsonInit('POST', { published })));

export const deleteNews = (id: string) => request<null>(`/api/site/news/${id}/`, { method: 'DELETE' });

export async function uploadNewsCover(id: string, file: File): Promise<NewsItem> {
  const form = new FormData();
  form.set('cover', file);
  return toItem(await request<RawItem>(`/api/site/news/${id}/cover/`, { method: 'POST', body: form }));
}

export const removeNewsCover = async (id: string) => toItem(await request<RawItem>(`/api/site/news/${id}/cover/`, { method: 'DELETE' }));
