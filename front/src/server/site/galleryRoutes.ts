import 'server-only';

import { db, type Exec } from '../db/client';
import { siteAdminOnly } from '../users/admin';
import { json, noContent, notFound, readData } from '../http/drf';
import { remove, save } from '../files/storage';
import { refreshLanding } from './landing';
import {
  addPhoto,
  adminAlbum,
  adminAlbums,
  adminVideo,
  adminVideos,
  albumRow,
  checkPhotoFile,
  createAlbum,
  createVideo,
  deleteAlbum,
  deletePhoto,
  deleteVideo,
  GalleryError,
  PHOTO_DIR,
  photoRow,
  reorderPhotos,
  setAlbumPublished,
  setVideoPublished,
  tournamentPicks,
  updateAlbum,
  updatePhoto,
  updateVideo,
  videoRow,
} from './gallery';

/* Ручки галереи сайта ✳ (03.12.2026, SITE.md «Документы и галерея»). Только администратору федерации; гостевые
   страницы `/gallery` читают базу на сервере. Фото загружаются по одному за запрос: так большой альбом не
   упирается в предел тела запроса, а экран показывает, сколько уже ушло. */

type IdCtx = { params: Promise<{ id: string }> };

const failed = (e: unknown) => {
  if (e instanceof GalleryError) return json(e.errors, { status: 400 });
  throw e;
};

const tx = <T>(run: (x: Exec) => Promise<T>) => db().transaction((raw) => run(raw as unknown as Exec));

/** Действие над опубликованным видно на главной — пересобрать её. */
const touched = (published: boolean) => {
  if (published) refreshLanding();
};

// ── Альбомы ──────────────────────────────────────────────────────────

/** GET /api/site/gallery/albums/ — все альбомы. */
export const albumListRoute = siteAdminOnly(async () => json(await adminAlbums(db())));

/** POST /api/site/gallery/albums/ — новый альбом (черновик). */
export const albumCreateRoute = siteAdminOnly(async (request) => {
  try {
    const row = await createAlbum(db(), await readData(request));
    return json(await adminAlbum(db(), row), { status: 201 });
  } catch (e) {
    return failed(e);
  }
});

/** GET /api/site/gallery/albums/<id>/ — альбом с фото. */
export const albumDetailRoute = siteAdminOnly<IdCtx>(async (_request, { params }) => {
  const row = await albumRow(db(), (await params).id);
  return row ? json(await adminAlbum(db(), row)) : notFound();
});

/** PATCH /api/site/gallery/albums/<id>/ — название, дата, описание, турнир, обложка (`cover_photo_id`). */
export const albumUpdateRoute = siteAdminOnly<IdCtx>(async (request, { params }) => {
  const row = await albumRow(db(), (await params).id);
  if (!row) return notFound();
  try {
    const saved = await updateAlbum(db(), row, await readData(request));
    touched(saved.isPublished);
    return json(await adminAlbum(db(), saved));
  } catch (e) {
    return failed(e);
  }
});

/** DELETE /api/site/gallery/albums/<id>/ — альбом со всеми фото. */
export const albumDeleteRoute = siteAdminOnly<IdCtx>(async (_request, { params }, user) => {
  const row = await albumRow(db(), (await params).id);
  if (!row) return notFound();
  const files = await tx((x) => deleteAlbum(x, user, row));
  await Promise.all(files.map((f) => remove(f)));
  touched(row.isPublished);
  return noContent();
});

/** POST /api/site/gallery/albums/<id>/publish/ `{published}`. */
export const albumPublishRoute = siteAdminOnly<IdCtx>(async (request, { params }, user) => {
  const row = await albumRow(db(), (await params).id);
  if (!row) return notFound();
  const on = (await readData(request)).published;
  if (typeof on !== 'boolean') return json({ published: ['Укажите true или false.'] }, { status: 400 });
  try {
    const saved = await tx((x) => setAlbumPublished(x, user, row, on));
    refreshLanding();
    return json(await adminAlbum(db(), saved));
  } catch (e) {
    return failed(e);
  }
});

/** POST /api/site/gallery/albums/<id>/photos/ (форма: `image`, по желанию `caption`) — одно фото в конец. */
export const photoUploadRoute = siteAdminOnly<IdCtx>(async (request, { params }) => {
  const album = await albumRow(db(), (await params).id);
  if (!album) return notFound();
  const form = await request.formData().then((f) => f, () => null);
  const file = form?.get('image');
  if (!(file instanceof File)) return json({ image: ['Файл не передан.'] }, { status: 400 });
  const data = new Uint8Array(await file.arrayBuffer());
  const problem = checkPhotoFile(file.name, data);
  if (problem) return json({ image: [problem] }, { status: 400 });
  const name = await save(PHOTO_DIR, file.name, data);
  const caption = typeof form?.get('caption') === 'string' ? String(form.get('caption')) : '';
  const photo = await addPhoto(db(), album, name, caption);
  touched(album.isPublished);
  return json({ id: photo.id }, { status: 201 });
});

/** POST /api/site/gallery/albums/<id>/order/ `{ids: [...]}` — порядок фото. */
export const photoOrderRoute = siteAdminOnly<IdCtx>(async (request, { params }) => {
  const album = await albumRow(db(), (await params).id);
  if (!album) return notFound();
  try {
    await tx(async (x) => reorderPhotos(x, album, (await readData(request)).ids));
    touched(album.isPublished);
    return json(await adminAlbum(db(), album));
  } catch (e) {
    return failed(e);
  }
});

/** PATCH /api/site/gallery/photos/<id>/ — подпись, «можно скачать». */
export const photoUpdateRoute = siteAdminOnly<IdCtx>(async (request, { params }) => {
  const photo = await photoRow(db(), (await params).id);
  if (!photo) return notFound();
  try {
    const saved = await updatePhoto(db(), photo, await readData(request));
    return json({ id: saved.id, caption: saved.caption, downloadable: saved.downloadable });
  } catch (e) {
    return failed(e);
  }
});

/** DELETE /api/site/gallery/photos/<id>/. */
export const photoDeleteRoute = siteAdminOnly<IdCtx>(async (_request, { params }) => {
  const photo = await photoRow(db(), (await params).id);
  if (!photo) return notFound();
  const file = await tx((x) => deletePhoto(x, photo));
  if (file) await remove(file);
  refreshLanding();
  return noContent();
});

// ── Видео ────────────────────────────────────────────────────────────

/** GET /api/site/gallery/videos/ — все видео. */
export const videoListRoute = siteAdminOnly(async () => json(await adminVideos(db())));

/** POST /api/site/gallery/videos/ `{url, title, published_on, is_live, tournament_id}` — черновик. */
export const videoCreateRoute = siteAdminOnly(async (request) => {
  try {
    return json(await adminVideo(db(), await createVideo(db(), await readData(request))), { status: 201 });
  } catch (e) {
    return failed(e);
  }
});

export const videoUpdateRoute = siteAdminOnly<IdCtx>(async (request, { params }) => {
  const row = await videoRow(db(), (await params).id);
  if (!row) return notFound();
  try {
    const saved = await updateVideo(db(), row, await readData(request));
    touched(saved.isPublished);
    return json(await adminVideo(db(), saved));
  } catch (e) {
    return failed(e);
  }
});

export const videoDeleteRoute = siteAdminOnly<IdCtx>(async (_request, { params }, user) => {
  const row = await videoRow(db(), (await params).id);
  if (!row) return notFound();
  await tx((x) => deleteVideo(x, user, row));
  touched(row.isPublished);
  return noContent();
});

export const videoPublishRoute = siteAdminOnly<IdCtx>(async (request, { params }, user) => {
  const row = await videoRow(db(), (await params).id);
  if (!row) return notFound();
  const on = (await readData(request)).published;
  if (typeof on !== 'boolean') return json({ published: ['Укажите true или false.'] }, { status: 400 });
  const saved = await tx((x) => setVideoPublished(x, user, row, on));
  refreshLanding();
  return json(await adminVideo(db(), saved));
});

/** GET /api/site/gallery/tournaments/?q= — опубликованные турниры для привязки (до 50). */
export const tournamentPickRoute = siteAdminOnly(async (request) => {
  const q = new URL(request.url).searchParams.get('q') ?? '';
  return json((await tournamentPicks(db(), q)).slice(0, 50));
});
