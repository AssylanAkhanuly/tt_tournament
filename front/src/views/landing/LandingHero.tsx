'use client';

import { ArrowRight, ChevronLeft, ChevronRight, Newspaper, Pause, Play } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { SITE_CATEGORIES, SITE_CATEGORY_LABEL, type CalendarItem } from '@/server/site/calendarModel';
import type { LandingBanner } from '@/server/site/federationBlock';
import type { NewsCard } from '@/server/site/news';

import { dateTile, newsDate } from './format';
import { ARCS, BRAND_GRADIENT, DISPLAY, NUM } from './SiteFrame';

/* Первый экран главной ✳ (03.12.2026, «ТЗ новый сайт» — «Главный баннер»; SITE.md).

   ✳ 04.12.2026 — по образцу владельца продукта «как можно ближе» (новостная главная USA TODAY): тёмный блок шире
   белой колонки страницы. Сверху — полоса разделов (виды соревнований → календарь с отбором), под ней слева —
   крупный материал каруселью (баннеры администратора; нет — последние новости; нет и новостей — знак федерации),
   справа — тёмная колонка «Календарь» (как «Top scores» образца): ближайшие строки календаря сайта.

   Карусель доступна: роль и подписи слайдов, «назад / вперёд», точки и «пауза»; сама листается раз в `ROTATE_MS`
   (значение наше), останавливается под мышью и фокусом, на паузе и при «уменьшить движение»; скрытые слайды —
   `inert`. */

const ROTATE_MS = 7000;

/** Слайд одного вида для баннера и новости. */
type Slide = { id: string; image: string | null; title: string; description: string; href: string; linkLabel: string; kicker: string | null; date: string | null };

const bannerSlide = (b: LandingBanner): Slide => ({ id: b.id, image: b.image, title: b.title, description: b.description, href: b.linkUrl, linkLabel: b.linkLabel || 'Подробнее', kicker: null, date: null });
const storySlide = (n: NewsCard): Slide => ({ id: n.slug, image: n.cover, title: n.title, description: n.lead, href: `/news/${n.slug}`, linkLabel: 'Читать', kicker: 'Новости', date: n.publishedOn });

/** Разделы в полосе — виды соревнований сайта, кроме «Другие». */
const SECTIONS = SITE_CATEGORIES.filter((c) => c !== 'other');

export function LandingHero({ banners, stories, events }: { banners: LandingBanner[]; stories: NewsCard[]; events: CalendarItem[] }) {
  return (
    <section className="relative lg:-mx-6" data-testid="site-hero">
      <h1 className="sr-only">Федерация настольного тенниса Республики Казахстан</h1>
      <div className="grid overflow-hidden bg-brand-950 text-white shadow-2xl shadow-brand-950/25 lg:grid-cols-[minmax(0,1fr)_19rem] lg:rounded-xl">
        <div className="flex min-w-0 flex-col">
          <SectionBar />
          {banners.length ? (
            <Carousel slides={banners.map(bannerSlide)} testId="hero-banners" slideTestId="hero-slide" banner />
          ) : stories.length ? (
            <Carousel slides={stories.map(storySlide)} testId="hero-news" slideTestId="hero-story" />
          ) : (
            <Emblem />
          )}
        </div>
        <CalendarColumn events={events} />
      </div>
    </section>
  );
}

/** Полоса разделов сверху блока: знак-точка «Соревнования» и виды соревнований — ссылками на календарь с отбором. */
function SectionBar() {
  return (
    <nav aria-label="Виды соревнований" className="flex h-14 shrink-0 items-center gap-6 overflow-x-auto border-b border-white/10 px-5 text-sm whitespace-nowrap md:px-8">
      <Link href="/competitions" className="inline-flex items-center gap-2.5 font-semibold text-white">
        <span className="size-5 rounded-full bg-brand-500" aria-hidden />
        Соревнования
      </Link>
      <span className="flex items-center gap-5 text-white/70 md:ml-6">
        {SECTIONS.map((c) => (
          <Link key={c} href={`/calendar?category=${c}`} className="hover:text-white" data-testid="hero-section-link">
            {SITE_CATEGORY_LABEL[c]}
          </Link>
        ))}
      </span>
    </nav>
  );
}

/** «Календарь» — тёмная колонка справа, как «Top scores» образца: число в кольце, вид и место мелко, название. */
function CalendarColumn({ events }: { events: CalendarItem[] }) {
  return (
    <aside className="flex flex-col border-t border-white/10 bg-brand-900 lg:border-t-0 lg:border-l" data-testid="landing-events">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-5">
        <h2 className="m-0 text-base font-semibold">Календарь</h2>
        <Link href="/calendar" className="inline-flex items-center gap-1 text-sm text-white/60 hover:text-white" data-testid="landing-events-calendar">
          Все <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      {events.length ? (
        <ul className="m-0 flex flex-1 list-none flex-col divide-y divide-white/10 p-0">
          {events.map((e) => (
            <CalendarRow key={e.key} e={e} />
          ))}
        </ul>
      ) : (
        <p className="m-0 flex-1 px-5 py-6 text-sm text-white/60">Ближайших мероприятий нет</p>
      )}
    </aside>
  );
}

function CalendarRow({ e }: { e: CalendarItem }) {
  const tile = dateTile(e.startsOn);
  const body = (
    <>
      <span className="flex size-12 shrink-0 flex-col items-center justify-center rounded-full border-2 border-brand-500/70 text-white">
        <span className={`${NUM} text-base`}>{tile?.day ?? '—'}</span>
        <span className="text-[10px] leading-none text-white/60">{tile?.month ?? ''}</span>
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="truncate text-xs text-white/50">{[SITE_CATEGORY_LABEL[e.category], e.place].filter(Boolean).join(' · ')}</span>
        <span className={'line-clamp-2 text-sm leading-snug font-semibold ' + (e.cancelled ? 'text-white/40 line-through' : 'text-white')}>{e.title}</span>
      </span>
    </>
  );
  const cls = 'flex flex-1 items-center gap-4 px-5 py-4';
  return (
    <li className="flex" data-testid="landing-event" data-key={e.key}>
      {e.href ? (
        <Link href={e.href} className={`${cls} hover:bg-white/5`}>{body}</Link>
      ) : e.url ? (
        <a href={e.url} target="_blank" rel="noopener noreferrer" className={`${cls} hover:bg-white/5`}>{body}</a>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function Carousel({ slides, testId, slideTestId, banner }: { slides: Slide[]; testId: string; slideTestId: string; banner?: boolean }) {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const many = slides.length > 1;
  const go = useCallback((i: number) => setAt((i + slides.length) % slides.length), [slides.length]);

  useEffect(() => {
    if (!many || paused || held || reducedMotion()) return;
    const id = window.setTimeout(() => go(at + 1), ROTATE_MS);
    return () => window.clearTimeout(id);
  }, [at, many, paused, held, go]);

  return (
    <div
      role="region"
      aria-roledescription="карусель"
      aria-label="Главные события"
      className="relative min-w-0 flex-1"
      data-testid={testId}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setHeld(false)}
    >
      <div className="relative grid h-full min-h-[420px] md:min-h-[500px]">
        {slides.map((s, i) => (
          <SlideView key={s.id} s={s} active={i === at} label={`${i + 1} из ${slides.length}`} testId={slideTestId} banner={banner} />
        ))}
      </div>
      {many && (
        <span className="absolute top-4 right-4 z-10 flex items-center gap-2">
          <span className="mr-1 flex items-center gap-1.5" role="group" aria-label="Слайды">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Слайд ${i + 1}: ${s.title}`}
                aria-current={i === at ? 'true' : undefined}
                onClick={() => go(i)}
                className={`size-2 rounded-full transition-colors ${i === at ? 'bg-brand-500' : 'bg-white/40 hover:bg-white/70'}`}
                data-testid="hero-dot"
              />
            ))}
          </span>
          <CarouselButton label={paused ? 'Листать' : 'Пауза'} onPress={() => setPaused((v) => !v)} testId="hero-pause">
            {paused ? <Play className="size-3.5" aria-hidden /> : <Pause className="size-3.5" aria-hidden />}
          </CarouselButton>
          <CarouselButton label="Предыдущий" onPress={() => go(at - 1)} testId="hero-prev">
            <ChevronLeft className="size-4" aria-hidden />
          </CarouselButton>
          <CarouselButton label="Следующий" onPress={() => go(at + 1)} testId="hero-next">
            <ChevronRight className="size-4" aria-hidden />
          </CarouselButton>
        </span>
      )}
    </div>
  );
}

function CarouselButton({ label, onPress, testId, children }: { label: string; onPress: () => void; testId: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onPress}
      className="flex size-8 items-center justify-center rounded-full border border-white/25 bg-brand-950/40 text-white backdrop-blur-sm hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-brand-400"
      data-testid={testId}
    >
      {children}
    </button>
  );
}

/** Ссылка слайда, как «→ Read Story» образца: своя — переходом внутри сайта, внешняя — в новой вкладке. */
function SlideLink({ s, testId }: { s: Slide; testId?: string }) {
  const cls = 'group/link inline-flex items-center gap-2.5 text-sm text-white/80 hover:text-white';
  const body = (
    <>
      <span className="flex size-7 items-center justify-center rounded-full border border-white/40 group-hover/link:border-brand-400 group-hover/link:text-brand-400">
        <ArrowRight className="size-3.5" aria-hidden />
      </span>
      {s.linkLabel}
    </>
  );
  return s.href.startsWith('/') ? (
    <Link href={s.href} className={cls} data-testid={testId}>{body}</Link>
  ) : (
    <a href={s.href} target="_blank" rel="noopener noreferrer" className={cls} data-testid={testId}>{body}</a>
  );
}

function SlideView({ s, active, label, testId, banner }: { s: Slide; active: boolean; label: string; testId: string; banner?: boolean }) {
  return (
    <article
      role="group"
      aria-roledescription="слайд"
      aria-label={label}
      aria-hidden={!active}
      inert={!active}
      className={`relative isolate col-start-1 row-start-1 flex overflow-hidden transition-opacity duration-700 motion-reduce:transition-none ${active ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      data-testid={testId}
      data-active={String(active)}
    >
      {s.image ? (
        // eslint-disable-next-line @next/next/no-img-element -- картинка баннера или обложка новости из хранилища
        <img src={s.image} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
      ) : (
        <span className={`absolute inset-0 -z-20 ${BRAND_GRADIENT}`} aria-hidden>
          <span className={ARCS} />
          <Newspaper className="absolute top-1/2 right-[12%] size-40 -translate-y-1/2 text-white/10" />
        </span>
      )}
      {/* Шторка: текст светлый поверх любой картинки — снизу темнее всего, как в образце. */}
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,color-mix(in_srgb,var(--color-brand-950)_95%,transparent)_0%,color-mix(in_srgb,var(--color-brand-950)_55%,transparent)_45%,color-mix(in_srgb,var(--color-brand-950)_10%,transparent)_80%)]" />
      <div className="flex w-full flex-col justify-end gap-4 px-5 pt-16 pb-8 md:px-8 md:pb-10">
        {s.kicker && <span className="self-start rounded bg-brand-500 px-2 py-0.5 text-xs font-medium text-brand-950">{s.kicker}</span>}
        <h2 className={`${DISPLAY} m-0 max-w-3xl text-3xl leading-[1.1] break-words text-white md:text-[42px]`} data-testid={banner ? 'hero-banner-title' : undefined}>
          {s.title}
        </h2>
        {s.description && (
          <p className="m-0 line-clamp-2 max-w-2xl text-sm text-white/75 md:text-base" data-testid={banner ? 'hero-banner-description' : undefined}>
            {s.description}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1">
          {s.href && <SlideLink s={s} testId={banner ? 'hero-banner-link' : undefined} />}
          {s.date && <time dateTime={s.date} className="text-sm text-white/60">{newsDate(s.date)}</time>}
        </div>
      </div>
    </article>
  );
}

/** Ни баннеров, ни новостей: знак федерации на подложке бренда. */
function Emblem() {
  return (
    <div className="relative isolate flex min-h-[420px] flex-1 overflow-hidden md:min-h-[500px]">
      <div className={`absolute inset-0 -z-10 ${BRAND_GRADIENT}`}>
        <span className={ARCS} />
      </div>
      <div className="flex flex-col justify-end gap-4 px-5 pb-10 md:px-8">
        <p className="m-0 text-sm text-brand-200">Федерация настольного тенниса Республики Казахстан</p>
        <p className={`${DISPLAY} m-0 text-5xl leading-[1] md:text-6xl`}>
          Настольный теннис <span className="text-brand-400">Казахстана</span>
        </p>
      </div>
    </div>
  );
}
