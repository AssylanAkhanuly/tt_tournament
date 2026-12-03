import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { publicDocuments } from '@/server/site/documents';
import { isDocumentCategory } from '@/shared/lib/siteMedia';
import { DocumentsView } from '@/views/landing/DocumentsView';

/* Документы федерации ✳ (03.12.2026, SITE.md «Документы и галерея»). Данные — прямо из базы, как у ленты новостей. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Документы — Федерация настольного тенниса Республики Казахстан' };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ category?: string; year?: string; q?: string }> }) {
  const sp = await searchParams;
  const category = isDocumentCategory(sp.category) ? sp.category : null;
  const year = /^\d{4}$/.test(sp.year ?? '') ? Number(sp.year) : null;
  const q = (sp.q ?? '').slice(0, 200).trim();
  const page = await publicDocuments(db(), { category: category ?? undefined, year: year ?? undefined, q });
  return <DocumentsView page={page} filter={{ category, year, q }} />;
}
