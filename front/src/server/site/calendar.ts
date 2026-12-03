import 'server-only';

import { asc, eq } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteEvent, siteTournamentCategory, tournamentsTournament as tournaments } from '../db/schema';
import { localDateOf, localToday } from '../http/drf';
import { latestOf, overlay, type Snapshot } from '../tournaments/publication';
import {
  ageBandOf, inferCategory, isSiteCategory, matches, platformStatus, statusByDates, type CalendarFilter, type CalendarItem, type SiteCategory,
} from './calendarModel';

/* Календарь сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел соревнования», «Раздел Календарь», «Раздел
   Результаты»; SITE.md). Одна лента на четыре места: список соревнований, календарь месяцем, архив результатов
   и выгрузка .ics.

   - **Турниры платформы** — только опубликованные и в опубликованном виде (TZ.md §4.3: гость видит последнюю
     версию публикации; `publication.ts`), черновиков нет. Отменённый остаётся с отметкой.
   - **События сайта** (`site_event`) — то, что платформа не проводит: международные старты, сборы; только
     опубликованные администратором.
   - Категория турнира — запись администратора (`site_tournament_category`), без неё — правило `inferCategory`.

   Отбор считает сервер: лента целиком собирается из двух таблиц и фильтруется в памяти — турниров федерации
   десятки в год, а не тысячи. Вырастет — перенести условия в SQL. */

export async function tournamentCategories(x: Exec): Promise<Map<string, SiteCategory>> {
  const rows = await x.select().from(siteTournamentCategory);
  return new Map(rows.filter((r) => isSiteCategory(r.category)).map((r) => [r.tournamentId, r.category as SiteCategory]));
}

const placeOf = (city: string, venue: string) => [city, venue].filter(Boolean).join(', ');

/** Все строки календаря, ближайшие к началу года первыми (по дате начала, без даты — в конце). */
export async function calendarItems(x: Exec, today = localToday()): Promise<CalendarItem[]> {
  const all = await x.select().from(tournaments).orderBy(asc(tournaments.startsAt), asc(tournaments.name));
  const [published, categories, events] = await Promise.all([
    latestOf(x, all.map((t) => t.id)),
    tournamentCategories(x),
    x.select().from(siteEvent).where(eq(siteEvent.isPublished, true)),
  ]);
  const items: CalendarItem[] = all.flatMap((live) => {
    const p = published.get(live.id);
    if (!p) return [];
    const t = overlay(live, p.data as Snapshot);
    const startsOn = localDateOf(t.startsAt);
    return [{
      key: 't-' + t.id, source: 'platform' as const, id: t.id, title: t.name, startsOn, endsOn: t.endsAt, place: placeOf(t.city, t.venue),
      region: t.region, category: categories.get(t.id) ?? inferCategory(t.name, t.ageMax), status: platformStatus(live.status, startsOn, t.endsAt, today),
      cancelled: live.status === 'cancelled', ageBand: ageBandOf(t.ageMax), href: `/competitions/${t.id}`, url: '', description: t.description,
    }];
  });
  for (const e of events) {
    items.push({
      key: 'e-' + e.id, source: 'event', id: e.id, title: e.title, startsOn: e.startsOn, endsOn: e.endsOn, place: e.place, region: e.region,
      category: isSiteCategory(e.category) ? e.category : 'other', status: statusByDates(e.startsOn, e.endsOn, today), cancelled: false,
      ageBand: null, href: null, url: e.url, description: e.description,
    });
  }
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

/** Годы ленты — для архива результатов, новые первыми. */
export function yearsOf(items: CalendarItem[]): number[] {
  return [...new Set(items.flatMap((i) => (i.startsOn ? [Number(i.startsOn.slice(0, 4))] : [])))].sort((a, b) => b - a);
}
