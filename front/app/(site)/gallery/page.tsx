import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { db } from '@/server/db/client';
import { galleryAlbums } from '@/server/site/gallery';
import { GalleryView } from '@/views/landing/GalleryViews';

/* Фотогалерея сайта ✳ (03.12.2026, SITE.md «Документы и галерея»): альбомы. Видео — `/videos` ✳ 24.12.2026; прежний
   адрес `?view=video` ведёт туда. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Фотогалерея — Федерация настольного тенниса Республики Казахстан' };

/** Альбомов на странице — наше значение: четыре ряда по три. */
const PAGE_SIZE = 12;

export default async function GalleryPage({ searchParams }: { searchParams: Promise<{ view?: string; page?: string }> }) {
  const sp = await searchParams;
  if (sp.view === 'video') redirect('/videos');
  const page = Math.max(1, Number(sp.page) || 1);
  const albums = await galleryAlbums(db(), { page, pageSize: PAGE_SIZE });
  return <GalleryView view="photo" albums={albums.results} page={page} pages={Math.ceil(albums.count / PAGE_SIZE)} />;
}
