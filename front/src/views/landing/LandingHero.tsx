'use client';

/* Первый экран главной ✳ (20.12.2026, решение владельца продукта: «баннер — как у fie.org, первый раздел»; до того —
   карточка с шестью игроками по образцу toulousefc.com). Устройство образца: карусель от края до края и до самого верха
   (полоса со знаком лежит поверх снимка), у слайда — снимок во всю площадь, слева заголовок прописными на размытой
   плашке и под ним белая кнопка; внизу по центру стеклянный переключатель (у текущего слайда — вытянутая точка, которая
   заполняется до смены), а на нижней кромке — плашка соцсетей, наполовину ниже баннера.

   Слайды: первый — федерация (шесть игроков сборной студийной серией; снимки — SITE.md), за ним — опубликованные баннеры
   администратора в его порядке. Баннеров нет — последние новости с обложкой (собирает `LandingView`). Цвета — сайта. */

import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Swiper as SwiperClass } from 'swiper';
import { A11y, Autoplay, Keyboard } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';

import type { SiteSettings } from '@/server/site/settings';

import { CONDENSED } from './landingStyles';
import { SOCIAL_LABEL, SocialIcon, socialsOf } from './social';

export type HeroSlide = { id: string; title: string; image: string; href: string; label: string };

/** Сколько стоит слайд, мс — наше. */
const DELAY = 6000;

/** Сборная на первом слайде: место по ширине и высота — доли баннера (наши). На широком экране — группой справа от
 *  заголовка, на узком — трое по центру над ним. */
const GROUP: { src: string; name: string; x: number; h: number; z: number; narrow?: { x: number; h: number } }[] = [
  { src: 'romanovskaya', name: 'Ангелина Романовская', x: 56, h: 68, z: 1 },
  { src: 'torshayeva', name: 'Гузель Торшаева', x: 95, h: 68, z: 1 },
  { src: 'kenzhigulov', name: 'Айдос Кенжигулов', x: 63.5, h: 77, z: 2, narrow: { x: 20, h: 66 } },
  { src: 'kharki', name: 'Искендер Харки', x: 88, h: 77, z: 2, narrow: { x: 80, h: 66 } },
  { src: 'gerassimenko', name: 'Кирилл Герасименко', x: 71.5, h: 84, z: 3, narrow: { x: 50, h: 76 } },
  { src: 'zhubanov', name: 'Санжар Жубанов', x: 80.5, h: 84, z: 3 },
];

/** Плашка с заголовком и кнопка — одни на все слайды. */
function SlideText({ children, href, label }: { children: ReactNode; href: string; label: string }) {
  const button = 'mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-white px-4 text-base font-medium text-sky-950 transition-colors hover:bg-yellow-400 lg:mt-12';
  const inner = (
    <>
      {label} <ArrowUpRight className="size-5" aria-hidden />
    </>
  );
  return (
    <div className="absolute inset-0 z-10">
      <div className="mx-auto flex h-full w-full max-w-7xl items-end px-4 pb-32 sm:px-6 lg:items-center lg:px-8 lg:pb-0">
        <div className="max-w-full lg:max-w-2xl">
          <div className="w-fit max-w-full rounded-2xl bg-sky-950/50 p-5 backdrop-blur-md lg:p-6">{children}</div>
          {href && (/^https?:/.test(href)
            ? <a href={href} target="_blank" rel="noopener noreferrer" className={button} data-testid="hero-link">{inner}</a>
            : <Link href={href} className={button} data-testid="hero-link">{inner}</Link>)}
        </div>
      </div>
    </div>
  );
}

const TITLE = `${CONDENSED} m-0 text-[26px] leading-[0.95] text-balance break-words text-white sm:text-4xl`;

/** Первый слайд: сборная в лучах света на кольце — мотив снимка образца, нарисован градиентами. */
function FederationSlide() {
  return (
    <>
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,var(--color-sky-400)_0%,var(--color-sky-700)_38%,var(--color-sky-950)_85%)] lg:bg-[radial-gradient(ellipse_at_76%_45%,var(--color-sky-400)_0%,var(--color-sky-700)_38%,var(--color-sky-950)_85%)]" aria-hidden />
      <div className="absolute inset-0 bg-[repeating-conic-gradient(from_4deg_at_50%_55%,transparent_0deg,color-mix(in_srgb,var(--color-sky-100)_26%,transparent)_3deg,transparent_7deg,transparent_15deg)] [mask-image:radial-gradient(ellipse_at_50%_55%,black_10%,transparent_75%)] lg:bg-[repeating-conic-gradient(from_4deg_at_76%_55%,transparent_0deg,color-mix(in_srgb,var(--color-sky-100)_26%,transparent)_3deg,transparent_7deg,transparent_15deg)] lg:[mask-image:radial-gradient(ellipse_at_76%_55%,black_10%,transparent_75%)]" aria-hidden />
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
      <SlideText href="/federation" label="Подробнее">
        {/* Название федерации — замечание федерации «Это сюда» ✳ 17.12.2026 (docs/refs/zamechaniya-sayt-2026-12-17.md). */}
        <h1 className={`${TITLE} lg:max-w-[26rem] lg:text-[52px]`}>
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
      {/* Обложки новостей бывают белыми афишами: под заголовком и знаком — затемнение. */}
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--color-sky-950)_75%,transparent),transparent_35%)]" aria-hidden />
      <div className="absolute inset-0 bg-[linear-gradient(to_top,color-mix(in_srgb,var(--color-sky-950)_80%,transparent),transparent_60%)] lg:bg-[linear-gradient(to_right,color-mix(in_srgb,var(--color-sky-950)_85%,transparent)_10%,transparent_70%)]" aria-hidden />
      <SlideText href={slide.href} label={slide.label}>
        <h2 className={`${TITLE} line-clamp-4 ${slide.title.length > 36 ? 'lg:text-[40px]' : 'lg:text-6xl'}`} data-testid="hero-title">{slide.title}</h2>
      </SlideText>
    </>
  );
}

export function LandingHero({ slides, social }: { slides: HeroSlide[]; social: SiteSettings['social'] }) {
  const [swiper, setSwiper] = useState<SwiperClass | null>(null);
  const [active, setActive] = useState(0);
  const controls = useRef<HTMLDivElement>(null);
  const links = socialsOf(social);
  const count = slides.length + 1;
  const arrow = 'flex size-6 cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-white transition hover:text-yellow-400';
  return (
    <section
      className="relative -mt-10 text-white md:-mt-12"
      aria-roledescription="карусель"
      aria-label="Главный баннер"
      onFocus={() => swiper?.autoplay.pause()}
      onBlur={() => swiper?.autoplay.resume()}
      data-testid="landing-hero"
    >
      {/* Высота образца — 800 px; ниже экран — баннер короче, чтобы полоса разделов снизу не легла на переключатель. */}
      <div className="relative h-[min(50rem,calc(100svh-7.75rem))] min-h-[540px] overflow-hidden bg-sky-950">
        <Swiper
          modules={[A11y, Autoplay, Keyboard]}
          className="h-full"
          rewind
          keyboard
          speed={600}
          autoplay={count > 1 ? { delay: DELAY, disableOnInteraction: false, pauseOnMouseEnter: true } : false}
          a11y={{ slideLabelMessage: '{{index}} из {{slidesLength}}' }}
          onSwiper={(s) => {
            setSwiper(s);
            if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) s.autoplay.stop();
          }}
          onSlideChange={(s) => setActive(s.activeIndex)}
          onAutoplayTimeLeft={(_, __, left) => controls.current?.style.setProperty('--left', `${Math.max(0, Math.min(1, left)) * 100}%`)}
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
        {count > 1 && (
          <div ref={controls} className="absolute bottom-8 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2.5 rounded-full bg-sky-950/30 px-4 py-3 backdrop-blur-[48px]" data-testid="hero-controls">
            <button type="button" aria-label="Назад" className={arrow} onClick={() => swiper?.slidePrev()}>
              <ChevronLeft className="size-6" aria-hidden />
            </button>
            {Array.from({ length: count }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Слайд ${i + 1}`}
                aria-current={i === active ? 'true' : undefined}
                onClick={() => swiper?.slideTo(i)}
                className={`relative h-5 cursor-pointer rounded-full border-2 bg-transparent p-0 transition-all duration-300 ${i === active ? 'w-10 border-white' : 'w-5 border-white/70 hover:border-white'}`}
                data-testid="hero-dot"
              >
                {i === active && <span className="absolute inset-0.5 rounded-full bg-white [clip-path:inset(0_var(--left,0%)_0_0_round_9999px)]" aria-hidden />}
              </button>
            ))}
            <button type="button" aria-label="Вперёд" className={arrow} onClick={() => swiper?.slideNext()}>
              <ChevronRight className="size-6" aria-hidden />
            </button>
          </div>
        )}
      </div>
      {links.length > 0 && (
        <div className="absolute bottom-0 left-1/2 z-20 flex -translate-x-1/2 translate-y-1/2 items-center gap-5 rounded-full bg-sky-950 px-5 py-2.5 shadow-xl" data-testid="hero-social">
          <span className="text-xs font-semibold tracking-wider whitespace-nowrap text-white/60 uppercase max-sm:hidden">Мы в соцсетях</span>
          {links.map((k) => (
            <a key={k} href={social[k]} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_LABEL[k]} className="text-yellow-400 transition-colors hover:text-white">
              <SocialIcon name={k} className="size-[22px]" />
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
