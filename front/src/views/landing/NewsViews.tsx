'use client';

/* Новости на сайте ✳ (30.11.2026, «ТЗ новый сайт» — «Новости», «Карточка новости»; SITE.md «Новости»).
   Лента `/news` — карточки по 12, новые первыми, поиск по заголовку (`?q=`), страницы (`?page=`). Новость
   `/news/<slug>` — заголовок, дата, автор (если есть), обложка, анонс, текст (готовый очищенный HTML с
   сервера), ниже — ещё три новости. Данные — с сервера готовыми (`app/news/…`). */

import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import Link from 'next/link';

import type { NewsArticle, NewsCard } from '@/server/site/news';

import { newsDate } from './format';
import { NewsCardItem } from './NewsCards';
import { DISPLAY, SiteBand, SiteFrame } from './SiteFrame';

const pageHref = (page: number, q: string) => {
  const p = new URLSearchParams();
  if (q) p.set('q', q);
  if (page > 1) p.set('page', String(page));
  const s = p.toString();
  return '/news' + (s ? '?' + s : '');
};

export function NewsFeedView({ items, q, page, pages }: { items: NewsCard[]; q: string; page: number; pages: number }) {
  return (
    <SiteFrame testId="site-news-feed">
      <SiteBand title="Новости">
        <form action="/news" method="get" role="search" className="mt-2 flex max-w-xl items-center gap-2 border border-white/20 bg-white/5 px-3 focus-within:border-brand-400">
          <Search className="size-4 shrink-0 text-white/60" aria-hidden />
          <input
            name="q"
            defaultValue={q}
            placeholder="Поиск по заголовку"
            aria-label="Поиск по заголовку"
            className="h-11 min-w-0 flex-1 border-0 bg-transparent text-white outline-none placeholder:text-white/50"
            data-testid="news-feed-search"
          />
        </form>
      </SiteBand>
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-8 md:py-16">
        {items.length ? (
          <ul className="grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((n) => (
              <NewsCardItem key={n.slug} n={n} />
            ))}
          </ul>
        ) : (
          <p className="border border-dashed border-neutral-300 px-6 py-10 text-center text-neutral-500" data-testid="news-feed-empty">
            {q ? 'По запросу новостей нет' : 'Новостей пока нет'}
          </p>
        )}
        {pages > 1 && (
          <nav aria-label="Страницы" className="mt-10 flex items-center justify-center gap-6 text-sm" data-testid="news-pages">
            {page > 1 ? (
              <Link href={pageHref(page - 1, q)} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-500" data-testid="news-prev">
                <ArrowLeft className="size-4" aria-hidden /> Новее
              </Link>
            ) : (
              <span className="w-16" />
            )}
            <span className="text-neutral-500 tabular-nums" data-testid="news-page">
              {page} из {pages}
            </span>
            {page < pages ? (
              <Link href={pageHref(page + 1, q)} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-500" data-testid="news-next">
                Старее <ArrowRight className="size-4" aria-hidden />
              </Link>
            ) : (
              <span className="w-16" />
            )}
          </nav>
        )}
      </div>
    </SiteFrame>
  );
}

/** Типографика текста новости: HTML приходит готовым, поэтому оформление — на родителе. */
const PROSE = [
  'text-[17px] leading-[1.7] text-neutral-800 break-words',
  '[&_p]:my-4 [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:mt-8 [&_h3]:mb-2 [&_h3]:text-xl [&_h3]:font-semibold [&_h4]:mt-6 [&_h4]:font-semibold',
  '[&_a]:text-brand-600 [&_a]:underline [&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1',
  '[&_blockquote]:my-6 [&_blockquote]:border-l-4 [&_blockquote]:border-brand-500 [&_blockquote]:pl-4 [&_blockquote]:text-neutral-600',
  '[&_img]:my-6 [&_img]:h-auto [&_img]:max-w-full',
  '[&_table]:my-6 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_table]:border-collapse [&_table]:text-[15px] [&_td]:border [&_td]:border-neutral-200 [&_td]:px-3 [&_td]:py-2 [&_th]:border [&_th]:border-neutral-200 [&_th]:px-3 [&_th]:py-2',
].join(' ');

export function NewsArticleView({ article, more }: { article: NewsArticle; more: NewsCard[] }) {
  return (
    <SiteFrame testId="site-news-article">
      <SiteBand
        kicker={
          <Link href="/news" className="inline-flex items-center gap-1 hover:text-white">
            <ArrowLeft className="size-3.5" aria-hidden /> Новости
          </Link>
        }
        title={article.title}
      >
        <p className="m-0 text-sm text-white/70">
          <time dateTime={article.publishedOn} data-testid="news-article-date">
            {newsDate(article.publishedOn)}
          </time>
          {article.author ? ' · ' + article.author : ''}
        </p>
      </SiteBand>
      <article className="mx-auto max-w-3xl px-4 py-10 md:px-8 md:py-14">
        {article.cover && (
          // eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта
          <img src={article.cover} alt="" className="mb-8 aspect-[16/9] w-full object-cover" data-testid="news-article-cover" />
        )}
        {article.lead && (
          <p className="m-0 mb-6 text-xl leading-relaxed font-medium text-neutral-900" data-testid="news-article-lead">
            {article.lead}
          </p>
        )}
        <div className={PROSE} data-testid="news-article-body" dangerouslySetInnerHTML={{ __html: article.body }} />
      </article>
      {more.length > 0 && (
        <section className="bg-neutral-50">
          <div className="mx-auto max-w-7xl px-4 py-12 md:px-8 md:py-16">
            <h2 className={`${DISPLAY} m-0 text-2xl font-bold text-brand-600 md:text-3xl`}>Ещё новости</h2>
            <ul className="mt-8 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {more.map((n) => (
                <NewsCardItem key={n.slug} n={n} />
              ))}
            </ul>
          </div>
        </section>
      )}
    </SiteFrame>
  );
}
