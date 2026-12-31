'use client';

/* Сетка месяца справа у «Календаря» ✳ (12.12.2026, просьба владельца продукта; SITE.md). Связана со списком слева:
   - нажатие на день выбирает его (тёмный круг) и прокручивает список к событию этого дня; события дня нет в открытом
     списке (прошедшее у «Предстоящих») — открывается его месяц;
   - при прокрутке списка полосой отмечены даты того события, мимо которого едет список, а у «Предстоящих» и сам месяц
     сетки листается за ним. Выбранный нажатием день держится, пока список не прокрутят рукой.
   Без скриптов дни остаются ссылками. */

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type MouseEvent } from 'react';

import { hrefWith, monthLabel, type Params } from './calendarParts';
import { T, useSiteText } from '@/shared/i18n/Site';

export type GridItem = { key: string; title: string; startsOn: string; endsOn: string };

const BASE = '/calendar';
const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
/** Высота липкой шапки сайта: строка списка «под ней» — уже не текущая. */
const HEADER = 96;

/** Строка сетки с промежутком, rem; колонка, %. */
const ROW = 2.75;
const COL = 100 / 7;
const EASE = 'duration-300 ease-out motion-reduce:transition-none';

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Соседний месяц `ГГГГ-ММ`. */
function shiftMonth(ym: string, by: number): string {
  const d = new Date(`${ym}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
}

/** Дни сетки месяца: с понедельника недели первого числа до воскресенья недели последнего. */
function gridDays(ym: string): string[] {
  const first = new Date(`${ym}-01T00:00:00Z`);
  const start = new Date(first);
  start.setUTCDate(1 - ((first.getUTCDay() + 6) % 7));
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const end = new Date(last);
  end.setUTCDate(last.getUTCDate() + (6 - ((last.getUTCDay() + 6) % 7)));
  const out: string[] = [];
  for (const d = start; d <= end; d.setUTCDate(d.getUTCDate() + 1)) out.push(iso(d));
  return out;
}

const covers = (i: GridItem, day: string) => i.startsOn <= day && i.endsOn >= day;

/** Событие списка, на котором стоит прокрутка, — верхнее под шапкой. На последнем экране страницы черта, по которой
    его ищем, съезжает вниз: иначе до последних строк она бы не дошла. */
function rowAtScroll(): string | null {
  const rows = [...document.querySelectorAll<HTMLElement>('[data-testid="calendar-row"]')];
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const tail = Math.min(1, Math.max(0, (window.scrollY - (max - window.innerHeight)) / window.innerHeight));
  const line = HEADER + 24 + tail * (window.innerHeight - HEADER);
  let at: string | null = rows[0]?.dataset.key ?? null;
  for (const r of rows) {
    if (r.getBoundingClientRect().top > line) break;
    at = r.dataset.key ?? at;
  }
  return at;
}

export function CalendarGrid({ month, follow, items, keep, today }: {
  month: string;
  /** Листать месяц вслед за списком (у «Предстоящих»; в выбранном месяце он и так один). */
  follow: boolean;
  items: GridItem[];
  keep: Params;
  today: string;
}) {
  // Текущее событие и выбранный день; `at` — для какого месяца страницы листали сетку: открыли другой — начинаем с него.
  const [active, setActive] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [turned, setTurned] = useState<{ at: string; month: string } | null>(null);
  // Список едет сам, после нажатия на день: выбор не сбрасываем, пока человек не прокрутит.
  const auto = useRef(false);

  useEffect(() => {
    let frame = 0;
    const sync = () => {
      frame = 0;
      if (auto.current) return;
      const key = rowAtScroll();
      const item = items.find((i) => i.key === key);
      if (!item) return;
      setPicked(null);
      setActive(item.key);
      if (follow) setTurned({ at: month, month: item.startsOn.slice(0, 7) });
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(sync);
    };
    const byHand = () => {
      auto.current = false;
    };
    const hand = ['wheel', 'touchmove', 'keydown', 'mousedown'] as const;
    window.addEventListener('scroll', onScroll, { passive: true });
    hand.forEach((e) => window.addEventListener(e, byHand, { passive: true }));
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      hand.forEach((e) => window.removeEventListener(e, byHand));
    };
  }, [items, follow, month]);

  const shown = turned?.at === month ? turned.month : month;
  const range = items.find((i) => i.key === active);
  const days = gridDays(shown);
  const weeks = days.length / 7;
  // Событие в клетках этого месяца: первая и последняя, и настоящие ли это его начало и конец.
  const inRange = days.flatMap((d, n) => (range && d.startsWith(shown) && covers(range, d) ? [n] : []));
  const span = inRange.length ? { from: inRange[0], to: inRange[inRange.length - 1] } : { from: -1, to: -2 };
  const starts = range?.startsOn === days[span.from];
  const ends = range?.endsOn === days[span.to];
  // Тёмные круги: выбранный день, без выбора — начало и конец события. Их всегда два — им есть откуда и куда ехать.
  const at = picked?.startsWith(shown) ? days.indexOf(picked) : -1;
  const marks = picked ? [at, at] : [starts ? span.from : ends ? span.to : -1, ends ? span.to : starts ? span.from : -1];

  function pick(e: MouseEvent, day: string, item: GridItem) {
    auto.current = true;
    setPicked(day);
    setActive(item.key);
    const row = document.getElementById(item.key);
    if (!row || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    setTurned({ at: month, month: shown });
    row.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const tr = useSiteText();
  const arrow = 'flex size-9 items-center justify-center rounded-full bg-neutral-100 text-sky-950 outline-offset-2 outline-sky-950 transition-colors hover:bg-(--pv-accent) hover:text-(--pv-on) focus-visible:outline-2';
  return (
    <section className="rounded-[1.625rem] bg-white p-6 text-sky-950" data-testid="calendar-grid">
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link href={hrefWith(BASE, { ...keep, month: shiftMonth(shown, -1) })} scroll={false} aria-label={tr('Предыдущий месяц')} className={arrow} data-testid="calendar-prev">
          <ChevronLeft className="size-4" aria-hidden />
        </Link>
        <span className="text-[1.25rem] font-medium tracking-[-0.035em]" data-testid="calendar-month" data-month={shown}>
          <T>{monthLabel(shown)}</T>
        </span>
        <Link href={hrefWith(BASE, { ...keep, month: shiftMonth(shown, 1) })} scroll={false} aria-label={tr('Следующий месяц')} className={arrow} data-testid="calendar-next">
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
      <div className="grid grid-cols-7 text-center">
        {WEEKDAYS.map((d) => (
          <span key={d} className="pb-2 text-xs font-medium text-neutral-700"><T>{d}</T></span>
        ))}
      </div>
      {/* Полоса и круги лежат отдельным слоем под числами и переезжают на новое место, а не гаснут и загораются заново
          ✳ 12.12.2026, просьба владельца продукта. */}
      <div className={`relative transition-[height] ${EASE}`} style={{ height: `${weeks * ROW - 0.25}rem` }}>
        {Array.from({ length: 6 }, (_, w) => {
          const from = Math.max(span.from, w * 7);
          const to = Math.min(span.to, w * 7 + 6);
          const has = span.to > span.from && from <= to;
          // Край полосы — по кругу у начала и конца, до края клетки — внутри.
          const left = has ? (from === span.from && starts ? `calc(${((from % 7) + 0.5) * COL}% - 1.25rem)` : `${(from % 7) * COL}%`) : `${3 * COL}%`;
          const right = has ? (to === span.to && ends ? `calc(${(6.5 - (to % 7)) * COL}% - 1.25rem)` : `${(6 - (to % 7)) * COL}%`) : `${3 * COL}%`;
          return <span key={w} className={`absolute h-10 rounded-full bg-(--pv-page) transition-[left,right,opacity] ${EASE} ${has ? '' : 'opacity-0'}`} style={{ left, right, top: `${w * ROW}rem` }} aria-hidden />;
        })}
        {marks.map((at, k) => (
          <span
            key={k}
            className={`absolute size-10 rounded-full bg-(--pv-accent) transition-[left,top,opacity,scale] ${EASE} ${at < 0 ? 'scale-50 opacity-0' : ''}`}
            style={at < 0 ? undefined : { left: `calc(${((at % 7) + 0.5) * COL}% - 1.25rem)`, top: `${Math.floor(at / 7) * ROW}rem` }}
            aria-hidden
          />
        ))}
        <div key={shown} className={`absolute inset-x-0 top-0 grid grid-cols-7 gap-y-1 text-sm tabular-nums transition-opacity starting:opacity-0 ${EASE}`}>
          {days.map((day, n) => {
            const inMonth = day.startsWith(shown);
            const here = inMonth ? items.filter((i) => covers(i, day)) : [];
            const on = marks.includes(n);
            const cell = `relative flex size-10 items-center justify-center justify-self-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-sky-950 ${EASE} ${
              on ? 'font-semibold text-(--pv-on)' : inMonth ? 'text-sky-950' : 'text-neutral-400'
            } ${day === today && !on ? 'ring-1 ring-sky-950 ring-inset' : ''}`;
            const data = { 'data-testid': 'calendar-day', 'data-day': day, 'data-count': here.length, 'data-selected': on || undefined, 'data-range': (n >= span.from && n <= span.to) || undefined };
            const own = here.find((i) => i.startsOn === day) ?? here[0];
            return own ? (
              <Link
                key={day}
                href={hrefWith(BASE, { ...keep, month: shown }) + '#' + own.key}
                onClick={(e) => pick(e, day, own)}
                title={here.map((i) => i.title).join('\n')}
                aria-current={day === today ? 'date' : undefined}
                className={`${cell} font-semibold ${on ? 'text-(--pv-on)' : 'hover:bg-sky-950/10'}`}
                {...data}
              >
                {Number(day.slice(8))}
                <span className="absolute bottom-1 size-1 rounded-full bg-(--pv-second)" aria-hidden />
              </Link>
            ) : (
              <span key={day} className={cell} aria-current={day === today ? 'date' : undefined} {...data}>
                {Number(day.slice(8))}
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
}
