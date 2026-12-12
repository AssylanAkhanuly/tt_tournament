/* «Соревнования» — `/competitions` ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел соревнования»: список, фильтры по
   датам, категориям и возрастным группам, состояние, поиск; SITE.md). Данные — `server/site/calendar.ts`:
   опубликованные турниры платформы и события сайта; отбор считает сервер по адресу. Строки — по месяцам. Отборов на
   странице нет ✳ (11.12.2026, просьба владельца продукта) — сервер по-прежнему понимает их в адресе (`?status=`,
   `?category=`…).

   ✳ 11.12.2026 (образец владельца продукта — экран «Find a Court» из «Tennis Sports Mobile App», Dribbble,
   dribbble.com/shots/27001765): шапка — снимок зала со скруглённым низом; сверху по углам стеклянные кружки — поиск
   (ставит курсор в строку поиска) и календарь (`/calendar`); внизу шапки — «Соревнования» белым и полоса месяцев
   стеклянными таблетками поверх снимка (у образца — дни недели): «Все» первой, дальше месяц и число соревнований,
   выбранная — белая с голубым кружком; нажатие — отбор `?month=`, а не прокрутка. Под шапкой — поиск «таблеткой» с
   круглой кнопкой. Соревнование — белая карточка строкой (у образца — корт): слева название, место, категория и
   возраст значками, даты жирным (у образца — цена), справа снимок зала во всю высоту карточки с состоянием поверх и
   вырезом со стрелкой в углу, как у новостей. */

import { CalendarDays, MapPin, Search, Trophy, Users } from 'lucide-react';
import Link from 'next/link';

import { AGE_BAND_LABEL, SITE_CATEGORY_LABEL, type CalendarItem } from '@/server/site/calendarModel';

import { byMonth, hrefWith, ItemLink, ItemPhoto, monthLabel, whereOf, type Params } from './calendarParts';
import { dateRange } from './format';
import { Notch } from './NewsCards';
import { HEADING, SiteFrame, TITLE } from './SiteFrame';
import { SiteSearch } from './SiteFilters';

const BASE = '/competitions';
const WRAP = 'mx-auto w-full max-w-7xl px-4 md:px-8';
const SEARCH_ID = 'competitions-q';

const monthShortFmt = new Intl.DateTimeFormat('ru-RU', { month: 'short', timeZone: 'UTC' });
const monthShortOf = (ym: string) => monthShortFmt.format(new Date(`${ym}-01T00:00:00Z`)).replace('.', '');

/** Стеклянная таблетка месяца поверх снимка: подпись сверху, число соревнований в кружке; выбранная — белая с голубым
    кружком (у образца — «Wed 15»). Ссылка с `?month=` — отбор рисует сервер, страница работает без скриптов. */
function MonthPill({ label, count, on, href, value }: { label: string; count: number; on: boolean; href: string; value: string }) {
  return (
    <Link
      href={href}
      scroll={false}
      className={`flex w-[3.25rem] shrink-0 flex-col items-center gap-1.5 rounded-full px-1 pt-2.5 pb-1 text-[13px] ring-1 backdrop-blur-md transition-colors md:w-[3.75rem] ${
        on ? 'bg-white text-neutral-900 ring-white' : 'bg-white/10 text-white ring-white/30 hover:bg-white/20'
      }`}
      aria-current={on ? 'true' : undefined}
      data-testid="competitions-month-tab"
      data-month={value}
    >
      <span className="font-medium capitalize">{label}</span>
      <span className={`flex size-[2.75rem] items-center justify-center rounded-full text-base font-bold tabular-nums md:size-[3.25rem] ${on ? 'bg-brand-500 text-brand-950' : 'bg-black/30 text-white'}`}>{count}</span>
    </Link>
  );
}

const GLASS = 'flex size-11 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/30 backdrop-blur-md hover:bg-white/25';

export function CompetitionsListView({ items, params, month: picked }: { items: CalendarItem[]; params: Params; month?: string }) {
  const all = byMonth(items);
  const dated = all.filter(([ym]) => ym);
  // Месяц полосы — отбор показанного ✳ (11.12.2026, просьба владельца продукта: «кнопки — фильтр, а не прокрутка»).
  // Месяца без соревнований в отборе нет — тогда показано всё.
  const month = picked && dated.some(([ym]) => ym === picked) ? picked : undefined;
  const months = month ? all.filter(([ym]) => ym === month) : all;
  const filtered = Object.values(params).some(Boolean);
  return (
    <SiteFrame testId="site-competitions-list">
      <div className={`${WRAP} md:pt-6`}>
        <header className="relative isolate -mx-4 flex min-h-[20rem] flex-col justify-between overflow-hidden rounded-b-[2rem] px-4 pt-4 pb-5 text-white md:mx-0 md:min-h-[24rem] md:rounded-[2rem] md:px-8 md:pt-6 md:pb-7">
          {/* eslint-disable-next-line @next/next/no-img-element -- снимок зала из public/tournament */}
          <img src="/tournament/arena.webp" alt="" className="absolute inset-0 -z-20 size-full object-cover" />
          <span
            className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-brand-950)_35%,transparent)_0%,transparent_35%,color-mix(in_srgb,var(--color-brand-950)_75%,transparent)_100%)]"
            aria-hidden
          />
          <div className="flex items-center justify-between">
            <label htmlFor={SEARCH_ID} className={`${GLASS} cursor-pointer`} aria-label="Поиск">
              <Search className="size-5" aria-hidden />
            </label>
            <Link href="/calendar" className={GLASS} aria-label="Календарь" data-testid="competitions-calendar">
              <CalendarDays className="size-5" aria-hidden />
            </Link>
          </div>
          <div className="flex flex-col gap-4">
            <div className="flex items-end justify-between gap-3">
              <h1 className={`${TITLE} m-0`} data-testid="site-page-title">
                Соревнования
              </h1>
              {month && <span className="shrink-0 text-sm text-white/85">{monthLabel(month)}</span>}
            </div>
            {dated.length > 1 && (
              // Обводка таблеток (`ring`) рисуется снаружи, а прокручиваемая полоса режет всё за своими краями — отсюда
              // поля со всех сторон и отрицательные отступы, чтобы раскладка не сдвинулась.
              <nav aria-label="Месяцы" className="-mx-4 -my-1.5 flex gap-2 overflow-x-auto px-4 py-1.5 [scrollbar-width:none] md:-mx-1.5 md:px-1.5" data-testid="competitions-months">
                <MonthPill label="Все" count={items.length} on={!month} href={hrefWith(BASE, params)} value="" />
                {dated.map(([ym, rows]) => (
                  <MonthPill key={ym} label={monthShortOf(ym)} count={rows.length} on={ym === month} href={hrefWith(BASE, params, { month: ym })} value={ym} />
                ))}
              </nav>
            )}
          </div>
        </header>

        <div className="pt-5 md:mx-auto md:max-w-2xl md:pt-7">
          <SiteSearch params={params} placeholder="Название соревнования" testId="competitions-search" pill id={SEARCH_ID} />
        </div>

        <div className="pt-8 pb-16 md:pb-24">
          {items.length ? (
            <div className="flex flex-col gap-10">
              {months.map(([ym, rows]) => (
                <section key={ym || 'none'} data-testid="competitions-month" data-month={ym}>
                  <h2 className={`${HEADING} m-0 mb-4 flex items-baseline gap-3`}>
                    {ym ? monthLabel(ym) : 'Дата уточняется'}
                    <span className="text-sm font-medium text-neutral-400 tabular-nums">{rows.length}</span>
                  </h2>
                  <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-2 md:gap-4">
                    {rows.map((i) => (
                      <CourtCard key={i.key} item={i} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <p className="m-0 rounded-3xl border border-dashed border-neutral-300 px-6 py-10 text-center text-neutral-500" data-testid="competitions-empty">
              {filtered ? 'По отбору соревнований нет' : 'Соревнований нет'}
            </p>
          )}
        </div>
      </div>
    </SiteFrame>
  );
}

/** Состояние на снимке: «Идёт» — красным с точкой, завершённый и отменённый — своими чипами. */
function Status({ item }: { item: CalendarItem }) {
  const chip = 'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-sm';
  if (item.cancelled)
    return (
      <span className={`${chip} bg-red-600 text-white`} data-testid="calendar-cancelled">
        Отменён
      </span>
    );
  if (item.status === 'live')
    return (
      <span className={`${chip} bg-white text-red-600`} data-testid="calendar-status" data-status="live">
        <span className="size-1.5 animate-pulse rounded-full bg-red-500" aria-hidden />
        Идёт
      </span>
    );
  if (item.status === 'finished')
    return (
      <span className={`${chip} bg-white/90 text-neutral-600`} data-testid="calendar-status" data-status="finished">
        Завершён
      </span>
    );
  return null;
}

/** Карточка строкой (у образца — карточка корта): слева текст, справа снимок во всю высоту карточки, в его правом нижнем
    углу — вырез с тёмной кнопкой-стрелкой, как у карточек новостей (`Notch`). Вся карточка — ссылка. */
function CourtCard({ item }: { item: CalendarItem }) {
  const where = whereOf(item);
  const end = item.endsOn && item.endsOn !== item.startsOn ? item.endsOn : null;
  return (
    <li className="flex">
      <ItemLink
        item={item}
        testId="competition-row"
        className={`group flex min-h-40 w-full items-stretch overflow-hidden rounded-3xl bg-white shadow-[0_4px_20px_color-mix(in_srgb,var(--color-brand-950)_8%,transparent)] ring-1 ring-neutral-200 transition-shadow hover:shadow-[0_8px_28px_color-mix(in_srgb,var(--color-brand-950)_14%,transparent)] ${item.cancelled ? 'opacity-70' : ''}`}
      >
        <span className="flex min-w-0 flex-1 flex-col gap-2 p-4 pr-3 md:p-5 md:pr-4">
          <span
            className={`line-clamp-2 text-lg leading-snug font-bold tracking-tight text-neutral-900 group-hover:text-brand-600 ${item.cancelled ? 'line-through decoration-neutral-400' : ''}`}
            data-testid="calendar-title"
          >
            {item.title}
          </span>
          {where && (
            <span className="inline-flex min-w-0 items-center gap-1.5 text-sm text-neutral-500">
              <MapPin className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{where}</span>
            </span>
          )}
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-neutral-500">
            <span className="inline-flex items-center gap-1.5" data-testid="calendar-category" data-category={item.category}>
              <Trophy className="size-4 shrink-0" aria-hidden />
              {SITE_CATEGORY_LABEL[item.category]}
            </span>
            {item.ageBand && (
              <span className="inline-flex items-center gap-1.5">
                <Users className="size-4 shrink-0" aria-hidden />
                {AGE_BAND_LABEL[item.ageBand]}
              </span>
            )}
          </span>
          <span className="mt-auto pt-1 text-lg font-bold text-neutral-900">{dateRange(item.startsOn, end)}</span>
        </span>
        <span className="relative w-[40%] max-w-56 shrink-0 [--notch:var(--color-white)] [--r:0.875rem] [--s:3.75rem]">
          <span className="absolute inset-0 overflow-hidden bg-neutral-200">
            <ItemPhoto item={item} />
          </span>
          <span className="absolute top-2.5 left-2.5">
            <Status item={item} />
          </span>
          <Notch button="bg-neutral-900 text-white" inset />
        </span>
      </ItemLink>
    </li>
  );
}
