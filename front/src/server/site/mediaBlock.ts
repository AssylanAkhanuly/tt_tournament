import 'server-only';

import { db, type Exec } from '../db/client';
import { galleryAlbums, galleryVideos, type AlbumCard, type VideoCard } from './gallery';

/* Медиа на главной ✳ (03.12.2026, «ТЗ новый сайт» §4: фото и медиа материалы, видео трансляции с официального
   YouTube-канала; SITE.md «Документы и галерея»). ✳ 04.12.2026 — раскладка по образцам владельца продукта: галерея —
   шесть последних альбомов (два крупно, четыре мельче), видео — четыре последних ролика (один в плеере, три
   списком рядом; трансляции и записи вместе, по дате). Пусто — блока на главной нет. */

export type MediaBlock = { albums: AlbumCard[]; videos: VideoCard[] };

const ALBUMS = 6;
/** Видео в карусели главной ✳ 16.12.2026 (было четыре — блок «Видео» прежней раскладки). */
const VIDEOS = 8;

export async function mediaBlock(x: Exec = db()): Promise<MediaBlock> {
  const [albums, videos] = await Promise.all([galleryAlbums(x, { page: 1, pageSize: ALBUMS }), galleryVideos(x, VIDEOS)]);
  return { albums: albums.results, videos };
}
