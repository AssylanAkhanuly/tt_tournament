import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { db } from '@/server/db/client';
import { moreNews, newsArticle } from '@/server/site/news';
import { NewsArticleView } from '@/views/landing/NewsViews';

/* Новость сайта ✳ (30.11.2026, SITE.md «Новости»): черновика и чужого адреса нет — 404. */

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await newsArticle(db(), decodeURIComponent((await params).slug));
  return { title: article ? `${article.title} — ФНТ РК` : 'Новость не найдена — ФНТ РК', description: article?.lead || undefined };
}

export default async function NewsArticlePage({ params }: Props) {
  const slug = decodeURIComponent((await params).slug);
  const article = await newsArticle(db(), slug);
  if (!article) notFound();
  return <NewsArticleView article={article} more={await moreNews(db(), slug, 3, article.lang)} />;
}
