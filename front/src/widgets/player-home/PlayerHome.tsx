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
import { CalendarDays, ChevronRight, MapPin, Trophy, UserRound, Swords } from 'lucide-react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';

import { i18n } from '@/shared/i18n/config';

import { num2, useAnalytics, useRatingCard } from '@/entities/rating';
import { tournamentPhoto, useMyMatches, useTournaments, type TournamentSummary } from '@/entities/tournament';
import { BrandBand } from '@/shared/ui/BrandBand';

import { HomeDesktop } from './HomeDesktop';
import { dateText, Fig, Person, PhotoStrip, SeasonCard, SectionHead } from '@/shared/ui/HomeKit';

function Featured({ t, href, entered }: { t: TournamentSummary; href: string; entered: boolean }) {
  return (
    <Link href={href} className="relative block overflow-hidden rounded-[24px] bg-neutral-200" data-testid="home-featured">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={tournamentPhoto(t.id)} alt="" className="aspect-[16/10] w-full object-cover" />
      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-brand-950/80 via-brand-950/15 to-transparent" />
      <span className="absolute top-3 left-3 rounded-full bg-white/85 px-2.5 py-1 text-[11.5px] font-medium text-brand-900 backdrop-blur">{entered ? i18n.t('entered') : i18n.t('nearest')}</span>
      <span className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-4 text-white">
        <span className="flex items-end justify-between gap-3">
          <span className="min-w-0">
            <span className="block truncate text-[17px] font-semibold">{t.name}</span>
            <span className="flex items-center gap-1 text-[12.5px] text-white/80">
              <MapPin size={13} /> {[t.city, t.venue].filter(Boolean).join(', ') || i18n.t('place_tbd')}
            </span>
          </span>
          <span className="shrink-0 text-[15px] font-semibold">{dateText(t.startsAt)}</span>
        </span>
        <span className="flex gap-4 text-[12px] text-white/85">
          <span className="flex items-center gap-1.5">
            <UserRound size={14} /> {i18n.t('players_n', { n: t.participants })}
          </span>
          <span className="flex items-center gap-1.5">
            <Swords size={14} /> {i18n.t('to_wins', { n: t.gamesToWin })}
          </span>
        </span>
      </span>
    </Link>
  );
}

export function PlayerHome({ userId, name, avatar, tournamentHref }: { userId: string; name: string; avatar: string | null; tournamentHref: (id: string) => string }) {
  const { t: tr } = useTranslation();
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
  const them = next && (next.player1.id === userId ? next.player2 : next.player1);

  return (
    <>
    {/* Широкий экран — свой вид по образцу «Season Calendar» ✳ (14.12.2026, `HomeDesktop`); ниже — телефон. */}
    <HomeDesktop
      me={{ id: userId, name, avatar }}
      stats={stats.data ?? null}
      card={card.data ?? null}
      upcoming={upcoming}
      tournamentHref={tournamentHref}
    />
    {/* Синяя шапка со знаком ✳ (14.12.2026) — во всю ширину, под карточкой сезона. */}
    <div className="relative md:hidden">
      <BrandBand className="h-[150px]" />
      <div className="relative mx-auto flex max-w-[760px] flex-col gap-5 px-5 py-5 max-md:px-4 max-md:pt-0" data-testid="player-home">
      {/* Приветствия с фото и именем нет ✳ (13.12.2026, просьба владельца продукта): фото — во вкладке «Профиль». */}
      <SeasonCard title={tr('season_progress')} share={share} shareLabel={tr('wins_word')} testId="home-progress">
        <Fig icon={<Swords size={16} />} value={totals?.matches ?? '—'} label={tr('matches')} />
        <Fig icon={<Trophy size={16} />} value={totals ? totals.wins : '—'} label={tr('wins')} />
        <Fig icon={<CalendarDays size={16} />} value={card.data ? num2(card.data.profile.value) : '—'} label={card.data ? tr('rating_place', { place: card.data.place, of: card.data.of }) : tr('rating')} />
      </SeasonCard>

      {/* Плиток «Рейтинг · Профиль · Данные» нет ✳ (13.12.2026, просьба владельца продукта): всё это — во вкладке «Профиль». */}

      {next && them && (
        // Следующий матч ✳ (30.11.2026, решение владельца продукта): заголовком раздела, карточка — фото турнира
        // баннером, на нём турнир и время; ниже — я и соперник с фото, «VS» между, стол.
        <section className="flex flex-col gap-3" data-testid="home-next-match">
          <div className="flex items-center justify-between">
            <h2 className="m-0 text-[16px] font-semibold text-neutral-900">{mine.data?.current ? tr('live_now') : tr('next_match')}</h2>
            <Link href={tournamentHref(next.tournament.id)} className="flex items-center gap-0.5 text-[13px] text-neutral-500 hover:text-neutral-800">
              {tr('tournament')} <ChevronRight size={15} />
            </Link>
          </div>
          <Link href={tournamentHref(next.tournament.id)} className="block overflow-hidden rounded-[22px] bg-shell-page shadow-[0_1px_2px_rgb(16_24_40_/_.06),0_8px_20px_-12px_rgb(16_24_40_/_.2)]">
            <span className="relative block h-28">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={tournamentPhoto(next.tournament.id)} alt="" className="size-full object-cover" />
              <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-brand-950/70 to-transparent" />
              <span className="absolute top-2.5 right-2.5 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-semibold text-brand-950 backdrop-blur">
                {next.scheduledAt ? new Date(next.scheduledAt).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : tr('time_tbd')}
              </span>
              <span className="absolute inset-x-3 bottom-2.5 truncate text-[14px] font-semibold text-white">{next.tournament.name}</span>
            </span>
            <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-4 py-3.5">
              <Person name={name} avatar={avatar} you />
              <span className="flex flex-col items-center">
                <span className="text-[13px] font-bold text-neutral-400">VS</span>
                {next.table && <span className="text-[11px] text-neutral-500">{tr('table_n', { n: next.table })}</span>}
              </span>
              <Person name={them.name} avatar={them.avatar} />
            </span>
          </Link>
        </section>
      )}

      {!all.data ? (
        <Spinner className="m-auto self-center" />
      ) : featured ? (
        <Featured t={featured} href={tournamentHref(featured.id)} entered={featured.id === enteredId} />
      ) : null}

      {rest.length > 0 && (
        <section className="flex flex-col gap-3" data-testid="home-upcoming">
          <SectionHead title={tr('upcoming_tournaments')} />
          <PhotoStrip items={rest.map((t) => ({ id: t.id, href: tournamentHref(t.id), photo: tournamentPhoto(t.id), title: t.name, sub: dateText(t.startsAt) }))} />
        </section>
      )}
      </div>
    </div>
    </>
  );
}
