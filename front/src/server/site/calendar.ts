import 'server-only';

import { and, asc, eq, isNull, like } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteEvent, tournamentsTournament as tournaments } from '../db/schema';
import { localDateOf, localToday } from '../http/drf';
import { familiesOf, wholeStatus } from '../tournaments/events';
import { latestOf, overlay, type Snapshot } from '../tournaments/publication';
import { ageBandOf, divisionOf, eventCategory, inferCategory, matches, platformStatus, sameEvent, statusByDates, type CalendarFilter, type CalendarItem } from './calendarModel';

/* Календарь сайта ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел соревнования», «Раздел Календарь»; SITE.md). Одна лента
   на три места: список соревнований, календарь и выгрузка .ics.

   Источник один — опубликованный календарь платформы ✳ (12.12.2026, решение владельца продукта): турниры, которые
   администратор или председатель ГСК опубликовали из «Календаря», в опубликованном виде (TZ.md §4.3; `publication.ts`).
   Черновиков нет, отменённый остаётся с отметкой. Категория — по виду соревнования, без вида — по названию
   (`inferCategory`).

   Календарь старого сайта ✳ (29.12.2026, просьба федерации: «эти ивенты тоже показать на новом календаре») — `site_event`,
   перенос — `import_old_calendar`. У события нет своей страницы, поэтому в «Соревнованиях» его нет, только в календаре и
   .ics. То же соревнование есть в платформе — показана платформа.

   Отбор считает сервер: лента собирается целиком и фильтруется в памяти — турниров федерации десятки в год, а не
   тысячи. Вырастет — перенести условия в SQL. */

const placeOf = (city: string, venue: string) => [city, venue].filter(Boolean).join(', ');

/** Все строки календаря, ближайшие к началу года первыми (по дате начала, без даты — в конце). */
export async function calendarItems(x: Exec, today = localToday()): Promise<CalendarItem[]> {
  const all = await x.select().from(tournaments).where(isNull(tournaments.eventId)).orderBy(asc(tournaments.startsAt), asc(tournaments.name));
  const published = await latestOf(x, all.map((t) => t.id));
  // Состояние — по всем разрядам турнира ✳ (30.12.2026).
  const whole = new Map([...(await familiesOf(x, all))].map(([id, f]) => [id, wholeStatus(f.map((t) => t.status))]));
  const items: CalendarItem[] = all.flatMap((live) => {
    const p = published.get(live.id);
    if (!p) return [];
    const t = overlay(live, p.data as Snapshot);
    const startsOn = localDateOf(t.startsAt);
    return [{
      key: 't-' + t.id, id: t.id, title: t.name, startsOn, endsOn: t.endsAt, place: placeOf(t.city, t.venue),
      region: t.region, category: inferCategory(t.name, t.category), division: divisionOf(t.division), status: platformStatus(whole.get(live.id)!, startsOn, t.endsAt, today),
      cancelled: live.status === 'cancelled', ageBand: ageBandOf(t.ageMax), href: `/competitions/${t.id}`, description: t.description,
    }];
  });
  items.push(...(await oldEvents(x, today)).filter((e) => !items.some((i) => sameEvent(i, e))));
  return items.sort((a, b) => (a.startsOn ?? '9').localeCompare(b.startsOn ?? '9') || a.title.localeCompare(b.title, 'ru'));
}

/** Метка событий, перенесённых со старого сайта, — адрес его календаря в `url`. */
export const OLD_CALENDAR = 'https://ttfrk.kz/ru/calendar/calendar';

/** Верхняя граница возраста из названия: «2011 года рождения и моложе» в сезоне 2026 — 15 лет. */
const birthAge = (title: string, startsOn: string) => {
  const m = /(\d{4}) года рождения/.exec(title);
  return m ? ageBandOf(Number(startsOn.slice(0, 4)) - Number(m[1])) : null;
};

async function oldEvents(x: Exec, today: string): Promise<CalendarItem[]> {
  const rows = await x.select().from(siteEvent).where(and(eq(siteEvent.isPublished, true), like(siteEvent.url, OLD_CALENDAR + '%')));
  return rows.map((e) => ({
    key: 'e-' + e.id, id: e.id, title: e.title, startsOn: e.startsOn, endsOn: e.endsOn, place: e.place, region: e.region,
    category: eventCategory(e.title), division: 'main', status: statusByDates(e.startsOn, e.endsOn, today), cancelled: false,
    ageBand: birthAge(e.title, e.startsOn), href: null, description: e.description,
  }));
}

/** Лента с отбором. */
export async function siteCalendar(x: Exec, filter: CalendarFilter = {}, today = localToday()): Promise<CalendarItem[]> {
  return (await calendarItems(x, today)).filter((i) => matches(i, filter));
}

/** Регионы, которые встречаются в ленте, — для отбора «Регион» (пустой список вариантов не обещает лишнего). */
export function regionsOf(items: CalendarItem[]): string[] {
  return [...new Set(items.map((i) => i.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'));
}
