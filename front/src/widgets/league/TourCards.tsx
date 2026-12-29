'use client';

/* Карточки Лиги ✳ (29.12.2026, просьба владельца продукта: карточки, а не таблицы) — общие части: снимок федерации с названием
   (`PhotoHead`) и крупные числа через черту (`Facts`). Карточка тура (`TourCard`) и лента времени, на которой карточки
   стоят по датам (`Timeline`): расписание участника (`ParticipantSchedule`) и «Туры» лиги (`DivisionPage`). HeroUI + Tailwind. */

import Image from 'next/image';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import type { SeasonTour, TourState } from '@/entities/league';

const STATE: Record<TourState, string> = {
  done: 'Сыграно',
  live: 'Идёт',
  ready: 'Расписание отправлено',
  draft: 'Черновик расписания',
  planned: 'Без расписания',
  issue: '',
};
/** Состояние тура словами; проблему называет сервер (`tour_state`). */
export const stateText = (t: Pick<SeasonTour, 'state' | 'problem'>) => (t.state === 'issue' ? t.problem : STATE[t.state]);

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Какая доля дней между датами прошла: 0…1. */
function passedShare(from: Date, to: Date, today: Date) {
  const [a, b, t] = [+dayStart(from), +dayStart(to), +dayStart(today)];
  if (t <= a) return 0;
  return b <= a ? 1 : Math.min(1, (t - a) / (b - a));
}

/** Настоящий снимок федерации с названием — левая часть карточки, на телефоне верх. */
function PhotoHead({ photo, title, note }: { photo: string; title: string; note: string }) {
  return (
    <header className="relative flex min-h-36 w-64 shrink-0 flex-col justify-end overflow-hidden p-5 text-white max-md:min-h-28 max-md:w-full max-md:p-4">
      <Image src={photo} alt="" fill sizes="(min-width: 768px) 18rem, 100vw" className="object-cover object-[50%_30%]" />
      <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/85 via-black/55 to-black/10" />
      <h2 className="relative m-0 text-[20px] leading-tight font-semibold">{title}</h2>
      <p className="relative m-0 mt-1 text-[13px] text-white/85">{note}</p>
    </header>
  );
}

export type FactItem = { label: string; value: string };

/** На телефоне три числа — в один ряд, больше — по два в ряд. */
const PHONE = {
  row: { list: 'max-md:grid-cols-3', item: 'max-md:not-first:border-l' },
  pairs: { list: 'max-md:grid-cols-2', item: 'max-md:even:border-l max-md:nth-[n+3]:mt-4 max-md:nth-[n+3]:border-t max-md:nth-[n+3]:pt-4' },
};

export function Facts({ items, testId }: { items: FactItem[]; testId?: string }) {
  const phone = items.length === 3 ? PHONE.row : PHONE.pairs;
  return (
    <dl className={'m-0 flex max-md:grid ' + phone.list} data-testid={testId}>
      {items.map((f) => (
        <div key={f.label} className={'flex flex-col-reverse items-center justify-end gap-2 border-neutral-200 text-center md:not-first:border-l md:px-4 md:first:pl-0 2xl:px-7 ' + phone.item}>
          <dt className="text-[13px] whitespace-nowrap text-neutral-500">{f.label}</dt>
          <dd className="m-0 text-[2rem] leading-none font-semibold whitespace-nowrap tabular-nums max-md:text-[1.75rem]">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Карточка тура: снимок с городом и содержимое справа; нажимается вся. */
export function TourCard({ photo, title, note, label, testId, onOpen, children }: { photo: string; title: string; note: string; /** Для читалки. */ label: string; testId: string; onOpen: () => void; children: ReactNode }) {
  return (
    <section className="glass relative flex min-w-0 overflow-hidden rounded-3xl max-md:flex-col max-md:rounded-2xl">
      <PhotoHead photo={photo} title={title} note={note} />
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-6 gap-y-4 px-7 py-5 max-md:flex-col max-md:items-stretch max-md:p-4">{children}</div>
      <button type="button" onClick={onOpen} aria-label={label} className="absolute inset-0 cursor-pointer rounded-[inherit] border border-transparent outline-none hover:border-neutral-400 focus-visible:border-(--color-brand-600)" data-testid={testId} />
    </section>
  );
}

const words = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('ru-RU', o).replace(/\s*г\.$/, '');
const RAIL = 'grid grid-cols-[3.25rem_1.25rem_minmax(0,1fr)] gap-x-3 max-md:grid-cols-[2.5rem_0.875rem_minmax(0,1fr)] max-md:gap-x-2';

/** «Сегодня» — красная плашка в колонке дат, как у текущего времени в календаре, и точка на линии. */
function TodayBadge({ date, top }: { date: Date; top: string }) {
  return (
    <span className="absolute left-1/2 size-0" style={{ top }}>
      <span className="absolute size-2.5 -translate-1/2 rounded-full bg-red-500" />
      <span title="Сегодня" className="absolute right-3 -translate-y-1/2 rounded-full bg-red-500 px-1.5 text-[11px] leading-[1.125rem] font-semibold whitespace-nowrap text-white tabular-nums max-md:right-2 max-md:text-[10px]" data-testid="schedule-today">
        <span className="sr-only">Сегодня, </span>
        {words(date, { day: 'numeric', month: 'short' })}
      </span>
    </span>
  );
}

export type TimelineStop = { id: string; /** Даты ещё нет — остановка в конце, вне линии. */ date: Date | null; done: boolean; card: ReactNode };

/** Остановка: дата, узел на общей линии, карточка. `passed` — какая доля дней до следующей прошла (0…1); `today` — сегодня в
 *  этом промежутке; `last` — линия здесь кончается. */
function Stop({ stop, last, passed, today, testId }: { stop: TimelineStop; last: boolean; passed: number; today: Date | null; testId: string }) {
  const { date, done } = stop;
  return (
    <li className={RAIL + ' relative pb-5 last:pb-0'} data-testid={testId + '-tour'} data-done={done || undefined}>
      {date ? (
        <time dateTime={date.toISOString()} className="flex flex-col items-end pt-3 text-right leading-tight">
          <span className="text-[1.5rem] leading-none font-semibold tabular-nums">{date.getDate()}</span>
          <span className="mt-1 text-[12px] text-neutral-600">{words(date, { month: 'short' })}</span>
          <span className="text-[12px] text-neutral-600 tabular-nums">{date.getFullYear()}</span>
        </time>
      ) : (
        <span className="pt-3 text-right text-[12px] leading-tight text-neutral-600">Без даты</span>
      )}
      <span className="relative flex justify-center">
        {!last && <span className={'absolute top-5 -bottom-9 w-0.5 ' + (passed === 1 ? 'bg-(--color-brand-600)' : 'bg-neutral-300')} />}
        {/* Доля считается по отрезку между подписями дат: там плашка их не закрывает. */}
        {today && (
          <>
            <span className="absolute top-5 h-16 w-0.5 bg-(--color-brand-600)" />
            <span className={'absolute inset-x-0 top-21 ' + (last ? 'bottom-3' : '-bottom-5')}>
              <span className="absolute left-1/2 w-0.5 -translate-x-1/2 bg-(--color-brand-600)" style={{ height: passed * 100 + '%' }} />
              <TodayBadge date={today} top={passed * 100 + '%'} />
            </span>
          </>
        )}
        <span className={'relative mt-4 size-4 shrink-0 rounded-full border-[3px] ' + (done ? 'border-(--color-brand-600) bg-(--color-brand-600)' : 'border-(--color-brand-600) bg-white')} />
      </span>
      {stop.card}
    </li>
  );
}

/** Лента времени: остановки — по возрастанию дат, без даты — последними. */
export function Timeline({ stops, testId }: { stops: TimelineStop[]; testId: string }) {
  const [today] = useState(() => new Date());
  const list = useRef<HTMLOListElement>(null);
  const dates = stops.flatMap((s) => (s.date ? [s.date] : []));
  // Последний наступивший день; -1 — ещё ничего не началось.
  const now = dates.findLastIndex((d) => dayStart(d) <= today);
  const passed = (i: number) => {
    if (i !== now) return i < now ? 1 : 0;
    return i === dates.length - 1 ? 1 : passedShare(dates[i], dates[i + 1], today);
  };
  // Длинная история — сразу к сегодняшнему дню: видно и последнюю прошедшую остановку, и ближайшую.
  useEffect(() => {
    if (now > 0) list.current?.children[now]?.scrollIntoView({ block: 'start' });
  }, [now]);
  return (
    <ol ref={list} className="m-0 list-none p-6 max-md:p-3 max-md:pb-28">
      {now < 0 && dates.length > 0 && (
        <li className={RAIL + ' h-10'}>
          <span className="relative col-start-2 flex justify-center">
            <span className="absolute top-2 -bottom-5 w-0.5 bg-neutral-300" />
            <TodayBadge date={today} top="0.5rem" />
          </span>
        </li>
      )}
      {stops.map((s, i) => (
        <Stop key={s.id} stop={s} last={i >= dates.length - 1} passed={passed(i)} today={i === now ? today : null} testId={testId} />
      ))}
    </ol>
  );
}
