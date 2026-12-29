import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { localToday } from '@/server/http/drf';
import { calendarItems, regionsOf } from '@/server/site/calendar';
import { filterFromParams, matches } from '@/server/site/calendarModel';
import { CompetitionsListView } from '@/views/landing/CompetitionsListView';

/* Список соревнований ✳ (03.12.2026, SITE.md «Соревнования, календарь, результаты, сборные»). Отбор — из адреса,
   считает сервер; страница не кешируется: отмена и перенос видны сразу. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Соревнования — Федерация настольного тенниса Республики Казахстан' };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function CompetitionsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const f = filterFromParams(sp);
  // Месяц из полосы месяцев ✳ (11.12.2026): отбирает показанное, а не запрос — счётчики месяцев считаются по всему.
  const month = typeof sp.month === 'string' && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : undefined;
  // Без отбора по датам, состоянию и названию — текущий сезон (с 1 января): календарь старого сайта, перенесённый
  // целиком, — сотни строк за прошлые годы. Прошлые годы — периодом, «Завершёнными» или в «Результатах». Наше.
  const season = !f.from && !f.to && !f.q && !f.status && !f.year ? { from: `${localToday().slice(0, 4)}-01-01` } : {};
  // Только со своей страницей: события старого сайта — в «Календаре».
  const all = (await calendarItems(db())).filter((i) => i.href);
  const items = all.filter((i) => matches(i, { ...f, ...season }));
  const params = { status: f.status, category: f.category, division: f.division, age: f.age, region: f.region, from: f.from, to: f.to, q: f.q };
  // Завершённые — новые первыми: их смотрят как архив.
  return <CompetitionsListView items={f.status === 'finished' ? [...items].reverse() : items} params={params} month={month} regions={regionsOf(all)} />;
}
