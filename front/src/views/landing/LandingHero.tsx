'use client';

/* Первый экран главной ✳ (20.12.2026, решение владельца продукта: «баннер — как у борьбы», uww.org; тем же днём до того —
   по образцу fie.org). Устройство образца: карусель во весь экран, снимок под тёмной шторкой — светлее справа от центра,
   к краям и вниз темнеет до цвета страницы, поэтому шва с блоком ниже нет; слева крупный заголовок прописными без плашки
   и под ним широкая стеклянная кнопка; внизу по центру тонкие штрихи слайдов, у текущего — заполняется до смены.

   Слайды: первый — федерация (шесть игроков сборной студийной серией; снимки — SITE.md), за ним — опубликованные баннеры
   администратора в его порядке. Баннеров нет — последние новости с обложкой (собирает `LandingView`). Цвета — сайта. */

import Link from 'next/link';
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Swiper as SwiperClass } from 'swiper';
import { A11y, Autoplay, Keyboard } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';

import { CONDENSED } from './landingStyles';

export type HeroSlide = { id: string; title: string; image: string; href: string; label: string };

/** Сколько стоит слайд, мс — как у образца. */
const DELAY = 5000;

/** Сборная на первом слайде: место по ширине и высота — доли баннера (наши). На широком экране — группой справа от
 *  заголовка, на узком — трое по центру над ним. */
const GROUP: { src: string; name: string; x: number; h: number; z: number; narrow?: { x: number; h: number } }[] = [
  { src: 'romanovskaya', name: 'Ангелина Романовская', x: 56, h: 68, z: 1 },
  { src: 'torshayeva', name: 'Гузель Торшаева', x: 95, h: 68, z: 1 },
  { src: 'kenzhigulov', name: 'Айдос Кенжигулов', x: 63.5, h: 77, z: 2, narrow: { x: 20, h: 84 } },
  { src: 'kharki', name: 'Искендер Харки', x: 88, h: 77, z: 2, narrow: { x: 80, h: 84 } },
  { src: 'gerassimenko', name: 'Кирилл Герасименко', x: 71.5, h: 84, z: 3, narrow: { x: 50, h: 95 } },
  { src: 'zhubanov', name: 'Санжар Жубанов', x: 80.5, h: 84, z: 3 },
];

/** Шторка образца: светлое пятно справа от центра, к краям — до цвета страницы; снизу — растворяется в ней. */
function Shade() {
  return (
    <>
      <div className="absolute inset-0 z-[5] bg-[radial-gradient(100%_100%_at_68%_35%,transparent_0%,color-mix(in_srgb,var(--color-sky-950)_30%,transparent)_30%,color-mix(in_srgb,var(--color-sky-950)_72%,transparent)_62%,color-mix(in_srgb,var(--color-sky-950)_92%,transparent)_100%)]" aria-hidden />
      <div className="absolute inset-x-0 bottom-0 z-[5] h-1/2 bg-[linear-gradient(to_top,var(--color-sky-950)_4%,transparent)]" aria-hidden />
    </>
  );
}

/** Заголовок и кнопка — одни на все слайды. */
function SlideText({ children, href, label }: { children: ReactNode; href: string; label: string }) {
  const button = 'mt-6 inline-flex h-12 w-full items-center justify-center rounded-full border border-white/70 bg-white/20 px-6 text-lg font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/35 md:mt-8 md:w-72 md:text-xl';
  return (
    <div className="absolute inset-0 z-10 flex items-end px-4 pb-20 md:items-center md:px-16 md:pb-0">
      <div className="w-full md:max-w-[41rem]">
        {children}
        {href && (/^https?:/.test(href)
          ? <a href={href} target="_blank" rel="noopener noreferrer" className={button} data-testid="hero-link">{label}</a>
          : <Link href={href} className={button} data-testid="hero-link">{label}</Link>)}
      </div>
    </div>
  );
}

const TITLE = `${CONDENSED} m-0 text-[32px] leading-[1.15] text-balance break-words text-white`;

/** Первый слайд: сборная на ровном тёмном фоне с мягким светом за спинами. */
function FederationSlide() {
  return (
    <>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,var(--color-sky-600)_0%,var(--color-sky-900)_45%,var(--color-sky-950)_80%)] lg:bg-[radial-gradient(ellipse_at_76%_40%,var(--color-sky-600)_0%,var(--color-sky-900)_45%,var(--color-sky-950)_80%)]" aria-hidden />
      {GROUP.map((p) => (
        // eslint-disable-next-line @next/next/no-img-element -- снимок из public
        <img
          key={p.src}
          src={`/landing/hero/${p.src}-studio.webp`}
          alt={p.name}
          fetchPriority={p.src === 'gerassimenko' ? 'high' : 'auto'}
          className={`absolute bottom-0 left-[var(--nx)] h-[var(--nh)] w-auto max-w-none -translate-x-1/2 lg:left-[var(--x)] lg:h-[var(--h)] ${p.narrow ? '' : 'max-lg:hidden'}`}
          style={{ '--x': `${p.x}%`, '--h': `${p.h}%`, '--nx': `${p.narrow?.x ?? 0}%`, '--nh': `${p.narrow?.h ?? 0}%`, zIndex: p.z } as CSSProperties}
        />
      ))}
      {/* Игроки светлее снимков: у них только низ растворяется в странице. */}
      <div className="absolute inset-x-0 bottom-0 z-[5] h-3/5 bg-[linear-gradient(to_top,var(--color-sky-950)_6%,color-mix(in_srgb,var(--color-sky-950)_55%,transparent)_45%,transparent)] lg:h-2/5 lg:bg-[linear-gradient(to_top,var(--color-sky-950)_6%,transparent)]" aria-hidden />
      <SlideText href="/federation" label="Подробнее">
        {/* Название федерации — замечание федерации «Это сюда» ✳ 17.12.2026 (docs/refs/zamechaniya-sayt-2026-12-17.md). */}
        <h1 className={`${TITLE} md:max-w-[30rem] md:text-5xl md:leading-[1.15] xl:text-6xl xl:leading-[1.15]`}>
          Федерация настольного тенниса <span className="text-yellow-400">Республики Казахстан</span>
        </h1>
      </SlideText>
    </>
  );
}

function PhotoSlide({ slide }: { slide: HeroSlide }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища */}
      <img src={slide.image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
      <Shade />
      <SlideText href={slide.href} label={slide.label}>
        <h2 className={`${TITLE} line-clamp-5 ${slide.title.length > 60 ? 'md:text-[42px] md:leading-[1.2]' : 'md:text-5xl md:leading-[1.2] xl:text-6xl xl:leading-[1.25]'}`} data-testid="hero-title">{slide.title}</h2>
      </SlideText>
    </>
  );
}

export function LandingHero({ slides }: { slides: HeroSlide[] }) {
  const [swiper, setSwiper] = useState<SwiperClass | null>(null);
  const [active, setActive] = useState(0);
  const dashes = useRef<HTMLDivElement>(null);
  const count = slides.length + 1;
  return (
    <section
      className="relative h-[calc(125vw+7rem)] max-h-svh min-h-[540px] overflow-hidden bg-sky-950 text-white md:h-svh"
      aria-roledescription="карусель"
      aria-label="Главный баннер"
      onFocus={() => swiper?.autoplay.pause()}
      onBlur={() => swiper?.autoplay.resume()}
      data-testid="landing-hero"
    >
      <Swiper
        modules={[A11y, Autoplay, Keyboard]}
        className="h-full"
        rewind
        keyboard
        speed={700}
        // Под мышью не стоит: баннер во весь экран, мышь над ним почти всегда. Под фокусом с клавиатуры — стоит.
        autoplay={count > 1 ? { delay: DELAY, disableOnInteraction: false } : false}
        a11y={{ slideLabelMessage: '{{index}} из {{slidesLength}}' }}
        onSwiper={(s) => {
          setSwiper(s);
          if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) s.autoplay.stop();
        }}
        onSlideChange={(s) => setActive(s.activeIndex)}
        onAutoplayTimeLeft={(_, __, left) => dashes.current?.style.setProperty('--done', String(1 - Math.max(0, Math.min(1, left))))}
      >
        <SwiperSlide className="relative h-full overflow-hidden" inert={active !== 0} data-testid="hero-slide">
          <FederationSlide />
        </SwiperSlide>
        {slides.map((s, i) => (
          <SwiperSlide key={s.id} className="relative h-full overflow-hidden" inert={active !== i + 1} data-testid="hero-slide">
            <PhotoSlide slide={s} />
          </SwiperSlide>
        ))}
      </Swiper>
      {/* Штрихи образца 32×4; у нас выше — под ними плавающая полоса разделов. Кнопка крупнее штриха: в него пальцем не
          попасть. */}
      {count > 1 && (
        <div ref={dashes} className="absolute inset-x-0 bottom-5 z-20 flex justify-center md:bottom-28" data-testid="hero-controls">
          {Array.from({ length: count }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Слайд ${i + 1}`}
              aria-current={i === active ? 'true' : undefined}
              onClick={() => swiper?.slideTo(i)}
              className="group flex h-8 cursor-pointer items-center border-0 bg-transparent px-1 py-0"
              data-testid="hero-dot"
            >
              <span className="relative block h-1 w-6 overflow-hidden rounded-full bg-white/40 transition-colors group-hover:bg-white/70 sm:w-8">
                {i === active && <span className="absolute inset-0 origin-left rounded-full bg-white [transform:scaleX(var(--done,1))]" aria-hidden />}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
