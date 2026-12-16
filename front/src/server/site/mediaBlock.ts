import 'server-only';

import { db, type Exec } from '../db/client';
import { albumPage, galleryAlbums, galleryVideos, type AlbumCard, type VideoCard } from './gallery';

/* Медиа на главной ✳ (03.12.2026, «ТЗ новый сайт» §4: фото и медиа материалы, видео трансляции с официального
   YouTube-канала; SITE.md «Документы и галерея»). ✳ 04.12.2026 — раскладка по образцам владельца продукта: галерея —
   шесть последних альбомов (два крупно, четыре мельче), видео — четыре последних ролика (один в плеере, три
   списком рядом; трансляции и записи вместе, по дате). Пусто — блока на главной нет. */

/** `mosaic` — снимки мозаики блока «Галерея» на главной ✳ (16.12.2026, «мозаикой из нескольких снимков»): снимки
 *  последнего альбома, не хватает — обложки других альбомов; до девяти, без повторов. */
export type MediaBlock = { albums: AlbumCard[]; videos: VideoCard[]; mosaic: string[] };

const ALBUMS = 6;
/** Видео в карусели главной ✳ 16.12.2026 (было четыре — блок «Видео» прежней раскладки). */
const VIDEOS = 8;
/** Плиток мозаики «Галереи» — значение наше (сетка 6×3 из девяти плиток). */
const MOSAIC = 9;

export async function mediaBlock(x: Exec = db()): Promise<MediaBlock> {
  const [albums, videos] = await Promise.all([galleryAlbums(x, { page: 1, pageSize: ALBUMS }), galleryVideos(x, VIDEOS)]);
  const latest = albums.results[0] ? await albumPage(x, albums.results[0].slug) : null;
  const mosaic = [...new Set([...(latest?.items.map((i) => i.url) ?? []), ...albums.results.map((a) => a.cover).filter((c): c is string => !!c)])].slice(0, MOSAIC);
  return { albums: albums.results, videos, mosaic };
}
