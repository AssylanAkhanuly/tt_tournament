import type { Metadata } from 'next';

import { documentsPage, type DocumentsSearch } from '@/views/landing/documentsPage';

/* Документы федерации ✳ (03.12.2026, SITE.md «Документы и галерея»). Данные — прямо из базы, как у ленты новостей. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Документы — Федерация настольного тенниса Республики Казахстан' };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<DocumentsSearch> }) {
  return documentsPage(null, await searchParams);
}
