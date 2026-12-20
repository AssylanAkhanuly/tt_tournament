'use client';

/* Первый экран главной ✳ (20.12.2026, решения владельца продукта). Своего фона у баннера нет: он стоит на том же песке с
   узором, что и вся страница. Слева заголовок и кнопка, справа настоящий игрок со снимка федерации, в своих цветах. Низ
   снимка растворяется в песке. Полосы со стрелками, точками и соцсетями под баннером нет (просьба владельца продукта):
   слайды сменяются сами, пальцем и стрелками клавиатуры.

   Слайды: первый — федерация, за ним — опубликованные баннеры администратора в его порядке. Баннеров нет — ближайший
   турнир и сборные (собирает `LandingView`). */

import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { Swiper as SwiperClass } from 'swiper';
import { A11y, Autoplay, EffectFade, Keyboard } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import 'swiper/css/effect-fade';

import { COLUMN } from './landingStyles';

/** `cutout` — игрок без фона; нет — обычный снимок (картинка баннера администратора). */
export type HeroSlide = { id: string; title: string; image: string; href: string; label: string; cutout?: 'match' | 'teams' };

/** Сколько стоит слайд, мс. */
const DELAY = 6000;

/** Низ снимка — в песок, без прямого среза. */
const FADE = '[mask-image:linear-gradient(to_top,transparent,black_16%)]';

/** Где стоит игрок: низ — у нижнего края; высота ограничена и шириной окна, чтобы рука не заходила под заголовок. */
const PLACE = {
  serve: 'right-0 max-sm:translate-x-[18%] h-[62%] md:h-[min(68%,74vw)] lg:h-[min(calc(100%-7.5rem),48vw)]',
  match: '-right-[60px] md:-right-[20px] h-[62%] md:h-[66%] lg:h-[min(calc(100%-9rem),50vw)]',
  teams: 'right-[6px] md:right-[30px] h-[66%] lg:h-[min(calc(100%-7.5rem),62vw)]',
};

function Player({ src, place, first = false }: { src: string; place: keyof typeof PLACE; first?: boolean }) {
  return (
    // Без `loading="lazy"`: слайды лежат друг на друге сдвигом, и браузер считает второй за краем экрана — снимок не
    // загрузился бы никогда.
    // eslint-disable-next-line @next/next/no-img-element -- вырез из public
    <img src={src} alt="" fetchPriority={first ? 'high' : 'low'} className={`absolute bottom-0 w-auto max-w-none ${FADE} ${PLACE[place]}`} />
  );
}

function SlideText({ children, href, label }: { children: ReactNode; href: string; label: string }) {
  const button = 'mt-6 inline-flex h-12 items-center gap-2.5 rounded-full bg-sky-950 px-6 text-base font-semibold text-white transition-colors hover:bg-sky-800 lg:mt-9 lg:h-13 lg:px-7';
  const body = <>{label} <ArrowUpRight className="size-5" aria-hidden /></>;
  return (
    <div className={`${COLUMN} relative z-10 pt-24 lg:pt-[clamp(8rem,25svh,15rem)]`}>
      <div className="md:max-w-[36rem] lg:max-w-[26rem] xl:max-w-[38rem]">
        {children}
        {href && (/^https?:/.test(href)
          ? <a href={href} target="_blank" rel="noopener noreferrer" className={button} data-testid="hero-link">{body}</a>
          : <Link href={href} className={button} data-testid="hero-link">{body}</Link>)}
      </div>
    </div>
  );
}

const TITLE = 'm-0 font-extrabold tracking-[-0.035em] text-balance break-words text-sky-950';
const SIZE = 'text-[32px] leading-[1.06] md:text-[40px] lg:text-[46px] xl:text-[64px]';

function FederationSlide() {
  return (
    <>
      <Player src="/landing/hero/serve.webp" place="serve" first />
      <SlideText href="/federation" label="О федерации">
        {/* Название федерации — замечание федерации «Это сюда» ✳ 17.12.2026 (docs/refs/zamechaniya-sayt-2026-12-17.md). */}
        <h1 className={`${TITLE} ${SIZE}`}>Федерация настольного тенниса Республики Казахстан</h1>
      </SlideText>
    </>
  );
}

function MoreSlide({ slide }: { slide: HeroSlide }) {
  return (
    <>
      {slide.cutout ? (
        <Player src={slide.image} place={slide.cutout} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища
        <img src={slide.image} alt="" fetchPriority="low" className="absolute right-0 bottom-0 h-[58%] w-[92vw] rounded-l-3xl object-cover lg:h-[calc(100%-7.5rem)] lg:w-[min(50vw,920px)]" />
      )}
      <SlideText href={slide.href} label={slide.label}>
        <h2 className={`${TITLE} line-clamp-5 ${slide.title.length > 60 ? 'text-[26px] leading-[1.12] lg:text-[34px] xl:text-[42px]' : SIZE}`} data-testid="hero-title">{slide.title}</h2>
      </SlideText>
    </>
  );
}

export function LandingHero({ slides }: { slides: HeroSlide[] }) {
  const [swiper, setSwiper] = useState<SwiperClass | null>(null);
  const [active, setActive] = useState(0);
  const count = slides.length + 1;
  return (
    <section
      className="relative h-[calc(100svh-5.75rem)] max-h-[900px] min-h-[600px] overflow-hidden text-sky-950 lg:h-svh"
      aria-roledescription="карусель"
      aria-label="Главный баннер"
      onFocus={() => swiper?.autoplay.pause()}
      onBlur={() => swiper?.autoplay.resume()}
      data-testid="landing-hero"
    >
      <Swiper
        modules={[A11y, Autoplay, EffectFade, Keyboard]}
        className="h-full"
        effect="fade"
        fadeEffect={{ crossFade: true }}
        rewind
        keyboard
        speed={600}
        // Под мышью не стоит: баннер во весь экран, мышь над ним почти всегда. Под фокусом с клавиатуры — стоит.
        autoplay={count > 1 ? { delay: DELAY, disableOnInteraction: false } : false}
        a11y={{ slideLabelMessage: '{{index}} из {{slidesLength}}' }}
        onSwiper={(s) => {
          setSwiper(s);
          if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) s.autoplay.stop();
        }}
        onSlideChange={(s) => setActive(s.activeIndex)}
      >
        <SwiperSlide className="relative h-full overflow-hidden" inert={active !== 0} data-testid="hero-slide">
          <FederationSlide />
        </SwiperSlide>
        {slides.map((s, i) => (
          <SwiperSlide key={s.id} className="relative h-full overflow-hidden" inert={active !== i + 1} data-testid="hero-slide">
            <MoreSlide slide={s} />
          </SwiperSlide>
        ))}
      </Swiper>
    </section>
  );
}
