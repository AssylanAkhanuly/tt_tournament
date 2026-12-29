import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { documentsHref } from '@/shared/lib/siteMedia';
import { documentsPage, type DocumentsSearch } from '@/views/landing/documentsPage';

/* Документы федерации ✳ (03.12.2026, SITE.md «Документы и галерея»). Данные — прямо из базы, как у ленты новостей. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Документы — Федерация настольного тенниса Республики Казахстан' };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<DocumentsSearch> }) {
  const sp = await searchParams;
  // Прежний отбор «Команда» в адресе — теперь вкладка.
  if (sp.division === 'para' || sp.division === 'deaf') redirect(documentsHref(sp.division));
  return documentsPage('main', sp);
}
