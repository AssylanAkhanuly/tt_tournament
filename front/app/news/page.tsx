import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { newsFeed } from '@/server/site/news';
import { NewsFeedView } from '@/views/landing/NewsViews';

/* Лента новостей сайта ✳ (30.11.2026, SITE.md «Новости»). Данные — прямо из базы, как у главной. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Новости — Федерация настольного тенниса Республики Казахстан' };

const PAGE_SIZE = 12;

export default async function NewsFeedPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? '').slice(0, 200);
  const page = Math.max(1, Number(sp.page) || 1);
  const feed = await newsFeed(db(), { q, page, pageSize: PAGE_SIZE });
  return <NewsFeedView items={feed.results} q={q} page={page} pages={Math.ceil(feed.count / PAGE_SIZE)} />;
}
