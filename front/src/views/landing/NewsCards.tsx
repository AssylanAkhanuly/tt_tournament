import { Newspaper } from 'lucide-react';
import Link from 'next/link';

import type { NewsCard } from '@/server/site/news';

import { newsDate } from './format';
import { SectionHead } from './SectionHead';
import { BRAND_GRADIENT, DISPLAY } from './SiteFrame';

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

/** Полоса из четырёх последних новостей над первым экраном ✳ (04.12.2026, по образцу владельца продукта —
 *  строка заголовков USA TODAY): миниатюра, заголовок, дата. */
export function NewsStrip({ news }: { news: NewsCard[] }) {
  if (!news.length) return null;
  return (
    <ul className="m-0 grid list-none gap-x-6 gap-y-4 p-0 px-5 py-5 sm:grid-cols-2 md:px-8 lg:grid-cols-4" data-testid="news-strip">
      {news.map((n) => (
        <li key={n.slug} data-testid="news-strip-item">
          <Link href={`/news/${n.slug}`} className="group flex items-center gap-3">
            <span className="relative size-14 shrink-0 overflow-hidden rounded-md bg-brand-50">
              {n.cover ? (
                // eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта
                <img src={n.cover} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center text-brand-300" aria-hidden><Newspaper className="size-5" /></span>
              )}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="line-clamp-2 text-sm leading-snug font-medium text-neutral-900 group-hover:text-brand-600">{n.title}</span>
              <time dateTime={n.publishedOn} className="text-xs text-neutral-400">{newsDate(n.publishedOn)}</time>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** «Не пропустите» и «Главное» ✳ (04.12.2026, по образцу владельца продукта — «Could skip» и «Top stories» USA
 *  TODAY): слева мозаика из шести плиток (высокая слева, широкая и квадратная сверху, три квадратные снизу), справа —
 *  строки с миниатюрой, без номеров. Новости из первого экрана и полосы сюда не повторяются (`LandingView`). */
export function LandingNews({ tiles, more }: { tiles: NewsCard[]; more: NewsCard[] }) {
  if (!tiles.length) return null;
  return (
    <section id="news" className="scroll-mt-16" data-testid="site-news">
      <div className={`grid grid-cols-1 gap-8 px-5 py-10 md:px-8 ${more.length ? 'lg:grid-cols-[minmax(0,1fr)_17rem]' : ''}`}>
        <div className="flex min-w-0 flex-col gap-5">
          <SectionHead title="Не пропустите" href="/news" link="Все новости" testId="news-all" />
          <ul className="m-0 grid list-none auto-rows-[11.5rem] grid-cols-2 gap-3 p-0 md:grid-cols-4 md:gap-4">
            {tiles.map((n, i) => (
              <NewsTile key={n.slug} n={n} shape={SHAPES[i] ?? ''} />
            ))}
          </ul>
        </div>
        {more.length > 0 && (
          <aside className="flex flex-col gap-5" data-testid="news-more">
            <h3 className={`${DISPLAY} m-0 text-xl text-brand-600`}>Главное</h3>
            <ul className="m-0 flex list-none flex-col divide-y divide-neutral-100 p-0">
              {more.map((n) => (
                <li key={n.slug} data-testid="news-more-item">
                  <Link href={`/news/${n.slug}`} className="group flex items-center gap-3 py-3 first:pt-0">
                    <span className="relative size-12 shrink-0 overflow-hidden rounded-md bg-brand-50">
                      {n.cover ? (
                        // eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта
                        <img src={n.cover} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                      ) : (
                        <span className="absolute inset-0 flex items-center justify-center text-brand-300" aria-hidden><Newspaper className="size-4" /></span>
                      )}
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="line-clamp-2 text-sm leading-snug font-medium text-neutral-900 group-hover:text-brand-600">{n.title}</span>
                      <time dateTime={n.publishedOn} className="text-xs text-neutral-400">{newsDate(n.publishedOn)}</time>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </section>
  );
}

/** Место плитки в мозаике (четыре колонки): высокая слева, широкая и квадратная сверху, три снизу. */
const SHAPES = ['col-span-2 row-span-2 md:col-span-1', 'col-span-2', '', '', '', ''];

/** Плитка новости: обложка во всю плитку, метка «Новости», заголовок на шторке снизу. */
function NewsTile({ n, shape }: { n: NewsCard; shape: string }) {
  return (
    <li className={`flex ${shape}`} data-testid="news-card">
      <Link href={`/news/${n.slug}`} className="group relative isolate flex w-full flex-col justify-end overflow-hidden rounded-lg bg-brand-950 p-4 text-white">
        {n.cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта
          <img src={n.cover} alt="" loading="lazy" className="absolute inset-0 -z-20 size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
        ) : (
          <span className={`absolute inset-0 -z-20 flex items-center justify-center text-white/15 ${BRAND_GRADIENT}`} aria-hidden>
            <Newspaper className="size-16" />
          </span>
        )}
        <span className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,color-mix(in_srgb,var(--color-brand-950)_90%,transparent),color-mix(in_srgb,var(--color-brand-950)_25%,transparent)_60%,transparent)]" />
        <span className="absolute top-3 left-3 rounded bg-brand-500 px-1.5 py-0.5 text-[11px] font-medium text-brand-950">Новости</span>
        <span className="line-clamp-3 leading-snug font-semibold md:text-[17px]" data-testid="news-card-title">{n.title}</span>
        <time dateTime={n.publishedOn} className="mt-1.5 text-xs text-white/60">{newsDate(n.publishedOn)}</time>
      </Link>
    </li>
  );
}
