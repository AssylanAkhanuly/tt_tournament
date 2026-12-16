'use client';

import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import type { LandingTournament, SportTotals } from '@/server/site/landing';

import { dateTile } from './format';

/* Первый экран главной — игроки сборной ✳ (16.12.2026, решение владельца продукта: «первый экран — снимки игроков»;
   образец — «Athlete Web Experience Design», dribbble.com/shots/26808185). Как у образца: игрок без фона по центру на
   цвете бренда, имя огромными буквами внизу поверх снимка, слева три цифры, справа карточки — у образца «Next Match»,
   у нас ближайшие турниры. Цифры у образца — личные (рейтинг, стоимость); личных цифр игрока, которым можно верить,
   в платформе пока нет (рейтинг-лист пилотный), поэтому цифры — федерации (`SportTotals`). Игроки сменяются сами,
   кружки справа внизу переключают вручную.

   Снимки — WTT Contender Almaty 2026 (Flickr WTT, «wttglobal»), фон убран `rembg` (модель isnet-general-use), файлы —
   `public/landing/hero/`. Права на снимки — у WTT; на сайте федерации они стоят как у хозяина турнира — SITE.md. */

type HeroPlayer = { key: string; first: string; last: string; photo: string };

/** Кто на первом экране. Новый игрок — строка здесь и снимок без фона в `public/landing/hero/`. */
const PLAYERS: HeroPlayer[] = [
  { key: 'gerassimenko', first: 'Кирилл', last: 'Герасименко', photo: '/landing/hero/gerassimenko.webp' },
  { key: 'akasheva', first: 'Зауреш', last: 'Акашева', photo: '/landing/hero/akasheva.webp' },
  { key: 'kenzhigulov', first: 'Айдос', last: 'Кенжигулов', photo: '/landing/hero/kenzhigulov.webp' },
  { key: 'zhubanov', first: 'Санжар', last: 'Жубанов', photo: '/landing/hero/zhubanov.webp' },
];

/** Секунд на игрока — значение наше. */
const SECONDS = 7;
const CARDS = 3;

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-3xl leading-none font-bold tracking-tight tabular-nums md:text-5xl">{value}</span>
      <span className="text-xs text-white/70 md:text-sm">{label}</span>
    </div>
  );
}

function TournamentCard({ t }: { t: LandingTournament }) {
  const tile = dateTile(t.startsOn);
  return (
    <Link
      href={`/competitions/${t.id}`}
      className="group flex w-72 shrink-0 items-center gap-3 rounded-2xl bg-white p-3 text-neutral-900 shadow-lg transition-transform hover:-translate-y-0.5 lg:w-full"
      data-testid="hero-tournament"
    >
      <span className="flex size-14 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-50 text-brand-600">
        <span className="text-xl leading-none font-bold">{tile?.day ?? '—'}</span>
        <span className="text-xs">{tile?.month ?? ''}</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="line-clamp-2 text-sm leading-snug font-semibold">{t.name}</span>
        <span className="truncate text-xs text-neutral-500">{t.city || t.venue}</span>
      </span>
      <ArrowUpRight className="size-4 shrink-0 text-neutral-400 transition-colors group-hover:text-brand-500" aria-hidden />
    </Link>
  );
}

export function PlayerHero({ totals, upcoming }: { totals: SportTotals; upcoming: LandingTournament[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % PLAYERS.length), SECONDS * 1000);
    return () => window.clearTimeout(id);
  }, [index, paused]);
  const player = PLAYERS[index];
  const cards = upcoming.filter((t) => t.status !== 'cancelled').slice(0, CARDS);
  return (
    <section
      className="relative isolate overflow-hidden bg-brand-600 text-white"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      data-testid="player-hero"
    >
      {/* Свечение за игроком и огромная фамилия контуром — фон образца. */}
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_75%,color-mix(in_srgb,var(--color-brand-500)_55%,transparent)_0%,transparent_62%)]" aria-hidden />
      <div className="absolute inset-x-0 bottom-0 -z-10 h-1/3 bg-[linear-gradient(to_top,var(--color-brand-950),transparent)]" aria-hidden />

      <div className="relative h-[480px] md:h-[560px] lg:h-[clamp(600px,calc(100svh-80px),820px)]">
        {/* Игрок: снимок без фона, низом к краю экрана. */}
        <img
          key={player.key}
          src={player.photo}
          alt={`${player.first} ${player.last}`}
          fetchPriority={index === 0 ? "high" : "auto"}
          className="absolute bottom-0 left-1/2 h-[82%] w-auto max-w-none -translate-x-1/2 animate-hero-in object-contain object-bottom drop-shadow-[0_30px_60px_color-mix(in_srgb,var(--color-brand-950)_60%,transparent)] lg:h-[86%]"
          data-testid="hero-photo"
        />

        {/* Слева сверху — цифры федерации (только на широком экране; на телефоне — под снимком). */}
        <div className="absolute top-10 left-5 hidden flex-col gap-8 md:left-8 lg:flex xl:left-16">
          <Stat value={totals.players} label="игроков в рейтинге" />
          <Stat value={totals.tournaments} label={`турниров в ${totals.year}`} />
          <Stat value={totals.squad} label="в национальной сборной" />
        </div>

        {/* Справа сверху — ближайшие турниры (на месте «Next Match» образца). */}
        {cards.length > 0 && (
          <div className="absolute top-10 right-5 hidden w-80 flex-col gap-3 md:right-8 lg:flex xl:right-16">
            {cards.map((t) => <TournamentCard key={t.id} t={t} />)}
          </div>
        )}

        {/* Имя — огромными буквами поверх снимка, как у образца. */}
        <Link
          key={`${player.key}-name`}
          href="/teams"
          className="absolute bottom-6 left-5 z-10 flex animate-hero-in flex-col text-[clamp(38px,10.5vw,96px)] leading-[0.84] lg:text-[clamp(64px,8.5vw,150px)] font-black tracking-[-0.04em] uppercase md:bottom-8 md:left-8 xl:left-16"
          data-testid="hero-name"
        >
          <span>{player.first}</span>
          <span>{player.last}</span>
        </Link>

        {/* Переключатель игроков и подпись к снимку: на телефоне — сверху справа, на широком экране — снизу справа. */}
        <div className="absolute top-4 right-4 z-10 flex flex-col items-end gap-2 md:top-auto md:right-8 md:bottom-8 md:gap-3 xl:right-16">
          <div className="flex -space-x-2" role="tablist" aria-label="Игроки">
            {PLAYERS.map((p, i) => (
              <button
                key={p.key}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`${p.first} ${p.last}`}
                onClick={() => setIndex(i)}
                className={`relative size-9 overflow-hidden rounded-full bg-brand-500 ring-2 transition md:size-12 ${i === index ? 'z-10 scale-110 ring-white' : 'opacity-70 ring-brand-600 hover:opacity-100'}`}
                data-testid="hero-switch"
              >
                <img src={p.photo} alt="" className="absolute inset-x-0 top-1 mx-auto h-[150%] w-auto max-w-none object-cover object-top" />
              </button>
            ))}
          </div>
          <span className="text-[11px] text-white/60 md:text-xs">Фото: WTT · Almaty 2026</span>
        </div>
      </div>

      {/* Телефон и планшет: цифры и турниры под снимком. */}
      <div className="flex flex-col gap-6 bg-brand-950 px-5 py-6 md:px-8 lg:hidden">
        <div className="grid grid-cols-3 gap-4">
          <Stat value={totals.players} label="в рейтинге" />
          <Stat value={totals.tournaments} label={`турниров в ${totals.year}`} />
          <Stat value={totals.squad} label="в сборной" />
        </div>
        {cards.length > 0 && (
          <div className="-mx-5 flex gap-3 overflow-x-auto px-5 [scrollbar-width:none] md:-mx-8 md:px-8 [&::-webkit-scrollbar]:hidden">
            {cards.map((t) => <TournamentCard key={t.id} t={t} />)}
          </div>
        )}
      </div>
    </section>
  );
}
