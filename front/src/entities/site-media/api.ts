/* Документы и галерея сайта ✳ (03.12.2026, SITE.md «Документы и галерея») — транспорт кабинета администратора
   федерации. Единственное место, где фронт ходит в `/api/site/documents/` и `/api/site/gallery/`. Гостевые
   страницы (`/documents`, `/gallery`) читают базу на сервере и сюда не ходят. Ответы сервера уже в виде
   экрана (camelCase) — типы берутся у сервера. */

import type { AdminDocument } from '@/server/site/documents';
import type { AdminAlbum, AdminPhoto, AdminVideo, TournamentPick } from '@/server/site/gallery';
import type { DocumentCategory } from '@/shared/lib/siteMedia';

export type { AdminDocument, AdminAlbum, AdminPhoto, AdminVideo, TournamentPick };
export type AdminAlbumFull = AdminAlbum & { items: AdminPhoto[] };

/** Отказ сервера: `detail` или первая ошибка поля; поля — для подсветки формы. */
export class MediaRequestError extends Error {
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
    throw new MediaRequestError(typeof body.detail === 'string' ? body.detail : (Object.values(fields)[0] ?? 'Не выполнено (' + res.status + ')'), fields);
  }
  return data as T;
}

const send = <T>(url: string, method: string, body?: unknown) =>
  request<T>(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });

// ── Документы ────────────────────────────────────────────────────────

export type DocumentFields = { title: string; category: DocumentCategory | ''; year: string; publishedOn: string };

const wireDocument = (f: Partial<DocumentFields>) => ({
  ...(f.title !== undefined ? { title: f.title } : {}),
  ...(f.category !== undefined ? { category: f.category } : {}),
  ...(f.year !== undefined ? { year: f.year.trim() || null } : {}),
  ...(f.publishedOn !== undefined ? { published_on: f.publishedOn } : {}),
});

export const fetchDocuments = () => request<AdminDocument[]>('/api/site/documents/');

export async function createDocument(f: DocumentFields, file: File): Promise<AdminDocument> {
  const form = new FormData();
  for (const [k, v] of Object.entries(wireDocument(f))) if (v !== null) form.set(k, String(v));
  form.set('file', file);
  return request<AdminDocument>('/api/site/documents/', { method: 'POST', body: form });
}

export const updateDocument = (id: string, f: Partial<DocumentFields>) => send<AdminDocument>(`/api/site/documents/${id}/`, 'PATCH', wireDocument(f));

export async function replaceDocumentFile(id: string, file: File): Promise<AdminDocument> {
  const form = new FormData();
  form.set('file', file);
  return request<AdminDocument>(`/api/site/documents/${id}/file/`, { method: 'POST', body: form });
}

export const setDocumentPublished = (id: string, published: boolean) => send<AdminDocument>(`/api/site/documents/${id}/publish/`, 'POST', { published });
/** Новый порядок показанных документов (сверху вниз). */
export const orderDocuments = (ids: string[]) => send<AdminDocument[]>('/api/site/documents/order/', 'POST', { ids });
export const deleteDocument = (id: string) => request<null>(`/api/site/documents/${id}/`, { method: 'DELETE' });

// ── Альбомы ──────────────────────────────────────────────────────────

export type AlbumFields = { title: string; eventOn: string; description: string; tournamentId: string | null };

const wireAlbum = (f: Partial<AlbumFields>) => ({
  ...(f.title !== undefined ? { title: f.title } : {}),
  ...(f.eventOn !== undefined ? { event_on: f.eventOn } : {}),
  ...(f.description !== undefined ? { description: f.description } : {}),
  ...(f.tournamentId !== undefined ? { tournament_id: f.tournamentId } : {}),
});

export const fetchAlbums = () => request<AdminAlbum[]>('/api/site/gallery/albums/');
export const fetchAlbum = (id: string) => request<AdminAlbumFull>(`/api/site/gallery/albums/${id}/`);
export const createAlbum = (f: AlbumFields) => send<AdminAlbumFull>('/api/site/gallery/albums/', 'POST', wireAlbum(f));
export const updateAlbum = (id: string, f: Partial<AlbumFields>) => send<AdminAlbumFull>(`/api/site/gallery/albums/${id}/`, 'PATCH', wireAlbum(f));
export const setAlbumCover = (id: string, photoId: string) => send<AdminAlbumFull>(`/api/site/gallery/albums/${id}/`, 'PATCH', { cover_photo_id: photoId });
export const setAlbumPublished = (id: string, published: boolean) => send<AdminAlbumFull>(`/api/site/gallery/albums/${id}/publish/`, 'POST', { published });
export const deleteAlbum = (id: string) => request<null>(`/api/site/gallery/albums/${id}/`, { method: 'DELETE' });
export const reorderPhotos = (id: string, ids: string[]) => send<AdminAlbumFull>(`/api/site/gallery/albums/${id}/order/`, 'POST', { ids });

/** Одно фото за запрос — экран шлёт выбранные по очереди. */
export async function uploadPhoto(albumId: string, file: File): Promise<{ id: string }> {
  const form = new FormData();
  form.set('image', file);
  return request<{ id: string }>(`/api/site/gallery/albums/${albumId}/photos/`, { method: 'POST', body: form });
}

export const updatePhoto = (id: string, f: { caption?: string; downloadable?: boolean }) => send<{ id: string }>(`/api/site/gallery/photos/${id}/`, 'PATCH', f);
export const deletePhoto = (id: string) => request<null>(`/api/site/gallery/photos/${id}/`, { method: 'DELETE' });

// ── Видео ────────────────────────────────────────────────────────────

export type VideoFields = { url: string; title: string; publishedOn: string; isLive: boolean; tournamentId: string | null };

const wireVideo = (f: Partial<VideoFields>) => ({
  ...(f.url !== undefined ? { url: f.url } : {}),
  ...(f.title !== undefined ? { title: f.title } : {}),
  ...(f.publishedOn !== undefined ? { published_on: f.publishedOn } : {}),
  ...(f.isLive !== undefined ? { is_live: f.isLive } : {}),
  ...(f.tournamentId !== undefined ? { tournament_id: f.tournamentId } : {}),
});

export const fetchVideos = () => request<AdminVideo[]>('/api/site/gallery/videos/');
export const createVideo = (f: VideoFields) => send<AdminVideo>('/api/site/gallery/videos/', 'POST', wireVideo(f));
export const updateVideo = (id: string, f: Partial<VideoFields>) => send<AdminVideo>(`/api/site/gallery/videos/${id}/`, 'PATCH', wireVideo(f));
export const setVideoPublished = (id: string, published: boolean) => send<AdminVideo>(`/api/site/gallery/videos/${id}/publish/`, 'POST', { published });
export const deleteVideo = (id: string) => request<null>(`/api/site/gallery/videos/${id}/`, { method: 'DELETE' });

/** Опубликованные турниры для привязки альбома и видео. */
export const fetchTournamentPicks = () => request<TournamentPick[]>('/api/site/gallery/tournaments/');
