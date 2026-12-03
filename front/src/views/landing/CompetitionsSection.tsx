import { Chip } from '@heroui/react';
import { ArrowUpRight, MapPin } from 'lucide-react';
import Link from 'next/link';

import { SITE_CATEGORY_LABEL, type CalendarItem } from '@/server/site/calendarModel';
import type { LandingTournament } from '@/server/site/sportBlock';

import { dateRange, dateTile } from './format';
import { SectionHead } from './SectionHead';
import { NUM } from './SiteFrame';

/* «Соревнования» главной: ближайшие турниры карточками, рядом — «Международные соревнования» (события сайта
   категории «Международные», ТЗ сайта §4), под ними — завершённые строками с переходом в «Результаты». Карточка и
   строка ведут на страницу соревнования для гостя `/competitions/<id>` ✳ (30.11.2026); отменённый — с отметкой
   «Отменён». Категория на карточке — категория сайта ✳ (03.12.2026). */

const place = (t: LandingTournament) => [t.city, t.venue].filter(Boolean).join(', ');

export function CompetitionsSection({ upcoming, recent, international }: { upcoming: LandingTournament[]; recent: LandingTournament[]; international: CalendarItem[] }) {
  return (
    <section id="competitions" className="scroll-mt-16 bg-neutral-50" data-testid="site-competitions">
      <div className="mx-auto max-w-7xl px-4 py-16 md:px-8 md:py-24">
        <SectionHead title="Соревнования" href="/calendar" link="Календарь" testId="competitions-calendar" />
        <div className={'mt-10 grid gap-6 ' + (international.length ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : '')}>
          {upcoming.length ? (
            <ul className={'m-0 grid list-none content-start gap-4 p-0 sm:grid-cols-2 ' + (international.length ? '' : 'lg:grid-cols-3')}>
              {upcoming.map((t) => <UpcomingCard key={t.id} t={t} />)}
            </ul>
          ) : (
            <p className="m-0 border border-dashed border-neutral-300 bg-white px-6 py-10 text-center text-neutral-500" data-testid="upcoming-empty">
              Ближайших соревнований нет
            </p>
          )}
          {international.length > 0 && (
            <aside className="flex flex-col border-t-4 border-brand-500 bg-white p-5 md:p-6" data-testid="landing-international">
              <h3 className="m-0 text-sm font-bold tracking-widest text-brand-600 uppercase">Международные соревнования</h3>
              <ul className="m-0 mt-4 flex list-none flex-col divide-y divide-neutral-100 p-0">
                {international.map((i) => (
                  <li key={i.key} data-testid="international-row">
                    <a href={i.url || '/calendar?category=international'} target={i.url ? '_blank' : undefined} rel={i.url ? 'noreferrer' : undefined} className="group flex flex-col gap-0.5 py-3">
                      <span className="text-xs font-bold tracking-wide text-brand-500 uppercase">{dateRange(i.startsOn, i.endsOn)}</span>
                      <span className="inline-flex items-start gap-1 font-semibold leading-snug text-neutral-900 group-hover:text-brand-600">
                        {i.title}
                        {i.url && <ArrowUpRight className="mt-0.5 size-3.5 shrink-0 text-neutral-400" aria-hidden />}
                      </span>
                      {(i.place || i.region) && <span className="text-xs text-neutral-500">{[i.place, i.region].filter(Boolean).join(' · ')}</span>}
                    </a>
                  </li>
                ))}
              </ul>
            </aside>
          )}
        </div>
        {recent.length > 0 && (
          <>
            <div className="mt-16 flex items-baseline justify-between gap-4">
              <h3 className="m-0 text-sm font-semibold tracking-widest text-neutral-500 uppercase">Завершённые</h3>
              <Link href="/results" className="text-sm font-semibold text-brand-500 hover:text-brand-600" data-testid="competitions-results">
                Все результаты
              </Link>
            </div>
            <ul className="m-0 mt-4 list-none divide-y divide-neutral-200 border-y border-neutral-200 bg-white p-0">
              {recent.map((t) => (
                <li key={t.id} data-testid="recent-row">
                  <Link href={`/competitions/${t.id}`} className="flex flex-col gap-1 px-4 py-4 hover:bg-brand-50 md:flex-row md:items-center md:gap-6 md:px-6">
                    <span className="w-56 shrink-0 text-sm text-neutral-500">{dateRange(t.startsOn, t.endsOn)}</span>
                    <span className="flex-1 font-semibold text-neutral-900">{t.name}</span>
                    {place(t) && <span className="text-sm text-neutral-500">{place(t)}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

function UpcomingCard({ t }: { t: LandingTournament }) {
  const tile = dateTile(t.startsOn);
  return (
    <li className="flex" data-testid="upcoming-card" data-status={t.status}>
      <Link href={`/competitions/${t.id}`} className="flex w-full gap-5 border border-neutral-200 bg-white p-5 transition-colors hover:border-brand-400 md:p-6">
        <div className={'flex w-16 shrink-0 flex-col items-center justify-center py-3 text-white ' + (t.status === 'cancelled' ? 'bg-neutral-400' : 'bg-brand-600')}>
          {tile ? (
            <>
              <span className={`${NUM} text-4xl`}>{tile.day}</span>
              <span className="text-xs tracking-wider uppercase">{tile.month}</span>
            </>
          ) : (
            <span className="text-xs">—</span>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {t.status === 'in_progress' && (
              <Chip size="sm" color="danger" variant="soft" data-testid="upcoming-live">Идёт</Chip>
            )}
            {t.status === 'cancelled' && (
              <Chip size="sm" color="default" variant="soft" data-testid="upcoming-cancelled">Отменён</Chip>
            )}
            <span className="bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-brand-700 uppercase" data-testid="upcoming-category">
              {SITE_CATEGORY_LABEL[t.siteCategory]}
            </span>
          </div>
          <p className={'m-0 font-semibold leading-snug text-neutral-900 ' + (t.status === 'cancelled' ? 'line-through decoration-neutral-400' : '')}>{t.name}</p>
          <p className="m-0 text-sm text-neutral-500">{dateRange(t.startsOn, t.endsOn)}</p>
          {place(t) && (
            <p className="m-0 inline-flex items-center gap-1 text-sm text-neutral-500">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              {place(t)}
            </p>
          )}
        </div>
      </Link>
    </li>
  );
}
