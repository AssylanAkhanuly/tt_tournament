'use client';

/* Новости в кабинете ✳ (13–14.12.2026, просьба владельца продукта: «точно как в образце»; образец — экран «Fantasy
   Sports App» с Pinterest, pin 465770786474544732). Вкладка «Новости» спортсмена. Перенос образца:

   - синяя шапка со знаком посередине (у образца — название приложения), синий фон уходит под половину главной
     карточки;
   - главная карточка лентой вбок с краями соседних (у образца — матч на снимке стадиона): пять свежих новостей по кругу,
     посередине одна, сама листается раз в 5 с — снимок,
     тёмная шторка, дата таблеткой и заголовок белым;
   - под ней «Трансляции» на тёмно-синем поле — карточки «жидкого стекла» каруселью (образец #8 «Live Match»): видео сайта
     с отметкой «трансляция» (`fetchStreams`) с матчем своего стола (игроки «по пояс», счёт), стол — в названии видео;
     карточка открывает трансляцию на YouTube;
   - светло-серое поле, заголовок раздела жирным (у образца — «Trending News»): «Свежие новости»; «View all» нет —
     здесь и так вся лента (просьба владельца продукта);
   - карточки новостей столбиком: снимок сверху, белая полоса с заголовком в две строки и круглой кнопкой справа.

   Данные — лента сайта (`fetchNewsFeed`): та же, что `/news` у гостя, по странице за раз; следующая порция грузится,
   когда метка внизу входит в окно. Карточка открывает новость на сайте (`/news/<slug>`). */

import { Spinner } from '@heroui/react';
import { ChevronRight, Newspaper, Play } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { fetchNewsFeed, fetchStreams, type FeedNews, type LiveStream, type StreamPlayer } from '@/entities/news';
import { placeholderFigure } from '@/shared/lib/figure';
import { shortName } from '@/shared/lib/name';
import { BrandBand } from '@/shared/ui/BrandBand';
import { Autoplay, Pagination } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import 'swiper/css/pagination';

// Главных новостей в карусели: петле Swiper нужно с запасом больше, чем видно разом (1,12 слайда).
const FEATURED = 5;
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const dayMonth = (iso: string) => Number(iso.slice(8, 10)) + ' ' + (MONTHS[Number(iso.slice(5, 7)) - 1] ?? '');

function Cover({ n, className }: { n: FeedNews; className: string }) {
  return n.cover ? (
    // eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища
    <img src={n.cover} alt="" className={className + ' object-cover'} />
  ) : (
    <span className={className + ' grid place-items-center bg-brand-100 text-brand-300'}>
      <Newspaper size={40} />
    </span>
  );
}

/** Главная карточка ленты сверху — как карточка матча у образца: снимок, шторка, текст белым. */
function FeaturedCard({ n }: { n: FeedNews }) {
  return (
    <Link
      href={`/news/${n.slug}`}
      className="relative isolate flex h-44 w-full flex-col justify-between overflow-hidden rounded-2xl p-4 text-white shadow-md"
      data-testid="news-featured"
      data-slug={n.slug}
    >
      <Cover n={n} className="absolute inset-0 -z-10 size-full" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-brand-950)_35%,transparent)_0%,color-mix(in_srgb,var(--color-brand-950)_85%,transparent)_100%)]" />
      <span className="flex items-center justify-between">
        <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-brand-900 tabular-nums">{dayMonth(n.publishedOn)}</span>
        <span aria-hidden className="size-2 rounded-full bg-green-400" />
      </span>
      <span className="line-clamp-2 text-[16px] leading-snug font-semibold">{n.title}</span>
    </Link>
  );
}

/** Карточка новости столбиком — как «Trending News» у образца. */
function NewsCard({ n }: { n: FeedNews }) {
  return (
    <Link href={`/news/${n.slug}`} className="flex flex-col overflow-hidden rounded-2xl bg-shell-page shadow-sm" data-testid="news-feed-card" data-slug={n.slug}>
      <Cover n={n} className="h-44 w-full" />
      <span className="flex items-center gap-3 px-4 py-3">
        <span className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-snug font-semibold text-neutral-900">{n.title}</span>
        <span className="grid size-8 shrink-0 place-items-center rounded-full text-qtt-blue ring-[1.5px] ring-qtt-blue">
          <ChevronRight size={16} />
        </span>
      </span>
    </Link>
  );
}

/** Трансляции столов — один раз при открытии; нет или не загрузились — полосы нет. */
function useStreams() {
  const [streams, setStreams] = useState<LiveStream[]>([]);
  useEffect(() => {
    let live = true;
    fetchStreams()
      // Столы по номеру в названии: «Стол 2» раньше «Стол 10».
      .then((s) => live && setStreams([...s].sort((a, b) => a.title.localeCompare(b.title, 'ru', { numeric: true }))))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return streams;
}

/** Снимок игрока «по пояс» на карточке трансляции; без снимка — белый контур-заглушка. */
function Figure({ p, side }: { p: StreamPlayer; side: 'left' | 'right' }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или контур из `public`
    <img
      src={p.figure ?? placeholderFigure(p.id ?? p.name)}
      alt=""
      className={
        'pointer-events-none absolute bottom-0 h-[92%] w-auto max-w-[42%] object-contain object-bottom drop-shadow-[0_8px_16px_color-mix(in_srgb,black_45%,transparent)] ' +
        (side === 'left' ? 'left-1' : 'right-1') +
        (p.figure ? '' : ' opacity-60 brightness-0 invert')
      }
    />
  );
}

const hhmm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '');

/** Карточка трансляции — «жидкое стекло» ✳ (14.12.2026, просьба владельца продукта; образец #8 «Live Match»): полупрозрачная
 *  матовая панель со светлой кромкой поверх тёмно-синего поля, сверху — язычок «LIVE · Стол N»; посередине матч стола —
 *  время или «идёт», место, счёт; по краям — игроки «по пояс», выходят над панелью. Без матча — стол и турнир. */
function StreamCard({ s }: { s: LiveStream }) {
  const m = s.match;
  return (
    <a href={`https://www.youtube.com/watch?v=${s.youtubeId}`} target="_blank" rel="noreferrer" className="relative block h-60 text-white" data-testid="news-stream">
      {/* Стекло: размытие того, что под ним, полупрозрачная заливка, светлая кромка сверху и блик слева. */}
      <span
        aria-hidden
        className="absolute inset-x-0 top-8 bottom-0 overflow-hidden rounded-[28px] border border-white/25 bg-[linear-gradient(165deg,var(--color-brand-600),var(--color-brand-950))] shadow-[inset_0_1px_0_color-mix(in_srgb,white_45%,transparent),0_14px_30px_color-mix(in_srgb,var(--color-brand-950)_30%,transparent)]"
      >
        {/* Свечение и блик внутри карточки — «стекло» на тёмно-синем. */}
        <span className="absolute -top-12 -left-12 size-40 rounded-full bg-qtt-blue/60 blur-3xl" />
        <span className="absolute -right-14 -bottom-10 size-44 rounded-full bg-brand-500/30 blur-3xl" />
        <span className="absolute inset-0 bg-white/5 backdrop-blur-[2px]" />
        <span className="absolute -top-1/2 -left-1/4 h-full w-3/4 rotate-12 bg-[linear-gradient(90deg,transparent,color-mix(in_srgb,white_14%,transparent),transparent)]" />
      </span>
      <span className="absolute top-8 left-1/2 z-10 -translate-x-1/2 rounded-b-2xl border border-t-0 border-white/20 bg-white/15 px-4 py-1 text-[11px] font-semibold whitespace-nowrap backdrop-blur-md">
        {/* «LIVE» красным и пульсирует ✳ (14.12.2026, просьба владельца продукта); отдельной красной таблетки ниже нет. */}
        <span className="inline-flex items-center gap-1.5 text-red-400">
          <span className="relative flex size-2">
            <span aria-hidden className="absolute inline-flex size-full animate-ping rounded-full bg-red-500 opacity-75" />
            <span aria-hidden className="relative inline-flex size-2 rounded-full bg-red-500" />
          </span>
          <span className="animate-pulse">LIVE</span>
        </span>{' '}
        · {s.table ? `Стол ${s.table}` : s.title}
      </span>
      {m && (
        // Низ и бока игроков срезаны по скруглению карточки, верх открыт — головы выходят над стеклом ✳ (14.12.2026).
        <span aria-hidden className="absolute inset-0 [clip-path:inset(-200px_0_0_0_round_0_0_28px_28px)]">
          <Figure p={m.player1} side="left" />
          <Figure p={m.player2} side="right" />
        </span>
      )}
      <span className="absolute inset-x-0 top-16 bottom-3 z-10 flex flex-col items-center gap-1 px-4 text-center">
        {m ? (
          <>
            {!m.live && m.at && <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold tabular-nums">{hhmm(m.at)}</span>}
            {s.venue && <span className="line-clamp-2 max-w-[46%] text-[11px] leading-tight text-white/75">{s.venue}</span>}
            <span className="mt-1 text-[40px] leading-none font-bold tabular-nums drop-shadow" data-testid="news-stream-score">
              {m.score1 !== null && m.score2 !== null ? `${m.score1}:${m.score2}` : 'VS'}
            </span>
            <span className="max-w-[46%] truncate text-[11px] text-white/75">{m.label}</span>
            <span className="mt-auto flex w-full justify-between gap-2 text-[12px] font-semibold drop-shadow-[0_1px_4px_color-mix(in_srgb,black_70%,transparent)]">
              <span className="truncate">{shortName(m.player1.name)}</span>
              <span className="truncate">{shortName(m.player2.name)}</span>
            </span>
          </>
        ) : (
          <>
            <span className="mt-4 text-[28px] leading-tight font-bold">{s.table ? `Стол ${s.table}` : s.title}</span>
            <span className="max-w-full truncate text-[12px] text-white/75">{s.tournament?.name ?? 'Трансляция'}</span>
            <span className="mt-3 grid size-11 place-items-center rounded-full border border-white/30 bg-white/15 backdrop-blur">
              <Play size={18} className="translate-x-px" fill="currentColor" />
            </span>
          </>
        )}
      </span>
    </a>
  );
}

/* Компьютер ✳ 16.12.2026 (просьба владельца продукта: «поправить новости для компьютера, по образцам»; образец — «A Sports
   News Aggregator Web», Purrweb, dribbble.com/shots/22408380): вместо телефонной ленты в узкой колонке — главная новость
   крупно и рядом «Последние» списком, трансляции сеткой в две колонки, «Свежие новости» сеткой в три. Части — своими
   контейнерами на узоре оболочки. Телефон — как был (образец «Fantasy Sports App»). */
const BOX = 'rounded-3xl border border-white/10 bg-[color-mix(in_srgb,var(--color-sky-700)_55%,transparent)]';

function LeadStory({ n }: { n: FeedNews }) {
  const { t } = useTranslation();
  return (
    <Link href={`/news/${n.slug}`} className="group relative isolate flex min-h-[420px] flex-col justify-end overflow-hidden rounded-3xl border border-white/10 p-8 text-white" data-testid="news-lead" data-slug={n.slug}>
      <Cover n={n} className="absolute inset-0 -z-10 size-full transition-transform duration-500 group-hover:scale-105" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,transparent_25%,color-mix(in_srgb,var(--color-sky-950)_92%,transparent)_100%)]" />
      <span className="mb-3 flex items-center gap-2 text-[12px] font-semibold">
        <span className="rounded-full bg-yellow-400 px-3 py-1 text-sky-950 tabular-nums">{dayMonth(n.publishedOn)}</span>
        {n.readMin > 0 && <span className="rounded-full bg-white/15 px-3 py-1 backdrop-blur">{t('read_min', { n: n.readMin })}</span>}
      </span>
      <span className="line-clamp-2 max-w-3xl text-[32px] leading-tight font-bold">{n.title}</span>
      {n.lead && <span className="mt-2 line-clamp-2 max-w-2xl text-[14px] leading-snug text-white/75">{n.lead}</span>}
    </Link>
  );
}

function LatestRow({ n }: { n: FeedNews }) {
  return (
    <Link href={`/news/${n.slug}`} className="group flex items-center gap-3 rounded-2xl p-2 transition-colors hover:bg-white/10" data-testid="news-latest" data-slug={n.slug}>
      <Cover n={n} className="h-16 w-24 shrink-0 rounded-xl" />
      <span className="flex min-w-0 flex-col gap-1">
        <span className="line-clamp-2 text-[13px] leading-snug font-semibold text-white group-hover:text-yellow-300">{n.title}</span>
        <span className="text-[11px] text-white/60 tabular-nums">{dayMonth(n.publishedOn)}</span>
      </span>
    </Link>
  );
}

function GridCard({ n }: { n: FeedNews }) {
  const { t } = useTranslation();
  return (
    <Link href={`/news/${n.slug}`} className={`group flex flex-col overflow-hidden ${BOX} transition-colors hover:border-yellow-400/50`} data-testid="news-feed-card" data-slug={n.slug}>
      <span className="relative block h-44 overflow-hidden">
        <Cover n={n} className="size-full transition-transform duration-500 group-hover:scale-105" />
        <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-sky-950 tabular-nums">{dayMonth(n.publishedOn)}</span>
      </span>
      <span className="flex flex-1 flex-col gap-1.5 p-4">
        <span className="line-clamp-2 text-[15px] leading-snug font-semibold text-white">{n.title}</span>
        {n.lead && <span className="line-clamp-2 text-[12.5px] leading-snug text-white/65">{n.lead}</span>}
        <span className="mt-auto flex items-center justify-between pt-2 text-[11px] text-white/55">
          {n.readMin > 0 ? t('read_min', { n: n.readMin }) : <span />}
          <span className="grid size-7 place-items-center rounded-full bg-white/10 text-white group-hover:bg-yellow-400 group-hover:text-sky-950">
            <ChevronRight size={14} />
          </span>
        </span>
      </span>
    </Link>
  );
}

function DesktopFeed({ items, streams, tail }: { items: FeedNews[]; streams: LiveStream[]; tail: ReactNode }) {
  const { t } = useTranslation();
  const [lead, ...others] = items;
  const latest = others.slice(0, 4);
  const grid = others.slice(4);
  return (
    <div className="hidden flex-col gap-3 p-3 md:flex" data-testid="news-desktop">
      {lead && (
        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3">
          <LeadStory n={lead} />
          {latest.length > 0 && (
            <section className={`flex flex-col gap-1 p-3 ${BOX}`}>
              <h2 className="m-0 px-2 pt-1 pb-2 text-[16px] font-bold text-white">{t('latest_news')}</h2>
              {latest.map((n) => (
                <LatestRow key={n.slug} n={n} />
              ))}
            </section>
          )}
        </div>
      )}
      {streams.length > 0 && (
        <section data-testid="news-streams-desktop">
          <h2 className="m-0 px-1 pt-3 text-[18px] font-bold text-white">{t('streams')}</h2>
          <div className="grid grid-cols-2 gap-3">
            {streams.map((st) => (
              <StreamCard key={st.id} s={st} />
            ))}
          </div>
        </section>
      )}
      {grid.length > 0 && <h2 className="m-0 px-1 pt-3 text-[18px] font-bold text-white">{t('fresh_news')}</h2>}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        {grid.map((n) => (
          <GridCard key={n.slug} n={n} />
        ))}
      </div>
      {tail}
    </div>
  );
}

export function NewsFeed() {
  const { t } = useTranslation();
  const [items, setItems] = useState<FeedNews[]>([]);
  const [count, setCount] = useState<number | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const page = useRef(0);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await fetchNewsFeed(page.current + 1);
      page.current += 1;
      setCount(r.count);
      // Новость могла выйти между порциями — та же придёт второй раз; повтор не рисуем.
      setItems((had) => [...had, ...r.results.filter((n) => !had.some((h) => h.slug === n.slug))]);
    } catch (e) {
      setFailed((e as Error).message);
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const more = count === null || items.length < count;
  const observer = useRef<IntersectionObserver | null>(null);
  const sentinel = useCallback(
    (el: HTMLDivElement | null) => {
      observer.current?.disconnect();
      if (!el || !more || failed || count === null) return;
      observer.current = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && void load(), { rootMargin: '0px 0px 100% 0px' });
      observer.current.observe(el);
    },
    // Порция дорисована — метка та же, но наблюдатель пересоздаётся: если она всё ещё в окне, грузим дальше.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [more, failed, count, load, items.length],
  );

  const featured = items.slice(0, FEATURED);
  const rest = items.slice(FEATURED);
  const streams = useStreams();
  // Метка подгрузки — одна, в видимой раскладке: телефонная лента и компьютерная сетка рисуются обе (CSS прячет лишнюю).
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const on = () => setDesktop(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-neutral-100 pb-28 md:pb-6 md:bg-transparent" data-testid="news-feed">
      <DesktopFeed
        items={items}
        streams={streams}
        tail={
          <>
            {failed && <p className="m-0 py-6 text-center text-[13px] text-white/60">{failed}</p>}
            {count === 0 && <p className="m-0 py-16 text-center text-[14px] text-white/60">{t('no_news')}</p>}
            {more && !failed && desktop && (
              <div ref={sentinel} className="grid place-items-center py-6">
                <Spinner size="sm" />
              </div>
            )}
          </>
        }
      />
      <div className="md:hidden">
      {/* Синяя шапка уходит под половину главной карточки. */}
      <div className="relative">
        <BrandBand />
        {featured.length > 0 && (
          // Карусель по кругу ✳ (14.12.2026, просьба владельца продукта): посередине всегда одна новость, по бокам — узкие
          // края соседних (и у первой — слева последняя), сама листается раз в 5 с; жест пользователя её не останавливает.
          <Swiper
            modules={[Autoplay]}
            loop
            centeredSlides
            slidesPerView={1.18}
            spaceBetween={8}
            autoplay={{ delay: 5000, disableOnInteraction: false }}
            // Соседние карточки меньше центральной ✳ (14.12.2026, просьбы владельца продукта): уменьшены к краю, который смотрит на
            // центральную, — между ними тот же узкий зазор, а не дыра от уменьшения.
            className="relative !pb-2 [&_.swiper-slide]:scale-[0.88] [&_.swiper-slide]:transition-transform [&_.swiper-slide]:duration-300 [&_.swiper-slide-active]:scale-100 [&_.swiper-slide-next]:origin-left [&_.swiper-slide-prev]:origin-right"
            data-testid="news-featured-strip"
          >
            {featured.map((n) => (
              <SwiperSlide key={n.slug}>
                <FeaturedCard n={n} />
              </SwiperSlide>
            ))}
          </Swiper>
        )}
      </div>

      {streams.length > 0 && (
        // Трансляции на светлом поле страницы ✳ (14.12.2026, просьба владельца продукта: «синий фон убрать»); тёмное
        // стекло — в самих карточках.
        <section className="relative pt-5" data-testid="news-streams">
          <h2 className="relative m-0 px-4 text-[16px] font-bold text-neutral-900">{t('streams')}</h2>
          <Swiper
            modules={[Pagination]}
            centeredSlides
            slidesPerView={1.08}
            spaceBetween={12}
            pagination={{ clickable: true }}
            className="relative mt-1 !pb-7 [--swiper-pagination-bottom:0px] [--swiper-pagination-bullet-inactive-color:var(--color-neutral-400)] [--swiper-pagination-bullet-inactive-opacity:0.5] [--swiper-pagination-color:var(--color-brand-600)]"
          >
            {streams.map((st) => (
              <SwiperSlide key={st.id}>
                <StreamCard s={st} />
              </SwiperSlide>
            ))}
          </Swiper>
        </section>
      )}

      <div className="mx-auto flex max-w-[640px] flex-col gap-3 px-4 pt-5">
        {rest.length > 0 && (
          <h2 className="m-0 text-[16px] font-bold text-neutral-900">{t('fresh_news')}</h2>
        )}
        {rest.map((n) => (
          <NewsCard key={n.slug} n={n} />
        ))}
        {failed && <p className="m-0 py-6 text-center text-[13px] text-neutral-500">{failed}</p>}
        {count === 0 && <p className="m-0 py-16 text-center text-[14px] text-neutral-500">{t('no_news')}</p>}
        {more && !failed && !desktop && (
          <div ref={sentinel} className="grid place-items-center py-6">
            <Spinner size="sm" />
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
