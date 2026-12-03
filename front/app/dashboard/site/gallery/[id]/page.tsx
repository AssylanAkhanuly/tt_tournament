/* Редактор альбома ✳ (03.12.2026): `/dashboard/site/gallery/new` — новый, иначе — по id. */

import type { Metadata } from 'next';

import { AdminAlbumEditView } from '@/views/dashboard/AdminGalleryViews';

export const metadata: Metadata = { title: 'Альбом — ФНТ РК' };

export default async function SiteAlbumPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AdminAlbumEditView id={id === 'new' ? null : id} />;
}
