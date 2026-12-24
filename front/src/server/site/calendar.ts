import 'server-only';

import { asc } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { tournamentsTournament as tournaments } from '../db/schema';
import { localDateOf, localToday } from '../http/drf';
import { latestOf, overlay, type Snapshot } from '../tournaments/publication';
import { ageBandOf, divisionOf, inferCategory, matches, platformStatus, type CalendarFilter, type CalendarItem } from './calendarModel';

/* Календарь сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел соревнования», «Раздел Календарь»; SITE.md). Одна лента
   на три места: список соревнований, календарь и выгрузка .ics.

   Источник один — опубликованный календарь платформы ✳ (12.12.2026, решение владельца продукта): турниры, которые
   администратор или председатель ГСК опубликовали из «Календаря», в опубликованном виде (TZ.md §4.3; `publication.ts`).
   Черновиков нет, отменённый остаётся с отметкой. Своих событий у сайта больше нет. Категория — по виду соревнования, без вида — по названию
   (`inferCategory`).

   Отбор считает сервер: лента собирается целиком и фильтруется в памяти — турниров федерации десятки в год, а не
   тысячи. Вырастет — перенести условия в SQL. */

const placeOf = (city: string, venue: string) => [city, venue].filter(Boolean).join(', ');

/** Все строки календаря, ближайшие к началу года первыми (по дате начала, без даты — в конце). */
export async function calendarItems(x: Exec, today = localToday()): Promise<CalendarItem[]> {
  const all = await x.select().from(tournaments).orderBy(asc(tournaments.startsAt), asc(tournaments.name));
  const published = await latestOf(x, all.map((t) => t.id));
  const items: CalendarItem[] = all.flatMap((live) => {
    const p = published.get(live.id);
    if (!p) return [];
    const t = overlay(live, p.data as Snapshot);
    const startsOn = localDateOf(t.startsAt);
    return [{
      key: 't-' + t.id, id: t.id, title: t.name, startsOn, endsOn: t.endsAt, place: placeOf(t.city, t.venue),
      region: t.region, category: inferCategory(t.name, t.category), division: divisionOf(t.division), status: platformStatus(live.status, startsOn, t.endsAt, today),
      cancelled: live.status === 'cancelled', ageBand: ageBandOf(t.ageMax), href: `/competitions/${t.id}`, description: t.description,
    }];
  });
  return items.sort((a, b) => (a.startsOn ?? '9').localeCompare(b.startsOn ?? '9') || a.title.localeCompare(b.title, 'ru'));
}

/** Лента с отбором. */
export async function siteCalendar(x: Exec, filter: CalendarFilter = {}, today = localToday()): Promise<CalendarItem[]> {
  return (await calendarItems(x, today)).filter((i) => matches(i, filter));
}

/** Регионы, которые встречаются в ленте, — для отбора «Регион» (пустой список вариантов не обещает лишнего). */
export function regionsOf(items: CalendarItem[]): string[] {
  return [...new Set(items.map((i) => i.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'));
}
