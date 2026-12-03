import Link from 'next/link';

import type { SquadTile } from '@/server/site/sportBlock';

import { SectionHead } from './SectionHead';
import { ARCS, DISPLAY } from './SiteFrame';

/* «Сборные команды РК» главной ✳ (03.12.2026, как у ttfrk.kz: плитки «Мужская сборная» и «Женская сборная» и рядом
   тёмная колонка «Спортивные мероприятия»; ТЗ сайта §4 — «национальная сборная»). Плитка ведёт в `/teams`, на обложке
   — снимок лучшего по рейтингу из основного состава (у кого снимок есть), иначе контур игрока. ✳ 04.12.2026 —
   колонка «Спортивные мероприятия» ушла в первый экран («Календарь», `LandingHero`), плитки — в две колонки. */

function Tile({ title, tile, year, align, testId, outline }: { title: string; tile: SquadTile; year: number; align: 'left' | 'right'; testId: string; outline: string }) {
  // Снимок во всю плитку — подпись белая на шторке; фигура без фона или контур — светлая подложка бренда ✳ 04.12.2026.
  const photo = !!tile.cover && !tile.cover.cutout;
  return (
    <Link
      href="/teams"
      className={`group relative isolate flex min-h-64 flex-col justify-end overflow-hidden rounded-2xl p-6 md:min-h-[26rem] md:p-8 ${photo ? 'text-white' : 'text-brand-600'}`}
      data-testid={testId}
      data-count={tile.count}
    >
      <span className="absolute inset-0 -z-20 bg-[linear-gradient(160deg,var(--color-brand-50),var(--color-brand-100)_60%,var(--color-brand-200))]">
        <span className={ARCS} />
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={tile.cover?.photo ?? outline}
        alt=""
        aria-hidden
        className={
          'absolute -z-10 transition-transform duration-500 group-hover:scale-[1.03] ' +
          (tile.cover && !tile.cover.cutout ? 'inset-0 size-full object-cover object-top' : 'bottom-0 left-1/2 h-[92%] w-auto max-w-none -translate-x-1/2 ' + (tile.cover ? '' : 'opacity-15 brightness-0'))
        }
        data-testid="squad-cover"
        data-photo={tile.cover ? 'yes' : 'no'}
      />
      {photo && <span className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-[linear-gradient(transparent,color-mix(in_srgb,var(--color-brand-950)_92%,transparent))]" />}
      <span className={'flex flex-col gap-1 ' + (align === 'right' ? 'items-end text-right' : '')}>
        <span className={`${DISPLAY} text-3xl leading-none md:text-4xl`}>{title}</span>
        <span className={`mt-1 text-sm ${photo ? 'text-brand-200' : 'text-brand-600/70'}`}>Основной состав {year}</span>
      </span>
    </Link>
  );
}

export function TeamsSection({ squads }: { squads: { men: SquadTile; women: SquadTile; year: number } }) {
  return (
    <section id="teams" className="scroll-mt-16 bg-white" data-testid="site-teams-block">
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-8 md:py-16">
        <SectionHead title="Сборные команды РК" href="/teams" link="К сборным" testId="teams-link" />
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <Tile title="Мужская сборная" tile={squads.men} year={squads.year} align="left" testId="squad-men" outline="/national/players/outline-m.webp" />
          <Tile title="Женская сборная" tile={squads.women} year={squads.year} align="right" testId="squad-women" outline="/national/players/outline-f.webp" />
        </div>
      </div>
    </section>
  );
}
