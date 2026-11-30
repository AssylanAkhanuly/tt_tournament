'use client';

/* Главная спортсмена ✳ (30.11.2026, решение владельца продукта: образцы — планировщик «Let's make today
   productive» и HomeLuxe «Find your perfect place»).

   - Приветствие с фото и именем (крупного заголовка нет — user: «убрать лишний текст»).
   - Тёмная карточка «Прогресс сезона», как «Today's Progress»: кольцо — доля побед за сезон, рядом — матчи,
     победы, рейтинг и место в листе (`useAnalytics`, `useRatingCard`).
   - Плитки быстрых переходов, как «Buy · Rent · Short Stay · Agents»: рейтинг, профиль, данные (календаря у
     спортсмена нет — решение владельца продукта).
   - Мой следующий матч, когда он есть (`useMyMatches`), — карточкой, как задача у образца.
   - Главный турнир — большой фотокарточкой, как «Featured» у HomeLuxe: тот, куда я заявлен, иначе ближайший
     открытый; ниже «Ближайшие турниры» — лентой фотокарточек, как «Popular Locations».
   Турниры — те, что спортсмен видит (опубликованные, `useTournaments`). HeroUI + Tailwind. */

import { Spinner } from '@heroui/react';
import { CalendarDays, ChevronRight, MapPin, PenLine, Trophy, UserRound, Swords } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { num2, useAnalytics, useRatingCard } from '@/entities/rating';
import { tournamentPhoto, useMyMatches, useTournaments, type TournamentSummary } from '@/entities/tournament';

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер';
};
const dateText = (d: Date | null) => (d ? d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : 'Дата уточняется');
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

function Ring({ share }: { share: number | null }) {
  const r = 34, c = 2 * Math.PI * r, p = share ?? 0;
  return (
    <span className="relative flex size-[92px] shrink-0 items-center justify-center">
      <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke="rgb(255 255 255 / .12)" strokeWidth="9" />
        <circle cx="40" cy="40" r={r} fill="none" stroke="var(--color-brand-300, #9fd0ff)" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} />
      </svg>
      <span className="text-[19px] font-semibold text-white tabular-nums">{share === null ? '—' : Math.round(p * 100) + '%'}</span>
    </span>
  );
}

function Fig({ icon, value, label }: { icon: ReactNode; value: ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white/80">{icon}</span>
      <span className="leading-tight">
        <span className="block text-[15px] font-semibold text-white tabular-nums">{value}</span>
        <span className="block text-[11.5px] text-white/60">{label}</span>
      </span>
    </div>
  );
}

function Tile({ href, icon, label }: { href: string; icon: ReactNode; label: string }) {
  return (
    <Link href={href} className="flex flex-col items-center gap-1.5 rounded-[18px] bg-white px-2 py-3 text-[12.5px] font-medium text-neutral-700 shadow-[0_1px_2px_rgb(16_24_40_/_.06)] hover:text-neutral-900">
      <span className="text-neutral-800">{icon}</span>
      {label}
    </Link>
  );
}

/** Игрок карточки матча: фото (или буквы имени) и фамилия с именем. */
function Person({ name, avatar, you = false }: { name: string; avatar: string | null; you?: boolean }) {
  const [surname, ...rest] = name.split(/\s+/);
  return (
    <span className="flex min-w-0 flex-col items-center gap-1.5 text-center">
      {avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatar} alt="" className={'size-14 rounded-full object-cover ' + (you ? 'ring-2 ring-brand-500 ring-offset-2' : '')} />
      ) : (
        <span className={'flex size-14 items-center justify-center rounded-full text-[16px] font-semibold ' + (you ? 'bg-brand-600 text-white' : 'bg-neutral-100 text-neutral-600')}>{initials(name)}</span>
      )}
      <span className="w-full leading-tight">
        <span className="block truncate text-[13.5px] font-semibold text-neutral-900">{surname}</span>
        <span className="block truncate text-[11.5px] text-neutral-500">{you ? 'Вы' : rest.join(' ')}</span>
      </span>
    </span>
  );
}

function Featured({ t, href, entered }: { t: TournamentSummary; href: string; entered: boolean }) {
  return (
    <Link href={href} className="relative block overflow-hidden rounded-[24px] bg-neutral-200" data-testid="home-featured">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={tournamentPhoto(t.id)} alt="" className="aspect-[16/10] w-full object-cover" />
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-neutral-950/80 via-neutral-950/15 to-transparent" />
      <span className="absolute top-3 left-3 rounded-full bg-white/85 px-2.5 py-1 text-[11.5px] font-medium text-neutral-800 backdrop-blur">{entered ? 'Я заявлен' : 'Ближайший'}</span>
      <span className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-4 text-white">
        <span className="flex items-end justify-between gap-3">
          <span className="min-w-0">
            <span className="block truncate text-[17px] font-semibold">{t.name}</span>
            <span className="flex items-center gap-1 text-[12.5px] text-white/80">
              <MapPin size={13} /> {[t.city, t.venue].filter(Boolean).join(', ') || 'Место уточняется'}
            </span>
          </span>
          <span className="shrink-0 text-[15px] font-semibold">{dateText(t.startsAt)}</span>
        </span>
        <span className="flex gap-4 text-[12px] text-white/85">
          <span className="flex items-center gap-1.5">
            <UserRound size={14} /> {t.participants} игроков
          </span>
          <span className="flex items-center gap-1.5">
            <Swords size={14} /> до {t.gamesToWin} побед
          </span>
        </span>
      </span>
    </Link>
  );
}

export function PlayerHome({ userId, name, avatar, tournamentHref }: { userId: string; name: string; avatar: string | null; tournamentHref: (id: string) => string }) {
  const stats = useAnalytics(userId, null);
  const card = useRatingCard(userId);
  const mine = useMyMatches();
  const all = useTournaments();
  const totals = stats.data?.totals;
  const share = totals && totals.wins + totals.losses ? totals.wins / (totals.wins + totals.losses) : null;
  const next = mine.data?.current ?? mine.data?.next ?? null;
  const today = new Date(new Date().toDateString());
  const upcoming = (all.data ?? [])
    .filter((t) => t.status !== 'cancelled' && t.status !== 'finished' && (!t.startsAt || t.startsAt >= today))
    .sort((a, b) => (a.startsAt?.getTime() ?? Infinity) - (b.startsAt?.getTime() ?? Infinity));
  const enteredId = next?.tournament.id;
  // Турнир следующего матча уже на карточке матча — главным ставится другой.
  const featured = next ? (upcoming.find((t) => t.id !== enteredId) ?? null) : (upcoming[0] ?? null);
  const rest = upcoming.filter((t) => t.id !== featured?.id).slice(0, 8);
  const first = name.split(/\s+/)[1] ?? name;
  const them = next && (next.player1.id === userId ? next.player2 : next.player1);

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-5 px-5 py-5 max-md:px-4" data-testid="player-home">
      <header className="flex items-center gap-3">
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} alt="" className="size-11 rounded-full object-cover" />
        ) : (
          <span className="flex size-11 items-center justify-center rounded-full bg-brand-600 text-[14px] font-semibold text-white">{initials(name)}</span>
        )}
        <span className="leading-tight">
          <span className="block text-[15px] font-semibold text-neutral-900">{greeting()}</span>
          <span className="block text-[13px] text-neutral-500">{first}</span>
        </span>
      </header>


      <section className="flex items-center gap-5 rounded-[24px] bg-neutral-900 p-5 max-sm:gap-4 max-sm:p-4" data-testid="home-progress">
        <div className="flex flex-col items-center gap-2">
          <span className="self-start text-[13px] font-medium text-white/80">Прогресс сезона</span>
          <Ring share={share} />
          <span className="text-[11px] text-white/55">побед</span>
        </div>
        <span className="h-24 w-px bg-white/15" />
        <div className="grid flex-1 gap-3">
          <Fig icon={<Swords size={16} />} value={totals?.matches ?? '—'} label="Матчей" />
          <Fig icon={<Trophy size={16} />} value={totals ? totals.wins : '—'} label="Побед" />
          <Fig icon={<CalendarDays size={16} />} value={card.data ? num2(card.data.profile.value) : '—'} label={card.data ? `Рейтинг · ${card.data.place} место из ${card.data.of}` : 'Рейтинг'} />
        </div>
      </section>

      <nav className="grid grid-cols-3 gap-2" aria-label="Быстрые переходы">
        <Tile href="/rating" icon={<Trophy size={20} />} label="Рейтинг" />
        <Tile href="/player" icon={<UserRound size={20} />} label="Профиль" />
        <Tile href="/player/data" icon={<PenLine size={20} />} label="Данные" />
      </nav>

      {next && them && (
        // Следующий матч ✳ (30.11.2026, решение владельца продукта): заголовком раздела, карточка — фото турнира
        // баннером, на нём турнир и время; ниже — я и соперник с фото, «VS» между, стол.
        <section className="flex flex-col gap-3" data-testid="home-next-match">
          <div className="flex items-center justify-between">
            <h2 className="m-0 text-[16px] font-semibold text-neutral-900">{mine.data?.current ? 'Идёт сейчас' : 'Следующий матч'}</h2>
            <Link href={tournamentHref(next.tournament.id)} className="flex items-center gap-0.5 text-[13px] text-neutral-500 hover:text-neutral-800">
              Турнир <ChevronRight size={15} />
            </Link>
          </div>
          <Link href={tournamentHref(next.tournament.id)} className="block overflow-hidden rounded-[22px] bg-white shadow-[0_1px_2px_rgb(16_24_40_/_.06),0_8px_20px_-12px_rgb(16_24_40_/_.2)]">
            <span className="relative block h-28">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={tournamentPhoto(next.tournament.id)} alt="" className="size-full object-cover" />
              <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-neutral-950/70 to-transparent" />
              <span className="absolute top-2.5 right-2.5 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-semibold text-neutral-900 backdrop-blur">
                {next.scheduledAt ? new Date(next.scheduledAt).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Время уточняется'}
              </span>
              <span className="absolute inset-x-3 bottom-2.5 truncate text-[14px] font-semibold text-white">{next.tournament.name}</span>
            </span>
            <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-4 py-3.5">
              <Person name={name} avatar={avatar} you />
              <span className="flex flex-col items-center">
                <span className="text-[13px] font-bold text-neutral-400">VS</span>
                {next.table && <span className="text-[11px] text-neutral-500">стол {next.table}</span>}
              </span>
              <Person name={them.name} avatar={them.avatar} />
            </span>
          </Link>
        </section>
      )}

      {!all.data ? (
        <Spinner className="m-auto" />
      ) : featured ? (
        <Featured t={featured} href={tournamentHref(featured.id)} entered={featured.id === enteredId} />
      ) : null}

      {rest.length > 0 && (
        <section className="flex flex-col gap-3" data-testid="home-upcoming">
          <div className="flex items-center justify-between">
            <h2 className="m-0 text-[16px] font-semibold text-neutral-900">Ближайшие турниры</h2>
          </div>
          <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] max-md:-mx-4 max-md:px-4">
            {rest.map((t) => (
              <Link key={t.id} href={tournamentHref(t.id)} className="relative block w-40 shrink-0 overflow-hidden rounded-[18px] bg-neutral-200">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={tournamentPhoto(t.id)} alt="" className="aspect-[3/4] w-full object-cover" />
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-neutral-950/80 to-transparent" />
                <span className="absolute inset-x-0 bottom-0 p-3 text-white">
                  <span className="line-clamp-2 block text-[13.5px] leading-tight font-semibold">{t.name}</span>
                  <span className="block text-[11.5px] text-white/80">{dateText(t.startsAt)}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
