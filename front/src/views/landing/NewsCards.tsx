import { Newspaper } from 'lucide-react';
import Link from 'next/link';

import type { NewsCard } from '@/server/site/news';

import { newsDate } from './format';
import { SectionHead } from './SectionHead';
import { DISPLAY } from './SiteFrame';

/* Карточки новостей ✳ (30.11.2026, SITE.md «Новости»): обложка (нет — знак-заглушка на подложке бренда),
   дата, заголовок, анонс. Одна разметка на главную и ленту `/news`. */

/** `bare` — без рамки: на главной карточки стоят в общей рамке блока. */
export function NewsCardItem({ n, bare }: { n: NewsCard; bare?: boolean }) {
  return (
    <li className="flex" data-testid="news-card">
      <Link href={`/news/${n.slug}`} className={`group flex w-full flex-col bg-white transition-colors ${bare ? 'hover:bg-brand-50' : 'border border-neutral-200 hover:border-brand-400'}`}>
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

/** Блок «Новости» на главной ✳ (03.12.2026, раскладка ttfrk.kz): три последние карточками и тёмная колонка
 *  «Другие новости» — следующие пять строками (заголовок и начало анонса). Новостей нет — блока нет. */
export function LandingNews({ news }: { news: NewsCard[] }) {
  if (!news.length) return null;
  const cards = news.slice(0, 3);
  const more = news.slice(3);
  return (
    <section id="news" className="scroll-mt-16 bg-white" data-testid="site-news">
      <div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
        <SectionHead title="Новости" href="/news" link="К новостям" testId="news-all" />
        <div className={`mt-8 grid border border-neutral-200 ${more.length ? 'lg:grid-cols-[3fr_1fr]' : ''}`}>
          <ul className="m-0 grid list-none gap-px bg-neutral-200 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((n) => (
              <NewsCardItem key={n.slug} n={n} bare />
            ))}
          </ul>
          {more.length > 0 && (
            <aside className="flex flex-col gap-5 bg-brand-950 p-6 text-white md:p-8" data-testid="news-more">
              <h3 className={`${DISPLAY} m-0 text-xl font-bold`}>Другие новости</h3>
              <ul className="m-0 flex list-none flex-col gap-5 p-0">
                {more.map((n) => (
                  <li key={n.slug} data-testid="news-more-item">
                    <Link href={`/news/${n.slug}`} className="group flex flex-col gap-1">
                      <span className="text-sm font-semibold leading-snug uppercase group-hover:text-brand-300">{n.title}</span>
                      <time dateTime={n.publishedOn} className="text-xs text-white/50">{newsDate(n.publishedOn)}</time>
                    </Link>
                  </li>
                ))}
              </ul>
            </aside>
          )}
        </div>
      </div>
    </section>
  );
}
