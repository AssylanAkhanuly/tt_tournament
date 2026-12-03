import { db } from '@/server/db/client';
import { calendarItems, siteCalendar } from '@/server/site/calendar';
import { filterFromParams } from '@/server/site/calendarModel';
import { buildIcs, icsResponse } from '@/server/site/ics';

/* GET /calendar.ics ✳ (03.12.2026, «ТЗ новый сайт» — «экспорт в iCal/ICS»; SITE.md) — весь опубликованный
   календарь сайта файлом iCalendar; те же отборы, что у страниц (`?category=&region=&status=&age=&from=&to=&q=`).
   `?event=<id>` — одно событие сайта (у турнира платформы свой адрес: `/competitions/<id>/calendar.ics`). */

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const event = url.searchParams.get('event');
  if (event) {
    const one = (await calendarItems(db())).filter((i) => i.key === 'e-' + event);
    if (!one.length) return new Response('Не найдено', { status: 404 });
    return icsResponse(buildIcs(one, { name: one[0].title, origin: url.origin }), 'event.ics');
  }
  const items = await siteCalendar(db(), filterFromParams(Object.fromEntries(url.searchParams)));
  return icsResponse(buildIcs(items, { name: 'Календарь ФНТ РК', origin: url.origin }), 'fnt-rk-calendar.ics');
}
