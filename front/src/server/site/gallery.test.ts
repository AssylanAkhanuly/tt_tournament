import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { desc } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';

import { issue } from '../auth/jwt';
import { db } from '../db/client';
import { auditEntry } from '../db/schema';
import { withTestDatabase } from '../testing/db';
import { cookieHeader, makeUser } from '../testing/factories';
import { callJson } from '../testing/http';
import { RATING_TABLES } from '../testing/rating';
import * as core from '../tournaments/core';
import { parseYoutubeId } from '../../shared/lib/siteMedia';
import { albumPage, albumsOfTournament, checkPhotoFile, galleryAlbums, galleryVideos, videosOfTournament } from './gallery';
import * as routes from './galleryRoutes';
import { mediaBlock } from './mediaBlock';

/* Галерея сайта ✳ (03.12.2026, gallery.ts, galleryRoutes.ts, mediaBlock.ts; SITE.md «Документы и галерея»). */

withTestDatabase([...RATING_TABLES, 'tournaments_tournamenttable', 'clubs_club', 'clubs_clubtable', 'tournaments_tournamenttemplate', 'site_album', 'site_photo', 'site_video', 'audit_entry']);

beforeAll(() => {
  process.env.MEDIA_ROOT = mkdtempSync(path.join(tmpdir(), 'site-gallery-'));
});

/** PNG 2 × 2 — настоящий снимок. */
const PNG = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGNgYGD4z8DAwMDAwMDAAAANAAH/kzv9AAAAAElFTkSuQmCC', 'base64'));

type Handler = (request: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

async function upload(user: string, albumId: string, name = 'a.png', data = PNG) {
  const form = new FormData();
  form.set('image', new File([data as BlobPart], name));
  const jar = { access_token: await issue(user, 'access') };
  const r = await (routes.photoUploadRoute as unknown as Handler)(new Request('http://test/api/x/', { method: 'POST', headers: { Cookie: cookieHeader(jar) }, body: form }), { params: Promise.resolve({ id: albumId }) });
  return { status: r.status, data: JSON.parse(await r.text()) };
}

async function world() {
  const admin = await makeUser({ name: 'Администратор', roles: ['federation_admin'] });
  const chair = await makeUser({ name: 'Председатель', roles: ['gsk_chairman'] });
  const as = (route: unknown, body?: unknown, params?: Record<string, string>, method?: string) =>
    callJson(route as never, { user: admin.id, body, params, method });
  return { admin, chair, as };
}

const lastAudit = async () => (await db().select().from(auditEntry).orderBy(desc(auditEntry.id)).limit(1))[0];

describe('parseYoutubeId', () => {
  it('reads every link kind and refuses foreign ones', () => {
    const id = 'dQw4w9WgXcQ';
    for (const url of [
      `https://www.youtube.com/watch?v=${id}&t=42s`,
      `https://m.youtube.com/watch?v=${id}`,
      `https://youtu.be/${id}?si=abc`,
      `https://www.youtube.com/shorts/${id}`,
      `https://www.youtube.com/embed/${id}`,
      `https://www.youtube-nocookie.com/embed/${id}`,
      `https://www.youtube.com/live/${id}?feature=share`,
      `youtube.com/watch?v=${id}`,
      id,
    ]) expect(parseYoutubeId(url)).toBe(id);
    expect(parseYoutubeId('https://vimeo.com/123456')).toBeNull();
    expect(parseYoutubeId('https://www.youtube.com/@ttfrk')).toBeNull();
    expect(parseYoutubeId('https://www.youtube.com/watch?v=short')).toBeNull();
    expect(parseYoutubeId('')).toBeNull();
  });
});

describe('checkPhotoFile', () => {
  it('takes JPG, PNG and WebP by signature', () => {
    expect(checkPhotoFile('a.png', PNG)).toBeNull();
    expect(checkPhotoFile('a.jpg', new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBeNull();
    expect(checkPhotoFile('a.gif', PNG)).toBe('Фото — JPG, PNG или WebP.');
    expect(checkPhotoFile('a.jpg', new TextEncoder().encode('<svg/>'))).toBe('Файл не похож на снимок.');
  });
});

describe('albums', () => {
  it('only the federation admin manages them', async () => {
    const w = await world();
    expect((await callJson(routes.albumCreateRoute, { user: w.chair.id, body: { title: 'А', event_on: '2026-12-01' } })).status).toBe(403);
    expect((await callJson(routes.albumListRoute, {})).status).toBe(401);
  });

  it('an empty album cannot be published; photos, cover, order and downloads work; the guest sees only the published', async () => {
    const w = await world();
    const created = await w.as(routes.albumCreateRoute, { title: 'Кубок Казахстана 2026', event_on: '2026-11-18', description: 'Шымкент' });
    expect(created.status).toBe(201);
    const id = created.data.id as string;
    expect(created.data.slug).toBe('kubok-kazakhstana-2026');

    const empty = await w.as(routes.albumPublishRoute, { published: true }, { id });
    expect(empty.status).toBe(400);
    expect(empty.data.photos).toEqual(['Добавьте хотя бы одно фото.']);

    expect((await upload(w.admin.id, id, 'x.gif')).status).toBe(400);
    const p1 = (await upload(w.admin.id, id, 'one.png')).data.id as string;
    const p2 = (await upload(w.admin.id, id, 'two.png')).data.id as string;
    let album = (await w.as(routes.albumDetailRoute, undefined, { id })).data;
    expect(album.items.map((p: { id: string }) => p.id)).toEqual([p1, p2]);
    // Первое фото — обложка само.
    expect(album.items[0].isCover).toBe(true);
    expect(album.cover).toMatch(/^\/media\/site\/gallery\/one/);

    // Порядок и обложка.
    album = (await w.as(routes.photoOrderRoute, { ids: [p2, p1] }, { id })).data;
    expect(album.items.map((p: { id: string }) => p.id)).toEqual([p2, p1]);
    expect((await w.as(routes.photoOrderRoute, { ids: [p2] }, { id })).status).toBe(400);
    album = (await w.as(routes.albumUpdateRoute, { cover_photo_id: p2 }, { id }, 'PATCH')).data;
    expect(album.cover).toMatch(/two/);
    await w.as(routes.photoUpdateRoute, { caption: 'Финал', downloadable: true }, { id: p2 }, 'PATCH');

    expect(await albumPage(db(), 'kubok-kazakhstana-2026')).toBeNull();
    const pub = await w.as(routes.albumPublishRoute, { published: true }, { id });
    expect(pub.data.isPublished).toBe(true);
    expect((await lastAudit()).action).toBe('album_published');

    const page = await albumPage(db(), 'kubok-kazakhstana-2026');
    expect(page?.items.map((p) => [p.caption, p.downloadable])).toEqual([['Финал', true], ['', false]]);
    expect((await galleryAlbums(db(), { page: 1, pageSize: 10 })).results).toMatchObject([{ slug: 'kubok-kazakhstana-2026', photos: 2 }]);
    expect((await mediaBlock(db())).albums.map((a) => a.title)).toEqual(['Кубок Казахстана 2026']);

    // Удалили обложку — обложкой стало оставшееся фото.
    await w.as(routes.photoDeleteRoute, undefined, { id: p2 }, 'DELETE');
    album = (await w.as(routes.albumDetailRoute, undefined, { id })).data;
    expect(album.cover).toMatch(/one/);

    expect((await w.as(routes.albumDeleteRoute, undefined, { id }, 'DELETE')).status).toBe(204);
    expect((await lastAudit()).action).toBe('album_deleted');
    expect((await galleryAlbums(db(), { page: 1, pageSize: 10 })).count).toBe(0);
  });
});

describe('videos and the tournament link', () => {
  it('a video takes a YouTube link; albums and videos of a published tournament are listed for its page', async () => {
    const w = await world();
    const t = await callJson(core.createRoute, { user: w.chair.id, body: { name: 'Чемпионат РК', starts_at: '2026-12-15T07:00:00Z', format: 'single_elimination' } });
    const tid = t.data.id as string;
    // Черновик турнира привязать нельзя.
    const early = await w.as(routes.videoCreateRoute, { url: 'https://youtu.be/dQw4w9WgXcQ', title: 'Финал', published_on: '2026-12-16', tournament_id: tid });
    expect(early.status).toBe(400);
    expect(early.data.tournament_id).toEqual(['Турнир не найден среди опубликованных.']);
    await callJson(core.publishRoute, { user: w.chair.id, method: 'POST', body: {}, params: { pk: tid } });

    const bad = await w.as(routes.videoCreateRoute, { url: 'https://vimeo.com/1', title: 'Финал', published_on: '2026-12-16' });
    expect(bad.data.url).toEqual(['Нужна ссылка на ролик YouTube.']);
    const rec = await w.as(routes.videoCreateRoute, { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', title: 'Запись финала', published_on: '2026-12-16', tournament_id: tid });
    const live = await w.as(routes.videoCreateRoute, { url: 'https://www.youtube.com/live/abcdefghijk', title: 'Трансляция', published_on: '2026-12-15', is_live: true, tournament_id: tid });
    expect(rec.data).toMatchObject({ youtubeId: 'dQw4w9WgXcQ', isPublished: false, tournament: { id: tid, name: 'Чемпионат РК' } });
    expect(await galleryVideos(db())).toHaveLength(0);
    await w.as(routes.videoPublishRoute, { published: true }, { id: rec.data.id });
    await w.as(routes.videoPublishRoute, { published: true }, { id: live.data.id });
    expect((await lastAudit()).action).toBe('video_published');
    expect((await galleryVideos(db())).map((v) => v.title)).toEqual(['Запись финала', 'Трансляция']);
    // На странице турнира трансляция — первой.
    expect((await videosOfTournament(db(), tid)).map((v) => v.title)).toEqual(['Трансляция', 'Запись финала']);

    const album = await w.as(routes.albumCreateRoute, { title: 'Фото чемпионата', event_on: '2026-12-16', tournament_id: tid });
    await upload(w.admin.id, album.data.id);
    expect(await albumsOfTournament(db(), tid)).toEqual([]);
    await w.as(routes.albumPublishRoute, { published: true }, { id: album.data.id });
    expect((await albumsOfTournament(db(), tid)).map((a) => a.title)).toEqual(['Фото чемпионата']);
    expect((await albumPage(db(), album.data.slug))?.tournament).toEqual({ id: tid, name: 'Чемпионат РК' });
    expect(await albumsOfTournament(db(), 'not-an-id')).toEqual([]);

    const picks = await callJson(routes.tournamentPickRoute, { user: w.admin.id, url: 'http://test/api/x/?q=чемп' });
    expect(picks.data.map((p: { name: string }) => p.name)).toEqual(['Чемпионат РК']);
  });
});
