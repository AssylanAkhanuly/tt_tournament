import { db } from '@/server/db/client';
import { publicDocuments } from '@/server/site/documents';
import { isDivision, type Division } from '@/shared/lib/divisions';
import { isDocumentCategory } from '@/shared/lib/siteMedia';

import { DocumentsView } from './DocumentsView';

/* Страница документов — все (`/documents`) или одной команды (`/documents/<команда>`) ✳ 25.12.2026: разбор отбора из адреса и данные —
   одни на обе страницы маршрута. Данные — прямо из базы, как у ленты новостей. */

export type DocumentsSearch = { category?: string; year?: string; q?: string; division?: string };

/** Страница документов — все (`team` пуст: команда — отбором) или одной команды (`team`: команда задана страницей). */
export async function documentsPage(team: Division | null, sp: DocumentsSearch) {
  const category = isDocumentCategory(sp.category) ? sp.category : null;
  const year = /^\d{4}$/.test(sp.year ?? '') ? Number(sp.year) : null;
  const q = (sp.q ?? '').slice(0, 200).trim();
  const division = team ?? (isDivision(sp.division) ? sp.division : null);
  const page = await publicDocuments(db(), { category: category ?? undefined, year: year ?? undefined, q, division: division ?? undefined });
  return <DocumentsView page={page} filter={{ category, year, q, division }} team={team} />;
}
