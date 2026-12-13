import { db } from '@/server/db/client';
import { json } from '@/server/http/drf';
import { streamCards } from '@/server/site/streams';

/* GET /api/site/streams/ ✳ (14.12.2026) — трансляции столов для всех: опубликованные видео с отметкой «трансляция»,
   новые первыми, с матчем своего стола из опубликованного расписания (`streamCards`). Их показывает полоса
   «Трансляции» во вкладке «Новости» спортсмена. */

export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  return json(await streamCards(db(), request));
}
