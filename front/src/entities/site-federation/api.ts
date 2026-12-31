/* Руководство, партнёры, баннеры, контакты и обращения сайта ✳ (03.12.2026, SITE.md «Руководство, партнёры, баннер,
   контакты, поиск») — транспорт кабинета администратора федерации и формы обратной связи. Единственное место, где
   фронт ходит в `/api/site/{leaders,coaches,partners,banners,settings,feedback}/`. Страницы сайта читают базу на сервере и
   сюда не ходят (кроме отправки формы). */

export class SiteRequestError extends Error {
  constructor(message: string, public readonly status: number, public readonly fields: Record<string, string>) {
    super(message);
  }
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, { credentials: 'include', ...init });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) {
    const body = (data ?? {}) as Record<string, unknown>;
    const fields = Object.fromEntries(Object.entries(body).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, String((v as unknown[])[0])]));
    const detail = typeof body.detail === 'string' ? body.detail : fields.detail;
    throw new SiteRequestError(detail ?? Object.values(fields)[0] ?? 'Не выполнено (' + res.status + ')', res.status, fields);
  }
  return data as T;
}

const jsonInit = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// ── Списки с картинкой, порядком и публикацией ───────────────────────

/** Общие поля строки любого списка; остальные поля — как пришли с сервера (snake_case), их знает форма вида. */
export type ContentItem = { id: string; image_url: string | null; is_published: boolean; order: number; updated_at: string } & Record<string, unknown>;

export type CollectionKind = 'leaders' | 'coaches' | 'partners' | 'banners';

export function collectionApi(kind: CollectionKind) {
  const base = `/api/site/${kind}/`;
  const one = (id: string) => `${base}${id}/`;
  return {
    list: async () => (await request<{ results: ContentItem[] }>(base)).results,
    create: (fields: Record<string, string>) => request<ContentItem>(base, jsonInit('POST', fields)),
    update: (id: string, fields: Record<string, string>) => request<ContentItem>(one(id), jsonInit('PATCH', fields)),
    remove: (id: string) => request<null>(one(id), { method: 'DELETE' }),
    publish: (id: string, published: boolean) => request<ContentItem>(one(id) + 'publish/', jsonInit('POST', { published })),
    move: async (id: string, delta: -1 | 1) => (await request<{ results: ContentItem[] }>(one(id) + 'move/', jsonInit('POST', { delta }))).results,
    uploadImage: (id: string, file: File) => {
      const form = new FormData();
      form.set('image', file);
      return request<ContentItem>(one(id) + 'image/', { method: 'POST', body: form });
    },
    removeImage: (id: string) => request<ContentItem>(one(id) + 'image/', { method: 'DELETE' }),
  };
}

export type CollectionApi = ReturnType<typeof collectionApi>;

export const PARTNER_CATEGORY_LABEL: Record<string, string> = {
  general: 'Генеральный партнёр',
  official: 'Официальные партнёры',
  sponsor: 'Спонсоры',
  media: 'Информационные партнёры',
  organizational: 'Организационные партнёры',
  cooperation: 'Сотрудничество',
};

// ── Контакты и соцсети ───────────────────────────────────────────────

export type SiteContacts = { address: string; phones: string[]; email: string; lat: number | null; lng: number | null };
export type SiteSocial = { facebook: string; instagram: string; youtube: string; telegram: string; tiktok: string };
export type SiteSettings = { contacts: SiteContacts; social: SiteSocial; history: string };

export const SOCIAL_LABEL: Record<keyof SiteSocial, string> = { facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', telegram: 'Telegram', tiktok: 'TikTok' };

export const fetchSettings = () => request<SiteSettings>('/api/site/settings/');

/** Координаты уходят строками как набраны: сервер разбирает и «51,09», и «51.09», пустое — без точки. */
export const saveSettings = (s: { contacts: Omit<SiteContacts, 'lat' | 'lng'> & { lat: string; lng: string }; social: SiteSocial; history: string }) =>
  request<SiteSettings>('/api/site/settings/', jsonInit('PUT', s));

// ── Обращения ────────────────────────────────────────────────────────

export type FeedbackItem = {
  id: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  createdAt: string;
  handledAt: string | null;
  handledBy: string | null;
};

type RawFeedback = { id: string; name: string; email: string; phone: string; message: string; created_at: string; handled_at: string | null; handled_by: string | null };

const toFeedback = (r: RawFeedback): FeedbackItem => ({
  id: r.id, name: r.name, email: r.email, phone: r.phone, message: r.message, createdAt: r.created_at, handledAt: r.handled_at, handledBy: r.handled_by,
});

export type FeedbackPage = { count: number; newCount: number; results: FeedbackItem[] };

export async function fetchFeedback(q: { state: 'new' | 'handled' | null; page: number; pageSize: number }): Promise<FeedbackPage> {
  const p = new URLSearchParams({ page: String(q.page), page_size: String(q.pageSize) });
  if (q.state) p.set('state', q.state);
  const r = await request<{ count: number; new_count: number; results: RawFeedback[] }>('/api/site/feedback/?' + p.toString());
  return { count: r.count, newCount: r.new_count, results: r.results.map(toFeedback) };
}

export const setFeedbackHandled = async (id: string, handled: boolean) =>
  toFeedback(await request<RawFeedback>(`/api/site/feedback/${id}/`, jsonInit('PATCH', { handled })));

/** Форма «Контакты» гостя. `website` — поле-ловушка: человек его не видит и оставляет пустым. */
export const sendFeedback = (f: { name: string; email: string; phone: string; message: string; website: string }) =>
  request<{ ok: true }>('/api/site/feedback/', jsonInit('POST', f));
