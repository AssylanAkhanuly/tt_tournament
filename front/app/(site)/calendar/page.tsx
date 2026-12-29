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


/** Последний день месяца `ГГГГ-ММ`. */
function lastDay(ym: string): string {
  const d = new Date(`${ym}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1, 0);
  return d.toISOString().slice(0, 10);
}

export default async function CalendarPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const today = localToday();
  const raw = Array.isArray(sp.month) ? sp.month[0] : sp.month;
  const month = raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : undefined;
  const gridMonth = month ?? today.slice(0, 7);
  const f = filterFromParams(sp);
  const all = await calendarItems(db(), today);
  const division = f.division ?? 'main';
  const pick = { category: f.category, division, age: f.age, region: f.region, q: f.q };
  const picked = all.filter((i) => matches(i, pick));
  const inMonth = picked.filter((i) => matches(i, { from: `${gridMonth}-01`, to: lastDay(gridMonth) }));
  const ahead = picked.filter((i) => i.status !== 'finished');
  // Полоса — месяцы с событиями от начала года (перенесённый архив старого сайта — сотни строк за прошлые годы) и
  // выбранный, даже пустой: иначе в полосе не видно, где находишься.
  const season = today.slice(0, 4) + '-01';
  const months = [...new Set([...picked.flatMap((i) => (i.startsOn && i.startsOn.slice(0, 7) >= season ? [i.startsOn.slice(0, 7)] : [])), ...(month ? [month] : [])])].sort();
  // Сетка листается вслед за списком: ей нужны все события сезона и открытого месяца, но только даты и названия.
  const gridItems = picked.flatMap((i) => {
    const endsOn = i.endsOn ?? i.startsOn;
    return i.startsOn && endsOn && (endsOn.slice(0, 7) >= season || inMonth.includes(i)) ? [{ key: i.key, title: i.title, startsOn: i.startsOn, endsOn }] : [];
  });
  return (
    <CalendarPageView
      month={month}
      gridMonth={gridMonth}
      items={month ? inMonth : ahead}
      gridItems={gridItems}
      months={months}
      regions={regionsOf(all)}
      division={division}
      params={{ category: f.category, division: division === 'main' ? undefined : division, age: f.age, region: f.region, q: f.q }}
      today={today}
    />
  );
}
