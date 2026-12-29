import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';

import { DIVISION_SPORT, isDivision } from '@/shared/lib/divisions';
import { documentsPage, type DocumentsSearch } from '@/views/landing/documentsPage';

/* Документы пара и сурдо — вкладки страницы ✳ 29.12.2026 (`DivisionTabs`): `/documents/para`, `/documents/deaf`; команда документа — по названию
   (`divisionOfTitle`). `/documents/main` — прежний адрес первой вкладки. SITE.md «Документы». */

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ team: string }>; searchParams: Promise<DocumentsSearch> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const team = (await params).team;
  return { title: `Документы${isDivision(team) ? ' · ' + DIVISION_SPORT[team] : ''} — Федерация настольного тенниса Республики Казахстан` };
}

export default async function DocumentTeamPage({ params, searchParams }: Props) {
  const team = (await params).team;
  if (!isDivision(team)) notFound();
  if (team === 'main') redirect('/documents');
  return documentsPage(team, await searchParams);
}
