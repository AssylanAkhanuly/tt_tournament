'use client';

/* Карточка соревнования ✳ 20.12.2026 (просьба владельца продукта: «переделай»): снимок во всю карточку, дата — в вырезе угла,
   как знак в «язычке» первого экрана, на снимке — отсчёт до начала или состояние. Одна на главную и список соревнований. */

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { dateTile } from '../format';
import { T } from '@/shared/i18n/Site';

export type EventState = 'upcoming' | 'live' | 'finished' | 'cancelled';

/** Дата крупно: «19–20 дек», «30 янв – 2 февр». */
export function When({ from, to, small = false }: { from: string | null; to: string | null; small?: boolean }) {
  const [a, b] = [dateTile(from), dateTile(to)];
  if (!a) return <span className="text-[1rem]"><T>Дата уточняется</T></span>;
  const range = b && to !== from;
  return (
    <span className="flex items-baseline gap-1.5 whitespace-nowrap">
      <span className={`leading-none font-medium tracking-[-0.06em] tabular-nums ${small ? 'text-[2.125rem] md:text-[2.375rem]' : 'text-[2.75rem] xl:text-[3.375rem]'}`}>{a.day}{range && `–${b.day}`}</span>
      <span className="text-[1rem]"><T>{range && b.month !== a.month ? `${a.month} – ${b.month}` : a.month}</T></span>
    </span>
  );
}

const MIN = 60_000;
const LABEL: Record<Exclude<EventState, 'upcoming'>, string> = { live: 'Идёт', finished: 'Завершён', cancelled: 'Отменён' };
const BADGE = 'rounded-full px-3.5 py-2 text-[0.9375rem] leading-none font-semibold tabular-nums';

/** Состояние, а у предстоящего — отсчёт до начала (структура сайта федерации от 19.12.2026: «Ближайшие турниры, отсчёт до
 *  начала»): «Через 26 д 17 ч». Время — только в браузере: у сервера оно другое, и разметка разошлась бы. */
export function EventBadge({ state, startsAt = null, className = '' }: { state: EventState; startsAt?: string | null; className?: string }) {
  const [now, setNow] = useState<number | null>(null);
  const counting = state === 'upcoming' && !!startsAt;
  useEffect(() => {
    if (!counting) return;
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, MIN / 2);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [counting]);
  if (state !== 'upcoming')
    return <span className={`${BADGE} ${className} ${state === 'live' ? 'bg-(--pv-second) text-(--pv-on-second)' : state === 'cancelled' ? 'bg-qtt-coral text-sky-950' : 'bg-white text-sky-950'}`} data-testid={state === 'cancelled' ? 'calendar-cancelled' : 'calendar-status'} data-status={state}><T>{LABEL[state]}</T></span>;
  const left = startsAt && now !== null ? new Date(startsAt).getTime() - now : 0;
  if (left <= 0) return null;
  const m = Math.ceil(left / MIN);
  const [d, h] = [Math.floor(m / 1440), Math.floor((m % 1440) / 60)];
  return <span className={`${BADGE} ${className} bg-white text-sky-950`} data-testid="event-countdown"><T>{d ? `Через ${d} д ${h} ч` : `Через ${h} ч ${m % 60} мин`}</T></span>;
}

export function EventCard({ href, title, note, from, to, startsAt, photo, state, testId, category, compact = false }: {
  href: string;
  title: string;
  /** Под названием: город, вид. */
  note?: string;
  from: string | null;
  to: string | null;
  startsAt?: string | null;
  photo: string;
  state: EventState;
  testId: string;
  category?: string;
  /** В длинном списке карточка ниже. */
  compact?: boolean;
}) {
  return (
    <Link href={href} className={`group flex flex-col gap-4 rounded-[1.625rem] text-sky-950 outline-offset-6 outline-(--pv-accent) focus-visible:outline-2 ${state === 'cancelled' ? 'opacity-70' : ''}`} data-testid={testId}>
      <span className={`relative block overflow-hidden rounded-[1.625rem] rounded-tl-none bg-sky-950 [--r:26px] ${compact ? 'aspect-[5/4] sm:aspect-square' : 'aspect-[4/5]'}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- снимок из public или хранилища */}
        <img src={photo} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
        {/* Вырез с датой: два обратных уголка — чтобы край снимка огибал его плавно. */}
        <span className={`absolute -top-px -left-px rounded-br-[var(--r)] bg-(--pv-page) pl-1 ${compact ? 'pr-4 pb-3' : 'pr-5 pb-4'}`} data-testid="event-dates">
          <When from={from} to={to} small={compact} />
          <i className="absolute top-0 left-full size-(--r) bg-[radial-gradient(circle_at_100%_100%,transparent_calc(var(--r)-.5px),var(--pv-page)_var(--r))]" aria-hidden />
          <i className="absolute top-full left-0 size-(--r) bg-[radial-gradient(circle_at_100%_100%,transparent_calc(var(--r)-.5px),var(--pv-page)_var(--r))]" aria-hidden />
        </span>
        <EventBadge state={state} startsAt={startsAt} className="absolute bottom-3.5 left-3.5" />
      </span>
      <span className="flex flex-col gap-1">
        <span className={`line-clamp-3 pb-0.5 leading-[1.15] font-medium tracking-[-0.035em] text-balance decoration-1 underline-offset-4 group-hover:underline ${compact ? 'text-[1.25rem] xl:text-[1.375rem]' : 'text-[1.375rem] xl:text-[1.5625rem]'}`} data-testid="calendar-title">{title}</span>
        {note && <span className="text-[1rem] text-neutral-700" data-testid="calendar-category" data-category={category}>{note}</span>}
      </span>
    </Link>
  );
}
