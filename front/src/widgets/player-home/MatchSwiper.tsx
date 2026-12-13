'use client';

/* Лента матчей вверху «Новостей» ✳ (14.12.2026, просьба владельца продукта: «эту ленту — в новости»; образец — карточка
   матча вверху экрана «Fantasy Sports App»): карточки вбок с краями соседних, на снимке турнира с тёмной шторкой — название турнира и
   точка «идёт», посередине два круга (я и соперник) с фамилиями, между ними состояние и счёт. Карточки — свои матчи:
   идёт и следующий по расписанию (`useMyMatches`), затем три последних сыгранных из рейтинговой истории (`matches`
   аналитики — в ней и матчи, внесённые итогом, без расписания). Счёт — со своей стороны. Карточка открывает турнир. */

import { Avatar } from '@heroui/react';
import Link from 'next/link';

import { useAnalytics, type AnalyticsMatch } from '@/entities/rating';
import { tournamentPhoto, useMyMatches, type MyMatch, type MyMatches } from '@/entities/tournament';
import { placeholderFigure } from '@/shared/lib/figure';
import { shortName } from '@/shared/lib/name';

type Side = { id: string; name: string; avatar: string | null };

function Face({ p }: { p: Side }) {
  return (
    <span className="flex min-w-0 flex-col items-center gap-1.5">
      <Avatar className={'size-14 ring-2 ring-white ' + (p.avatar ? '' : 'bg-neutral-300')}>
        <Avatar.Image src={p.avatar ?? placeholderFigure(p.id)} alt={p.name} className={p.avatar ? 'object-cover object-top' : 'origin-top scale-[1.2] object-cover object-top'} />
        <Avatar.Fallback>{p.name.slice(0, 1)}</Avatar.Fallback>
      </Avatar>
      <span className="max-w-full truncate text-[12px] font-medium">{shortName(p.name)}</span>
    </span>
  );
}

const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Время уточняется';

type CardData = { key: string; kind: 'current' | 'next' | 'last'; tournamentId: string; tournamentName: string; mine: Side; them: Side; label: string; center: string; table: number | null };

function fromLive(m: MyMatch, kind: 'current' | 'next', me: string): CardData {
  const iAmFirst = m.player1.id === me;
  const won = (g: [number, number]) => (iAmFirst ? g[0] > g[1] : g[1] > g[0]);
  const a = m.games.length ? m.games.filter(won).length : ((iAmFirst ? m.score1 : m.score2) ?? 0);
  const b = m.games.length ? m.games.length - m.games.filter(won).length : ((iAmFirst ? m.score2 : m.score1) ?? 0);
  return {
    key: kind + m.id, kind, tournamentId: m.tournament.id, tournamentName: m.tournament.name,
    mine: iAmFirst ? m.player1 : m.player2, them: iAmFirst ? m.player2 : m.player1,
    label: kind === 'current' ? 'Идёт · партия ' + (m.games.length + 1) : time(m.scheduledAt),
    center: kind === 'next' ? 'VS' : `${a} : ${b}`, table: kind === 'next' ? m.table : null,
  };
}

function fromPlayed(m: AnalyticsMatch, me: Side): CardData | null {
  if (!m.tournamentId) return null;
  const [a, b] = m.score.split(':');
  return {
    key: 'last' + m.id, kind: 'last', tournamentId: m.tournamentId, tournamentName: m.tournamentName, mine: me,
    them: m.opponent ?? { id: 'unknown', name: '—', avatar: null }, label: m.won ? 'Победа' : 'Поражение', center: `${a ?? ''} : ${b ?? ''}`, table: null,
  };
}

function MatchCard({ c, href }: { c: CardData; href: string }) {
  return (
    <Link
      href={href}
      className="relative isolate flex h-48 w-[86%] shrink-0 snap-center flex-col justify-between overflow-hidden rounded-2xl p-4 text-white shadow-md"
      data-testid="match-card"
      data-kind={c.kind}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- снимок турнира из `public` */}
      <img src={tournamentPhoto(c.tournamentId)} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-[color-mix(in_srgb,var(--color-brand-950)_72%,transparent)]" />
      <span className="flex items-center justify-between gap-3">
        <span className="truncate text-[15px] font-semibold">{c.tournamentName}</span>
        {c.kind === 'current' ? (
          <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-green-400" />
        ) : (
          <span className="shrink-0 text-[11px] text-white/70">{c.kind === 'next' ? 'Следующий' : 'Сыгран'}</span>
        )}
      </span>
      <span className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <Face p={c.mine} />
        <span className="flex flex-col items-center gap-0.5">
          <span className="text-[11px] whitespace-nowrap text-white/75">{c.label}</span>
          <span className="text-[22px] leading-none font-bold tabular-nums" data-testid="match-card-score">
            {c.center}
          </span>
          {c.table && <span className="text-[11px] text-white/75">Стол {c.table}</span>}
        </span>
        <Face p={c.them} />
      </span>
    </Link>
  );
}

const PLAYED = 3;

export function MatchSwiper({ live, played, me, tournamentHref }: { live: MyMatches | null; played: AnalyticsMatch[]; me: Side; tournamentHref: (id: string) => string }) {
  const cards = [
    ...(live?.current ? [fromLive(live.current, 'current', me.id)] : []),
    ...(live?.next ? [fromLive(live.next, 'next', me.id)] : []),
    ...played.slice(0, PLAYED).flatMap((m) => fromPlayed(m, me) ?? []),
  ];
  if (!cards.length) return null;
  return (
    <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-[7%] pb-2 [scrollbar-width:none]" data-testid="match-swiper">
      {cards.map((c) => (
        <MatchCard key={c.key} c={c} href={tournamentHref(c.tournamentId)} />
      ))}
    </div>
  );
}

/** Лента своих матчей с данными: расписание (`useMyMatches`) и сыгранные из рейтинговой истории (`useAnalytics`). */
export function PlayerMatchSwiper({ me, tournamentHref }: { me: Side; tournamentHref: (id: string) => string }) {
  const live = useMyMatches();
  const stats = useAnalytics(me.id, null);
  return <MatchSwiper live={live.data ?? null} played={stats.data?.matches ?? []} me={me} tournamentHref={tournamentHref} />;
}
