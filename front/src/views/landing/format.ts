/* Даты на главной: «15–17 декабря 2026», «30 ноября – 2 декабря 2026», «20 декабря 2026». */

const day = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', timeZone: 'UTC' });
const dayMonth = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const full = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const parse = (iso: string) => new Date(`${iso}T00:00:00Z`);
const strip = (s: string) => s.replace(/\s?г\.$/, '');

export function dateRange(start: string | null, end: string | null): string {
  if (!start) return 'Дата уточняется';
  const a = parse(start);
  if (!end || end === start) return strip(full.format(a));
  const b = parse(end);
  if (a.getUTCFullYear() !== b.getUTCFullYear()) return `${strip(full.format(a))} – ${strip(full.format(b))}`;
  if (a.getUTCMonth() !== b.getUTCMonth()) return `${dayMonth.format(a)} – ${strip(full.format(b))}`;
  return `${day.format(a)}–${strip(full.format(b))}`;
}

/** Дни турнира без года — строка списка на главной: «20–22 декабря». */
export const dayRange = (start: string | null, end: string | null) => dateRange(start, end).replace(/ \d{4}/g, '');

/** Плашка даты в карточке: число крупно, месяц коротко. */
export function dateTile(start: string | null): { day: string; month: string } | null {
  if (!start) return null;
  const d = parse(start);
  return { day: day.format(d), month: new Intl.DateTimeFormat('ru-RU', { month: 'short', timeZone: 'UTC' }).format(d).replace('.', '') };
}

/** Дата новости: «30 ноября 2026». */
export const newsDate = (iso: string) => strip(full.format(parse(iso)));

/** Время матча по Алматы: «15 дек, 10:30». */
export const matchTime = (iso: string) =>
  new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty' }).format(new Date(iso)).replace('.', '');

const almatyDay = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Almaty' });

/** День матча по Алматы — `ГГГГ-ММ-ДД`: по нему матчи раскладываются на вкладки дней. */
export const dayOf = (iso: string) => almatyDay.format(new Date(iso));

/** Вкладка дня: «Пн» и «15 дек». */
export function dayTab(day: string): { weekday: string; date: string } {
  const d = parse(day);
  const weekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', timeZone: 'UTC' }).format(d);
  const date = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d).replace('.', '');
  return { weekday: weekday.charAt(0).toUpperCase() + weekday.slice(1), date };
}

/** Время матча по Алматы без даты: «10:30». */
export const clock = (iso: string) =>
  new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty' }).format(new Date(iso));
