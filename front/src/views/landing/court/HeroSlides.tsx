'use client';

/* Первый экран — карусель ✳ 20.12.2026 (просьба владельца продукта: «сделай как здесь»; образец —
   dribbble.com/shots/21577456, «Sports Concept — Tournament Website»): крупный слайд почти во всё окно, по краям —
   только узкие полоски соседних, стрелок нет (его же просьба); листают пальцем, мышью и с клавиатуры, сам — раз в 6 с
   (значение наше); под мышью, при фокусе и при «уменьшить
   движение» стоит. Слайды: федерация, баннеры администратора («Сайт → Баннеры»), а пока их нет — ближайший турнир.
   «Язычок» со знаком висит над слайдами и вместе с ними не едет. */

import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import type { Swiper as SwiperClass } from 'swiper';
import { A11y, Autoplay, Keyboard } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';

import type { BannerVideo } from '@/server/site/banners';
import { youtubeEmbedUrl } from '@/shared/lib/siteMedia';
import { T } from '@/shared/i18n/Site';

import { FILL } from './courtStyles';

export type Slide = { id: string; title: string; note?: string; image: string; /** Какой частью снимка смотрит кадр: телефон и широкий экран. */ at?: string; href?: string; label?: string; /** Видео вместо снимка ✳ 24.12.2026; снимок — заставка. */ video?: BannerVideo };

/** Ролик без звука по кругу во весь слайд: файл — `<video>`, YouTube — встраивание без управления (без куки), растянутое
 *  с запасом, чтобы полосы плеера не попадали в кадр. При «уменьшить движение» видео нет — остаётся снимок. */
function Video({ v }: { v: BannerVideo }) {
  if (v.kind === 'file') {
    return <video src={v.src} autoPlay muted loop playsInline aria-hidden className={`${FILL} -z-20 object-cover motion-reduce:hidden`} data-testid="hero-video" data-kind="file" />;
  }
  const src = `${youtubeEmbedUrl(v.id)}?autoplay=1&mute=1&loop=1&playlist=${v.id}&controls=0&disablekb=1&modestbranding=1&playsinline=1&rel=0`;
  return (
    <span className="pointer-events-none absolute inset-0 -z-20 overflow-hidden motion-reduce:hidden" aria-hidden>
      <iframe src={src} title="" tabIndex={-1} allow="autoplay; encrypted-media" className="absolute top-1/2 left-1/2 aspect-video min-h-full min-w-full -translate-x-1/2 -translate-y-1/2 scale-[1.15] border-0" data-testid="hero-video" data-kind="youtube" />
    </span>
  );
}

const PAUSE_MS = 6000;

function Body({ s, first }: { s: Slide; first: boolean }) {
  const Title = first ? 'h1' : 'h2';
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- снимок из public или хранилища */}
      <img src={s.image} alt="" fetchPriority={first ? 'high' : 'low'} className={`${FILL} -z-20 ${s.at ?? 'object-center'}`} />
      {s.video && <Video v={s.video} />}
      <span className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,color-mix(in_srgb,var(--color-sky-950)_82%,transparent),transparent_62%)] md:bg-[linear-gradient(to_top_right,color-mix(in_srgb,var(--color-sky-950)_88%,transparent),transparent_52%)]" aria-hidden />
      <div className="absolute inset-x-5 bottom-7 flex flex-col items-start gap-5 md:inset-x-12 md:bottom-12 md:gap-7">
        <div className="flex max-w-[44rem] flex-col gap-3 md:gap-4">
          <Title className="m-0 text-[2.125rem] leading-[1.04] font-medium tracking-[-0.05em] text-balance text-white md:text-[3.625rem]"><T>{s.title}</T></Title>
          {s.note && <p className="m-0 text-[1.0625rem] text-white md:text-[1.3125rem]"><T>{s.note}</T></p>}
        </div>
        {s.href && <Link href={s.href} className="inline-flex h-12 items-center rounded-full bg-white px-6 text-[0.9375rem] font-medium text-sky-950 outline-offset-4 outline-white transition-colors hover:bg-neutral-100 focus-visible:outline-2 md:h-13 md:px-7 md:text-[1rem]"><T>{s.label ?? 'Подробнее'}</T></Link>}
      </div>
    </>
  );
}

export function HeroSlides({ slides }: { slides: Slide[] }) {
  const [swiper, setSwiper] = useState<SwiperClass | null>(null);
  const many = slides.length > 1;
  // Круг из четырёх слайдов короче экрана с соседями — у крайнего справа было пусто. Поэтому круг идёт дважды.
  const reel = many ? [...slides, ...slides] : slides;
  // `--peek` — сколько соседнего слайда видно с каждой стороны вместе с промежутком; один слайд — без соседей.
  return (
    <section
      className={`relative ml-[calc(50%-50vw)] w-screen ${many ? '[--gap:8px] [--peek:16px] md:[--gap:20px] md:[--peek:40px]' : '[--gap:0px] [--peek:8px] md:[--peek:12px]'}`}
      aria-label="Главное"
      onFocus={() => swiper?.autoplay?.pause()}
      onBlur={() => swiper?.autoplay?.resume()}
      data-testid="preview-hero"
    >
      <Swiper
        modules={[A11y, Autoplay, Keyboard]}
        onSwiper={(s) => {
          setSwiper(s);
          if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) s.autoplay?.stop();
        }}
        slidesPerView="auto"
        centeredSlides
        loop={many}
        speed={700}
        keyboard={{ enabled: true, onlyInViewport: true }}
        autoplay={many ? { delay: PAUSE_MS, disableOnInteraction: false, pauseOnMouseEnter: true } : false}
        a11y={{ slideLabelMessage: '' }}
        // До запуска карусели первый слайд уже стоит посередине — страница не дёргается.
        className="[&:not(.swiper-initialized)_.swiper-wrapper]:translate-x-[calc(var(--peek)-var(--gap)/2)]"
        grabCursor={many}
        data-testid="hero-swiper"
      >
        {reel.map((s, i) => (
          <SwiperSlide key={i} style={{ width: 'calc(100vw - 2 * var(--peek) + var(--gap))', paddingInline: 'calc(var(--gap) / 2)' } as CSSProperties} data-testid="hero-slide" data-slide={s.id}>
            <div className="relative isolate h-[calc(100svh-4.5rem)] md:h-[calc(100svh-5rem)] xl:h-[calc(100svh-6rem)] max-h-[40rem] min-h-[33.75rem] overflow-hidden rounded-[1.375rem] bg-sky-950 md:max-h-[51.25rem] md:min-h-[37.5rem] md:rounded-[1.75rem]"><Body s={s} first={i === 0} /></div>
          </SwiperSlide>
        ))}
      </Swiper>
    </section>
  );
}
