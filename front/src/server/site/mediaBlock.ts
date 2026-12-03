import 'server-only';

import { db, type Exec } from '../db/client';
import { galleryAlbums, galleryVideos, type AlbumCard, type VideoCard } from './gallery';

/* Медиа на главной ✳ (03.12.2026, «ТЗ новый сайт» §4: фото и медиа материалы, видео трансляции с официального
   YouTube-канала; SITE.md «Документы и галерея»). Галерея — три последних альбома, как у ttfrk.kz; видео — три
   последних ролика (трансляции и записи вместе, по дате). Пусто — блока на главной нет. */

export type MediaBlock = { albums: AlbumCard[]; videos: VideoCard[] };

const ALBUMS = 3;
const VIDEOS = 3;

export async function mediaBlock(x: Exec = db()): Promise<MediaBlock> {
  const [albums, videos] = await Promise.all([galleryAlbums(x, { page: 1, pageSize: ALBUMS }), galleryVideos(x, VIDEOS)]);
  return { albums: albums.results, videos };
}
