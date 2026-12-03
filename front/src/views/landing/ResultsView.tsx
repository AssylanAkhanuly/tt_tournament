/* «Результаты» — `/results` ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел Результаты»: завершённые турниры,
   таблицы результатов, сетки, архив; SITE.md). Архив завершённых турниров платформы по годам, новые первыми,
   поиск по названию; строка ведёт на страницу соревнования — там места, группы, сетка и матчи. События сайта
   (международные старты) сюда не входят: их результатов у платформы нет. */

import type { CalendarItem } from '@/server/site/calendarModel';

import { CalendarRow, FilterChips, type Params } from './calendarParts';
import { SiteBand, SiteFrame } from './SiteFrame';
import { SiteSearch } from './SiteFilters';

export function ResultsView({ items, years, params }: { items: CalendarItem[]; years: number[]; params: Params }) {
  return (
    <SiteFrame testId="site-results">
      <SiteBand title="Результаты">
        <SiteSearch params={params} placeholder="Название соревнования" testId="results-search" />
      </SiteBand>
      {years.length > 0 && (
        <div className="border-b border-neutral-200 bg-neutral-50">
          <div className="mx-auto max-w-7xl px-4 py-5 md:px-8">
            <FilterChips label="Год" name="year" options={years.map((y) => [String(y), String(y)])} base="/results" params={params} testId="filter-year" />
          </div>
        </div>
      )}
      <div className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-14">
        {items.length ? (
          <ul className="m-0 list-none p-0" data-testid="results-list">
            {items.map((i) => (
              <CalendarRow key={i.key} item={i} testId="result-row" />
            ))}
          </ul>
        ) : (
          <p className="border border-dashed border-neutral-300 px-6 py-10 text-center text-neutral-500" data-testid="results-empty">
            {params.q || params.year ? 'По отбору турниров нет' : 'Завершённых турниров нет'}
          </p>
        )}
      </div>
    </SiteFrame>
  );
}
