/* «Календарь» — `/calendar` ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел Календарь»: по датам, месяцем, фильтры по
   категории и региону, ближайшие, адаптив под телефон; SITE.md). Месяц — в адресе
   (`?month=2026-12`), отбор считает сервер. Данные — `server/site/calendar.ts`.

   ✳ 12.12.2026 (образец владельца продукта — «Hospitality B2B Events Calendar Hub», dribbble.com/shots/27430435):
   шапка общая (`PageHero`) с поиском по названию, «Фильтром» и под ними по центру полосой месяцев таблетками
   («Предстоящие» первой — она и открывается), ниже две колонки. Слева — строки по месяцам: плашка даты (у событий через
   границу месяца — две половины), линия времени через все месяцы (за их заголовками; от первой точки до последней) и
   карточка — состояние бейджем, название, место, вид и возраст бейджами, справа снимок зала, стрелка в вырезе
   верхнего угла (`TopNotch`). Справа на
   широком экране — сетка месяца, связанная со списком (`CalendarGrid`; у образца там рекламная карточка, месяц сеткой
   требует ТЗ сайта), и «Ближайшие» карточками со снимком зала, датой и местом. На телефоне правой колонки нет.

   ✳ 16.12.2026 (рамка и вид — по образцу toulousefc.com, как у главной): тёмная страница, огромный узкий заголовок,
   поиск и таблетки месяцев тёмные (выбранная — красная), заголовки — узкой гарнитурой прописными (список — золотым),
   плашки дат и сетка месяца — тёмно-синие, точки линии времени — золотые, карточки — голубые со скруглением образца,
   метка состояния — жёлтая («Предстоит»), красная («Идёт») или полупрозрачная («Завершён»), стрелка — жёлтым кругом. */

import { ArrowUpRight, Clock, MapPin } from 'lucide-react';

import { AGE_BAND_LABEL, SITE_CATEGORIES, SITE_CATEGORY_LABEL, type CalendarItem } from '@/server/site/calendarModel';

import { CalendarGrid, type GridItem } from './CalendarGrid';
import { CalendarFilter, MonthStrip } from './CalendarMonths';
import { byMonth, hrefWith, ItemLink, ItemPhoto, monthLabel, whereOf, type Params } from './calendarParts';
import { dateRange, dateTile } from './format';
import { HeroSearch, PageHero } from './PageHero';
import { CONTAINER } from './shot';
import { CONDENSED } from './landingStyles';
import { SiteFrame } from './SiteFrame';

const BASE = '/calendar';
export function CalendarPageView({ month, gridMonth, items, gridItems, nearest, months, regions, params, today }: {
  /** Выбранный месяц; без него — предстоящие. */
  month?: string;
  /** Месяц сетки справа: выбранный или текущий. */
  gridMonth: string;
  items: CalendarItem[];
  /** События сетки — шире списка: она листается вслед за ним и показывает прошедшие дни. */
  gridItems: GridItem[];
  nearest: CalendarItem[];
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
    <SiteFrame testId="site-calendar" dark>
      <PageHero title="Календарь" dark>
        <div className="flex w-full max-w-3xl items-center justify-center gap-2 md:gap-3">
          <HeroSearch action={BASE} q={params.q ?? ''} placeholder="Поиск по названию" testId="calendar-search" keep={{ category: keep.category, region: keep.region, month }} dark />
          <CalendarFilter base={BASE} params={{ ...keep, month }} categories={SITE_CATEGORIES.map((c) => [c, SITE_CATEGORY_LABEL[c]])} regions={regions} />
        </div>
        <MonthStrip
          first={{ ym: '', label: 'Предстоящие', href: hrefWith(BASE, keep) }}
          months={months.map((ym) => ({ ym, label: monthLabel(ym), href: hrefWith(BASE, { ...keep, month: ym }) }))}
          current={month ?? ''}
          today={today.slice(0, 7)}
        />
      </PageHero>
      <div className={`${CONTAINER} grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_24rem]`}>
        <div className="min-w-0 pb-16 md:pb-24 lg:border-r lg:border-white/10 lg:pr-12">
          <h2 className={`${CONDENSED} m-0 text-3xl text-yellow-400 md:text-4xl`} data-testid="calendar-heading">
            {month ? monthLabel(month) : 'Предстоящие'}
          </h2>

          {groups.length ? (
            groups.map(([ym, rows], g) => (
              <section key={ym || 'list'} className="relative mt-8 md:mt-10" data-testid="calendar-group" data-month={ym || month}>
                {/* Линия времени из прошлого месяца — до первой точки этого: отступ, заголовок (2rem), его отступ и
                    точка. Заголовок стоит поверх неё на своей подложке. */}
                {g > 0 && <span className="absolute -top-10 left-[5.5625rem] hidden h-[7.5625rem] w-px -translate-x-1/2 bg-white/15 md:block" aria-hidden />}
                {!month && <h3 className={`${CONDENSED} relative m-0 mb-5 w-fit text-xl text-white md:h-8 md:text-2xl md:leading-8`}>{ym ? monthLabel(ym) : 'Дата уточняется'}</h3>}
                <ul className="m-0 flex list-none flex-col gap-4 p-0 md:gap-6">
                  {rows.map((i, k) => (
                    <EventRow key={i.key} item={i} line={k < rows.length - 1 ? 'row' : g < groups.length - 1 ? 'month' : null} />
                  ))}
                </ul>
              </section>
            ))
          ) : (
            <p className="m-0 mt-8 rounded-3xl border border-dashed border-white/20 px-6 py-10 text-center text-white/60" data-testid="calendar-empty">
              Событий нет
            </p>
          )}
        </div>

        <aside className="hidden lg:block lg:pl-8">
          <div className="sticky top-24 -mx-1 flex max-h-[calc(100dvh-6rem)] flex-col gap-8 overflow-y-auto px-1 pb-10 [scrollbar-width:none]">
            <CalendarGrid month={gridMonth} follow={!month} items={gridItems} keep={keep} today={today} />
            {nearest.length > 0 && (
              <section className="border-t border-white/10 pt-8" data-testid="calendar-nearest">
                <h2 className={`${CONDENSED} m-0 mb-5 flex items-center gap-3 text-2xl text-yellow-400`}>
                  <span className="flex size-9 items-center justify-center rounded-xl bg-sky-900 text-yellow-400 ring-1 ring-white/10" aria-hidden>
                    <Clock className="size-4" />
                  </span>
                  Ближайшие
                </h2>
                <ul className="m-0 flex list-none flex-col gap-3 p-0">
                  {nearest.map((i) => (
                    <NearestCard key={i.key} item={i} />
                  ))}
                </ul>
              </section>
            )}
          </div>
        </aside>
      </div>
    </SiteFrame>
  );
}

const BADGE = `${CONDENSED} inline-flex items-center gap-1.5 rounded px-1.5 py-1 text-[11px] leading-none`;

/** Состояние бейджем над названием. */
function StatusBadge({ item }: { item: CalendarItem }) {
  if (item.cancelled)
    return (
      <span className={`${BADGE} bg-red-600 text-white`} data-testid="calendar-cancelled">
        Отменён
      </span>
    );
  const [label, tone] =
    item.status === 'live' ? ['Идёт', 'bg-rose-600 text-white'] : item.status === 'finished' ? ['Завершён', 'bg-white/10 text-white/70'] : ['Предстоит', 'bg-yellow-400 text-sky-950'];
  return (
    <span className={`${BADGE} ${tone}`} data-testid="calendar-status" data-status={item.status}>
      {item.status === 'live' && <span className="size-1.5 animate-pulse rounded-full bg-white" aria-hidden />}
      {label}
    </span>
  );
}

/** Плашка даты: «ДЕК 17», «ДЕК 22–26»; событие через границу месяца — две половины, начало и конец. */
function DateTile({ item }: { item: CalendarItem }) {
  const from = dateTile(item.startsOn);
  const to = item.endsOn && item.endsOn !== item.startsOn ? dateTile(item.endsOn) : null;
  const split = to && item.startsOn!.slice(0, 7) !== item.endsOn!.slice(0, 7);
  const half = (month: string, days: string) => (
    <span className="flex flex-col items-center gap-1 py-2.5">
      <span className={`${CONDENSED} text-[11px] leading-none text-yellow-400`}>{month}</span>
      <span className={`${CONDENSED} text-lg leading-none whitespace-nowrap text-white tabular-nums`}>{days}</span>
    </span>
  );
  return (
    <span className="flex w-14 shrink-0 flex-col divide-y divide-white/10 self-start overflow-hidden rounded-xl bg-sky-900 ring-1 ring-white/10 md:w-[3.75rem]" aria-hidden>
      {from ? half(from.month, to && !split ? `${from.day}–${to.day}` : from.day) : half('дата', '—')}
      {split && half(to.month, to.day)}
    </span>
  );
}

/** `line` — куда от точки идёт линия времени: к следующей строке, к следующему месяцу или никуда (последняя дата). */
function EventRow({ item, line }: { item: CalendarItem; line: 'row' | 'month' | null }) {
  const where = whereOf(item);
  return (
    // `id` — цель ссылки дня в сетке месяца; отступ прокрутки — под липкую шапку сайта.
    <li id={item.key} className="flex scroll-mt-24 gap-3 md:gap-6" data-testid="calendar-row" data-key={item.key}>
      <DateTile item={item} />
      {/* Линия времени — от точки к точке (до следующей строки — через промежуток списка, 1.5rem): у первой и последней
          даты всего списка концов наружу нет ✳ 12.12.2026, просьба владельца продукта. */}
      <span className="relative hidden w-2.5 shrink-0 md:block" aria-hidden>
        {line && <span className={`absolute top-[1.8125rem] left-1/2 w-px -translate-x-1/2 bg-white/15 ${line === 'row' ? '-bottom-[3.3125rem]' : 'bottom-0'}`} />}
        <span className={`absolute top-6 left-0 size-2.5 rounded-full ${item.status === 'finished' || item.cancelled ? 'bg-white/30' : 'bg-yellow-400'}`} />
      </span>
      <ItemLink
        item={item}
        testId="calendar-event"
        className="group relative flex min-w-0 flex-1 overflow-hidden rounded-3xl bg-sky-800 transition-colors hover:bg-sky-700 md:min-h-44"
      >
        <span className="flex min-w-0 flex-1 flex-col items-start gap-2.5 p-4 md:p-6">
          <StatusBadge item={item} />
          <span className={`${CONDENSED} text-2xl leading-[1.02] break-words text-white ${item.cancelled ? 'line-through decoration-white/50' : ''}`} data-testid="calendar-title">
            {item.title}
          </span>
          <span className="sr-only" data-testid="calendar-dates">
            {dateRange(item.startsOn, item.endsOn)}
          </span>
          {where && (
            <span className="inline-flex min-w-0 items-start gap-1.5 text-sm text-white/70">
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span className="min-w-0">{where}</span>
            </span>
          )}
          <span className="mt-auto flex flex-wrap gap-1.5 pt-1">
            <span className={`${BADGE} bg-white/10 text-white/85`} data-testid="calendar-category" data-category={item.category}>
              {SITE_CATEGORY_LABEL[item.category]}
            </span>
            <span className={`${BADGE} bg-white/10 text-white/85`}>{AGE_BAND_LABEL[item.ageBand]}</span>
          </span>
        </span>
        <span className="relative w-24 shrink-0 overflow-hidden bg-sky-900 md:w-[32%] md:max-w-64">
          <span className="absolute inset-0">
            <ItemPhoto item={item} />
          </span>
        </span>
        <span className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-full bg-yellow-400 text-sky-950 transition group-hover:scale-110" aria-hidden>
          <ArrowUpRight className="size-4" />
        </span>
      </ItemLink>
    </li>
  );
}

/** Ближайшее событие — карточкой со снимком зала: дата сверху, название и место на затемнённом низе. */
function NearestCard({ item }: { item: CalendarItem }) {
  const where = whereOf(item);
  return (
    <li className="flex">
      <ItemLink item={item} testId="nearest-item" className="group relative isolate flex aspect-[16/9] w-full flex-col justify-between overflow-hidden rounded-3xl bg-sky-900 p-4 text-white">
        <span className="absolute inset-0 -z-20">
          <ItemPhoto item={item} />
        </span>
        <span className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,color-mix(in_srgb,var(--color-sky-950)_92%,transparent)_0%,color-mix(in_srgb,var(--color-sky-950)_45%,transparent)_50%,transparent_80%)]" aria-hidden />
        <span className={`${BADGE} self-start bg-yellow-400 text-sky-950`}>{dateRange(item.startsOn, item.endsOn)}</span>
        <span className="flex min-w-0 flex-col gap-1.5">
          <span className={`${CONDENSED} line-clamp-2 text-xl leading-[1.02]`}>{item.title}</span>
          {where && (
            <span className="inline-flex min-w-0 items-center gap-1.5 text-[13px] text-white/85">
              <MapPin className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{where}</span>
            </span>
          )}
        </span>
      </ItemLink>
    </li>
  );
}
