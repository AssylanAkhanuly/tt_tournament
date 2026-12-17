'use client';

/* Новости на сайте ✳ (30.11.2026, «ТЗ новый сайт» — «Новости», «Карточка новости»; SITE.md «Новости»).
   Лента `/news` — по 12, новые первыми, поиск по заголовку (`?q=`); дальше — бесконечной прокруткой (`useFeed`). ✳ (11.12.2026, образец —
   «Inkbyte — News Portal Website», dribbble.com/shots/25970635): светлая шапка с сеткой линий, крупный заголовок и
   поиск «таблеткой» с коралловой кнопкой; на первой странице без поиска — крупная новость с коралловой кнопкой
   в вырезе угла и три сбоку, остальные — на тёмной полосе «Ранее». Рубрик образца нет — у новостей их нет. Новость
   `/news/<slug>` — заголовок, дата, автор (если есть), обложка, анонс, текст (готовый очищенный HTML с
   сервера), ниже — ещё три новости. Данные — с сервера готовыми (`app/news/…`).

   ✳ 16.12.2026 (рамка сайта — по образцу toulousefc.com, как календарь): обе страницы тёмные — огромный узкий заголовок,
   тёмный поиск, «Ранее» — золотым заголовком без своей полосы, текст новости белым, комментарии — светлой карточкой. */

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useRef, useState } from 'react';

import { Loading } from '@/shared/ui/Loading';

import type { NewsArticle, NewsCard } from '@/server/site/news';

import { newsDate } from './format';
import { LeadCard, NewsCardItem, SideCard } from './NewsCards';
import { NewsCover, WholeCover } from './NewsCover';
import { NewsReader } from './NewsReader';
import { Comments } from '@/features/site-comments';
import { TEXT_COLOR_CLASSES } from '@/shared/lib/textColors';
import { CONDENSED } from './landingStyles';
import { CONTAINER } from './shot';
import { HeroSearch, PageHero } from './PageHero';
import { SiteFrame } from './SiteFrame';

/** Лента дочитывается сама ✳ (11.12.2026, просьба владельца продукта: бесконечная прокрутка вместо страниц).
    Метка под лентой попадает в окно (с запасом в экран) — запрашивается следующая порция
    `GET /api/site/news/feed/?q=&page=`; пока идёт запрос — крутилка, всё пришло — метки нет. */
function useFeed(first: NewsCard[], q: string, count: number) {
  const [items, setItems] = useState(first);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const page = useRef(1);
  const more = items.length < count;
  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      const p = new URLSearchParams({ page: String(page.current + 1) });
      if (q) p.set('q', q);
      const r = await fetch(`/api/site/news/feed/?${p}`);
      if (!r.ok) throw new Error(String(r.status));
      const body = (await r.json()) as { results: NewsCard[] };
      page.current += 1;
      // Новость могла выйти между порциями — та же строка придёт второй раз; повтор не рисуем.
      setItems((had) => [...had, ...body.results.filter((n) => !had.some((h) => h.slug === n.slug))]);
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [q]);
  const observer = useRef<IntersectionObserver | null>(null);
  const sentinel = useCallback(
    (el: HTMLDivElement | null) => {
      observer.current?.disconnect();
      if (!el || !more || failed) return;
      // Только «метка в окне»: «уже проскочили» (прыжок в подвал) грузить нельзя — браузер держит подвал на месте
      // (scroll anchoring), метка снова выше окна, и лента дочитала бы весь архив (3000+) подряд.
      observer.current = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && void load(), { rootMargin: '0px 0px 100% 0px' });
      observer.current.observe(el);
    },
    // Порция дорисована — метка та же, но наблюдатель пересоздаётся: если она всё ещё в окне, грузим дальше.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [load, more, failed, items.length],
  );
  return { items, loading, failed, sentinel };
}

export function NewsFeedView({ items: first, q, count }: { items: NewsCard[]; q: string; count: number }) {
  const { items, loading, failed, sentinel } = useFeed(first, q, count);
  // Без поиска — блоками «одна крупная и три рядом» по всей ленте ✳ 17.12.2026 (замечание федерации: «одну большую и
  // рядом мелкие и так же рядом далее», docs/refs/zamechaniya-sayt-2026-12-17.md); крупная — то слева, то справа.
  // С поиском — просто сетка.
  const front = !q && items.length > 0;
  const blocks: NewsCard[][] = [];
  if (front) for (let i = 0; i < items.length; i += 4) blocks.push(items.slice(i, i + 4));
  const rest = front ? [] : items;
  return (
    <SiteFrame testId="site-news-feed" dark>
      <PageHero title="Новости" dark>
        <HeroSearch action="/news" q={q} placeholder="Поиск по заголовку" testId="news-feed-search" dark />
      </PageHero>

      {!items.length && (
        <div className={`${CONTAINER} pb-16`}>
          <p className="m-0 rounded-3xl border border-dashed border-white/20 px-6 py-10 text-center text-white/60" data-testid="news-feed-empty">
            {q ? 'По запросу новостей нет' : 'Новостей пока нет'}
          </p>
        </div>
      )}

      {front && (
        <div className={`${CONTAINER} flex flex-col gap-10 pb-14 md:gap-14 md:pb-20`}>
          {blocks.map(([lead, ...side], k) => (
            <ul
              key={lead.slug}
              className={
                'm-0 grid list-none gap-8 p-0 ' +
                (side.length ? (k % 2 ? 'lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:[&>li:first-child]:order-2' : 'lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]') : '')
              }
              data-testid="news-block"
            >
              <LeadCard n={lead} />
              {side.length > 0 && (
                <li className="flex">
                  <ul className="m-0 flex w-full list-none flex-col justify-start gap-6 p-0">
                    {side.map((n) => (
                      <SideCard key={n.slug} n={n} />
                    ))}
                  </ul>
                </li>
              )}
            </ul>
          ))}
        </div>
      )}

      {rest.length > 0 && (
        <section>
          <div className={`${CONTAINER} pb-14 md:pb-20`}>
            <ul className="m-0 grid list-none gap-x-6 gap-y-10 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {rest.map((n) => (
                <NewsCardItem key={n.slug} n={n} />
              ))}
            </ul>
          </div>
        </section>
      )}

      {items.length < count && (
        <div>
          <div ref={sentinel} className="flex justify-center pt-2 pb-16" data-testid="news-more">
            {failed ? (
              <span className="text-sm text-white/60" data-testid="news-more-failed">
                Не удалось загрузить
              </span>
            ) : (
              loading && <Loading className="py-0" />
            )}
          </div>
        </div>
      )}
    </SiteFrame>
  );
}

/** Типографика текста новости: HTML приходит готовым, поэтому оформление — на родителе. */
const PROSE = [
  TEXT_COLOR_CLASSES,
  'text-[17px] leading-[1.7] text-white/85 break-words',
  '[&_p]:my-4 [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-white [&_h3]:text-white [&_h3]:mt-8 [&_h3]:mb-2 [&_h3]:text-xl [&_h3]:font-semibold [&_h4]:mt-6 [&_h4]:font-semibold',
  '[&_a]:text-yellow-400 [&_a]:underline [&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_li_p]:my-0',
  '[&_blockquote]:my-6 [&_blockquote]:border-l-4 [&_blockquote]:border-yellow-400 [&_blockquote]:pl-4 [&_blockquote]:text-white/70',
  '[&_img]:my-6 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-2xl [&_iframe]:my-6 [&_iframe]:aspect-video [&_iframe]:w-full [&_iframe]:rounded-2xl [&_iframe]:border-0',
  '[&_table]:my-6 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_table]:border-collapse [&_table]:text-[15px] [&_td]:border [&_td]:border-white/15 [&_td]:px-3 [&_td]:py-2 [&_th]:border [&_th]:border-white/15 [&_th]:px-3 [&_th]:py-2',
].join(' ');

export function NewsArticleView({ article, more }: { article: NewsArticle; more: NewsCard[] }) {
  const href = '/news/' + article.slug;
  const meta = (
    <>
      <time dateTime={article.publishedOn} data-testid="news-article-date">
        {newsDate(article.publishedOn)}
      </time>
      {article.author ? ' · ' + article.author : ''}
    </>
  );
  // «Назад» — в левом верхнем углу, с обложкой и без неё ✳ 12.12.2026, просьба владельца продукта.
  const back = (on: string) => (
    <Link href="/news" className={`${CONDENSED} inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm ${on}`} data-testid="news-back">
      <ArrowLeft className="size-4" aria-hidden /> Новости
    </Link>
  );
  return (
    <SiteFrame testId="site-news-article" dark>
      {article.cover ? (
        <NewsCover src={article.cover} back={back('bg-white/15 text-white backdrop-blur-sm hover:bg-white/25')}>
          <h1 className={`${CONDENSED} m-0 max-w-5xl text-[clamp(32px,4.6vw,72px)] leading-[0.95] break-words`} data-testid="site-page-title">
            {article.title}
          </h1>
          <p className="m-0 text-[15px] text-white/80">{meta}</p>
        </NewsCover>
      ) : (
        <div className="relative">
          <div className={`${CONTAINER} absolute inset-x-0 top-0 z-10`}>{back('bg-white/10 text-white hover:bg-white/20')}</div>
          <PageHero title={article.title} dark>
            <p className="m-0 text-sm text-white/60">{meta}</p>
          </PageHero>
        </div>
      )}
      <article className="mx-auto max-w-3xl px-4 pt-10 pb-12 md:px-8 md:pt-14 md:pb-16">
        {article.cover && <WholeCover src={article.cover} />}
        {article.lead && (
          <p className="m-0 mb-6 text-xl leading-relaxed font-medium text-white" data-testid="news-article-lead">
            {article.lead}
          </p>
        )}
        <div className={PROSE} data-testid="news-article-body" dangerouslySetInnerHTML={{ __html: article.body }} />
      </article>
      {/* Комментарии — в тёмной теме платформы поддеревом (`data-theme-scope`) ✳ 16.12.2026: поля и кнопки общие с кабинетами. */}
      <div data-theme-scope="dark" className="mx-auto mb-14 max-w-3xl rounded-3xl bg-white/[0.06] px-4 py-6 text-neutral-900 ring-1 ring-white/10 md:mb-20 md:px-8 md:py-8">
        <Comments news={article.id} look="site" back={href + '#comments'} />
      </div>
      <NewsReader slug={article.slug} />
      {more.length > 0 && (
        <section className="border-t border-white/10">
          <div className="mx-auto max-w-7xl px-4 py-12 md:px-8 md:py-16">
            <h2 className={`${CONDENSED} m-0 text-3xl text-yellow-400 md:text-4xl`}>Ещё новости</h2>
            <ul className="mt-8 grid list-none gap-x-6 gap-y-10 p-0 sm:grid-cols-2 lg:grid-cols-3">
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
