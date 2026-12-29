import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { DIVISION_SPORT } from '@/shared/lib/divisions';
import { teamPage } from '@/views/landing/TeamsView';

/* Пара- и сурдо-национальная команда ✳ (24.12.2026, структура сайта федерации: «2. Пара-национальная команда», «3. Сурдо-
   национальная команда»). Адрес — `/teams/para`, `/teams/deaf`; основная — `/teams`. */

export const dynamic = 'force-dynamic';

const PATHS = { para: 'para', deaf: 'deaf' } as const;

type Props = { params: Promise<{ division: string }>; searchParams: Promise<{ team?: string; q?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = PATHS[(await params).division as keyof typeof PATHS];
  return { title: `${d ? DIVISION_SPORT[d] : 'Сборные'} — Федерация настольного тенниса Республики Казахстан` };
}

export default async function DivisionTeamsPage({ params, searchParams }: Props) {
  const d = PATHS[(await params).division as keyof typeof PATHS];
  if (!d) notFound();
  return teamPage(d, await searchParams);
}
