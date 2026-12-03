import 'server-only';

import { db } from '../db/client';

/* Медиа на главной ✳ (03.12.2026, «ТЗ новый сайт» §4: фото и медиа материалы, видео трансляции с официального
   YouTube-канала; SITE.md). Данные — `site_album`, `site_photo`, `site_video` (миграция 0014). */

export type MediaBlock = Record<string, never>;

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- блок наполняется своей частью сайта
export async function mediaBlock(x = db()): Promise<MediaBlock> {
  return {};
}
