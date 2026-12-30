import 'server-only';

import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { and, asc, count, desc, eq, ilike, inArray, isNull, max, ne, or } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteAlbum, sitePhoto, siteVideo, tournamentsTournament } from '../db/schema';
import type { User } from '../auth/session';
import { actingRole, audit, type Change } from '../audit/log';
import { SITE_ROLES } from '../users/admin';
import { localDateOf } from '../http/drf';
import { latestOf, overlay, type Snapshot } from '../tournaments/publication';
import { parseYoutubeId } from '../../shared/lib/siteMedia';
import { slugify } from './news';

/* Галерея сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Галерея»: фото, видео, альбомы мероприятий, ролики YouTube,
   скачивание официальных фото при наличии разрешения; главная — «фото и медиа материалы», «видео трансляции с
   официального youtube канала»; SITE.md «Документы и галерея»).

   - **Альбом** — мероприятие: название, дата, описание, по желанию — турнир платформы (тогда альбом виден и на
     странице соревнования). Адрес `/gallery/<slug>`: slug — из названия один раз при заведении, как у новостей.
     Новый альбом — черновик; опубликовать можно только альбом с фото (пустой гостю нечего показать).
   - **Фото** — файл, подпись, «можно скачать» (ТЗ: «скачивание … при наличии разрешения» — по умолчанию нельзя:
     право на снимок у федерации или фотографа, разрешение даёт администратор), порядок. Обложка альбома — адрес
     одного из его фото; первое загруженное становится обложкой само, удалили обложку — ею становится первое
     оставшееся.
   - **Видео** — ролик YouTube по id (ссылку любого вида разбирает `parseYoutubeId`), название, дата, отметка
     «трансляция», по желанию — турнир. Своих видеофайлов сайт не хранит: их место — канал федерации.
   - Опубликовал, снял, удалил — строка журнала действий в той же транзакции. */

export type AlbumRow = typeof siteAlbum.$inferSelect;
export type PhotoRow = typeof sitePhoto.$inferSelect;
export type VideoRow = typeof siteVideo.$inferSelect;

export class GalleryError extends Error {
  constructor(public readonly errors: Record<string, string[]>) {
    super(Object.values(errors)[0]?.[0] ?? 'Ошибка');
  }
}

/** Где лежат загруженные фото в хранилище; отдаются `/media/site/gallery/…` без входа. */
export const PHOTO_DIR = 'site/gallery';
/** Наш предел, подлежит утверждению: снимок фотоаппарата в JPEG помещается, RAW — нет. */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const PHOTO_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z'));
const isId = (v: string) => /^[0-9a-f-]{36}$/i.test(v);
const now = () => new Date().toISOString();

/** Снимок годится? По расширению и по первым байтам (JPEG `FF D8 FF`, PNG `89 50 4E 47`, WebP `RIFF…WEBP`). */
export function checkPhotoFile(name: string, data: Uint8Array): string | null {
  const ext = path.extname(name).toLowerCase();
  if (!PHOTO_EXT.has(ext)) return 'Фото — JPG, PNG или WebP.';
  if (data.length > MAX_PHOTO_BYTES) return 'Фото — не больше 10 МБ.';
  const jpeg = data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  const png = data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47;
  const webp = String.fromCharCode(...data.slice(0, 4)) === 'RIFF' && String.fromCharCode(...data.slice(8, 12)) === 'WEBP';
  return jpeg || png || webp ? null : 'Файл не похож на снимок.';
}

/** Загруженное — из хранилища, перенесённое со старого сайта — его адресом. */
export const imageUrl = (image: string) => (!image ? null : /^https?:\/\//i.test(image) ? image : `/media/${image}`);
export const isStoredImage = (image: string) => !!image && !/^https?:\/\//i.test(image);

// ── Турнир ───────────────────────────────────────────────────────────

/** Турнир для привязки — только опубликованный: черновик гостю не показывается, ссылка на него вела бы в 404. */
async function publishedTournament(x: Exec, id: unknown): Promise<string | null | undefined> {
  if (id === null || id === '') return null;
  if (typeof id !== 'string' || !isId(id)) return undefined;
  return (await latestOf(x, [id])).has(id) ? id : undefined;
}

export type TournamentPick = { id: string; name: string; startsOn: string | null };

/** Опубликованные турниры для выбора: новые первыми, поиск по названию (в опубликованном виде). */
export async function tournamentPicks(x: Exec, q = ''): Promise<TournamentPick[]> {
  const all = await x.select().from(tournamentsTournament).where(isNull(tournamentsTournament.eventId)).orderBy(desc(tournamentsTournament.startsAt), asc(tournamentsTournament.name));
  const pubs = await latestOf(x, all.map((t) => t.id));
  const needle = q.trim().toLowerCase();
  return all.flatMap((t) => {
    const p = pubs.get(t.id);
    if (!p) return [];
    const o = overlay(t, p.data as Snapshot);
    return !needle || o.name.toLowerCase().includes(needle) ? [{ id: o.id, name: o.name, startsOn: localDateOf(o.startsAt) }] : [];
  });
}

async function tournamentNames(x: Exec, ids: (string | null)[]): Promise<Map<string, string>> {
  const list = [...new Set(ids.filter((i): i is string => !!i))];
  if (!list.length) return new Map();
  const rows = await x.select().from(tournamentsTournament).where(inArray(tournamentsTournament.id, list));
  const pubs = await latestOf(x, list);
  return new Map(rows.flatMap((t) => {
    const p = pubs.get(t.id);
    return p ? [[t.id, overlay(t, p.data as Snapshot).name] as const] : [];
  }));
}

// ── Альбом ───────────────────────────────────────────────────────────

export type AlbumInput = { title: string; eventOn: string; description: string; tournamentId: string | null };

async function cleanAlbum(x: Exec, data: Record<string, unknown>, partial: boolean): Promise<Partial<AlbumInput>> {
  const errors: Record<string, string[]> = {};
  const out: Partial<AlbumInput> = {};
  const has = (k: string) => k in data && data[k] !== undefined;
  if (has('title') || !partial) {
    const title = String(data.title ?? '').replace(/\s+/g, ' ').trim();
    if (!title) errors.title = ['Укажите название.'];
    else if (title.length > 500) errors.title = ['Название — не длиннее 500 знаков.'];
    else out.title = title;
  }
  if (has('event_on') || !partial) {
    if (!isDate(data.event_on)) errors.event_on = ['Укажите дату.'];
    else out.eventOn = data.event_on;
  }
  if (has('description')) {
    const d = String(data.description ?? '').trim();
    if (d.length > 5000) errors.description = ['Описание — не длиннее 5000 знаков.'];
    else out.description = d;
  }
  if (has('tournament_id')) {
    const t = await publishedTournament(x, data.tournament_id);
    if (t === undefined) errors.tournament_id = ['Турнир не найден среди опубликованных.'];
    else out.tournamentId = t;
  }
  if (Object.keys(errors).length) throw new GalleryError(errors);
  return out;
}

async function uniqueAlbumSlug(x: Exec, base: string): Promise<string> {
  const taken = new Set((await x.select({ slug: siteAlbum.slug }).from(siteAlbum).where(or(eq(siteAlbum.slug, base), ilike(siteAlbum.slug, `${base}-%`)))).map((r) => r.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

type AlbumAction = 'album_published' | 'album_unpublished' | 'album_deleted';
type VideoAction = 'video_published' | 'video_unpublished' | 'video_deleted';
const log = async (x: Exec, user: User, action: AlbumAction | VideoAction, object: { type: string; id: string; label: string }, details: Change[] = []) =>
  audit(x, { actor: user, role: await actingRole(x, user, SITE_ROLES), action, object, details });
const albumObject = (a: AlbumRow) => ({ type: 'site_album', id: a.id, label: a.title });
const videoObject = (v: VideoRow) => ({ type: 'site_video', id: v.id, label: v.title });

export async function createAlbum(x: Exec, data: Record<string, unknown>): Promise<AlbumRow> {
  const v = (await cleanAlbum(x, data, false)) as AlbumInput;
  const slug = await uniqueAlbumSlug(x, slugify(v.title).replace(/^news$/, 'album'));
  const [row] = await x.insert(siteAlbum).values({
    id: randomUUID(), slug, title: v.title, eventOn: v.eventOn, description: v.description ?? '', tournamentId: v.tournamentId ?? null, isPublished: false,
  }).returning();
  return row;
}

export async function updateAlbum(x: Exec, row: AlbumRow, data: Record<string, unknown>): Promise<AlbumRow> {
  const v = await cleanAlbum(x, data, true);
  const set: Partial<AlbumRow> = { ...v };
  // Обложка — только одно из фото этого альбома.
  if (typeof data.cover_photo_id === 'string') {
    const photo = await photoRow(x, data.cover_photo_id);
    if (!photo || photo.albumId !== row.id) throw new GalleryError({ cover_photo_id: ['Фото не из этого альбома.'] });
    set.cover = photo.image;
  }
  if (!Object.keys(set).length) return row;
  const [saved] = await x.update(siteAlbum).set({ ...set, updatedAt: now() }).where(eq(siteAlbum.id, row.id)).returning();
  return saved;
}

export async function setAlbumPublished(x: Exec, user: User, row: AlbumRow, on: boolean): Promise<AlbumRow> {
  if (row.isPublished === on) return row;
  if (on) {
    const [{ n }] = await x.select({ n: count() }).from(sitePhoto).where(eq(sitePhoto.albumId, row.id));
    if (!n) throw new GalleryError({ photos: ['Добавьте хотя бы одно фото.'] });
  }
  const [saved] = await x.update(siteAlbum).set({ isPublished: on, updatedAt: now() }).where(eq(siteAlbum.id, row.id)).returning();
  await log(x, user, on ? 'album_published' : 'album_unpublished', albumObject(saved), [{ label: 'Дата', before: null, after: saved.eventOn.split('-').reverse().join('.') }]);
  return saved;
}

/** Удалить альбом с фото; возвращает файлы хранилища, которые после транзакции надо стереть. */
export async function deleteAlbum(x: Exec, user: User, row: AlbumRow): Promise<string[]> {
  const photos = await x.select({ image: sitePhoto.image }).from(sitePhoto).where(eq(sitePhoto.albumId, row.id));
  await x.delete(siteAlbum).where(eq(siteAlbum.id, row.id));
  await log(x, user, 'album_deleted', albumObject(row), [{ label: 'Фото', before: String(photos.length), after: null }]);
  return photos.map((p) => p.image).filter(isStoredImage);
}

export const albumRow = async (x: Exec, id: string): Promise<AlbumRow | null> =>
  isId(id) ? ((await x.select().from(siteAlbum).where(eq(siteAlbum.id, id)))[0] ?? null) : null;

// ── Фото ─────────────────────────────────────────────────────────────

export const photoRow = async (x: Exec, id: string): Promise<PhotoRow | null> =>
  isId(id) ? ((await x.select().from(sitePhoto).where(eq(sitePhoto.id, id)))[0] ?? null) : null;

/** Фото в конец альбома; у альбома без обложки оно становится обложкой. */
export async function addPhoto(x: Exec, album: AlbumRow, image: string, caption = ''): Promise<PhotoRow> {
  const [{ last }] = await x.select({ last: max(sitePhoto.sort) }).from(sitePhoto).where(eq(sitePhoto.albumId, album.id));
  const [photo] = await x.insert(sitePhoto).values({ id: randomUUID(), albumId: album.id, image, caption: caption.slice(0, 500), sort: (last ?? -1) + 1 }).returning();
  if (!album.cover) await x.update(siteAlbum).set({ cover: image, updatedAt: now() }).where(eq(siteAlbum.id, album.id));
  return photo;
}

export async function updatePhoto(x: Exec, photo: PhotoRow, data: Record<string, unknown>): Promise<PhotoRow> {
  const set: Partial<PhotoRow> = {};
  if ('caption' in data) {
    const c = String(data.caption ?? '').replace(/\s+/g, ' ').trim();
    if (c.length > 500) throw new GalleryError({ caption: ['Подпись — не длиннее 500 знаков.'] });
    set.caption = c;
  }
  if ('downloadable' in data) {
    if (typeof data.downloadable !== 'boolean') throw new GalleryError({ downloadable: ['Укажите true или false.'] });
    set.downloadable = data.downloadable;
  }
  if (!Object.keys(set).length) return photo;
  const [saved] = await x.update(sitePhoto).set(set).where(eq(sitePhoto.id, photo.id)).returning();
  return saved;
}

/** Удалить фото; было обложкой — обложка переходит к первому оставшемуся. Возвращает файл для стирания. */
export async function deletePhoto(x: Exec, photo: PhotoRow): Promise<string | null> {
  await x.delete(sitePhoto).where(eq(sitePhoto.id, photo.id));
  const album = await albumRow(x, photo.albumId);
  if (album && album.cover === photo.image) {
    const [next] = await x.select().from(sitePhoto).where(eq(sitePhoto.albumId, album.id)).orderBy(asc(sitePhoto.sort), asc(sitePhoto.createdAt)).limit(1);
    await x.update(siteAlbum).set({ cover: next?.image ?? '', updatedAt: now() }).where(eq(siteAlbum.id, album.id));
  }
  // Тот же файл может стоять в другом фото (перенос со старого сайта) — тогда не стираем.
  const [{ n }] = await x.select({ n: count() }).from(sitePhoto).where(eq(sitePhoto.image, photo.image));
  return isStoredImage(photo.image) && !n ? photo.image : null;
}

/** Новый порядок фото: присланные id — по порядку; чужие и пропущенные id — ошибка. */
export async function reorderPhotos(x: Exec, album: AlbumRow, ids: unknown): Promise<void> {
  const current = (await x.select({ id: sitePhoto.id }).from(sitePhoto).where(eq(sitePhoto.albumId, album.id))).map((r) => r.id);
  if (!Array.isArray(ids) || ids.length !== current.length || new Set(ids).size !== ids.length || !ids.every((i) => current.includes(i))) {
    throw new GalleryError({ ids: ['Пришёл не тот список фото альбома.'] });
  }
  for (const [i, id] of (ids as string[]).entries()) await x.update(sitePhoto).set({ sort: i }).where(eq(sitePhoto.id, id));
}

// ── Видео ────────────────────────────────────────────────────────────

export type VideoInput = { title: string; youtubeId: string; publishedOn: string; isLive: boolean; tournamentId: string | null };

async function cleanVideo(x: Exec, data: Record<string, unknown>, partial: boolean): Promise<Partial<VideoInput>> {
  const errors: Record<string, string[]> = {};
  const out: Partial<VideoInput> = {};
  const has = (k: string) => k in data && data[k] !== undefined;
  if (has('url') || !partial) {
    const id = parseYoutubeId(String(data.url ?? ''));
    if (!id) errors.url = ['Нужна ссылка на ролик YouTube.'];
    else out.youtubeId = id;
  }
  if (has('title') || !partial) {
    const title = String(data.title ?? '').replace(/\s+/g, ' ').trim();
    if (!title) errors.title = ['Укажите название.'];
    else if (title.length > 500) errors.title = ['Название — не длиннее 500 знаков.'];
    else out.title = title;
  }
  if (has('published_on') || !partial) {
    if (!isDate(data.published_on)) errors.published_on = ['Укажите дату.'];
    else out.publishedOn = data.published_on;
  }
  if (has('is_live')) {
    if (typeof data.is_live !== 'boolean') errors.is_live = ['Укажите true или false.'];
    else out.isLive = data.is_live;
  }
  if (has('tournament_id')) {
    const t = await publishedTournament(x, data.tournament_id);
    if (t === undefined) errors.tournament_id = ['Турнир не найден среди опубликованных.'];
    else out.tournamentId = t;
  }
  if (Object.keys(errors).length) throw new GalleryError(errors);
  return out;
}

/** Новое видео — черновик. */
export async function createVideo(x: Exec, data: Record<string, unknown>): Promise<VideoRow> {
  const v = (await cleanVideo(x, data, false)) as VideoInput;
  const [row] = await x.insert(siteVideo).values({
    id: randomUUID(), title: v.title, youtubeId: v.youtubeId, publishedOn: v.publishedOn, isLive: v.isLive ?? false, tournamentId: v.tournamentId ?? null, isPublished: false,
  }).returning();
  return row;
}

export async function updateVideo(x: Exec, row: VideoRow, data: Record<string, unknown>): Promise<VideoRow> {
  const v = await cleanVideo(x, data, true);
  if (!Object.keys(v).length) return row;
  const [saved] = await x.update(siteVideo).set({ ...v, updatedAt: now() }).where(eq(siteVideo.id, row.id)).returning();
  return saved;
}

export async function setVideoPublished(x: Exec, user: User, row: VideoRow, on: boolean): Promise<VideoRow> {
  if (row.isPublished === on) return row;
  const [saved] = await x.update(siteVideo).set({ isPublished: on, updatedAt: now() }).where(eq(siteVideo.id, row.id)).returning();
  await log(x, user, on ? 'video_published' : 'video_unpublished', videoObject(saved), [{ label: 'Ролик', before: null, after: saved.youtubeId }]);
  return saved;
}

export async function deleteVideo(x: Exec, user: User, row: VideoRow) {
  await x.delete(siteVideo).where(eq(siteVideo.id, row.id));
  await log(x, user, 'video_deleted', videoObject(row), row.isPublished ? [{ label: 'Состояние', before: 'опубликовано', after: null }] : []);
}

export const videoRow = async (x: Exec, id: string): Promise<VideoRow | null> =>
  isId(id) ? ((await x.select().from(siteVideo).where(eq(siteVideo.id, id)))[0] ?? null) : null;

// ── Чтение ───────────────────────────────────────────────────────────

export type AlbumCard = { slug: string; title: string; eventOn: string; cover: string | null; photos: number };
export type PhotoItem = { id: string; url: string; caption: string; downloadable: boolean };
export type AlbumPage = AlbumCard & { description: string; tournament: { id: string; name: string } | null; items: PhotoItem[] };
export type VideoCard = { id: string; youtubeId: string; title: string; publishedOn: string; isLive: boolean; tournament: { id: string; name: string } | null };

const photoItem = (p: PhotoRow): PhotoItem => ({ id: p.id, url: imageUrl(p.image)!, caption: p.caption, downloadable: p.downloadable });
const albumOrder = [desc(siteAlbum.eventOn), desc(siteAlbum.createdAt), desc(siteAlbum.id)];
const videoOrder = [desc(siteVideo.publishedOn), desc(siteVideo.createdAt), desc(siteVideo.id)];
/** Гостю — опубликованный альбом с обложкой (без фото альбома не бывает: удалили все — обложка пустая). */
const shownAlbum = and(eq(siteAlbum.isPublished, true), ne(siteAlbum.cover, ''));

async function albumCards(x: Exec, rows: AlbumRow[]): Promise<AlbumCard[]> {
  const ids = rows.map((r) => r.id);
  const counts = ids.length
    ? await x.select({ album: sitePhoto.albumId, n: count() }).from(sitePhoto).where(inArray(sitePhoto.albumId, ids)).groupBy(sitePhoto.albumId)
    : [];
  const n = new Map(counts.map((c) => [c.album, c.n]));
  return rows.map((a) => ({ slug: a.slug, title: a.title, eventOn: a.eventOn, cover: imageUrl(a.cover), photos: n.get(a.id) ?? 0 }));
}

async function videoCards(x: Exec, rows: VideoRow[]): Promise<VideoCard[]> {
  const names = await tournamentNames(x, rows.map((r) => r.tournamentId));
  return rows.map((v) => ({
    id: v.id, youtubeId: v.youtubeId, title: v.title, publishedOn: v.publishedOn, isLive: v.isLive,
    tournament: v.tournamentId && names.has(v.tournamentId) ? { id: v.tournamentId, name: names.get(v.tournamentId)! } : null,
  }));
}

/** Альбомы галереи сайта: новые первыми по дате мероприятия. */
export async function galleryAlbums(x: Exec, query: { page: number; pageSize: number }) {
  const [{ n }] = await x.select({ n: count() }).from(siteAlbum).where(shownAlbum);
  const rows = await x.select().from(siteAlbum).where(shownAlbum).orderBy(...albumOrder).limit(query.pageSize).offset((query.page - 1) * query.pageSize);
  return { count: n, results: await albumCards(x, rows) };
}

/** Страница альбома: только опубликованный; фото — в заданном порядке. */
export async function albumPage(x: Exec, slug: string): Promise<AlbumPage | null> {
  const [a] = await x.select().from(siteAlbum).where(and(eq(siteAlbum.slug, slug), shownAlbum));
  if (!a) return null;
  const photos = await x.select().from(sitePhoto).where(eq(sitePhoto.albumId, a.id)).orderBy(asc(sitePhoto.sort), asc(sitePhoto.createdAt), asc(sitePhoto.id));
  const names = await tournamentNames(x, [a.tournamentId]);
  const [card] = await albumCards(x, [a]);
  return {
    ...card, description: a.description, items: photos.map(photoItem),
    tournament: a.tournamentId && names.has(a.tournamentId) ? { id: a.tournamentId, name: names.get(a.tournamentId)! } : null,
  };
}

/** Трансляции столов ✳ (14.12.2026, просьба владельца продукта): опубликованные видео с отметкой «трансляция», новые
 *  первыми — полоса «Трансляции» во вкладке «Новости» спортсмена. Стол — в названии видео («Стол 1»): своего поля стола у
 *  видео нет, трансляцию заводят в «Галерее» сайта, как любое видео. */
export async function liveStreams(x: Exec, limit = 12): Promise<VideoCard[]> {
  return videoCards(x, await x.select().from(siteVideo).where(and(eq(siteVideo.isPublished, true), eq(siteVideo.isLive, true))).orderBy(...videoOrder).limit(limit));
}

/** Видео сайта: новые первыми. */
export async function galleryVideos(x: Exec, limit = 60): Promise<VideoCard[]> {
  return videoCards(x, await x.select().from(siteVideo).where(eq(siteVideo.isPublished, true)).orderBy(...videoOrder).limit(limit));
}

/** Альбомы турнира — для страницы соревнования (часть «Соревнования» сайта): опубликованные, новые первыми. */
export async function albumsOfTournament(x: Exec, tournamentId: string): Promise<AlbumCard[]> {
  if (!isId(tournamentId)) return [];
  return albumCards(x, await x.select().from(siteAlbum).where(and(shownAlbum, eq(siteAlbum.tournamentId, tournamentId))).orderBy(...albumOrder));
}

/** Видео и трансляции турнира — для страницы соревнования: опубликованные, трансляции первыми, потом новые. */
export async function videosOfTournament(x: Exec, tournamentId: string): Promise<VideoCard[]> {
  if (!isId(tournamentId)) return [];
  const rows = await x.select().from(siteVideo).where(and(eq(siteVideo.isPublished, true), eq(siteVideo.tournamentId, tournamentId)))
    .orderBy(desc(siteVideo.isLive), ...videoOrder);
  return videoCards(x, rows);
}

// ── Кабинет ──────────────────────────────────────────────────────────

export type AdminAlbum = {
  id: string; slug: string; title: string; eventOn: string; description: string; cover: string | null; isPublished: boolean;
  tournament: { id: string; name: string } | null; photos: number; source: string; updatedAt: string;
};
export type AdminPhoto = PhotoItem & { image: string; sort: number; isCover: boolean };
export type AdminVideo = VideoCard & { isPublished: boolean };

async function adminAlbums_(x: Exec, rows: AlbumRow[]): Promise<AdminAlbum[]> {
  const cards = await albumCards(x, rows);
  const names = await tournamentNames(x, rows.map((r) => r.tournamentId));
  return rows.map((a, i) => ({
    id: a.id, slug: a.slug, title: a.title, eventOn: a.eventOn, description: a.description, cover: cards[i].cover, isPublished: a.isPublished,
    tournament: a.tournamentId ? { id: a.tournamentId, name: names.get(a.tournamentId) ?? '' } : null,
    photos: cards[i].photos, source: a.source, updatedAt: new Date(a.updatedAt).toISOString(),
  }));
}

/** Все альбомы, включая черновики, — новые первыми. */
export const adminAlbums = async (x: Exec) => adminAlbums_(x, await x.select().from(siteAlbum).orderBy(...albumOrder));

/** Альбом для редактора: поля и фото в порядке показа. */
export async function adminAlbum(x: Exec, row: AlbumRow) {
  const [album] = await adminAlbums_(x, [row]);
  const photos = await x.select().from(sitePhoto).where(eq(sitePhoto.albumId, row.id)).orderBy(asc(sitePhoto.sort), asc(sitePhoto.createdAt), asc(sitePhoto.id));
  return { ...album, items: photos.map((p): AdminPhoto => ({ ...photoItem(p), image: p.image, sort: p.sort, isCover: p.image === row.cover })) };
}

export async function adminVideos(x: Exec): Promise<AdminVideo[]> {
  const rows = await x.select().from(siteVideo).orderBy(...videoOrder);
  const cards = await videoCards(x, rows);
  return cards.map((c, i) => ({ ...c, isPublished: rows[i].isPublished, tournament: rows[i].tournamentId ? (c.tournament ?? { id: rows[i].tournamentId!, name: '' }) : null }));
}

export const adminVideo = async (x: Exec, row: VideoRow): Promise<AdminVideo> => {
  const [c] = await videoCards(x, [row]);
  return { ...c, isPublished: row.isPublished };
};
