'use client';

import { ArrowRight, ArrowUpRight, MapPin } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { tournamentPhoto } from '@/entities/tournament';
import { SITE_CATEGORY_LABEL, type CalendarItem } from '@/server/site/calendarModel';
import type { LandingTournament, SportBlock } from '@/server/site/sportBlock';

import { dateRange, dateTile, matchTime } from './format';
import { RatingLeaders } from './RatingLeaders';
import { SectionHead } from './SectionHead';
import { DISPLAY, NUM } from './SiteFrame';
import { TeamsSection } from './TeamsSection';

/* Спортивные блоки главной ✳ (03.12.2026, «ТЗ новый сайт» §4): соревнования, международные соревнования,
   сборные, рейтинг игроков. Данные — `server/site/sportBlock.ts`.

   ✳ 04.12.2026 — раскладка по образцу владельца продукта (страница клуба: «ближайший матч» с обратным отсчётом,
   под ним последние результаты, справа турнирная таблица). У нас: ближайший турнир (идёт сейчас — он; ближайших
   нет — последний завершённый) с отсчётом до начала, «Последние результаты» с победителем, «Международные
   соревнования», справа — лидеры рейтинга. Отменённый турнир на место ближайшего не встаёт (`LandingView`).
   Ближайшие строки календаря — в тёмной колонке первого экрана (`LandingHero`). */

export function SportSections({ data, featured }: { data: SportBlock; featured: LandingTournament | null }) {
  return (
    <>
      <section id="competitions" className="scroll-mt-16 bg-neutral-50" data-testid="site-competitions">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 md:px-8 md:py-16 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="flex min-w-0 flex-col gap-10">
            <div className="flex flex-col gap-4">
              <SectionHead title={featured?.status === 'finished' ? 'Последний турнир' : 'Ближайший турнир'} href="/calendar" link="Календарь" testId="competitions-calendar" />
              {featured ? <Featured t={featured} /> : (
                <p className="m-0 rounded-2xl border border-dashed border-neutral-300 bg-white px-6 py-10 text-center text-neutral-500" data-testid="upcoming-empty">
                  Ближайших соревнований нет
                </p>
              )}
            </div>
            {data.recent.length > 0 && <Recent rows={data.recent} />}
            {data.international.length > 0 && <International rows={data.international} />}
          </div>
          <RatingLeaders men={data.leaders.men} women={data.leaders.women} />
        </div>
      </section>
      <TeamsSection squads={data.squads} />
    </>
  );
}

const place = (t: LandingTournament) => [t.city, t.venue].filter(Boolean).join(', ');

/** Картинка турнира: обложка его альбома в галерее; альбома нет — фото зала, как у карточек турниров платформы
 *  (`tournamentPhoto`: четыре снимка без людей и надписей, по турниру всегда один и тот же) ✳ 04.12.2026. */
const coverOf = (t: LandingTournament) => t.cover ?? tournamentPhoto(t.id);

/** До начала: дни, часы, минуты, секунды. Считается только в браузере — иначе разметка сервера и клиента разойдутся. */
function useCountdown(startsAt: string | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!startsAt) return;
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [startsAt]);
  if (!startsAt || now === null) return null;
  const left = Math.floor((Date.parse(startsAt) - now) / 1000);
  // Время начала прошло, а турнир ещё не открыт судьёй — отсчёта нет, остаётся время начала.
  if (left <= 0) return null;
  return { days: Math.floor(left / 86400), hours: Math.floor(left / 3600) % 24, minutes: Math.floor(left / 60) % 60, seconds: left % 60 };
}

const pad = (n: number) => String(n).padStart(2, '0');

function Featured({ t }: { t: LandingTournament }) {
  const live = t.status === 'in_progress';
  const finished = t.status === 'finished';
  const left = useCountdown(live || finished ? null : t.startsAt);
  const tile = dateTile(t.startsOn);
  return (
    <Link href={`/competitions/${t.id}`} className="group flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white transition-colors hover:border-brand-300" data-testid="landing-featured" data-status={t.status}>
      <div className="grid items-stretch md:grid-cols-[8rem_minmax(0,1fr)_12rem]">
        <span className="hidden flex-col items-center justify-center gap-1 text-brand-600 md:flex">
          <span className={`${NUM} text-5xl`}>{tile?.day ?? '—'}</span>
          <span className="text-sm text-neutral-500">{tile?.month ?? ''}</span>
        </span>
        <span className="flex min-w-0 flex-col items-center gap-2 px-6 py-7 text-center">
          <span className="rounded-md bg-brand-50 px-2 py-0.5 text-sm text-brand-600">{SITE_CATEGORY_LABEL[t.siteCategory]}</span>
          <span className={`${DISPLAY} text-xl leading-snug text-brand-600 group-hover:text-brand-500 md:text-2xl`} data-testid="landing-featured-name">{t.name}</span>
          <span className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-neutral-500">
            <span>{dateRange(t.startsOn, t.endsOn)}</span>
            {place(t) && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" aria-hidden />
                {place(t)}
              </span>
            )}
          </span>
        </span>
        <span className="relative hidden overflow-hidden bg-brand-50 md:block">
          {/* eslint-disable-next-line @next/next/no-img-element -- обложка альбома турнира или фото зала */}
          <img src={coverOf(t)} alt="" className="absolute inset-0 size-full object-cover" />
        </span>
      </div>
      <div className="flex flex-col gap-3 bg-qtt-lime px-6 py-4 text-brand-600 sm:flex-row sm:items-center sm:justify-between md:px-8">
        {live ? (
          <>
            <span className="text-sm font-semibold">Идёт сейчас</span>
            <span className="inline-flex items-center gap-1 text-sm font-semibold">К турниру <ArrowRight className="size-4" aria-hidden /></span>
          </>
        ) : finished ? (
          <>
            <span className="text-sm font-semibold">Завершён</span>
            {t.champion && <span className="text-sm">Победитель · <b className="font-semibold">{t.champion}</b></span>}
          </>
        ) : (
          <>
            <span className="flex flex-col">
              <span className="text-xs opacity-75">Начало</span>
              <span className="text-sm font-semibold">{t.startsAt ? matchTime(t.startsAt) : dateRange(t.startsOn, null)}</span>
            </span>
            {left && (
              <span className="flex gap-6 md:gap-8" data-testid="landing-countdown" role="timer" aria-label="До начала">
                <Unit value={String(left.days)} label="дней" />
                <Unit value={pad(left.hours)} label="часов" />
                <Unit value={pad(left.minutes)} label="минут" />
                <Unit value={pad(left.seconds)} label="секунд" />
              </span>
            )}
          </>
        )}
      </div>
    </Link>
  );
}

function Unit({ value, label }: { value: string; label: string }) {
  return (
    <span className="flex flex-col items-center gap-0.5">
      <span className={`${NUM} text-3xl md:text-4xl`}>{value}</span>
      <span className="text-[11px] opacity-75">{label}</span>
    </span>
  );
}

function Recent({ rows }: { rows: LandingTournament[] }) {
  return (
    <div className="flex flex-col gap-4">
      <SectionHead title="Последние результаты" href="/results" link="Все результаты" testId="competitions-results" />
      <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-3">
        {rows.map((t) => (
          <li key={t.id} className="flex" data-testid="recent-row">
            <Link href={`/competitions/${t.id}`} className="flex w-full items-stretch overflow-hidden rounded-xl border border-neutral-200 bg-white transition-colors hover:border-brand-300">
              <span className="relative w-20 shrink-0 overflow-hidden bg-brand-50">
                {/* eslint-disable-next-line @next/next/no-img-element -- обложка альбома турнира или фото зала */}
                <img src={coverOf(t)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5 p-3">
                <span className="text-xs text-neutral-500">{dateRange(t.startsOn, t.endsOn)}</span>
                <span className="line-clamp-2 text-sm leading-snug font-semibold text-brand-600">{t.name}</span>
                {t.champion && (
                  <span className="truncate text-xs text-neutral-500" data-testid="recent-champion">
                    Победитель · <span className="font-medium text-brand-600">{t.champion}</span>
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function International({ rows }: { rows: CalendarItem[] }) {
  return (
    <div className="flex flex-col gap-4" data-testid="landing-international">
      <SectionHead title="Международные соревнования" href="/calendar?category=international" link="Все" />
      <ul className="m-0 flex list-none flex-col divide-y divide-neutral-100 overflow-hidden rounded-xl border border-neutral-200 bg-white p-0">
        {rows.map((i) => (
          <li key={i.key} data-testid="international-row">
            <a
              href={i.url || '/calendar?category=international'}
              target={i.url ? '_blank' : undefined}
              rel={i.url ? 'noopener noreferrer' : undefined}
              className="group flex flex-col gap-0.5 px-4 py-3 hover:bg-brand-50 md:flex-row md:items-center md:gap-6"
            >
              <span className="w-44 shrink-0 text-sm text-neutral-500">{dateRange(i.startsOn, i.endsOn)}</span>
              <span className="inline-flex flex-1 items-start gap-1 text-sm font-semibold text-neutral-900 group-hover:text-brand-600">
                {i.title}
                {i.url && <ArrowUpRight className="mt-0.5 size-3.5 shrink-0 text-neutral-400" aria-hidden />}
              </span>
              {(i.place || i.region) && <span className="text-xs text-neutral-500">{[i.place, i.region].filter(Boolean).join(' · ')}</span>}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
