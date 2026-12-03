import Link from 'next/link';

import type { CalendarItem } from '@/server/site/calendarModel';
import type { SquadTile } from '@/server/site/sportBlock';

import { dateRange } from './format';
import { SectionHead } from './SectionHead';
import { DISPLAY, NUM } from './SiteFrame';

/* «Сборные команды РК» главной ✳ (03.12.2026, как у ttfrk.kz: плитки «Мужская сборная» и «Женская сборная» и рядом
   тёмная колонка «Спортивные мероприятия»; ТЗ сайта §4 — «национальная сборная»). Плитка ведёт в `/teams`, на обложке
   — снимок лучшего по рейтингу из основного состава (у кого снимок есть), иначе контур игрока. Мероприятия —
   ближайшие строки календаря сайта, «Календарь» — `/calendar`. */

function Tile({ title, tile, year, align, testId, outline }: { title: string; tile: SquadTile; year: number; align: 'left' | 'right'; testId: string; outline: string }) {
  return (
    <Link
      href="/teams"
      className="group relative isolate flex min-h-64 flex-col justify-end overflow-hidden bg-brand-950 p-6 text-white md:min-h-[28rem] md:p-8"
      data-testid={testId}
      data-count={tile.count}
    >
      <span className="absolute inset-0 -z-20 bg-[radial-gradient(ellipse_at_50%_0%,color-mix(in_srgb,var(--color-brand-500)_40%,transparent),transparent_65%),linear-gradient(170deg,var(--color-brand-800),var(--color-brand-950))]" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={tile.cover?.photo ?? outline}
        alt=""
        aria-hidden
        className={
          'absolute -z-10 transition-transform duration-500 group-hover:scale-[1.03] ' +
          (tile.cover && !tile.cover.cutout ? 'inset-0 size-full object-cover object-top' : 'bottom-0 left-1/2 h-[92%] w-auto max-w-none -translate-x-1/2 ' + (tile.cover ? '' : 'opacity-40'))
        }
        data-testid="squad-cover"
        data-photo={tile.cover ? 'yes' : 'no'}
      />
      <span className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-[linear-gradient(transparent,color-mix(in_srgb,var(--color-brand-950)_92%,transparent))]" />
      <span className={'flex flex-col gap-1 ' + (align === 'right' ? 'items-end text-right' : '')}>
        <span className={`${DISPLAY} text-3xl leading-none font-bold md:text-4xl`}>{title}</span>
        <span className="mt-2 text-sm font-semibold tracking-wider text-brand-200 uppercase">Основной состав</span>
        <span className={`${NUM} text-3xl text-white`}>{year}</span>
      </span>
    </Link>
  );
}

export function TeamsSection({ squads, events }: { squads: { men: SquadTile; women: SquadTile; year: number }; events: CalendarItem[] }) {
  return (
    <section id="teams" className="scroll-mt-16 bg-white" data-testid="site-teams-block">
      <div className="mx-auto max-w-7xl px-4 py-16 md:px-8 md:py-24">
        <SectionHead title="Сборные команды РК" href="/teams" link="К сборным" testId="teams-link" />
        <div className="mt-10 grid gap-px bg-brand-950 md:grid-cols-2 lg:grid-cols-3">
          <Tile title="Мужская сборная" tile={squads.men} year={squads.year} align="left" testId="squad-men" outline="/national/players/outline-m.webp" />
          <Tile title="Женская сборная" tile={squads.women} year={squads.year} align="right" testId="squad-women" outline="/national/players/outline-f.webp" />
          <aside className="flex flex-col bg-neutral-900 p-6 text-white md:col-span-2 md:p-8 lg:col-span-1" data-testid="landing-events">
            <h3 className={`${DISPLAY} m-0 text-2xl leading-tight font-bold`}>Спортивные мероприятия</h3>
            {events.length ? (
              <ul className="m-0 mt-6 flex list-none flex-col gap-5 p-0">
                {events.map((e) => (
                  <li key={e.key} data-testid="landing-event" data-key={e.key}>
                    <span className="block text-sm font-bold tracking-wide text-white uppercase">{dateRange(e.startsOn, e.endsOn)}</span>
                    {e.href ? (
                      <Link href={e.href} className={'mt-1 block text-[15px] leading-snug text-white/75 hover:text-brand-300 ' + (e.cancelled ? 'line-through' : '')}>{e.title}</Link>
                    ) : (
                      <span className="mt-1 block text-[15px] leading-snug text-white/75">{e.title}</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 mt-6 text-white/60">Ближайших мероприятий нет</p>
            )}
            <Link href="/calendar" className="mt-8 self-start border-2 border-brand-400 px-4 py-2 text-sm font-bold tracking-wide uppercase hover:bg-brand-400 hover:text-brand-950" data-testid="landing-events-calendar">
              Календарь
            </Link>
          </aside>
        </div>
      </div>
    </section>
  );
}
