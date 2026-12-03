"use client";

import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Newspaper,
  Pause,
  Play,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import {
  SITE_CATEGORY_LABEL,
  type CalendarItem,
} from "@/server/site/calendarModel";
import type { LandingBanner } from "@/server/site/federationBlock";
import type { NewsCard } from "@/server/site/news";

import { dateTile, newsDate } from "./format";
import { ARCS, BRAND_GRADIENT, DISPLAY, NUM } from "./SiteFrame";

/* Первый экран главной ✳ (03.12.2026, «ТЗ новый сайт» — «Главный баннер»; SITE.md).

   ✳ 04.12.2026 — раскладка по образцу владельца продукта (новостная главная: крупный материал каруселью и тёмная
   колонка ближайших матчей справа). Слева — баннеры администратора (`/dashboard/site/banners`); их нет — последние
   новости; нет и новостей — знак федерации на подложке бренда. Справа — «Календарь» (✳ 04.12.2026 — светлой колонкой): ближайшие строки календаря
   сайта (турниры платформы и события сайта), до 03.12.2026 они стояли колонкой «Спортивные мероприятия» у сборных.
   Цифр (спортсмены, регионы, турниры) под баннером больше нет — убраны по просьбе владельца продукта 04.12.2026.

   Карусель доступна: у неё роль и подписи слайдов, кнопки «назад / вперёд», точки и «пауза»; сама листается раз в
   `ROTATE_MS` (значение наше), останавливается под мышью и фокусом, на паузе и при «уменьшить движение» в системе;
   скрытые слайды — `inert`, читалка и Tab в них не попадают. */

const ROTATE_MS = 7000;

/** Слайд одного вида для баннера и новости. */
type Slide = {
  id: string;
  image: string | null;
  title: string;
  description: string;
  href: string;
  linkLabel: string;
  kicker: string | null;
  date: string | null;
};

const bannerSlide = (b: LandingBanner): Slide => ({
  id: b.id,
  image: b.image,
  title: b.title,
  description: b.description,
  href: b.linkUrl,
  linkLabel: b.linkLabel || "Подробнее",
  kicker: null,
  date: null,
});
const storySlide = (n: NewsCard): Slide => ({
  id: n.slug,
  image: n.cover,
  title: n.title,
  description: n.lead,
  href: `/news/${n.slug}`,
  linkLabel: "Читать",
  kicker: "Новости",
  date: n.publishedOn,
});

export function LandingHero({
  banners,
  stories,
  events,
}: {
  banners: LandingBanner[];
  stories: NewsCard[];
  events: CalendarItem[];
}) {
  return (
    <section className="relative bg-white" data-testid="site-hero">
      <h1 className="sr-only">
        Федерация настольного тенниса Республики Казахстан
      </h1>
      {/* Карусель во всю ширину окна ✳ 04.12.2026; «Календарь» на широком экране — карточкой поверх неё у правого края
          колонки сайта, на узком — под ней. */}
      <div className="text-white">
        {banners.length ? (
          <Carousel
            slides={banners.map(bannerSlide)}
            testId="hero-banners"
            slideTestId="hero-slide"
            banner
          />
        ) : stories.length ? (
          <Carousel
            slides={stories.map(storySlide)}
            testId="hero-news"
            slideTestId="hero-story"
          />
        ) : (
          <Emblem />
        )}
      </div>
      <div className="px-4 pt-4 md:px-8 lg:pointer-events-none lg:absolute lg:inset-0 lg:p-0">
        <div className="lg:mx-auto lg:flex lg:h-full lg:max-w-7xl lg:items-center lg:justify-end lg:px-8">
          <div className="lg:pointer-events-auto lg:w-[22rem] lg:shadow-2xl lg:shadow-brand-950/30">
            <CalendarColumn events={events} />
          </div>
        </div>
      </div>
    </section>
  );
}

/** «Календарь» — светлая колонка справа ✳ 04.12.2026: дата плашкой, вид и место мелко, название; внизу — переход
 *  в календарь, чтобы колонка не кончалась пустотой рядом с баннером. */
function CalendarColumn({ events }: { events: CalendarItem[] }) {
  return (
    <aside
      className="flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white text-neutral-900"
      data-testid="landing-events"
    >
      <h2 className="m-0 px-5 pt-5 pb-2 text-lg font-semibold text-brand-600">
        Календарь
      </h2>
      {events.length ? (
        <ul className="m-0 flex flex-1 list-none flex-col divide-y divide-neutral-100 p-0">
          {events.map((e) => (
            <CalendarRow key={e.key} e={e} />
          ))}
        </ul>
      ) : (
        <p className="m-0 flex-1 px-5 py-6 text-sm text-neutral-500">
          Ближайших мероприятий нет
        </p>
      )}
      <Link
        href="/calendar"
        className="m-3 inline-flex h-10 items-center justify-center gap-1 rounded-lg bg-brand-50 text-sm font-semibold text-brand-600 hover:bg-brand-100"
        data-testid="landing-events-calendar"
      >
        Весь календарь <ArrowRight className="size-4" aria-hidden />
      </Link>
    </aside>
  );
}

function CalendarRow({ e }: { e: CalendarItem }) {
  const tile = dateTile(e.startsOn);
  const body = (
    <>
      <span className="flex w-16 shrink-0 flex-col items-center justify-center bg-brand-50 text-brand-600">
        <span className={`${NUM} text-xl`}>{tile?.day ?? "—"}</span>
        <span className="text-[11px] text-brand-600/70">
          {tile?.month ?? ""}
        </span>
      </span>
      <span className="flex min-w-0 flex-col gap-0.5 px-4 py-3">
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-neutral-500">
          <span className="shrink-0 text-brand-500">
            {SITE_CATEGORY_LABEL[e.category]}
          </span>
          {e.place && <span className="truncate">· {e.place}</span>}
        </span>
        <span
          className={
            "line-clamp-2 text-sm leading-snug font-semibold " +
            (e.cancelled ? "text-neutral-400 line-through" : "text-brand-600")
          }
        >
          {e.title}
        </span>
      </span>
    </>
  );
  const cls = "flex items-stretch";
  return (
    <li data-testid="landing-event" data-key={e.key}>
      {e.href ? (
        <Link href={e.href} className={`${cls} hover:bg-brand-50/60`}>
          {body}
        </Link>
      ) : e.url ? (
        <a
          href={e.url}
          target="_blank"
          rel="noopener noreferrer"
          className={`${cls} hover:bg-brand-50/60`}
        >
          {body}
        </a>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function Carousel({
  slides,
  testId,
  slideTestId,
  banner,
}: {
  slides: Slide[];
  testId: string;
  slideTestId: string;
  banner?: boolean;
}) {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const many = slides.length > 1;
  const go = useCallback(
    (i: number) => setAt((i + slides.length) % slides.length),
    [slides.length],
  );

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
      className="relative min-w-0 overflow-hidden bg-brand-950"
      data-testid={testId}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) =>
        !e.currentTarget.contains(e.relatedTarget as Node | null) &&
        setHeld(false)
      }
    >
      <div className="relative grid min-h-[440px] md:min-h-[560px]">
        {slides.map((s, i) => (
          <SlideView
            key={s.id}
            s={s}
            active={i === at}
            label={`${i + 1} из ${slides.length}`}
            testId={slideTestId}
            banner={banner}
          />
        ))}
      </div>
      {many && (
        <>
          <div className="absolute inset-x-0 bottom-6 z-10">
            <div className="mx-auto w-full max-w-7xl px-4 md:px-8 flex items-center gap-4">
              <div
                className="flex items-center gap-1.5"
                role="group"
                aria-label="Слайды"
              >
                {slides.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Слайд ${i + 1}: ${s.title}`}
                    aria-current={i === at ? "true" : undefined}
                    onClick={() => go(i)}
                    className={`h-1.5 rounded-full transition-all ${i === at ? "w-7 bg-brand-500" : "w-1.5 bg-white/50 hover:bg-white/80"}`}
                    data-testid="hero-dot"
                  />
                ))}
              </div>
              <span className="flex items-center gap-1">
                <CarouselButton
                  label={paused ? "Листать" : "Пауза"}
                  onPress={() => setPaused((v) => !v)}
                  testId="hero-pause"
                >
                  {paused ? (
                    <Play className="size-4" aria-hidden />
                  ) : (
                    <Pause className="size-4" aria-hidden />
                  )}
                </CarouselButton>
                <CarouselButton
                  label="Предыдущий"
                  onPress={() => go(at - 1)}
                  testId="hero-prev"
                >
                  <ChevronLeft className="size-5" aria-hidden />
                </CarouselButton>
                <CarouselButton
                  label="Следующий"
                  onPress={() => go(at + 1)}
                  testId="hero-next"
                >
                  <ChevronRight className="size-5" aria-hidden />
                </CarouselButton>
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function CarouselButton({
  label,
  onPress,
  testId,
  children,
}: {
  label: string;
  onPress: () => void;
  testId: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onPress}
      className="flex size-9 items-center justify-center rounded-lg bg-brand-950/50 text-white backdrop-blur-sm hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-brand-400"
      data-testid={testId}
    >
      {children}
    </button>
  );
}

/** Ссылка слайда: своя — переходом внутри сайта, внешняя — в новой вкладке. Белая кнопка, как в образце. */
function SlideLink({ s, testId }: { s: Slide; testId?: string }) {
  const cls =
    "inline-flex h-11 items-center gap-2 rounded-lg bg-white px-5 text-sm font-semibold text-brand-600 hover:bg-brand-100";
  const body = (
    <>
      {s.linkLabel} <ArrowRight className="size-4" aria-hidden />
    </>
  );
  return s.href.startsWith("/") ? (
    <Link href={s.href} className={cls} data-testid={testId}>
      {body}
    </Link>
  ) : (
    <a
      href={s.href}
      target="_blank"
      rel="noopener noreferrer"
      className={cls}
      data-testid={testId}
    >
      {body}
    </a>
  );
}

function SlideView({
  s,
  active,
  label,
  testId,
  banner,
}: {
  s: Slide;
  active: boolean;
  label: string;
  testId: string;
  banner?: boolean;
}) {
  return (
    <article
      role="group"
      aria-roledescription="слайд"
      aria-label={label}
      aria-hidden={!active}
      inert={!active}
      className={`relative isolate col-start-1 row-start-1 flex overflow-hidden transition-opacity duration-700 motion-reduce:transition-none ${active ? "opacity-100" : "pointer-events-none opacity-0"}`}
      data-testid={testId}
      data-active={String(active)}
    >
      {s.image ? (
        // eslint-disable-next-line @next/next/no-img-element -- картинка баннера или обложка новости из хранилища
        <img
          src={s.image}
          alt=""
          className="absolute inset-0 -z-20 size-full object-cover"
        />
      ) : (
        <span
          className={`absolute inset-0 -z-20 ${BRAND_GRADIENT}`}
          aria-hidden
        >
          <span className={ARCS} />
          <Newspaper className="absolute top-1/2 right-[12%] size-40 -translate-y-1/2 text-white/10" />
        </span>
      )}
      {/* Шторка: текст светлый поверх любой картинки — снизу и слева темнее всего. */}
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,color-mix(in_srgb,var(--color-brand-950)_92%,transparent)_0%,color-mix(in_srgb,var(--color-brand-950)_45%,transparent)_50%,transparent_80%),linear-gradient(90deg,color-mix(in_srgb,var(--color-brand-950)_88%,transparent)_0%,color-mix(in_srgb,var(--color-brand-950)_55%,transparent)_55%,transparent_90%)]" />
      <div className="mx-auto w-full max-w-7xl px-4 md:px-8 flex flex-col justify-end gap-4 pt-16 pb-20 md:pb-24 lg:pr-[25rem]">
        <span className="flex items-center gap-3 text-sm">
          {s.kicker && (
            <span className="rounded-md bg-brand-500 px-2 py-0.5 font-medium text-brand-950">
              {s.kicker}
            </span>
          )}
          {s.date && (
            <time dateTime={s.date} className="text-white/70">
              {newsDate(s.date)}
            </time>
          )}
        </span>
        <h2
          className={`${DISPLAY} m-0 max-w-3xl text-3xl leading-[1.1] break-words text-white md:text-[44px]`}
          data-testid={banner ? "hero-banner-title" : undefined}
        >
          {s.title}
        </h2>
        {s.description && (
          <p
            className="m-0 line-clamp-3 max-w-2xl text-sm text-white/80 md:text-base"
            data-testid={banner ? "hero-banner-description" : undefined}
          >
            {s.description}
          </p>
        )}
        {s.href && (
          <div className="pt-1">
            <SlideLink s={s} testId={banner ? "hero-banner-link" : undefined} />
          </div>
        )}
      </div>
    </article>
  );
}

/** Ни баннеров, ни новостей: знак федерации на подложке бренда. */
function Emblem() {
  return (
    <div className="relative isolate flex min-h-[440px] overflow-hidden md:min-h-[560px]">
      <div className={`absolute inset-0 -z-10 ${BRAND_GRADIENT}`}>
        <span className={ARCS} />
      </div>
      <div className="mx-auto w-full max-w-7xl px-4 md:px-8 flex flex-col justify-end gap-4 pb-14 lg:pr-[25rem]">
        <p className="m-0 text-sm text-brand-200">
          Федерация настольного тенниса Республики Казахстан
        </p>
        <p className={`${DISPLAY} m-0 text-5xl leading-[1] md:text-7xl`}>
          Настольный теннис <span className="text-brand-400">Казахстана</span>
        </p>
      </div>
    </div>
  );
}
