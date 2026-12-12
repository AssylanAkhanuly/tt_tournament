import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { NEWS_PAGE_SIZE, newsFeed } from '@/server/site/news';
import { NewsFeedView } from '@/views/landing/NewsViews';

/* Лента новостей сайта ✳ (30.11.2026, SITE.md «Новости»). Данные — прямо из базы, как у главной. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Новости — Федерация настольного тенниса Республики Казахстан' };

/* Первая порция — с сервера, дальше лента дочитывается прокруткой ✳ (11.12.2026). `?page=` больше не читается:
   страниц у ленты нет. `key` по запросу — новый поиск начинает ленту заново. */
export default async function NewsFeedPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? '').slice(0, 200);
  const feed = await newsFeed(db(), { q, page: 1, pageSize: NEWS_PAGE_SIZE });
  return <NewsFeedView key={q} items={feed.results} q={q} count={feed.count} />;
}
