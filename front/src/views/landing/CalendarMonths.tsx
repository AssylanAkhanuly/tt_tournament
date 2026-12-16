/* Полоса месяцев и «Фильтр» календаря сайта ✳ (12.12.2026, образец — «Hospitality B2B Events Calendar Hub»,
   dribbble.com/shots/27430435; SITE.md). Обе — ссылки на адрес с отбором: страницу рисует сервер. */

import Link from 'next/link';

import { FilterChips, type Params } from './calendarParts';
import { CenterStrip } from './CenterStrip';
import { FilterPopover } from './SiteFilters';
import { PILL, PILL_OFF_DARK, PILL_ON_DARK } from './SiteFrame';

export type MonthLink = { ym: string; label: string; href: string };

/** «Предстоящие» стоит на месте, месяцы прокручиваются рядом; при открытии видно выбранный, без выбора — ближайший. */
export function MonthStrip({ first, months, current, today }: { first: MonthLink; months: MonthLink[]; current: string; today: string }) {
  const near = months.find((m) => m.ym >= (current || today))?.ym;
  const pill = (m: MonthLink) => {
    const on = m.ym === current;
    return (
      <Link
        key={m.ym || 'all'}
        href={m.href}
        scroll={false}
        className={`${PILL} ${on ? PILL_ON_DARK : PILL_OFF_DARK}`}
        aria-current={on ? 'true' : undefined}
        data-near={m.ym && m.ym === near ? '' : undefined}
        data-testid="calendar-month-tab"
        data-month={m.ym}
      >
        {m.label}
      </Link>
    );
  };
  return (
    <CenterStrip label="Месяцы" first={pill(first)} current={current} testId="calendar-months">
      {months.map(pill)}
    </CenterStrip>
  );
}

/** «Фильтр» — окошко с категорией и регионом; выбранных отборов — числом на кнопке. */
export function CalendarFilter({ base, params, categories, regions }: { base: string; params: Params; categories: [string, string][]; regions: string[] }) {
  const count = [params.category, params.region].filter(Boolean).length;
  return (
    <FilterPopover label={count ? `Фильтр · ${count}` : 'Фильтр'} on={count > 0} testId="calendar-filter" dark>
      <FilterChips label="Категория" name="category" options={categories} base={base} params={params} testId="filter-category" dark />
      {regions.length > 0 && <FilterChips label="Регион" name="region" options={regions.map((r) => [r, r])} base={base} params={params} testId="filter-region" dark />}
    </FilterPopover>
  );
}
