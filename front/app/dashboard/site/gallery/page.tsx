/* «Галерея» сайта в кабинете администратора федерации ✳ (03.12.2026, SITE.md «Документы и галерея»):
   альбомы, `?view=video` — видео. */

import type { Metadata } from 'next';

import { AdminGalleryView } from '@/views/dashboard/AdminGalleryViews';

export const metadata: Metadata = { title: 'Галерея сайта — ФНТ РК' };

export default async function SiteGalleryPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  return <AdminGalleryView view={view === 'video' ? 'video' : 'albums'} />;
}
