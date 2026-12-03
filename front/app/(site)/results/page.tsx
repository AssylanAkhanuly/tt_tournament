import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { calendarItems, yearsOf } from '@/server/site/calendar';
import { filterFromParams, matches } from '@/server/site/calendarModel';
import { ResultsView } from '@/views/landing/ResultsView';

/* Архив результатов ✳ (03.12.2026, SITE.md «Соревнования, календарь, результаты, сборные»): завершённые
   опубликованные турниры платформы, новые первыми; отбор по году и названию — из адреса. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Результаты — Федерация настольного тенниса Республики Казахстан' };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function ResultsPage({ searchParams }: { searchParams: SP }) {
  const f = filterFromParams(await searchParams);
  const finished = (await calendarItems(db())).filter((i) => matches(i, { platformOnly: true, status: 'finished' }) && !i.cancelled);
  const items = finished.filter((i) => matches(i, { year: f.year, q: f.q })).reverse();
  return <ResultsView items={items} years={yearsOf(finished)} params={{ year: f.year ? String(f.year) : undefined, q: f.q }} />;
}
