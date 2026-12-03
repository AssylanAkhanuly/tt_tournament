/* Выгрузка календаря в iCalendar ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел Календарь»: «экспорт в iCal/ICS»;
   SITE.md). Чистая функция без базы: строки календаря → текст VCALENDAR по RFC 5545.

   - События — на весь день: `DTSTART;VALUE=DATE` и `DTEND;VALUE=DATE` со днём **после** последнего (конец в
     iCalendar исключительный: турнир 15–17 декабря — это DTEND 18 декабря).
   - UID постоянный — от id строки (`t-<uuid>@ttfrk.kz` у турнира, `e-<uuid>@ttfrk.kz` у события): повторная
     загрузка в календарь обновляет событие, а не дублирует.
   - Текст экранируется (`\`, `;`, `,`, перевод строки), строки длиннее 75 байт переносятся с пробелом в начале
     продолжения — по байтам UTF-8, не разрывая букву. Конец строки — CRLF.
   - Отменённый турнир уходит со `STATUS:CANCELLED`: календари показывают его зачёркнутым, а не удаляют молча. */

import type { CalendarItem } from './calendarModel';

export type IcsOptions = { name: string; origin: string; now?: Date };

const enc = new TextEncoder();

/** Текст значения: обратная косая, точка с запятой, запятая и перевод строки — экранируются. */
export function escapeText(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
}

/** Перенос длинной строки: не больше 75 байт в физической строке, продолжение — с пробела. */
export function foldLine(line: string): string {
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > 75) {
      out.push(cur);
      cur = ' ';
      bytes = 1;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join('\r\n');
}

const compactDay = (iso: string) => iso.replace(/-/g, '');

/** День после `iso` (конец события в iCalendar исключительный). */
export function nextDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

export function buildIcs(items: CalendarItem[], opts: IcsOptions): string {
  const now = stamp(opts.now ?? new Date());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FNT RK//ttfrk.kz calendar//RU',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(opts.name)}`,
    'X-WR-TIMEZONE:Asia/Almaty',
  ];
  for (const i of items) {
    if (!i.startsOn) continue;
    const url = i.href ? opts.origin + i.href : i.url;
    const location = [i.place, i.region].filter(Boolean).join(', ');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${i.key}@ttfrk.kz`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${compactDay(i.startsOn)}`,
      `DTEND;VALUE=DATE:${compactDay(nextDay(i.endsOn && i.endsOn >= i.startsOn ? i.endsOn : i.startsOn))}`,
      `SUMMARY:${escapeText(i.title)}`,
      ...(location ? [`LOCATION:${escapeText(location)}`] : []),
      ...(i.description.trim() ? [`DESCRIPTION:${escapeText(i.description.trim())}`] : []),
      ...(url ? [`URL:${url}`] : []),
      `STATUS:${i.cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

/** Ответ с календарём: тип по RFC 5545 и имя файла для скачивания. */
export function icsResponse(body: string, filename: string): Response {
  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'public, max-age=300',
    },
  });
}
