import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { publicDocuments } from '@/server/site/documents';
import { isDivision } from '@/shared/lib/divisions';
import { isDocumentCategory } from '@/shared/lib/siteMedia';
import { DocumentsView } from '@/views/landing/DocumentsView';

/* Документы федерации ✳ (03.12.2026, SITE.md «Документы и галерея»). Данные — прямо из базы, как у ленты новостей. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Документы — Федерация настольного тенниса Республики Казахстан' };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ category?: string; year?: string; q?: string; division?: string }> }) {
  const sp = await searchParams;
  const category = isDocumentCategory(sp.category) ? sp.category : null;
  const year = /^\d{4}$/.test(sp.year ?? '') ? Number(sp.year) : null;
  const q = (sp.q ?? '').slice(0, 200).trim();
  const division = isDivision(sp.division) ? sp.division : null;
  const page = await publicDocuments(db(), { category: category ?? undefined, year: year ?? undefined, q, division: division ?? undefined });
  return <DocumentsView page={page} filter={{ category, year, q, division }} />;
}
