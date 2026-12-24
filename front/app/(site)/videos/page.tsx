import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { galleryVideos } from '@/server/site/gallery';
import { GalleryView } from '@/views/landing/GalleryViews';

/* «Обзоры и видео» ✳ (24.12.2026, структура сайта федерации — «Новости / Media: Обзоры и видео — видеоматериалы и
   highlights»; SITE.md). Ролики — те же, что были в «Галерее» видом «Видео». */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Обзоры и видео — Федерация настольного тенниса Республики Казахстан' };

export default async function VideosPage() {
  return <GalleryView view="video" videos={await galleryVideos(db())} />;
}
