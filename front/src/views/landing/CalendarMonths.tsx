/* «Фильтр» календаря сайта ✳ (12.12.2026; ✳ 21.12.2026 — в нём и месяцы, просьба владельца продукта: длинная полоса снята).
   Внутри — ссылки на адрес с отбором: страницу рисует сервер. */

import { FilterChips, monthLabel, type Params } from './calendarParts';
import { FilterPopover } from './SiteFilters';

/** «Фильтр» — окошко с месяцем, категорией и регионом; выбранных отборов — числом на кнопке. */
export function CalendarFilter({ base, params, months, categories, regions }: { base: string; params: Params; /** `ГГГГ-ММ` по возрастанию. */ months: string[]; categories: [string, string][]; regions: string[] }) {
  const count = [params.month, params.category, params.region].filter(Boolean).length;
  return (
    <FilterPopover label={count ? `Фильтр · ${count}` : 'Фильтр'} on={count > 0} testId="calendar-filter">
      <FilterChips label="Месяц" name="month" all="Предстоящие" options={months.map((ym) => [ym, monthLabel(ym)])} base={base} params={params} testId="calendar-month-tab" />
      <FilterChips label="Категория" name="category" options={categories} base={base} params={params} testId="filter-category" />
      {regions.length > 0 && <FilterChips label="Регион" name="region" options={regions.map((r) => [r, r])} base={base} params={params} testId="filter-region" />}
    </FilterPopover>
  );
}
