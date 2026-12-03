'use client';

import { buttonVariants } from '@heroui/react';
import { ArrowRight, ChevronLeft, ChevronRight, MapPin, Pause, Play } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import type { LandingBanner } from '@/server/site/federationBlock';
import type { LandingTournament } from '@/server/site/sportBlock';

import { dateRange } from './format';

/* Главный баннер ✳ (03.12.2026, «ТЗ новый сайт» — «Главный баннер»; SITE.md). Есть опубликованные баннеры
   администратора (`/dashboard/site/banners`) — они листаются каруселью: картинка во всю ширину под тёмной
   шторкой, заголовок, описание, ссылка. Нет — как до 03.12.2026: ближайший турнир (если ближайших нет — последний
   завершённый) и стол сверху в перспективе, нарисованный утилитами. Цифры — под баннером в обоих случаях.

   Карусель доступна: у неё роль и подписи слайдов, кнопки «назад / вперёд», точки и «пауза»; сама листается раз в
   `ROTATE_MS` (значение наше), останавливается под мышью и фокусом, на паузе и при «уменьшить движение» в системе;
   скрытые слайды — `inert`, читалка и Tab в них не попадают. */

const DISPLAY = 'font-[family-name:var(--font-poster)] uppercase';
const NUM = 'font-[family-name:var(--font-jersey)] tabular-nums leading-none';
const ROTATE_MS = 7000;

type Stats = { athletes: number; regions: number; tournaments: number };

export function LandingHero({ banners, featured, live, stats }: { banners: LandingBanner[]; featured: LandingTournament | null; live: boolean; stats: Stats }) {
  if (banners.length) {
    return (
      <section className="relative isolate overflow-hidden bg-brand-950 text-white" data-testid="site-hero">
        <h1 className="sr-only">Федерация настольного тенниса Республики Казахстан</h1>
        <BannerCarousel banners={banners} />
        <StatsRow stats={stats} />
      </section>
    );
  }
  return (
    <section className="relative isolate overflow-hidden bg-brand-950 text-white" data-testid="site-hero">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_80%_30%,color-mix(in_srgb,var(--color-brand-500)_35%,transparent),transparent_60%),linear-gradient(160deg,var(--color-brand-950),var(--color-brand-600))]" />
      <div className="absolute inset-0 -z-10 opacity-[0.07] [background-image:linear-gradient(var(--color-white)_1px,transparent_1px),linear-gradient(90deg,var(--color-white)_1px,transparent_1px)] [background-size:64px_64px]" />
      <div className="mx-auto grid max-w-7xl gap-12 px-4 pt-14 pb-10 md:grid-cols-[1.1fr_1fr] md:px-8 md:pt-24 md:pb-20">
        <div className="flex flex-col justify-center gap-8">
          <p className="text-xs font-semibold tracking-[0.25em] text-brand-300 uppercase">Федерация настольного тенниса Республики Казахстан</p>
          <h1 className={`${DISPLAY} text-5xl leading-[0.95] font-bold md:text-7xl`}>
            Настольный теннис <span className="text-brand-400">Казахстана</span>
          </h1>
          {featured && <Featured t={featured} live={live} />}
          <div className="flex flex-wrap gap-3">
            <Link href="/rating" className={buttonVariants({ variant: 'primary', size: 'lg', className: 'bg-brand-500 text-brand-950 hover:bg-brand-400' })}>
              Рейтинг игроков <ArrowRight className="size-4" aria-hidden />
            </Link>
            <a href="#competitions" className={buttonVariants({ variant: 'outline', size: 'lg', className: 'border-white/30 text-white hover:bg-white/10' })}>
              Соревнования
            </a>
          </div>
        </div>
        <TableArt />
      </div>
      <StatsRow stats={stats} />
    </section>
  );
}

function StatsRow({ stats }: { stats: Stats }) {
  return (
    <dl className="mx-auto grid max-w-7xl grid-cols-3 border-t border-white/10 px-4 md:px-8" data-testid="site-stats">
      <Stat label="Спортсменов в рейтинге" value={stats.athletes} testId="stat-athletes" />
      <Stat label="Регионов" value={stats.regions} testId="stat-regions" />
      <Stat label="Турниров проведено" value={stats.tournaments} testId="stat-tournaments" />
    </dl>
  );
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function BannerCarousel({ banners }: { banners: LandingBanner[] }) {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const many = banners.length > 1;
  const go = useCallback((i: number) => setAt((i + banners.length) % banners.length), [banners.length]);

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
      className="relative"
      data-testid="hero-banners"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setHeld(false)}
    >
      <div className="relative grid min-h-[460px] md:min-h-[560px]">
        {banners.map((b, i) => (
          <Slide key={b.id} b={b} active={i === at} label={`${i + 1} из ${banners.length}`} />
        ))}
      </div>
      {many && (
        <div className="absolute inset-x-0 bottom-0 z-10">
          <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 pb-5 md:px-8 md:pb-8">
            <div className="flex items-center gap-1.5" role="group" aria-label="Слайды">
              {banners.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  aria-label={`Слайд ${i + 1}: ${b.title}`}
                  aria-current={i === at ? 'true' : undefined}
                  onClick={() => go(i)}
                  className={`h-1.5 transition-all ${i === at ? 'w-8 bg-brand-400' : 'w-4 bg-white/40 hover:bg-white/70'}`}
                  data-testid="hero-dot"
                />
              ))}
            </div>
            <span className="ml-auto flex items-center gap-1">
              <CarouselButton label={paused ? 'Листать' : 'Пауза'} onPress={() => setPaused((v) => !v)} testId="hero-pause">
                {paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
              </CarouselButton>
              <CarouselButton label="Предыдущий" onPress={() => go(at - 1)} testId="hero-prev">
                <ChevronLeft className="size-5" aria-hidden />
              </CarouselButton>
              <CarouselButton label="Следующий" onPress={() => go(at + 1)} testId="hero-next">
                <ChevronRight className="size-5" aria-hidden />
              </CarouselButton>
            </span>
          </div>
        </div>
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
      className="flex size-10 items-center justify-center border border-white/25 bg-brand-950/40 text-white backdrop-blur-sm hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-brand-400"
      data-testid={testId}
    >
      {children}
    </button>
  );
}

/** Внешняя ссылка — в новой вкладке, своя — переходом внутри сайта. */
function BannerLink({ b }: { b: LandingBanner }) {
  const cls = buttonVariants({ variant: 'primary', size: 'lg', className: 'bg-brand-500 text-brand-950 hover:bg-brand-400' });
  const body = (
    <>
      {b.linkLabel || 'Подробнее'} <ArrowRight className="size-4" aria-hidden />
    </>
  );
  return b.linkUrl.startsWith('/') ? (
    <Link href={b.linkUrl} className={cls} data-testid="hero-banner-link">{body}</Link>
  ) : (
    <a href={b.linkUrl} target="_blank" rel="noopener noreferrer" className={cls} data-testid="hero-banner-link">{body}</a>
  );
}

function Slide({ b, active, label }: { b: LandingBanner; active: boolean; label: string }) {
  return (
    <article
      role="group"
      aria-roledescription="слайд"
      aria-label={label}
      aria-hidden={!active}
      inert={!active}
      className={`relative isolate col-start-1 row-start-1 flex transition-opacity duration-700 motion-reduce:transition-none ${active ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      data-testid="hero-slide"
      data-active={String(active)}
    >
      {b.image ? (
        // eslint-disable-next-line @next/next/no-img-element -- картинка баннера из хранилища
        <img src={b.image} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
      ) : (
        <div className="absolute inset-0 -z-20 bg-[radial-gradient(ellipse_at_80%_30%,color-mix(in_srgb,var(--color-brand-500)_35%,transparent),transparent_60%),linear-gradient(160deg,var(--color-brand-950),var(--color-brand-600))]" />
      )}
      {/* Шторка: текст светлый поверх любой картинки — слева и снизу темнее всего. */}
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,color-mix(in_srgb,var(--color-brand-950)_92%,transparent)_0%,color-mix(in_srgb,var(--color-brand-950)_70%,transparent)_45%,color-mix(in_srgb,var(--color-brand-950)_15%,transparent)_100%),linear-gradient(0deg,color-mix(in_srgb,var(--color-brand-950)_80%,transparent),transparent_45%)]" />
      <div className="mx-auto flex w-full max-w-7xl flex-col justify-center gap-6 px-4 pt-12 pb-20 md:px-8 md:pb-24">
        <h2 className={`${DISPLAY} m-0 max-w-3xl text-4xl leading-[0.98] font-bold break-words text-white md:text-6xl`} data-testid="hero-banner-title">
          {b.title}
        </h2>
        {b.description && <p className="m-0 max-w-2xl text-base text-white/80 md:text-lg" data-testid="hero-banner-description">{b.description}</p>}
        {b.linkUrl && (
          <div>
            <BannerLink b={b} />
          </div>
        )}
      </div>
    </article>
  );
}

function Featured({ t, live }: { t: LandingTournament; live: boolean }) {
  const place = [t.city, t.venue].filter(Boolean).join(', ');
  return (
    <div className="max-w-xl border-l-4 border-brand-500 bg-white/5 py-4 pr-4 pl-5 backdrop-blur-sm" data-testid="hero-featured">
      <p className="text-xs font-semibold tracking-widest text-brand-300 uppercase">{live ? 'Идёт сейчас' : t.status === 'finished' ? 'Последний турнир' : 'Ближайший турнир'}</p>
      <p className="mt-1 text-xl font-semibold md:text-2xl">{t.name}</p>
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/70">
        <span>{dateRange(t.startsOn, t.endsOn)}</span>
        {place && (
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3.5" aria-hidden />
            {place}
          </span>
        )}
      </p>
    </div>
  );
}

function Stat({ label, value, testId }: { label: string; value: number; testId: string }) {
  return (
    <div className="flex flex-col gap-2 border-white/10 py-6 not-first:border-l not-first:pl-4 md:py-8 md:not-first:pl-8">
      <dd className={`${NUM} text-4xl text-white md:text-6xl`} data-testid={testId}>{value}</dd>
      <dt className="text-xs text-white/60 md:text-sm">{label}</dt>
    </div>
  );
}

/** Стол сверху: синяя столешница с белой кромкой и средней линией, сетка поперёк, мяч. */
function TableArt() {
  return (
    <div className="relative hidden items-center justify-center md:flex" aria-hidden>
      <div className="relative aspect-[274/152.5] w-[88%] [transform:perspective(1400px)_rotateX(52deg)_rotateZ(-28deg)] [transform-style:preserve-3d]">
        <div className="absolute inset-0 border-[6px] border-white bg-[linear-gradient(135deg,var(--color-qtt-blue),var(--color-brand-600))] shadow-[0_60px_80px_-20px_color-mix(in_srgb,var(--color-black)_70%,transparent)]" />
        <div className="absolute inset-y-[6px] left-1/2 w-[3px] -translate-x-1/2 bg-white/80" />
        <div className="absolute inset-x-[6px] top-1/2 h-px -translate-y-1/2 bg-white/60" />
        <div className="absolute -inset-y-6 left-1/2 w-2 -translate-x-1/2 bg-[repeating-linear-gradient(0deg,color-mix(in_srgb,var(--color-white)_85%,transparent)_0_3px,transparent_3px_7px)] shadow-[0_0_0_2px_var(--color-white)] [transform:translateZ(28px)]" />
      </div>
      <div className="absolute top-[18%] right-[22%] size-5 rounded-full bg-white shadow-[0_0_24px_6px_color-mix(in_srgb,var(--color-brand-300)_60%,transparent)]" />
    </div>
  );
}
