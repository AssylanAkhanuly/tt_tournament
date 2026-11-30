import { ArrowRight, Newspaper } from 'lucide-react';
import Link from 'next/link';

import type { NewsCard } from '@/server/site/news';

import { newsDate } from './format';
import { DISPLAY } from './SiteFrame';

/* Карточки новостей ✳ (30.11.2026, SITE.md «Новости»): обложка (нет — знак-заглушка на подложке бренда),
   дата, заголовок, анонс. Одна разметка на главную и ленту `/news`. */

export function NewsCardItem({ n }: { n: NewsCard }) {
  return (
    <li className="flex" data-testid="news-card">
      <Link href={`/news/${n.slug}`} className="group flex w-full flex-col border border-neutral-200 bg-white transition-colors hover:border-brand-400">
        <div className="relative aspect-[16/9] overflow-hidden bg-brand-50">
          {n.cover ? (
            // eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта
            <img src={n.cover} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
          ) : (
            <span className="flex size-full items-center justify-center text-brand-300" aria-hidden>
              <Newspaper className="size-10" />
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2 p-5">
          <time dateTime={n.publishedOn} className="text-xs font-semibold tracking-widest text-neutral-500 uppercase">
            {newsDate(n.publishedOn)}
          </time>
          <p className="m-0 font-semibold leading-snug text-neutral-900 group-hover:text-brand-600" data-testid="news-card-title">
            {n.title}
          </p>
          {n.lead && <p className="m-0 line-clamp-3 text-sm text-neutral-600">{n.lead}</p>}
        </div>
      </Link>
    </li>
  );
}

/** Блок «Новости» на главной: три последние и «Все новости». Новостей нет — блока нет. */
export function LandingNews({ news }: { news: NewsCard[] }) {
  if (!news.length) return null;
  return (
    <section id="news" className="scroll-mt-16 bg-white" data-testid="site-news">
      <div className="mx-auto max-w-7xl px-4 py-16 md:px-8 md:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className={`${DISPLAY} text-3xl font-bold text-brand-600 md:text-5xl`}>Новости</h2>
          <Link href="/news" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-500" data-testid="news-all">
            Все новости <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
        <ul className="mt-10 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {news.map((n) => (
            <NewsCardItem key={n.slug} n={n} />
          ))}
        </ul>
      </div>
    </section>
  );
}
