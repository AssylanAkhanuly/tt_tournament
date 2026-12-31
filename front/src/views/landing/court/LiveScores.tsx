/* «LIVE SCORING» на главной ✳ (24.12.2026, структура сайта федерации от 19.12.2026 — блок главной «LIVE SCORING»). Идущие
   матчи опубликованных турниров со счётом по партиям — те же, что на странице соревнования (`nextMatch.ts` → `competition`):
   стол, круг, игроки с фото. Очки идущей партии судья держит у себя до записи партии, на сайт приходит счёт партий. Идущих
   нет — блока нет; ниже стоят видео трансляций. Главная пересобирается раз в 5 минут (`landing.ts`). */

import Link from 'next/link';

import type { LandingMatch, MatchSide } from '@/server/site/landing';
import { placeholderFigure } from '@/shared/lib/figure';
import { T } from '@/shared/i18n/Site';

import { Head } from './courtKit';
import { HEAD_LINK, INNER } from './courtStyles';

/* eslint-disable @next/next/no-img-element -- фото из хранилища или контур */

const LIVE = 4;

function Side({ p, score, lead }: { p: MatchSide; score: number | null; lead: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <span className="relative size-11 shrink-0 overflow-hidden rounded-full bg-sky-100">
        <img src={p.photo || placeholderFigure(p.id, p.sex)} alt="" loading="lazy" className={`size-full object-cover ${p.photo ? '' : 'origin-top scale-[1.2] object-top'}`} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[1.0625rem] font-medium tracking-[-0.02em]" data-testid="live-player">{p.name}</span>
        {p.region && <span className="truncate text-[0.8125rem] text-neutral-600">{p.region}</span>}
      </span>
      <span className={`text-[1.875rem] leading-none font-medium tabular-nums ${lead ? 'text-sky-950' : 'text-neutral-400'}`} data-testid="live-score">{score ?? 0}</span>
    </span>
  );
}

export function LiveScores({ matches }: { matches: LandingMatch[] }) {
  const live = matches.filter((m) => m.live).slice(0, LIVE);
  if (!live.length) return null;
  return (
    <section className={`${INNER} pt-16 md:pt-28`} data-testid="site-live">
      <Head title="Live"><Link href={`/competitions/${live[0].tournamentId}`} className={HEAD_LINK}><T>Все матчи</T></Link></Head>
      <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-4">
        {live.map((m) => (
          <li key={m.key} className="flex">
            <Link href={`/competitions/${m.tournamentId}`} className="flex w-full flex-col gap-4 rounded-[1.5rem] bg-white p-5 text-sky-950 outline-offset-4 outline-sky-950 transition-shadow hover:shadow-[0_18px_40px_-22px_color-mix(in_srgb,var(--color-sky-950)_45%,transparent)] focus-visible:outline-2" data-testid="live-match">
              <span className="flex items-center justify-between gap-3 text-[0.8125rem]">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-qtt-coral px-2.5 py-1 font-semibold text-sky-950">
                  <span className="size-1.5 animate-pulse rounded-full bg-sky-950" aria-hidden /> LIVE
                </span>
                <span className="truncate text-neutral-600"><T>{[m.table && `Стол ${m.table}`, m.label].filter(Boolean).join(' · ')}</T></span>
              </span>
              <span className="flex flex-col gap-3">
                <Side p={m.player1} score={m.score1} lead={(m.score1 ?? 0) >= (m.score2 ?? 0)} />
                <Side p={m.player2} score={m.score2} lead={(m.score2 ?? 0) >= (m.score1 ?? 0)} />
              </span>
              <span className="mt-auto truncate border-t border-sky-950/10 pt-3 text-[0.875rem] text-neutral-700">{m.tournamentName}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
