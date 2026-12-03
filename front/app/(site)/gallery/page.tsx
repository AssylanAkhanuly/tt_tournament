import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { galleryAlbums, galleryVideos } from '@/server/site/gallery';
import { GalleryView } from '@/views/landing/GalleryViews';

/* Галерея сайта ✳ (03.12.2026, SITE.md «Документы и галерея»): альбомы, `?view=video` — видео. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Галерея — Федерация настольного тенниса Республики Казахстан' };

/** Альбомов на странице — наше значение: четыре ряда по три. */
const PAGE_SIZE = 12;

export default async function GalleryPage({ searchParams }: { searchParams: Promise<{ view?: string; page?: string }> }) {
  const sp = await searchParams;
  if (sp.view === 'video') return <GalleryView view="video" videos={await galleryVideos(db())} />;
  const page = Math.max(1, Number(sp.page) || 1);
  const albums = await galleryAlbums(db(), { page, pageSize: PAGE_SIZE });
  return <GalleryView view="photo" albums={albums.results} page={page} pages={Math.ceil(albums.count / PAGE_SIZE)} />;
}
