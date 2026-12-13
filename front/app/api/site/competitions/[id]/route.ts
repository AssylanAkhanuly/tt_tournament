import { withUser } from '@/server/auth/session';
import { db } from '@/server/db/client';
import { json, notFound } from '@/server/http/drf';
import { competition } from '@/server/site/competition';

/* GET /api/site/competitions/<id>/ ✳ (30.11.2026) — то же, что страница соревнования показывает гостю
   (`/competitions/<id>`): только опубликованное, несыгранные матчи — когда расписание отправлено. Нужна
   кабинету спортсмена (страница турнира по образцу Deuce): ручка расписания (`schedule/`) открыта только
   судьям и федерации. ✳ (14.12.2026) Вошедшему участнику турнира — и без публикации (`competition`, `participant`). */

export const dynamic = 'force-dynamic';
export const GET = withUser<{ params: Promise<{ id: string }> }>(async (_request, { params }, user) => {
  const c = await competition(db(), (await params).id, { participant: user?.id ?? null });
  return c ? json(c) : notFound();
});
