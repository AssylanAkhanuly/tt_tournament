import { buttonVariants } from '@heroui/react';
import { ArrowRight, MapPin } from 'lucide-react';
import Link from 'next/link';

import type { LandingBanner } from '@/server/site/federationBlock';
import type { LandingTournament } from '@/server/site/sportBlock';

import { dateRange } from './format';

/* Главный баннер. Пока баннеры не ведутся (нет CMS — SITE.md), в нём ближайший турнир, а если ближайших
   нет — последний завершённый. Справа — стол сверху в перспективе, нарисованный утилитами. */

const DISPLAY = 'font-[family-name:var(--font-poster)] uppercase';
const NUM = 'font-[family-name:var(--font-jersey)] tabular-nums leading-none';

type Stats = { athletes: number; regions: number; tournaments: number };

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- баннеры администратора: своя часть сайта (SITE.md)
export function LandingHero({ banners, featured, live, stats }: { banners: LandingBanner[]; featured: LandingTournament | null; live: boolean; stats: Stats }) {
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
      <dl className="mx-auto grid max-w-7xl grid-cols-3 border-t border-white/10 px-4 md:px-8" data-testid="site-stats">
        <Stat label="Спортсменов в рейтинге" value={stats.athletes} testId="stat-athletes" />
        <Stat label="Регионов" value={stats.regions} testId="stat-regions" />
        <Stat label="Турниров проведено" value={stats.tournaments} testId="stat-tournaments" />
      </dl>
    </section>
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
