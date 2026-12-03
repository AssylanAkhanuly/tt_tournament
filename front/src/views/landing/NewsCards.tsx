import { Newspaper } from 'lucide-react';
import Link from 'next/link';

import type { NewsCard } from '@/server/site/news';

import { newsDate } from './format';
import { SectionHead } from './SectionHead';
import { BRAND_GRADIENT } from './SiteFrame';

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

/** Блок «Новости» на главной ✳ (04.12.2026, по образцу владельца продукта — новостная главная): слева плитки с
 *  заголовком поверх обложки — первая крупно на две строки, четыре рядом; справа «Другие новости» — следующие пять
 *  строками с миниатюрой (без номеров — ✳ 04.12.2026, решение владельца продукта). Новости, ушедшие в первый экран, сюда не попадают (`LandingView`). Новостей
 *  нет — блока нет. */
export function LandingNews({ news }: { news: NewsCard[] }) {
  if (!news.length) return null;
  const tiles = news.slice(0, TILES);
  const more = news.slice(TILES, TILES + MORE);
  return (
    <section id="news" className="scroll-mt-16 bg-white" data-testid="site-news">
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-8 md:py-16">
        <SectionHead title="Новости" href="/news" link="Все новости" testId="news-all" />
        <div className={`mt-6 grid gap-6 ${more.length ? 'lg:grid-cols-[minmax(0,1fr)_20rem]' : ''}`}>
          <ul className="m-0 grid list-none auto-rows-[13rem] gap-3 p-0 sm:grid-cols-2 lg:grid-cols-[1.15fr_1fr_1fr]">
            {tiles.map((n, i) => (
              <NewsTile key={n.slug} n={n} big={i === 0} />
            ))}
          </ul>
          {more.length > 0 && (
            <aside className="flex flex-col overflow-hidden rounded-2xl border border-neutral-200" data-testid="news-more">
              <h3 className="m-0 px-5 pt-4 pb-2 text-base font-semibold text-brand-600">Другие новости</h3>
              <ul className="m-0 flex list-none flex-col p-0">
                {more.map((n) => (
                  <li key={n.slug} data-testid="news-more-item">
                    <Link href={`/news/${n.slug}`} className="group flex items-stretch border-t border-neutral-100 hover:bg-brand-50">
                      <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-5 py-3">
                        <span className="line-clamp-2 text-sm leading-snug font-semibold text-neutral-900 group-hover:text-brand-600">{n.title}</span>
                        <time dateTime={n.publishedOn} className="text-xs text-neutral-500">{newsDate(n.publishedOn)}</time>
                      </span>
                      <span className="relative w-24 shrink-0 overflow-hidden bg-brand-50">
                        {n.cover ? (
                          // eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта
                          <img src={n.cover} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                        ) : (
                          <span className="absolute inset-0 flex items-center justify-center text-brand-300" aria-hidden><Newspaper className="size-5" /></span>
                        )}
                      </span>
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

const TILES = 5;
const MORE = 5;

/** Плитка новости: обложка во всю плитку, дата и заголовок на шторке снизу. */
function NewsTile({ n, big }: { n: NewsCard; big: boolean }) {
  return (
    <li className={`flex ${big ? 'sm:col-span-2 lg:col-span-1 lg:row-span-2' : ''}`} data-testid="news-card">
      <Link href={`/news/${n.slug}`} className="group relative isolate flex w-full flex-col justify-end overflow-hidden rounded-xl bg-brand-950 p-4 text-white md:p-5">
        {n.cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта
          <img src={n.cover} alt="" loading="lazy" className="absolute inset-0 -z-20 size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
        ) : (
          <span className={`absolute inset-0 -z-20 flex items-center justify-center text-white/15 ${BRAND_GRADIENT}`} aria-hidden>
            <Newspaper className="size-16" />
          </span>
        )}
        <span className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,color-mix(in_srgb,var(--color-brand-950)_92%,transparent),color-mix(in_srgb,var(--color-brand-950)_35%,transparent)_55%,transparent)]" />
        <span className={`m-0 leading-snug font-semibold ${big ? 'line-clamp-4 text-xl tracking-tight md:text-2xl' : 'line-clamp-3 text-sm md:text-base'}`} data-testid="news-card-title">
          {n.title}
        </span>
        <time dateTime={n.publishedOn} className="mt-2 text-xs text-white/65">{newsDate(n.publishedOn)}</time>
      </Link>
    </li>
  );
}
