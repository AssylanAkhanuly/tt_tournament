'use client';

/* Новости в кабинете ✳ (13–14.12.2026, просьба владельца продукта: «точно как в образце»; образец — экран «Fantasy
   Sports App» с Pinterest, pin 465770786474544732). Вкладка «Новости» спортсмена. Перенос образца:

   - синяя шапка со знаком посередине (у образца — название приложения), синий фон уходит под половину главной
     карточки;
   - главная карточка лентой вбок с краями соседних (у образца — матч на снимке стадиона): пять свежих новостей по кругу,
     посередине одна, сама листается раз в 5 с — снимок,
     тёмная шторка, дата таблеткой и заголовок белым;
   - под ней полоса «Трансляции» карточками вбок (у образца — «Upcoming Matches»: первая синяя, остальные белые):
     видео сайта с отметкой «трансляция» (`fetchStreams`), стол — в названии; карточка открывает трансляцию на YouTube;
   - светло-серое поле, заголовок раздела жирным (у образца — «Trending News»): «Свежие новости»; «View all» нет —
     здесь и так вся лента (просьба владельца продукта);
   - карточки новостей столбиком: снимок сверху, белая полоса с заголовком в две строки и круглой кнопкой справа.

   Данные — лента сайта (`fetchNewsFeed`): та же, что `/news` у гостя, по странице за раз; следующая порция грузится,
   когда метка внизу входит в окно. Карточка открывает новость на сайте (`/news/<slug>`). */

import { Spinner } from '@heroui/react';
import { ChevronRight, Newspaper, Play } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

import { fetchNewsFeed, fetchStreams, type FeedNews, type LiveStream } from '@/entities/news';
import { BrandBand } from '@/shared/ui/BrandBand';
import { Autoplay } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';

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
        <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-neutral-800 tabular-nums">{dayMonth(n.publishedOn)}</span>
        <span aria-hidden className="size-2 rounded-full bg-green-400" />
      </span>
      <span className="line-clamp-2 text-[16px] leading-snug font-semibold">{n.title}</span>
    </Link>
  );
}

/** Карточка новости столбиком — как «Trending News» у образца. */
function NewsCard({ n }: { n: FeedNews }) {
  return (
    <Link href={`/news/${n.slug}`} className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm" data-testid="news-feed-card" data-slug={n.slug}>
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

/** Карточка трансляции — как «Upcoming Matches» у образца: турнир мелко и «в эфире», стол крупно, значок воспроизведения. */
function StreamCard({ s, accent }: { s: LiveStream; accent: boolean }) {
  return (
    <a
      href={`https://www.youtube.com/watch?v=${s.youtubeId}`}
      target="_blank"
      rel="noreferrer"
      className={
        'flex h-28 w-44 shrink-0 snap-start flex-col justify-between rounded-2xl p-3 shadow-sm ' +
        (accent ? 'bg-qtt-blue text-white' : 'bg-white text-neutral-900 ring-1 ring-neutral-200/70')
      }
      data-testid="news-stream"
    >
      <span className="flex items-center justify-between gap-2 text-[10.5px]">
        <span className={'truncate ' + (accent ? 'text-white/80' : 'text-neutral-500')}>{s.tournament?.name ?? 'Трансляция'}</span>
        <span className="flex shrink-0 items-center gap-1 font-semibold">
          <span aria-hidden className="size-1.5 rounded-full bg-red-500" />
          LIVE
        </span>
      </span>
      <span className="flex items-center justify-between gap-2">
        <span className="line-clamp-2 text-[15px] leading-tight font-bold">{s.title}</span>
        <span className={'grid size-8 shrink-0 place-items-center rounded-full ' + (accent ? 'bg-white text-qtt-blue' : 'bg-qtt-blue text-white')}>
          <Play size={14} className="translate-x-px" fill="currentColor" />
        </span>
      </span>
    </a>
  );
}

export function NewsFeed() {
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

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-neutral-100 pb-28 md:pb-6" data-testid="news-feed">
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
        <section className="relative pt-5" data-testid="news-streams">
          <h2 className="m-0 px-4 text-[16px] font-bold text-neutral-900">Трансляции</h2>
          <div className="flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pt-3 pb-2 [scrollbar-width:none]">
            {streams.map((s, i) => (
              <StreamCard key={s.id} s={s} accent={i === 0} />
            ))}
          </div>
        </section>
      )}

      <div className="mx-auto flex max-w-[640px] flex-col gap-3 px-4 pt-5">
        {rest.length > 0 && (
          <h2 className="m-0 text-[16px] font-bold text-neutral-900">Свежие новости</h2>
        )}
        {rest.map((n) => (
          <NewsCard key={n.slug} n={n} />
        ))}
        {failed && <p className="m-0 py-6 text-center text-[13px] text-neutral-500">{failed}</p>}
        {count === 0 && <p className="m-0 py-16 text-center text-[14px] text-neutral-500">Новостей нет</p>}
        {more && !failed && (
          <div ref={sentinel} className="grid place-items-center py-6">
            <Spinner size="sm" />
          </div>
        )}
      </div>
    </div>
  );
}
