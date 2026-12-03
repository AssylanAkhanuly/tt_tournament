import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { db } from '@/server/db/client';
import { albumPage } from '@/server/site/gallery';
import { AlbumView } from '@/views/landing/GalleryViews';

/* Альбом галереи ✳ (03.12.2026, SITE.md «Документы и галерея»). Черновик и чужой адрес — «не найдено». */

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const album = await albumPage(db(), decodeURIComponent((await params).slug));
  return { title: (album ? album.title + ' — ' : '') + 'Галерея — ФНТ РК' };
}

export default async function AlbumPage({ params }: Props) {
  const album = await albumPage(db(), decodeURIComponent((await params).slug));
  if (!album) notFound();
  return <AlbumView album={album} />;
}
