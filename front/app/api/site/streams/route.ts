import { db } from '@/server/db/client';
import { json } from '@/server/http/drf';
import { liveStreams } from '@/server/site/gallery';

/* GET /api/site/streams/ ✳ (14.12.2026) — трансляции столов для всех: опубликованные видео с отметкой «трансляция»,
   новые первыми (`liveStreams`). Их показывает полоса «Трансляции» во вкладке «Новости» спортсмена. */

export const dynamic = 'force-dynamic';
export async function GET() {
  return json(await liveStreams(db()));
}
