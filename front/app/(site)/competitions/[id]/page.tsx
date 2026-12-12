import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { db } from '@/server/db/client';
import { competition } from '@/server/site/competition';
import { CompetitionView } from '@/views/landing/CompetitionView';

/* Страница соревнования для гостя ✳ (30.11.2026, SITE.md «Страница соревнования»). Адрес — `/competitions/<id>`,
   а не `/tournaments/<id>`: тот — ссылка «поделиться», уводящая вошедшего в его кабинет. Только опубликованное:
   черновик — 404. Счёт меняется по ходу турнира, поэтому страница не кешируется. */

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await competition(db(), (await params).id);
  return { title: c ? `${c.name} — ФНТ РК` : 'Соревнование не найдено — ФНТ РК' };
}

export default async function CompetitionPage({ params, searchParams }: Props) {
  const c = await competition(db(), (await params).id);
  if (!c) notFound();
  return <CompetitionView c={c} tab={(await searchParams).tab} />;
}
