/* «Фильтр» календаря и списка соревнований сайта ✳ (12.12.2026; ✳ 21.12.2026 — в нём и месяцы, просьба владельца продукта:
   длинная полоса снята; ✳ 24.12.2026 — команда, возраст и статус по структуре сайта федерации).
   Внутри — ссылки на адрес с отбором: страницу рисует сервер. */

import { AGE_BAND_LABEL, AGE_BANDS, SITE_CATEGORIES, SITE_CATEGORY_LABEL, SITE_STATUS_LABEL, SITE_STATUSES } from '@/server/site/calendarModel';
import { DIVISION_LABEL, DIVISIONS } from '@/shared/lib/divisions';

import { FilterChips, type Params } from './calendarParts';
import { FilterPopover } from './SiteFilters';

const CATEGORY_OPTIONS = SITE_CATEGORIES.map((c): [string, string] => [c, SITE_CATEGORY_LABEL[c]]);
const DIVISION_OPTIONS = DIVISIONS.map((d): [string, string] => [d, DIVISION_LABEL[d]]);
const AGE_OPTIONS = AGE_BANDS.map((a): [string, string] => [a, AGE_BAND_LABEL[a]]);
const STATUS_OPTIONS = SITE_STATUSES.map((s): [string, string] => [s, SITE_STATUS_LABEL[s]]);

/** Отборы списка по структуре сайта федерации ✳ 24.12.2026: даты (месяц), категория, команда, возраст, регион, статус. */
export const FILTER_KEYS = ['month', 'category', 'division', 'age', 'region', 'status'] as const;

/** «Фильтр» — окошко с месяцем, категорией, командой, возрастом, регионом и (в списке) статусом; выбранных — числом на
 *  кнопке. `monthAll` — подпись «без месяца»: в календаре это предстоящие, в списке — весь сезон. */
export function CalendarFilter({ base, params, months, regions, statuses = false, monthAll = 'Предстоящие', monthTestId = 'calendar-month-tab', testId = 'calendar-filter' }: {
  base: string;
  params: Params;
  /** `ГГГГ-ММ` по возрастанию, с подписью. */
  months: [string, string][];
  regions: string[];
  statuses?: boolean;
  monthAll?: string;
  monthTestId?: string;
  testId?: string;
}) {
  const count = FILTER_KEYS.filter((k) => params[k]).length;
  return (
    <FilterPopover label={count ? `Фильтр · ${count}` : 'Фильтр'} on={count > 0} testId={testId}>
      {months.length > 0 && <FilterChips label="Месяц" name="month" all={monthAll} options={months} base={base} params={params} testId={monthTestId} />}
      <FilterChips label="Категория" name="category" options={CATEGORY_OPTIONS} base={base} params={params} testId="filter-category" />
      <FilterChips label="Команда" name="division" options={DIVISION_OPTIONS} base={base} params={params} testId="filter-division" />
      <FilterChips label="Возраст" name="age" options={AGE_OPTIONS} base={base} params={params} testId="filter-age" />
      {regions.length > 0 && <FilterChips label="Регион" name="region" options={regions.map((r) => [r, r])} base={base} params={params} testId="filter-region" />}
      {statuses && <FilterChips label="Статус" name="status" options={STATUS_OPTIONS} base={base} params={params} testId="filter-status" />}
    </FilterPopover>
  );
}
