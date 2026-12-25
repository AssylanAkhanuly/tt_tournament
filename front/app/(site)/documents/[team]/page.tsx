import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { DIVISION_LABEL, isDivision } from '@/shared/lib/divisions';
import { documentsPage, type DocumentsSearch } from '@/views/landing/documentsPage';

/* Документы одной команды — своей страницей ✳ 25.12.2026 (просьба владельца продукта: «как меню спортсменов», «только основная, пара,
   сурдо»): `/documents/main`, `/documents/para`, `/documents/deaf`; команда документа — по названию (`divisionOfTitle`). Ведёт на них
   меню «Федерация › Документы ›» шапки. SITE.md «Документы». */

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ team: string }>; searchParams: Promise<DocumentsSearch> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const team = (await params).team;
  return { title: `Документы${isDivision(team) ? ' · ' + DIVISION_LABEL[team] : ''} — Федерация настольного тенниса Республики Казахстан` };
}

export default async function DocumentTeamPage({ params, searchParams }: Props) {
  const team = (await params).team;
  if (!isDivision(team)) notFound();
  return documentsPage(team, await searchParams);
}
