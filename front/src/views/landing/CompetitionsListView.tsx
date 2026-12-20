/* «Соревнования» — `/competitions` ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел соревнования»: список, фильтры по датам,
   категориям и возрастным группам, состояние, поиск; SITE.md). Данные — `server/site/calendar.ts`: опубликованные турниры;
   отбор считает сервер по адресу. Под снимком — поиск и месяцы таблетками: нажатие — отбор `?month=`, а не прокрутка ✳
   (11.12.2026, просьба владельца продукта); прочие отборы сервер понимает только в адресе (`?status=`, `?category=`…).
   ✳ 20.12.2026 — новый вид сайта: карточки главной (`EventCard`) по месяцам. */

import Link from 'next/link';

import { AGE_BAND_LABEL, SITE_CATEGORY_LABEL, type CalendarItem } from '@/server/site/calendarModel';

import { byMonth, hallPhoto, hrefWith, monthLabel, whereOf, type Params } from './calendarParts';
import { CenterStrip } from './CenterStrip';
import { EventCard, type EventState } from './court/EventCard';
import { INNER } from './court/courtStyles';
import { EMPTY } from './landingStyles';
import { HeroSearch, PageHero, Toolbar } from './PageHero';
import { HEADING, PILL, PILL_OFF, PILL_ON, SiteFrame } from './SiteFrame';

const BASE = '/competitions';

export const stateOf = (i: Pick<CalendarItem, 'cancelled' | 'status'>): EventState => (i.cancelled ? 'cancelled' : i.status === 'live' ? 'live' : i.status === 'finished' ? 'finished' : 'upcoming');

function MonthPill({ label, count, on, href, value }: { label: string; count: number; on: boolean; href: string; value: string }) {
  return (
    <Link href={href} scroll={false} className={`${PILL} gap-2 ${on ? PILL_ON : PILL_OFF}`} aria-current={on ? 'true' : undefined} data-near={on && value ? '' : undefined} data-testid="competitions-month-tab" data-month={value}>
      {label}<span className="opacity-70 tabular-nums">{count}</span>
    </Link>
  );
}

export function CompetitionsListView({ items, params, month: picked }: { items: CalendarItem[]; params: Params; month?: string }) {
  const all = byMonth(items);
  const dated = all.filter(([ym]) => ym);
  // Месяца без соревнований в отборе нет — тогда показано всё.
  const month = picked && dated.some(([ym]) => ym === picked) ? picked : undefined;
  const months = month ? all.filter(([ym]) => ym === month) : all;
  const filtered = Object.values(params).some(Boolean);
  return (
    <SiteFrame testId="site-competitions-list">
      <PageHero title="Соревнования" />
      <Toolbar>
        <HeroSearch action={BASE} q={params.q ?? ''} placeholder="Название соревнования" testId="competitions-search" keep={{ ...params, q: undefined, page: undefined, month }} />
      </Toolbar>
      <div className={`${INNER} pt-2.5`}>
        {dated.length > 1 && (
          <CenterStrip label="Месяцы" current={month ?? ''} testId="competitions-months" first={<MonthPill label="Все" count={items.length} on={!month} href={hrefWith(BASE, params)} value="" />}>
            {dated.map(([ym, rows]) => <MonthPill key={ym} label={monthLabel(ym)} count={rows.length} on={ym === month} href={hrefWith(BASE, params, { month: ym })} value={ym} />)}
          </CenterStrip>
        )}
        {items.length ? (
          <div className="flex flex-col gap-14 pt-9 md:gap-20 md:pt-14">
            {months.map(([ym, rows]) => (
              <section key={ym || 'none'} data-testid="competitions-month" data-month={ym}>
                <h2 className={`${HEADING} m-0 mb-5 md:mb-8`}>{ym ? monthLabel(ym) : 'Дата уточняется'}</h2>
                <ul className="m-0 grid list-none gap-x-4 gap-y-10 p-0 sm:grid-cols-2 lg:grid-cols-4">
                  {rows.map((i) => (
                    <li key={i.key}>
                      <EventCard compact href={i.href} title={i.title} from={i.startsOn} to={i.endsOn} photo={hallPhoto(i.id)} state={stateOf(i)} testId="competition-row" category={i.category} note={[whereOf(i), SITE_CATEGORY_LABEL[i.category], i.ageBand && AGE_BAND_LABEL[i.ageBand]].filter(Boolean).join(' · ')} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <p className={`${EMPTY} mt-6`} data-testid="competitions-empty">{filtered ? 'По отбору соревнований нет' : 'Соревнований нет'}</p>
        )}
      </div>
    </SiteFrame>
  );
}
