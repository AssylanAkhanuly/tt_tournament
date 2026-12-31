/* «Соревнования» — `/competitions` ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел соревнования»: список, фильтры по датам,
   категориям и возрастным группам, состояние, поиск; SITE.md). Данные — `server/site/calendar.ts`: опубликованные турниры;
   отбор считает сервер по адресу. Под снимком — поиск и «Фильтр» с месяцами (`?month=`) ✳
   21.12.2026, просьба владельца продукта: длинная полоса месяцев снята; ✳ 24.12.2026 в «Фильтре» и категория, команда,
   возраст, регион, статус — по структуре сайта федерации («Фильтрация по датам, категориям, возрастным группам, регионам»).
   ✳ 20.12.2026 — новый вид сайта: карточки главной (`EventCard`) по месяцам. */

import { hallPhoto } from '@/shared/lib/hallPhoto';
import type { CalendarItem } from '@/server/site/calendarModel';
import { DIVISION_SPORT, isDivision } from '@/shared/lib/divisions';
import { T } from '@/shared/i18n/Site';

import { CalendarFilter } from './CalendarMonths';
import { byMonth, monthLabel, noteOf, type Params } from './calendarParts';
import { EventCard, type EventState } from './court/EventCard';
import { INNER } from './court/courtStyles';
import { EMPTY } from './landingStyles';
import { HeroSearch, PageHero, Toolbar } from './PageHero';
import { HEADING, SiteFrame } from './SiteFrame';

const BASE = '/competitions';

export const stateOf = (i: Pick<CalendarItem, 'cancelled' | 'status'>): EventState => (i.cancelled ? 'cancelled' : i.status === 'live' ? 'live' : i.status === 'finished' ? 'finished' : 'upcoming');

export function CompetitionsListView({ items, params, month: picked, regions }: { items: CalendarItem[]; params: Params; month?: string; regions: string[] }) {
  const all = byMonth(items);
  const dated = all.filter(([ym]) => ym);
  // Месяца без соревнований в отборе нет — тогда показано всё.
  const month = picked && dated.some(([ym]) => ym === picked) ? picked : undefined;
  const months = month ? all.filter(([ym]) => ym === month) : all;
  const filtered = Object.values(params).some(Boolean);
  return (
    <SiteFrame testId="site-competitions-list">
      <PageHero title="Соревнования" note={isDivision(params.division) ? <span data-testid="competitions-team"><T>{DIVISION_SPORT[params.division]}</T></span> : undefined} />
      <Toolbar>
        <HeroSearch action={BASE} q={params.q ?? ''} placeholder="Название соревнования" testId="competitions-search" keep={{ ...params, q: undefined, page: undefined, month }} />
        <CalendarFilter
          base={BASE}
          params={{ ...params, month }}
          months={dated.length > 1 || month ? dated.map(([ym, rows]) => [ym, `${monthLabel(ym)} · ${rows.length}`]) : []}
          regions={regions}
          statuses
          monthAll="Все"
          testId="competitions-filter"
        />
      </Toolbar>
      <div className={`${INNER} pt-2.5`}>
        {items.length ? (
          <div className="flex flex-col gap-14 pt-9 md:gap-20 md:pt-14">
            {months.map(([ym, rows]) => (
              <section key={ym || 'none'} data-testid="competitions-month" data-month={ym}>
                <h2 className={`${HEADING} m-0 mb-5 md:mb-8`}><T>{ym ? monthLabel(ym) : 'Дата уточняется'}</T></h2>
                <ul className="m-0 grid list-none gap-x-4 gap-y-10 p-0 sm:grid-cols-2 lg:grid-cols-4">
                  {rows.map((i) => (
                    <li key={i.key}>
                      <EventCard compact href={i.href!} title={i.title} from={i.startsOn} to={i.endsOn} photo={hallPhoto(i.id)} state={stateOf(i)} testId="competition-row" category={i.category} note={noteOf(i)} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <p className={`${EMPTY} mt-6`} data-testid="competitions-empty"><T>{filtered ? 'По отбору соревнований нет' : 'Соревнований нет'}</T></p>
        )}
      </div>
    </SiteFrame>
  );
}
