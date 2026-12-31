import { db } from '@/server/db/client';
import { json } from '@/server/http/drf';
import { NEWS_PAGE_SIZE, newsFeed } from '@/server/site/news';

/* GET /api/site/news/feed/?q=&page=&lang= ✳ (11.12.2026) — лента сайта для гостя, та же, что рисует `/news`: только
   опубликованные, новые первыми, по `NEWS_PAGE_SIZE`. Её дочитывает бесконечная прокрутка ленты (SITE.md
   «Новости»); список администратора — `GET /api/site/news/`. */

export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const sp = new URL(request.url).searchParams;
  const q = (sp.get('q') ?? '').slice(0, 200);
  const page = Math.max(1, Number(sp.get('page')) || 1);
  // Язык сайта: у казахского — своя лента; английских новостей федерация пока не пишет — там русские.
  const lang = sp.get('lang') === 'kz' ? 'kz' : 'ru';
  return json(await newsFeed(db(), { q, page, pageSize: NEWS_PAGE_SIZE, lang }));
}
