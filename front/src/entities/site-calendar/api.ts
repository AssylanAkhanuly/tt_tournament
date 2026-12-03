/* Календарь сайта ✳ (03.12.2026, SITE.md «Соревнования, календарь, результаты, сборные») — транспорт и модель
   кабинета администратора федерации. Единственное место, где фронт ходит в `/api/site/events/` и
   `/api/site/tournament-categories/`. Гостевые страницы (`/calendar`, `/competitions`) читают базу на сервере. */

import type { SiteCategory } from '@/server/site/calendarModel';

export type SiteEvent = {
  id: string;
  title: string;
  startsOn: string;
  endsOn: string | null;
  place: string;
  region: string;
  category: SiteCategory;
  url: string;
  description: string;
  isPublished: boolean;
};

export type SiteEventFields = Omit<SiteEvent, 'id' | 'isPublished'>;

export type TournamentCategoryRow = {
  id: string;
  name: string;
  startsOn: string | null;
  endsOn: string | null;
  status: string;
  published: boolean;
  /** Выбранная администратором; `null` — «Авто». */
  category: SiteCategory | null;
  /** Что выводится без выбора (по названию и возрасту). */
  inferred: SiteCategory;
};

type RawEvent = {
  id: string; title: string; starts_on: string; ends_on: string | null; place: string; region: string; category: SiteCategory; url: string;
  description: string; is_published: boolean;
};

const toEvent = (r: RawEvent): SiteEvent => ({
  id: r.id, title: r.title, startsOn: r.starts_on, endsOn: r.ends_on, place: r.place, region: r.region, category: r.category, url: r.url,
  description: r.description, isPublished: r.is_published,
});

/** Ошибка сервера: `detail` или первая ошибка поля; поля — для подсветки формы. */
export class SiteCalendarError extends Error {
  constructor(message: string, public readonly fields: Record<string, string>) {
    super(message);
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { credentials: 'include', ...init });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) {
    const body = (data ?? {}) as Record<string, unknown>;
    const fields = Object.fromEntries(Object.entries(body).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, String((v as unknown[])[0])]));
    throw new SiteCalendarError(typeof body.detail === 'string' ? body.detail : Object.values(fields)[0] ?? 'Не выполнено (' + res.status + ')', fields);
  }
  return data as T;
}

const jsonInit = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const wire = (f: Partial<SiteEventFields>) => ({
  ...(f.title !== undefined ? { title: f.title } : {}),
  ...(f.startsOn !== undefined ? { starts_on: f.startsOn } : {}),
  ...(f.endsOn !== undefined ? { ends_on: f.endsOn } : {}),
  ...(f.place !== undefined ? { place: f.place } : {}),
  ...(f.region !== undefined ? { region: f.region } : {}),
  ...(f.category !== undefined ? { category: f.category } : {}),
  ...(f.url !== undefined ? { url: f.url } : {}),
  ...(f.description !== undefined ? { description: f.description } : {}),
});

export const fetchSiteEvents = async () => (await request<RawEvent[]>('/api/site/events/')).map(toEvent);
export const createSiteEvent = async (f: SiteEventFields) => toEvent(await request<RawEvent>('/api/site/events/', jsonInit('POST', wire(f))));
export const updateSiteEvent = async (id: string, f: Partial<SiteEventFields>) => toEvent(await request<RawEvent>(`/api/site/events/${id}/`, jsonInit('PATCH', wire(f))));
export const setSiteEventPublished = async (id: string, published: boolean) =>
  toEvent(await request<RawEvent>(`/api/site/events/${id}/publish/`, jsonInit('POST', { published })));
export const deleteSiteEvent = (id: string) => request<null>(`/api/site/events/${id}/`, { method: 'DELETE' });

type RawCategory = { id: string; name: string; starts_on: string | null; ends_on: string | null; status: string; published: boolean; category: SiteCategory | null; inferred: SiteCategory };

export const fetchTournamentCategories = async (): Promise<TournamentCategoryRow[]> =>
  (await request<RawCategory[]>('/api/site/tournament-categories/')).map((r) => ({
    id: r.id, name: r.name, startsOn: r.starts_on, endsOn: r.ends_on, status: r.status, published: r.published, category: r.category, inferred: r.inferred,
  }));

export const setTournamentCategory = (id: string, category: SiteCategory | null) =>
  request<{ id: string; category: SiteCategory | null }>(`/api/site/tournament-categories/${id}/`, jsonInit('PUT', { category }));
