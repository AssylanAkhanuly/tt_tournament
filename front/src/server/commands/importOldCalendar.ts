import { createHash } from 'node:crypto';
import path from 'node:path';

import { eq } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { siteEvent } from '../db/schema';
import { OLD_CALENDAR } from '../site/calendar';
import { decodeEntities } from '../site/html';
import { cleanPlace } from '../tournaments/places';
import { CommandError, flag, type Args, type Out } from './cli';
import { cached, fetchSlowly, type Fetcher } from './importLiveSite';

/* Календарь старого сайта ✳ (29.12.2026, просьба федерации; SITE.md «События старого календаря»).

   Запуск: `npm run manage -- import_old_calendar [--origin https://ttfrk.kz] [--cache <папка>] [--dry-run]`.

   Годы — ссылки страницы «Календарь» (на 29.12.2026 — 2025 и 2026). Год переносится целиком: прежние события этого года
   заменяются, поэтому правка дат на старом сайте доезжает повторным запуском. Номер события считается от года, названия, дат и
   места — у подписанных на .ics оно не задваивается. Страница разобрана не вся — команда останавливается, ничего не записав. */

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

export type OldEvent = { title: string; startsOn: string; endsOn: string; place: string; region: string };

const text = (html: string) => decodeEntities(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();

/** «26 января - 1 февраля» в году страницы; конец раньше начала — уже следующий год. Не разобрано — `null`. */
export function datesOf(s: string, year: number): [string, string] | null {
  const m = /^(\d{1,2}) ([а-я]+)(?: ?[-–—] ?(\d{1,2}) ([а-я]+))?$/i.exec(s);
  if (!m) return null;
  const day = (d: string, month: string, y: number) => {
    const n = MONTHS.indexOf(month.toLowerCase()) + 1;
    const iso = `${y}-${String(n).padStart(2, '0')}-${d.padStart(2, '0')}`;
    return n && new Date(iso + 'T00:00:00Z').toISOString().startsWith(iso) ? iso : null;
  };
  const from = day(m[1], m[2], year);
  let to = m[3] ? day(m[3], m[4], year) : from;
  if (from && to && to < from) to = day(m[3], m[4], year + 1);
  return from && to ? [from, to] : null;
}

/** «г.Алматы» → город и регион справочника; несколько городов, область или страна — строкой как есть. */
export function placeOf(s: string): { place: string; region: string } {
  const place = s.replace(/["«»]/g, '').replace(/\bг\.\s*/g, '').replace(/(^|[\s/])г\.\s*/g, '$1').replace(/\s*\/\s*/g, ', ').replace(/обл\.$/, 'область').trim();
  const known = cleanPlace('', place) ?? cleanPlace(place, '');
  return { place, region: known?.[0] ?? '' };
}

/** События страницы года; сколько карточек не разобрано — `broken`. */
export function eventsOf(html: string, year: number): { events: OldEvent[]; broken: number } {
  const list = html.slice(Math.max(0, html.indexOf('shadow-blocks-list')));
  const events = new Map<string, OldEvent>();
  let broken = (list.match(/<h4/g) ?? []).length;
  for (const m of list.matchAll(/<div class="title">([\s\S]*?)<\/div>\s*<h4[^>]*>([\s\S]*?)<\/h4>\s*<div class="location">([\s\S]*?)<\/div>/g)) {
    const dates = datesOf(text(m[1]), year);
    const title = text(m[2]).replace(/Евразиск/g, 'Евразийск');
    if (!dates || !title) continue;
    broken -= 1;
    const e = { title, startsOn: dates[0], endsOn: dates[1], ...placeOf(text(m[3])) };
    events.set(JSON.stringify(e), e);
  }
  return { events: [...events.values()], broken };
}

/** Постоянный id события — UUID от его содержания. */
const idOf = (e: OldEvent) => {
  const h = createHash('sha256').update([e.title, e.startsOn, e.endsOn, e.place].join('|')).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

export async function importOldCalendar(x: Exec, args: Args, out: Out, fetcher: Fetcher = fetchSlowly) {
  const get = args.cache ? cached(path.resolve(args.cache), fetcher) : fetcher;
  const origin = (args.origin ?? 'https://ttfrk.kz').replace(/\/+$/, '');
  const page = async (p: string) => (await get(origin + p)).text();
  const years = [...new Set([...(await page('/ru/calendar')).matchAll(/\/ru\/calendar\/calendar(\d{4})"/g)].map((m) => Number(m[1])))].sort();
  if (!years.length) throw new CommandError('На странице «Календарь» старого сайта нет ни одного года.');
  const found: [number, OldEvent[]][] = [];
  for (const year of years) {
    const { events, broken } = eventsOf(await page(`/ru/calendar/calendar${year}`), year);
    if (broken || !events.length) throw new CommandError(`Календарь ${year}: не разобрано карточек — ${broken}, перенос остановлен`);
    found.push([year, events]);
    out(`Календарь ${year}: событий ${events.length}`);
  }
  if (flag(args, 'dry-run')) return;
  for (const [year, events] of found) {
    await x.delete(siteEvent).where(eq(siteEvent.url, OLD_CALENDAR + year));
    await x.insert(siteEvent).values(events.map((e) => ({ id: idOf(e), ...e, category: 'other', url: OLD_CALENDAR + year, isPublished: true })));
  }
  out(`Перенесено: ${found.reduce((n, [, e]) => n + e.length, 0)}`);
}
