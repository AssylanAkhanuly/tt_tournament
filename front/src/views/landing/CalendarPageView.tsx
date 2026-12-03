/* «Календарь» — `/calendar` ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел Календарь»: по датам, месяцем, фильтры по
   категории и региону, ближайшие, адаптив под телефон, экспорт iCal/ICS; SITE.md). Месяц — в адресе
   (`?month=2026-12`), листается ссылками. На широком экране — сетка месяца с понедельника, на телефоне — тот же
   месяц списком. Сверху — ближайшие события (от сегодня, с тем же отбором). Данные — `server/site/calendar.ts`. */

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';

import { SITE_CATEGORIES, SITE_CATEGORY_LABEL, type CalendarItem } from '@/server/site/calendarModel';

import { CalendarRow, FilterChips, hrefWith, IcsLink, ItemLink, monthLabel, whereOf, type Params } from './calendarParts';
import { dateRange } from './format';
import { NUM, SiteBand, SiteFrame } from './SiteFrame';

const BASE = '/calendar';
const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Соседний месяц `ГГГГ-ММ`. */
export function shiftMonth(ym: string, by: number): string {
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

const covers = (i: CalendarItem, day: string) => !!i.startsOn && i.startsOn <= day && (i.endsOn ?? i.startsOn) >= day;

export function CalendarPageView({ month, items, nearest, regions, params, today }: {
  month: string;
  /** Строки, задевающие месяц. */
  items: CalendarItem[];
  nearest: CalendarItem[];
  regions: string[];
  params: Params;
  today: string;
}) {
  const days = gridDays(month);
  const keep = { category: params.category, region: params.region };
  return (
    <SiteFrame testId="site-calendar">
      <SiteBand title="Календарь">
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Link href={hrefWith(BASE, { ...keep, month: shiftMonth(month, -1) })} scroll={false} aria-label="Предыдущий месяц" className="flex size-10 items-center justify-center border border-white/25 hover:border-brand-300" data-testid="calendar-prev">
            <ChevronLeft className="size-5" aria-hidden />
          </Link>
          <span className="min-w-44 text-center text-xl font-semibold" data-testid="calendar-month" data-month={month}>
            {monthLabel(month)}
          </span>
          <Link href={hrefWith(BASE, { ...keep, month: shiftMonth(month, 1) })} scroll={false} aria-label="Следующий месяц" className="flex size-10 items-center justify-center border border-white/25 hover:border-brand-300" data-testid="calendar-next">
            <ChevronRight className="size-5" aria-hidden />
          </Link>
          {month !== today.slice(0, 7) && (
            <Link href={hrefWith(BASE, keep)} scroll={false} className="text-sm font-semibold text-brand-300 hover:text-white" data-testid="calendar-today">
              Сегодня
            </Link>
          )}
          <span className="ml-auto">
            <IcsLink href={hrefWith('/calendar.ics', keep)} testId="calendar-ics" inverse />
          </span>
        </div>
      </SiteBand>

      <div className="border-b border-neutral-200 bg-neutral-50">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 md:px-8" data-testid="calendar-filters">
          <FilterChips label="Категория" name="category" options={SITE_CATEGORIES.map((c) => [c, SITE_CATEGORY_LABEL[c]])} base={BASE} params={{ ...keep, month: params.month }} testId="filter-category" />
          {regions.length > 0 && (
            <FilterChips label="Регион" name="region" options={regions.map((r) => [r, r])} base={BASE} params={{ ...keep, month: params.month }} testId="filter-region" />
          )}
        </div>
      </div>

      <div className="mx-auto flex max-w-7xl flex-col gap-12 px-4 py-10 md:px-8 md:py-14">
        {nearest.length > 0 && (
          <section className="flex flex-col gap-4" data-testid="calendar-nearest">
            <h2 className="m-0 text-sm font-bold tracking-widest text-brand-600 uppercase">Ближайшие</h2>
            <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-4">
              {nearest.map((i) => (
                <li key={i.key} className="flex">
                  <ItemLink item={i} testId="nearest-item" className="flex w-full flex-col gap-1 border-l-4 border-brand-500 bg-brand-950 p-4 text-white hover:bg-brand-900">
                    <span className="text-xs font-bold tracking-wide text-brand-300 uppercase">{dateRange(i.startsOn, i.endsOn)}</span>
                    <span className={'leading-snug font-semibold ' + (i.cancelled ? 'line-through decoration-white/50' : '')}>{i.title}</span>
                    <span className="text-xs text-white/60">{whereOf(i)}</span>
                  </ItemLink>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section data-testid="calendar-grid-section">
          {/* Сетка месяца — на широком экране. */}
          <div className="hidden md:block" data-testid="calendar-grid">
            <div className="grid grid-cols-7 border-t border-l border-neutral-200 text-xs font-semibold tracking-wider text-neutral-500 uppercase">
              {WEEKDAYS.map((d) => (
                <div key={d} className="border-r border-b border-neutral-200 bg-neutral-50 px-2 py-2">{d}</div>
              ))}
              {days.map((day) => {
                const inMonth = day.startsWith(month);
                const here = items.filter((i) => covers(i, day));
                return (
                  <div key={day} className={'flex min-h-28 flex-col gap-1 border-r border-b border-neutral-200 p-1.5 normal-case tracking-normal ' + (inMonth ? 'bg-white' : 'bg-neutral-50/70')} data-testid="calendar-day" data-day={day}>
                    <span className={`${NUM} self-end px-1 text-lg ` + (day === today ? 'bg-brand-500 text-white' : inMonth ? 'text-neutral-700' : 'text-neutral-300')}>{Number(day.slice(8))}</span>
                    {here.map((i) => (
                      <ItemLink
                        key={i.key}
                        item={i}
                        testId="calendar-event"
                        className={
                          'block truncate px-1.5 py-1 text-[12px] leading-tight font-medium ' +
                          (i.cancelled ? 'bg-neutral-200 text-neutral-500 line-through' : i.source === 'event' ? 'bg-brand-100 text-brand-800 hover:bg-brand-200' : 'bg-brand-600 text-white hover:bg-brand-700')
                        }
                      >
                        {i.title}
                      </ItemLink>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
          {/* Тот же месяц списком — на телефоне. */}
          <div className="md:hidden" data-testid="calendar-agenda">
            {items.length ? (
              <ul className="m-0 list-none p-0">
                {items.map((i) => (
                  <CalendarRow key={i.key} item={i} testId="agenda-row" />
                ))}
              </ul>
            ) : (
              <p className="border border-dashed border-neutral-300 px-6 py-10 text-center text-neutral-500">В этом месяце событий нет</p>
            )}
          </div>
        </section>
      </div>
    </SiteFrame>
  );
}
