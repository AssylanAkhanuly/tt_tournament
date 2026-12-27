/* «Фильтр» календаря и списка соревнований сайта ✳ (12.12.2026; ✳ 21.12.2026 — в нём и месяцы, просьба владельца продукта:
   длинная полоса снята; ✳ 24.12.2026 — команда, возраст и статус по структуре сайта федерации).
   Отбор — в адресе: страницу рисует сервер. */

import { AGE_BAND_LABEL, AGE_BANDS, SITE_CATEGORIES, SITE_CATEGORY_LABEL, SITE_STATUS_LABEL, SITE_STATUSES } from '@/server/site/calendarModel';
import { DIVISION_LABEL, DIVISIONS } from '@/shared/lib/divisions';

import type { Params } from './calendarParts';
import { SiteFilterMenu, type FilterMenuGroup } from './SiteFilters';

const CATEGORY_OPTIONS = SITE_CATEGORIES.map((c): [string, string] => [c, SITE_CATEGORY_LABEL[c]]);
const DIVISION_OPTIONS = DIVISIONS.map((d): [string, string] => [d, DIVISION_LABEL[d]]);
const AGE_OPTIONS = AGE_BANDS.map((a): [string, string] => [a, AGE_BAND_LABEL[a]]);
const STATUS_OPTIONS = SITE_STATUSES.map((s): [string, string] => [s, SITE_STATUS_LABEL[s]]);

/** «Фильтр» — то же выпадающее меню, что у документов (`SiteFilterMenu`) ✳ 27.12.2026 (просьба владельца продукта: окно со всеми
 *  чипами сразу путало и не помещалось): месяц, категория, команда, возраст, регион и (в списке) статус — строками с выбранным
 *  значением, значения — в подменю. `monthAll` — подпись «без месяца»: в календаре это предстоящие, в списке — весь сезон.
 *  `team` — команда выбрана в меню шапки и стоит под заголовком: в отборе её нет, как на странице документов команды. */
export function CalendarFilter({ base, params, months, regions, statuses = false, team = false, monthAll = 'Предстоящие', testId = 'calendar-filter' }: {
  base: string;
  params: Params;
  /** `ГГГГ-ММ` по возрастанию, с подписью. */
  months: [string, string][];
  regions: string[];
  statuses?: boolean;
  team?: boolean;
  monthAll?: string;
  testId?: string;
}) {
  const groups: FilterMenuGroup[] = [
    ...(months.length ? [{ label: 'Месяц', name: 'month', options: months, all: monthAll }] : []),
    { label: 'Категория', name: 'category', options: CATEGORY_OPTIONS },
    ...(team ? [] : [{ label: 'Команда', name: 'division', options: DIVISION_OPTIONS }]),
    { label: 'Возраст', name: 'age', options: AGE_OPTIONS },
    ...(regions.length ? [{ label: 'Регион', name: 'region', options: regions.map((r): [string, string] => [r, r]) }] : []),
    ...(statuses ? [{ label: 'Статус', name: 'status', options: STATUS_OPTIONS }] : []),
  ];
  return <SiteFilterMenu groups={groups} base={base} params={params} testId={testId} />;
}
