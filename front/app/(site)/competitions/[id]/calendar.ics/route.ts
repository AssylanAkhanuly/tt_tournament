import { db } from '@/server/db/client';
import { calendarItems } from '@/server/site/calendar';
import { buildIcs, icsResponse } from '@/server/site/ics';

/* GET /competitions/<id>/calendar.ics ✳ (03.12.2026, SITE.md) — «Добавить в календарь» со страницы соревнования:
   одно событие на весь день, только опубликованный турнир (черновика — 404). */

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const one = (await calendarItems(db())).filter((i) => i.key === 't-' + id);
  if (!one.length || !one[0].startsOn) return new Response('Не найдено', { status: 404 });
  return icsResponse(buildIcs(one, { name: one[0].title, origin: new URL(request.url).origin }), 'competition.ics');
}
