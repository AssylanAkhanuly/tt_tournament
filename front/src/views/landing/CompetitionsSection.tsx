import { Chip } from '@heroui/react';
import { MapPin } from 'lucide-react';
import Link from 'next/link';

import { KindBadge, type TournamentCategory } from '@/entities/tournament';
import type { LandingTournament } from '@/server/site/sportBlock';

import { dateRange, dateTile } from './format';

/* «Ближайшие соревнования» карточками и под ними завершённые строками. Карточка и строка ведут на страницу
   соревнования для гостя `/competitions/<id>` ✳ (30.11.2026); отменённый — с отметкой «Отменён». */

const DISPLAY = 'font-[family-name:var(--font-poster)] uppercase';
const NUM = 'font-[family-name:var(--font-jersey)] tabular-nums leading-none';

const category = (c: string | null) => (c === 'main' || c === 'league' || c === 'open' ? (c as TournamentCategory) : null);
const place = (t: LandingTournament) => [t.city, t.venue].filter(Boolean).join(', ');

export function CompetitionsSection({ upcoming, recent }: { upcoming: LandingTournament[]; recent: LandingTournament[] }) {
  return (
    <section id="competitions" className="scroll-mt-16 bg-neutral-50" data-testid="site-competitions">
      <div className="mx-auto max-w-7xl px-4 py-16 md:px-8 md:py-24">
        <h2 className={`${DISPLAY} text-3xl font-bold text-brand-600 md:text-5xl`}>Ближайшие соревнования</h2>
        {upcoming.length ? (
          <ul className="list-none p-0 mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {upcoming.map((t) => <UpcomingCard key={t.id} t={t} />)}
          </ul>
        ) : (
          <p className="mt-10 border border-dashed border-neutral-300 bg-white px-6 py-10 text-center text-neutral-500" data-testid="upcoming-empty">
            Ближайших соревнований нет
          </p>
        )}
        {recent.length > 0 && (
          <>
            <h3 className="mt-16 text-sm font-semibold tracking-widest text-neutral-500 uppercase">Завершённые</h3>
            <ul className="list-none p-0 mt-4 divide-y divide-neutral-200 border-y border-neutral-200 bg-white">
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
          <KindBadge category={category(t.category)} />
        </div>
        <p className={'font-semibold leading-snug text-neutral-900 ' + (t.status === 'cancelled' ? 'line-through decoration-neutral-400' : '')}>{t.name}</p>
        <p className="text-sm text-neutral-500">{dateRange(t.startsOn, t.endsOn)}</p>
        {place(t) && (
          <p className="inline-flex items-center gap-1 text-sm text-neutral-500">
            <MapPin className="size-3.5 shrink-0" aria-hidden />
            {place(t)}
          </p>
        )}
      </div>
      </Link>
    </li>
  );
}
