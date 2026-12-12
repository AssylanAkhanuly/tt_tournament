/* Реестр судей и документы судьи ✳ (30.11.2026; REFEREES.md, flows/05 Э5.5, Э5.6, Э5.12, flows/00j Э0.8,
   Э0.11) — транспорт и модель. Единственное место, где фронт ходит в `/api/referees/`. Права и баллы
   считает сервер; экран только показывает и отправляет решение. */

import { useLoad } from '@/shared/lib/useLoad';

export type RegistryCategory = { id: string; label: string; points: number; since: string | null; documentId: string; documentTitle: string };

export type RegistryRow = {
  id: string;
  name: string;
  avatar: string | null;
  region: string;
  since: string | null;
  /** Нет — «ждёт подтверждения»: удостоверение ещё не принято. */
  category: RegistryCategory | null;
  tournaments: number;
  last: { id: string; name: string; startsAt: string | null } | null;
  pending: number;
};

export type DocumentStatus = 'draft' | 'submitted' | 'accepted' | 'rejected';
export type Component = 'S2' | 'S3' | 'S4';

export type RefereeDocument = {
  id: string;
  kind: string;
  kindLabel: string;
  component: Component;
  title: string;
  eventDate: string | null;
  category: string | null;
  categoryLabel: string | null;
  outsideRegion: boolean;
  fileName: string;
  fileUrl: string;
  status: DocumentStatus;
  points: number | null;
  /** Подсказка по таблицам Положения. */
  suggested: number | null;
  reason: string;
  createdAt: string | null;
  submittedAt: string | null;
  decidedAt: string | null;
  decidedBy: { id: string; name: string } | null;
  referee: { id: string; name: string; avatar: string | null };
};

export type RefereeCard = RegistryRow & { documents: RefereeDocument[] };

export type Catalog = {
  categories: { id: string; label: string; points: number }[];
  kinds: { id: string; label: string; component: Component; points: number | null }[];
  outsideRegionCoeff: number;
  fileTypes: string[];
};

/** Отказ сервера: по полям (`{reason: ["…"]}`) или одной строкой (`detail`). */
export class RefereeRequestError extends Error {
  constructor(message: string, readonly fields: Record<string, string> = {}) {
    super(message);
    this.name = 'RefereeRequestError';
  }
}

async function request<T>(url: string, init: RequestInit = {}, what = 'Запрос'): Promise<T> {
  const res = await fetch(url, { credentials: 'include', ...init });
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const fields = Object.fromEntries(
      Object.entries(body).filter(([k, v]) => k !== 'detail' && Array.isArray(v)).map(([k, v]) => [k, String((v as unknown[])[0])]),
    );
    const detail = typeof body.detail === 'string' ? body.detail : Object.values(fields)[0];
    throw new RefereeRequestError(detail ?? `${what}: ошибка ${res.status}`, fields);
  }
  return body as T;
}

const postJson = <T>(url: string, body: unknown) =>
  request<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const fetchCatalog = () => request<Catalog>('/api/referees/catalog/', {}, 'Справочник');
export const fetchRegistry = () => request<RegistryRow[]>('/api/referees/', {}, 'Реестр судей');
export const fetchRefereeCard = (id: string) => request<RefereeCard>(`/api/referees/${id}/`, {}, 'Карточка судьи');
export const fetchQueue = () => request<RefereeDocument[]>('/api/referees/documents/', {}, 'Документы');
export const fetchMyReferee = () => request<RefereeCard>('/api/referees/me/', {}, 'Мои документы');

export type DecisionInput =
  | { decision: 'accept'; points?: number | null; category?: string | null }
  | { decision: 'reject'; reason: string };

export const decideDocument = (id: string, d: DecisionInput) => postJson<RefereeDocument>(`/api/referees/documents/${id}/decide/`, d);

export type NewDocumentInput = { kind: string; title: string; eventDate: string | null; category: string | null; outsideRegion: boolean; file: File };

export function createDocument(d: NewDocumentInput) {
  const form = new FormData();
  form.append('kind', d.kind);
  form.append('title', d.title);
  if (d.eventDate) form.append('event_date', d.eventDate);
  if (d.category) form.append('category', d.category);
  if (d.outsideRegion) form.append('outside_region', 'true');
  form.append('file', d.file);
  return request<RefereeDocument>('/api/referees/me/documents/', { method: 'POST', body: form });
}

export const submitDocument = (id: string) => postJson<RefereeDocument>(`/api/referees/me/documents/${id}/submit/`, {});
export const deleteDocument = (id: string) => request<void>(`/api/referees/me/documents/${id}/`, { method: 'DELETE' });

export const useCatalog = () => useLoad(fetchCatalog, 'catalog');
export const useRegistry = () => useLoad(fetchRegistry, 'registry');
export const useRefereeCard = (id: string) => useLoad(() => fetchRefereeCard(id), id);
export const useDocumentQueue = () => useLoad(fetchQueue, 'queue');
export const useMyReferee = () => useLoad(fetchMyReferee, 'me');

/** Баллы по п. 6.4 Положения о рейтинге — запятая, без лишних нулей: «4,5», «2». */
export const pointsText = (n: number | null) => (n === null ? '—' : String(n).replace('.', ','));

export const STATUS_LABEL: Record<DocumentStatus, string> = {
  draft: 'Черновик',
  submitted: 'На проверке',
  accepted: 'Принят',
  rejected: 'Отклонён',
};

export const day = (iso: string | null) => (iso ? new Date(iso.length === 10 ? iso + 'T12:00' : iso).toLocaleDateString('ru-RU') : '—');

// ── Рейтинг судей ✳ (07.12.2026; TZ.md §7.2, REFEREES.md «Рейтинг судей») — считает сервер, экран показывает ──

export type RatingComponent = 'S1' | 'S2' | 'S3' | 'S4';

export type RefereeRatingRow = {
  id: string;
  name: string;
  avatar: string | null;
  region: string;
  category: string | null;
  s1: number;
  s2: number;
  s3: number;
  s4: number;
  total: number;
  /** В зачёте (п. 6.3.1 Положения): S1 и S2 есть, баллы не менее чем в трёх категориях. */
  counted: boolean;
  /** Место — только у тех, кто в зачёте. */
  place: number | null;
  /** Поданных документов без решения — приходит только комиссии ✳ (08.12.2026). */
  pending?: number;
};

/** Строка журнала начислений: за что, как посчитано, сколько. */
export type RatingLine = {
  component: RatingComponent;
  date: string | null;
  title: string;
  basis: string;
  points: number;
  source: { tournamentId: string } | { documentId: string } | null;
};

export type RefereeRatingCard = RefereeRatingRow & { year: number; lines: RatingLine[] };

export const fetchRefereeRating = (year: number) =>
  request<{ year: number; rows: RefereeRatingRow[] }>(`/api/referees/rating/?year=${year}`, {}, 'Рейтинг судей');
export const fetchRefereeRatingCard = (id: string, year: number) =>
  request<RefereeRatingCard>(`/api/referees/${id}/rating/?year=${year}`, {}, 'Рейтинг судьи');

export const useRefereeRating = (year: number) => useLoad(() => fetchRefereeRating(year), 'rating-' + year);
/** `rev` — перечитать после решения по документу (новая категория сразу даёт S2). */
export const useRefereeRatingCard = (id: string, year: number, rev = 0) => useLoad(() => fetchRefereeRatingCard(id, year), `${id}-${year}-${rev}`);

/** Годы рейтинга для выбора: текущий и два прошлых (Положение действует с 2026 года — раньше не показываем). */
export function ratingYears(now = new Date()): number[] {
  const current = now.getFullYear();
  return [current, current - 1, current - 2].filter((y) => y >= 2026);
}
