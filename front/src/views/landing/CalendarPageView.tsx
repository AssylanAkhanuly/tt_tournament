/* «Календарь» — `/calendar` ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел Календарь»: по датам, месяцем, фильтры по категории и
   региону, ближайшие, адаптив под телефон; SITE.md). Месяц — в адресе (`?month=2026-12`), отбор считает сервер. Данные —
   `server/site/calendar.ts`.

   Под снимком — поиск, «Фильтр» и месяцы таблетками («Предстоящие» первой — она и открывается). Слева — строки по месяцам,
   справа на широком экране — сетка месяца, связанная со списком (`CalendarGrid`). ✳ 20.12.2026 — новый вид сайта: строка —
   белая карточка «дата — название — снимок», под мышью загорается цветом палитры; «Ближайших» отдельно нет: они и так
   первые в «Предстоящих». */

import { AGE_BAND_LABEL, SITE_CATEGORIES, SITE_CATEGORY_LABEL, type CalendarItem } from '@/server/site/calendarModel';

import { CalendarGrid, type GridItem } from './CalendarGrid';
import { CalendarFilter, MonthStrip } from './CalendarMonths';
import { byMonth, hrefWith, ItemLink, ItemPhoto, monthLabel, whereOf, type Params } from './calendarParts';
import { stateOf } from './CompetitionsListView';
import { INNER } from './court/courtStyles';
import { EventBadge, When } from './court/EventCard';
import { dateRange } from './format';
import { EMPTY, FACE } from './landingStyles';
import { HeroSearch, PageHero, Toolbar } from './PageHero';
import { HEADING, SiteFrame, SUBHEADING } from './SiteFrame';

const BASE = '/calendar';

export function CalendarPageView({ month, gridMonth, items, gridItems, months, regions, params, today }: {
  /** Выбранный месяц; без него — предстоящие. */
  month?: string;
  /** Месяц сетки справа: выбранный или текущий. */
  gridMonth: string;
  items: CalendarItem[];
  /** События сетки — шире списка: она листается вслед за ним и показывает прошедшие дни. */
  gridItems: GridItem[];
  /** Месяцы полосы, `ГГГГ-ММ` по возрастанию. */
  months: string[];
  regions: string[];
  params: Params;
  today: string;
}) {
  const keep = { category: params.category, region: params.region, q: params.q };
  // В выбранном месяце группа одна (событие могло начаться раньше), её подпись — заголовок списка.
  const groups: [string, CalendarItem[]][] = month ? (items.length ? [['', items]] : []) : byMonth(items);
  return (
    <SiteFrame testId="site-calendar">
      <PageHero title="Календарь" />
      <Toolbar>
        <HeroSearch action={BASE} q={params.q ?? ''} placeholder="Поиск по названию" testId="calendar-search" keep={{ category: keep.category, region: keep.region, month }} />
        <CalendarFilter base={BASE} params={{ ...keep, month }} categories={SITE_CATEGORIES.map((c) => [c, SITE_CATEGORY_LABEL[c]])} regions={regions} />
      </Toolbar>
      <div className={`${INNER} pt-2.5`}>
        <MonthStrip
          first={{ ym: '', label: 'Предстоящие', href: hrefWith(BASE, keep) }}
          months={months.map((ym) => ({ ym, label: monthLabel(ym), href: hrefWith(BASE, { ...keep, month: ym }) }))}
          current={month ?? ''}
          today={today.slice(0, 7)}
        />
      </div>
      <div className={`${INNER} grid grid-cols-[minmax(0,1fr)] gap-8 pt-9 md:pt-14 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-12`}>
        <div className="min-w-0">
          <h2 className={`${HEADING} m-0`} data-testid="calendar-heading">{month ? monthLabel(month) : 'Предстоящие'}</h2>
          {groups.length ? (
            groups.map(([ym, rows]) => (
              <section key={ym || 'list'} className="mt-6 first-of-type:mt-5 md:mt-9 md:first-of-type:mt-7" data-testid="calendar-group" data-month={ym || month}>
                {!month && <h3 className={`${SUBHEADING} m-0 mb-4`}>{ym ? monthLabel(ym) : 'Дата уточняется'}</h3>}
                <ul className="m-0 flex list-none flex-col gap-3 p-0">{rows.map((i) => <EventRow key={i.key} item={i} />)}</ul>
              </section>
            ))
          ) : (
            <p className={`${EMPTY} mt-6`} data-testid="calendar-empty">Событий нет</p>
          )}
        </div>
        <aside className="hidden lg:block">
          <div className="sticky top-24"><CalendarGrid month={gridMonth} follow={!month} items={gridItems} keep={keep} today={today} /></div>
        </aside>
      </div>
    </SiteFrame>
  );
}

function EventRow({ item }: { item: CalendarItem }) {
  const state = stateOf(item);
  return (
    // `id` — цель ссылки дня в сетке месяца; отступ прокрутки — под закреплённую шапку сайта.
    <li id={item.key} className="scroll-mt-24" data-testid="calendar-row" data-key={item.key}>
      <ItemLink
        item={item}
        testId="calendar-event"
        className={`group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-3 rounded-[24px] bg-white p-5 text-sky-950 outline-offset-2 outline-(--pv-accent) transition-colors duration-300 hover:bg-(--pv-accent) hover:text-(--pv-on) focus-visible:outline-2 md:grid-cols-[10.5rem_minmax(0,1fr)_9.5rem] md:p-4 md:pl-7 ${state === 'cancelled' ? 'opacity-70' : ''}`}
      >
        <span className="max-md:col-start-1 max-md:row-start-1"><When from={item.startsOn} to={item.endsOn} small /></span>
        <span className="flex min-w-0 flex-col items-start gap-1.5 max-md:col-span-2 max-md:row-start-2">
          <span className={`${FACE} pb-0.5 text-[20px] leading-[1.18] break-words md:text-[23px]`} data-testid="calendar-title">{item.title}</span>
          <span className="sr-only" data-testid="calendar-dates">{dateRange(item.startsOn, item.endsOn)}</span>
          <span className="text-[15px] opacity-80" data-testid="calendar-category" data-category={item.category}>{[whereOf(item), SITE_CATEGORY_LABEL[item.category], AGE_BAND_LABEL[item.ageBand]].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="relative flex items-center justify-end max-md:col-start-2 max-md:row-start-1 md:h-28 md:overflow-hidden md:rounded-[16px]">
          <span className="absolute inset-0 hidden md:block"><ItemPhoto item={item} /></span>
          <EventBadge state={state} className="md:absolute md:bottom-2 md:left-2 md:px-3! md:py-1.5! md:text-[13px]!" />
        </span>
      </ItemLink>
    </li>
  );
}
