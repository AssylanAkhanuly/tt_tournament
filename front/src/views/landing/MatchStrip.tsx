'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';

import type { LandingMatch } from '@/server/site/landing';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';

import { matchTime } from './format';
import { CONTAINER, HALLS } from './shot';

/* Полоса ближайших матчей под шапкой ✳ (10.12.2026, образец владельца продукта — «Sport88»: строка выбора над
   строкой счёта). Сверху: по центру места проведения кругами (у образца —
   лиги; «клуб заменить местом» — решение владельца продукта), выбранное обведено; справа «Все соревнования» текстом (на телефоне — «Все»). Выбора
   турнира слева нет ✳ (10.12.2026, просьба владельца продукта); фон полосы белый. Под ней
   карточки матчей бегущей строкой во всю ширину (✳ 10.12.2026, «как Marquee в Magic UI»; под мышью стоит): два игрока аватарами HeroUI внахлёст (у образца — эмблемы клубов), время или «● Идёт»
   зелёным, фамилии и партии у идущего. Данные — `server/site/nextMatch.ts`. */

type Venue = { key: string; name: string; cover: string };

const venueKey = (m: LandingMatch) => m.venue || m.city || m.tournamentName;
const venueName = (m: LandingMatch) => [m.venue, m.city].filter(Boolean).join(', ') || m.tournamentName;

/** Игроки матча — аватары HeroUI внахлёст ✳ (10.12.2026, просьба владельца продукта): снимок или лицо контура своего
 *  пола (`PersonAvatar`), белая обводка отделяет второй круг от первого. */
function Pair({ a, b }: { a: LandingMatch['player1']; b: LandingMatch['player2'] }) {
  return (
    <span className="flex -space-x-2.5" data-testid="match-strip-pair">
      {[a, b].map((p) => (
        <span key={p.id} className="flex rounded-full ring-2 ring-white" title={p.name}>
          <PersonAvatar name={p.name} src={p.photo} id={p.id} sex={p.sex} />
        </span>
      ))}
    </span>
  );
}

/** Повторов ленты и секунд на карточку — как у Marquee Magic UI (там четыре повтора и 40 с); значения наши. */
const COPIES = 4;
const SECONDS_PER_CARD = 5;

function MatchCard({ m, testId }: { m: LandingMatch; testId?: string }) {
  return (
    <li className="shrink-0" data-testid={testId} data-live={String(m.live)}>
      <Link href={`/competitions/${m.tournamentId}`} title={`${m.tournamentName} · ${m.label}`} className="flex w-52 flex-col gap-3 rounded-xl bg-white px-4 py-3.5 shadow-sm transition-shadow hover:shadow-md">
        <span className="flex items-center justify-between gap-2">
          <Pair a={m.player1} b={m.player2} />
          {m.live ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700">
              <span className="size-1.5 animate-pulse rounded-full bg-green-600" aria-hidden />
              Идёт
            </span>
          ) : (
            <span className="truncate text-xs text-neutral-500">{m.at ? matchTime(m.at) : m.table ? `стол ${m.table}` : '—'}</span>
          )}
        </span>
        {[{ p: m.player1, score: m.score1 }, { p: m.player2, score: m.score2 }].map(({ p, score }) => (
          <span key={p.id} className="-mt-1 flex items-center justify-between gap-2 text-sm text-neutral-900">
            <span className="truncate">{p.name}</span>
            {m.live && <span className="font-medium tabular-nums">{score ?? 0}</span>}
          </span>
        ))}
      </Link>
    </li>
  );
}

export function MatchStrip({ matches }: { matches: LandingMatch[] }) {
  const [venue, setVenue] = useState<string | null>(null);
  const venues = useMemo(() => {
    const seen = new Map<string, Venue>();
    for (const m of matches) {
      const k = venueKey(m);
      if (!seen.has(k)) seen.set(k, { key: k, name: venueName(m), cover: m.cover ?? HALLS[seen.size % HALLS.length] });
    }
    return [...seen.values()];
  }, [matches]);
  if (!matches.length) return null;
  const shown = venue ? matches.filter((m) => venueKey(m) === venue) : matches;

  return (
    <section className="bg-white" aria-label="Ближайшие матчи" data-testid="match-strip">
      <div className="border-b border-neutral-100 bg-white">
        {/* Три колонки на десктопе: левая пустая и равна правой, поэтому места стоят ровно по центру полосы. На телефоне —
            одна строка: места слева (листаются), «Все» справа ✳ 10.12.2026 (было в две строки с пустым местом). */}
        <div className={`${CONTAINER} flex items-center gap-4 py-3 md:grid md:grid-cols-[1fr_auto_1fr]`}>
          <span className="hidden md:block" aria-hidden />
          <ul className="mx-0 -my-1 flex min-w-0 flex-1 list-none items-center gap-3 overflow-x-auto p-1 [scrollbar-width:none] md:flex-none md:justify-center">
            {venues.map((v) => {
              const on = venue === v.key;
              return (
                <li key={v.key} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setVenue(on ? null : v.key)}
                    aria-pressed={on}
                    aria-label={v.name}
                    title={v.name}
                    className={`flex size-12 items-center justify-center rounded-full bg-white shadow-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400 ${on ? 'ring-2 ring-qtt-coral' : 'ring-1 ring-neutral-100 hover:ring-neutral-300'}`}
                    data-testid="match-strip-venue"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- обложка турнира или снимок зала */}
                    <img src={v.cover} alt="" className="size-9 rounded-full object-cover" />
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Текстом, без плашки и кубка ✳ 10.12.2026 (просьба владельца продукта). */}
          <Link href="/competitions" aria-label="Все соревнования" className="shrink-0 text-sm font-semibold text-qtt-coral hover:text-brand-600 md:justify-self-end" data-testid="match-strip-all">
            <span className="sm:hidden">Все</span>
            <span className="hidden sm:inline">Все соревнования</span>
          </Link>
        </div>
      </div>

      {/* Карточки бегут по кругу, как Marquee из Magic UI: лента повторена `COPIES` раз, под мышью стоит; при
          «уменьшить движение» не едет. Повторы — только для глаза: `inert` и `aria-hidden`. */}
      <div
        className="marquee group flex overflow-hidden py-4 [--gap:0.75rem] [gap:var(--gap)] [mask-image:linear-gradient(90deg,transparent,#000_4%,#000_96%,transparent)]"
        style={{ ['--duration' as string]: `${Math.max(20, shown.length * SECONDS_PER_CARD)}s` }}
        data-testid="match-strip-marquee"
      >
        {Array.from({ length: COPIES }, (_, copy) => (
          <ul
            key={copy}
            className="m-0 flex shrink-0 list-none animate-marquee p-0 [gap:var(--gap)] group-hover:[animation-play-state:paused] motion-reduce:animate-none"
            aria-hidden={copy > 0 || undefined}
            inert={copy > 0}
          >
            {shown.map((m) => (
              <MatchCard key={m.key} m={m} testId={copy ? undefined : 'match-strip-item'} />
            ))}
          </ul>
        ))}
      </div>
    </section>
  );
}
