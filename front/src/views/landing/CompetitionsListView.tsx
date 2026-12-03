/* «Соревнования» — `/competitions` ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел соревнования»: список, фильтры по
   датам, категориям и возрастным группам, состояние, поиск; SITE.md). Данные — `server/site/calendar.ts`:
   опубликованные турниры платформы и события сайта; отбор считает сервер по адресу. Строки — по месяцам. */

import { AGE_BAND_LABEL, AGE_BANDS, SITE_CATEGORIES, SITE_CATEGORY_LABEL, SITE_STATUS_LABEL, SITE_STATUSES, type CalendarItem } from '@/server/site/calendarModel';

import { byMonth, CalendarRow, FilterChips, hrefWith, IcsLink, monthLabel, type Params } from './calendarParts';
import { SiteBand, SiteFrame } from './SiteFrame';
import { PeriodFilter, SiteSearch } from './SiteFilters';

const BASE = '/competitions';

export function CompetitionsListView({ items, params }: { items: CalendarItem[]; params: Params }) {
  const filtered = Object.values(params).some(Boolean);
  return (
    <SiteFrame testId="site-competitions-list">
      <SiteBand title="Соревнования">
        <SiteSearch params={params} placeholder="Название соревнования" testId="competitions-search" />
      </SiteBand>
      <div className="border-b border-neutral-200 bg-neutral-50">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 md:px-8" data-testid="competitions-filters">
          <FilterChips label="Состояние" name="status" options={SITE_STATUSES.map((s) => [s, SITE_STATUS_LABEL[s]])} base={BASE} params={params} testId="filter-status" />
          <FilterChips label="Категория" name="category" options={SITE_CATEGORIES.map((c) => [c, SITE_CATEGORY_LABEL[c]])} base={BASE} params={params} testId="filter-category" />
          <FilterChips label="Возраст" name="age" options={AGE_BANDS.map((a) => [a, AGE_BAND_LABEL[a]])} base={BASE} params={params} testId="filter-age" />
          <div className="flex flex-wrap items-end justify-between gap-3">
            <PeriodFilter params={params} />
            <IcsLink href={hrefWith('/calendar.ics', { ...params, q: params.q })} testId="competitions-ics" />
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-14">
        {items.length ? (
          <div className="flex flex-col gap-10">
            {byMonth(items).map(([ym, rows]) => (
              <section key={ym || 'none'} data-testid="competitions-month" data-month={ym}>
                <h2 className="m-0 border-b-2 border-brand-600 pb-2 text-sm font-bold tracking-widest text-brand-600 uppercase">{ym ? monthLabel(ym) : 'Дата уточняется'}</h2>
                <ul className="m-0 list-none p-0">
                  {rows.map((i) => (
                    <CalendarRow key={i.key} item={i} testId="competition-row" />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <p className="border border-dashed border-neutral-300 px-6 py-10 text-center text-neutral-500" data-testid="competitions-empty">
            {filtered ? 'По отбору соревнований нет' : 'Соревнований нет'}
          </p>
        )}
      </div>
    </SiteFrame>
  );
}
