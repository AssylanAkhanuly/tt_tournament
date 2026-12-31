'use client';

/* Новости на сайте ✳ (30.11.2026, «ТЗ новый сайт» — «Новости», «Карточка новости»; SITE.md «Новости»).
   Лента `/news` — по 12, новые первыми, поиск по заголовку (`?q=`); дальше — бесконечной прокруткой (`useFeed`). ✳ (11.12.2026, образец —
   «Inkbyte — News Portal Website», dribbble.com/shots/25970635): светлая шапка с сеткой линий, крупный заголовок и
   поиск «таблеткой» с коралловой кнопкой; на первой странице без поиска — крупная новость с коралловой кнопкой
   в вырезе угла и три сбоку, остальные — на тёмной полосе «Ранее». Рубрик образца нет — у новостей их нет. Новость
   `/news/<slug>` — заголовок, дата, автор (если есть), обложка, анонс, текст (готовый очищенный HTML с
   сервера), ниже — ещё три новости. Данные — с сервера готовыми (`app/news/…`).

   ✳ 20.12.2026 — новый вид сайта: светлые карточки на песочном, шапка-снимок. ✳ 28.12.2026 (просьба владельца продукта: «по
   образцу») страница новости — как у федерации бадминтона Англии: обложка от края до края, заголовок на ней (`ArticleHead`). */

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { Loading } from '@/shared/ui/Loading';

import type { NewsArticle, NewsCard } from '@/server/site/news';

import { ArticleHero, ArticleShare, COLUMN } from './ArticleHead';
import { newsDate } from './format';
import { LeadCard, NewsCardItem, SideCard } from './NewsCards';
import { INNER } from './court/courtStyles';
import { useNewsOf } from './useNewsOf';
import { NewsReader } from './NewsReader';
import { Comments } from '@/features/site-comments';
import { TEXT_COLOR_CLASSES } from '@/shared/lib/textColors';
import { T, useSiteLang } from '@/shared/i18n/Site';
import { EMPTY } from './landingStyles';
import { HeroSearch, PageHero, Toolbar } from './PageHero';
import { HEADING, SiteFrame } from './SiteFrame';

/** Лента дочитывается сама ✳ (11.12.2026, просьба владельца продукта: бесконечная прокрутка вместо страниц).
    Метка под лентой попадает в окно (с запасом в экран) — запрашивается следующая порция
    `GET /api/site/news/feed/?q=&page=`; пока идёт запрос — крутилка, всё пришло — метки нет. */
function useFeed(first: NewsCard[], q: string, count: number, lang: string) {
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
      if (lang !== 'ru') p.set('lang', lang);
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
  }, [q, lang]);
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

export function NewsFeedView({ items, q, count }: { items: NewsCard[]; q: string; count: number }) {
  const feed = useNewsOf({ items, count }, q);
  // `key` — сменили язык: лента начинается заново.
  return <Feed key={feed.lang} items={feed.items} q={q} count={feed.count} lang={feed.lang} />;
}

function Feed({ items: first, q, count, lang }: { items: NewsCard[]; q: string; count: number; lang: string }) {
  const { items, loading, failed, sentinel } = useFeed(first, q, count, lang);
  // Без поиска — блоками «одна крупная и три рядом» по всей ленте ✳ 17.12.2026 (замечание федерации: «одну большую и
  // рядом мелкие и так же рядом далее», docs/refs/zamechaniya-sayt-2026-12-17.md); крупная — то слева, то справа.
  // С поиском — просто сетка.
  const front = !q && items.length > 0;
  const blocks: NewsCard[][] = [];
  if (front) for (let i = 0; i < items.length; i += 4) blocks.push(items.slice(i, i + 4));
  const rest = front ? [] : items;
  return (
    <SiteFrame testId="site-news-feed">
      <PageHero title="Новости" />
      <Toolbar><HeroSearch action="/news" q={q} placeholder="Поиск по заголовку" testId="news-feed-search" /></Toolbar>

      {!items.length && (
        <div className={`${INNER} pt-6`}>
          <p className={EMPTY} data-testid="news-feed-empty">
            <T>{q ? 'По запросу новостей нет' : 'Новостей пока нет'}</T>
          </p>
        </div>
      )}

      {front && (
        <div className={`${INNER} flex flex-col gap-4 pt-5 md:pt-6`}>
          {blocks.map(([lead, ...side], k) => (
            <ul
              key={lead.slug}
              className={
                'm-0 grid list-none gap-4 p-0 ' +
                (side.length ? (k % 2 ? 'lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:[&>li:first-child]:order-2' : 'lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]') : '')
              }
              data-testid="news-block"
            >
              <LeadCard n={lead} accent={k === 0} />
              {side.length > 0 && (
                <li className="flex">
                  <ul className="m-0 flex w-full list-none flex-col gap-4 p-0">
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
          <div className={`${INNER} pt-6 md:pt-8`}>
            <ul className="m-0 grid list-none gap-x-4 gap-y-10 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {rest.map((n) => (
                <NewsCardItem key={n.slug} n={n} />
              ))}
            </ul>
          </div>
        </section>
      )}

      {items.length < count && (
        <div>
          <div ref={sentinel} className="flex justify-center pt-8" data-testid="news-more">
            {failed ? (
              <span className="text-[0.9375rem] text-neutral-700" data-testid="news-more-failed">
                <T>Не удалось загрузить</T>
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
  'text-[1.0625rem] leading-[1.7] text-sky-950 break-words',
  '[&_p]:my-4 [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-2xl [&_h2]:font-semibold [&_h3]:mt-8 [&_h3]:mb-2 [&_h3]:text-xl [&_h3]:font-semibold [&_h4]:mt-6 [&_h4]:font-semibold',
  '[&_a]:underline [&_a]:underline-offset-4 [&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_li_p]:my-0',
  '[&_blockquote]:my-6 [&_blockquote]:border-l-4 [&_blockquote]:border-(--pv-accent) [&_blockquote]:pl-5',
  '[&_img]:my-6 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-2xl [&_iframe]:my-6 [&_iframe]:aspect-video [&_iframe]:w-full [&_iframe]:rounded-2xl [&_iframe]:border-0',
  '[&_table]:my-6 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto [&_table]:border-collapse [&_table]:text-[0.9375rem] [&_td]:border [&_td]:border-sky-950/15 [&_td]:px-3 [&_td]:py-2 [&_th]:border [&_th]:border-sky-950/15 [&_th]:px-3 [&_th]:py-2',
].join(' ');

export function NewsArticleView({ article, more }: { article: NewsArticle; more: NewsCard[] }) {
  const href = '/news/' + article.slug;
  // Сменили язык на самой странице — открывается версия новости на нём, если она есть.
  const site = useSiteLang();
  const seen = useRef(site);
  const router = useRouter();
  useEffect(() => {
    if (seen.current === site) return;
    seen.current = site;
    const to = article.versions[site === 'kk' ? 'kz' : site];
    if (to && to !== article.slug) router.replace('/news/' + to);
  }, [site, article, router]);
  return (
    <SiteFrame testId="site-news-article">
      <article className="text-sky-950">
        <ArticleHero cover={article.cover} title={article.title}>
          <time dateTime={article.publishedOn} data-testid="news-article-date"><T>{newsDate(article.publishedOn)}</T></time>
          {' · '}<T>{article.readMin} мин чтения</T>
          {article.author ? ' · ' + article.author : ''}
        </ArticleHero>
        <div className={`${COLUMN} pt-4 pb-10 md:pt-5 md:pb-16`}>
          <div className="flex justify-end"><ArticleShare title={article.title} /></div>
          {article.lead && <p className="m-0 mt-5 text-[1.1875rem] leading-[1.5] font-semibold tracking-[-0.01em] md:text-[1.3125rem]" data-testid="news-article-lead">{article.lead}</p>}
          <div className={PROSE + ' mt-5 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0'} data-testid="news-article-body" dangerouslySetInnerHTML={{ __html: article.body }} />
        </div>
      </article>
      <div className={`${COLUMN} border-t border-sky-950/15 pt-8 md:pt-10`}><Comments news={article.id} look="site" back={href + '#comments'} /></div>
      <NewsReader slug={article.slug} />
      {more.length > 0 && (
        <section className={`${INNER} pt-14 md:pt-20`}>
          <h2 className={`${HEADING} m-0 mb-6 md:mb-9`}><T>Ещё новости</T></h2>
          <ul className="m-0 grid list-none gap-x-4 gap-y-10 p-0 sm:grid-cols-2 lg:grid-cols-3">{more.map((n) => <NewsCardItem key={n.slug} n={n} />)}</ul>
        </section>
      )}
    </SiteFrame>
  );
}
