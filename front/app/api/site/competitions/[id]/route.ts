import { db } from '@/server/db/client';
import { json, notFound } from '@/server/http/drf';
import { competition } from '@/server/site/competition';

/* GET /api/site/competitions/<id>/ ✳ (30.11.2026) — то же, что страница соревнования показывает гостю
   (`/competitions/<id>`): только опубликованное, несыгранные матчи — когда расписание отправлено. Нужна
   кабинету спортсмена (страница турнира по образцу Deuce): ручка расписания (`schedule/`) открыта только
   судьям и федерации. */

export const dynamic = 'force-dynamic';
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await competition(db(), (await params).id);
  return c ? json(c) : notFound();
}
