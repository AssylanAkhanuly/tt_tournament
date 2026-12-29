import { db } from '@/server/db/client';
import { publicDocuments } from '@/server/site/documents';
import type { Division } from '@/shared/lib/divisions';
import { isDocumentCategory } from '@/shared/lib/siteMedia';

import { DocumentsView } from './DocumentsView';

/* Страница документов — вкладка «Настольный теннис» (`/documents`), пара или сурдо (`/documents/para`, `/documents/deaf`): разбор отбора из адреса
   и данные — одни на все три. Данные — прямо из базы, как у ленты новостей. */

export type DocumentsSearch = { category?: string; year?: string; q?: string; division?: string };

export async function documentsPage(division: Division, sp: DocumentsSearch) {
  const category = isDocumentCategory(sp.category) ? sp.category : null;
  const year = /^\d{4}$/.test(sp.year ?? '') ? Number(sp.year) : null;
  const q = (sp.q ?? '').slice(0, 200).trim();
  const page = await publicDocuments(db(), { category: category ?? undefined, year: year ?? undefined, q, division });
  return <DocumentsView page={page} filter={{ category, year, q, division }} />;
}
