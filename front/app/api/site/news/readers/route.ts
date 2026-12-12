import { db } from '@/server/db/client';
import { noContent, readData } from '@/server/http/drf';
import { countReader } from '@/server/site/news';

/* POST /api/site/news/readers/ {slug} ✳ (12.12.2026) — новость открыли. Зовёт страница новости один раз на браузер
   (`NewsReader`); ответ пустой при любом адресе: чего на сайте нет, ручка не выдаёт. */

export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  const { slug } = await readData(request);
  if (typeof slug === 'string' && slug && slug.length <= 255) await countReader(db(), slug);
  return noContent();
}
