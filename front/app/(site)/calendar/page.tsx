import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { localToday } from '@/server/http/drf';
import { calendarItems, regionsOf } from '@/server/site/calendar';
import { filterFromParams, matches } from '@/server/site/calendarModel';
import { CalendarPageView } from '@/views/landing/CalendarPageView';

/* Календарь сайта ✳ (03.12.2026, SITE.md «Соревнования, календарь, результаты, сборные»). До 03.12.2026 адрес
   `/calendar` вёл в календарь председателя ГСК (`/gsk/calendar`); теперь это раздел сайта, а прежние ссылки на
   турнир `/calendar/<id>` по-прежнему ведут в кабинет (`next.config.ts`). */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Календарь — Федерация настольного тенниса Республики Казахстан' };

type SP = Promise<Record<string, string | string[] | undefined>>;

const NEAREST = 4;

export default async function CalendarPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const today = localToday();
  const raw = Array.isArray(sp.month) ? sp.month[0] : sp.month;
  const month = raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : today.slice(0, 7);
  const f = filterFromParams(sp);
  const all = await calendarItems(db(), today);
  const pick = { category: f.category, region: f.region };
  const last = new Date(`${month}-01T00:00:00Z`);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const items = all.filter((i) => matches(i, { ...pick, from: `${month}-01`, to: last.toISOString().slice(0, 10) }));
  const nearest = all.filter((i) => i.status !== 'finished' && !i.cancelled && matches(i, pick)).slice(0, NEAREST);
  return (
    <CalendarPageView
      month={month}
      items={items}
      nearest={nearest}
      regions={regionsOf(all)}
      params={{ category: f.category, region: f.region, month: raw ? month : undefined }}
      today={today}
    />
  );
}
