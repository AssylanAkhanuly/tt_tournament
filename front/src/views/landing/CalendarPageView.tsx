/* «Календарь» — `/calendar` ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел Календарь»: по датам, месяцем, фильтры по категории и
   региону, ближайшие, адаптив под телефон; SITE.md). Месяц — в адресе (`?month=2026-12`), отбор считает сервер. Данные —
   `server/site/calendar.ts`.

   Под снимком — поиск и «Фильтр» (месяц, категория, регион); команда — вкладками, как у документов ✳ 29.12.2026; без месяца — «Предстоящие». Слева — строки по месяцам,
   справа на широком экране — сетка месяца, связанная со списком (`CalendarGrid`). ✳ 20.12.2026 — новый вид сайта: строка —
   белая карточка «дата — название — снимок», под мышью загорается цветом палитры; «Ближайших» отдельно нет: они и так
   первые в «Предстоящих». */

import type { CalendarItem } from '@/server/site/calendarModel';
import type { Division } from '@/shared/lib/divisions';
import { T } from '@/shared/i18n/Site';

import { CalendarGrid, type GridItem } from './CalendarGrid';
import { CalendarFilter } from './CalendarMonths';
import { byMonth, hrefWith, ItemLink, ItemPhoto, monthLabel, noteOf, type Params } from './calendarParts';
import { stateOf } from './CompetitionsListView';
import { INNER } from './court/courtStyles';
import { EventBadge, When } from './court/EventCard';
import { DivisionTabs } from './DivisionTabs';
import { dateRange } from './format';
import { EMPTY, FACE } from './landingStyles';
import { HeroSearch, PageHero, Toolbar } from './PageHero';
import { HEADING, SiteFrame, SUBHEADING } from './SiteFrame';

const BASE = '/calendar';

export function CalendarPageView({ month, gridMonth, items, gridItems, months, regions, params, division, today }: {
  /** Выбранный месяц; без него — предстоящие. */
  month?: string;
  /** Месяц сетки справа: выбранный или текущий. */
  gridMonth: string;
  items: CalendarItem[];
  /** События сетки — шире списка: она листается вслед за ним и показывает прошедшие дни. */
  gridItems: GridItem[];
  /** Месяцы «Фильтра», `ГГГГ-ММ` по возрастанию. */
  months: string[];
  regions: string[];
  params: Params;
  /** Вкладка; у первой команды в адресе нет. */
  division: Division;
  today: string;
}) {
  const keep = { category: params.category, division: params.division, age: params.age, region: params.region, q: params.q };
  // В выбранном месяце группа одна (событие могло начаться раньше), её подпись — заголовок списка.
  const groups: [string, CalendarItem[]][] = month ? (items.length ? [['', items]] : []) : byMonth(items);
  return (
    <SiteFrame testId="site-calendar">
      <PageHero title="Календарь" />
      <DivisionTabs current={division} href={(d) => hrefWith(BASE, { ...keep, month }, { division: d === 'main' ? undefined : d })} />
      <Toolbar>
        <HeroSearch action={BASE} q={params.q ?? ''} placeholder="Поиск по названию" testId="calendar-search" keep={{ ...keep, q: undefined, month }} />
        <CalendarFilter base={BASE} params={{ ...keep, month }} months={months.map((ym) => [ym, monthLabel(ym)])} regions={regions} team />
      </Toolbar>
      <div className={`${INNER} grid grid-cols-[minmax(0,1fr)] gap-8 pt-9 md:pt-14 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-12`}>
        <div className="min-w-0">
          <h2 className={`${HEADING} m-0`} data-testid="calendar-heading"><T>{month ? monthLabel(month) : 'Предстоящие'}</T></h2>
          {groups.length ? (
            groups.map(([ym, rows]) => (
              <section key={ym || 'list'} className="mt-6 first-of-type:mt-5 md:mt-9 md:first-of-type:mt-7" data-testid="calendar-group" data-month={ym || month}>
                {!month && <h3 className={`${SUBHEADING} m-0 mb-4`}><T>{ym ? monthLabel(ym) : 'Дата уточняется'}</T></h3>}
                <ul className="m-0 flex list-none flex-col gap-3 p-0">{rows.map((i) => <EventRow key={i.key} item={i} />)}</ul>
              </section>
            ))
          ) : (
            <p className={`${EMPTY} mt-6`} data-testid="calendar-empty"><T>Событий нет</T></p>
          )}
        </div>
        <aside className="hidden lg:block">
          <div className="sticky top-28"><CalendarGrid month={gridMonth} follow={!month} items={gridItems} keep={keep} today={today} /></div>
        </aside>
      </div>
    </SiteFrame>
  );
}

function EventRow({ item }: { item: CalendarItem }) {
  const state = stateOf(item);
  return (
    // `id` — цель ссылки дня в сетке месяца; отступ прокрутки — под закреплённую шапку сайта.
    <li id={item.key} className="scroll-mt-28" data-testid="calendar-row" data-key={item.key}>
      <ItemLink
        item={item}
        testId="calendar-event"
        className={`group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-3 rounded-[1.5rem] bg-white p-5 text-sky-950 outline-offset-2 outline-(--pv-accent) transition-colors duration-300 hover:bg-(--pv-accent) hover:text-(--pv-on) focus-visible:outline-2 md:grid-cols-[12.5rem_minmax(0,1fr)_9.5rem] md:p-4 md:pl-7 ${state === 'cancelled' ? 'opacity-70' : ''}`}
      >
        <span className="max-md:col-start-1 max-md:row-start-1"><When from={item.startsOn} to={item.endsOn} small /></span>
        <span className="flex min-w-0 flex-col items-start gap-1.5 max-md:col-span-2 max-md:row-start-2">
          <span className={`${FACE} pb-0.5 text-[1.25rem] leading-[1.18] break-words md:text-[1.4375rem]`} data-testid="calendar-title">{item.title}</span>
          <span className="sr-only" data-testid="calendar-dates"><T>{dateRange(item.startsOn, item.endsOn)}</T></span>
          <span className="text-[0.9375rem] opacity-80" data-testid="calendar-category" data-category={item.category}><T>{noteOf(item)}</T></span>
        </span>
        <span className="relative flex items-center justify-end max-md:col-start-2 max-md:row-start-1 md:h-28 md:overflow-hidden md:rounded-[1rem]">
          <span className="absolute inset-0 hidden md:block"><ItemPhoto item={item} /></span>
          <EventBadge state={state} className="md:absolute md:bottom-2 md:left-2 md:px-3! md:py-1.5! md:text-[0.8125rem]!" />
        </span>
      </ItemLink>
    </li>
  );
}
