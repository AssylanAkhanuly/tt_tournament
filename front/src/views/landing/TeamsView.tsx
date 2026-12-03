/* «Сборные» — `/teams` ✳ (03.12.2026, «ТЗ новый сайт» — «Сборные»: национальная, юношеская до 19, кадетская
   до 15; тренерский состав; карточка спортсмена — фото, ФИО, возраст, регион, рейтинг, достижения; SITE.md).
   Сборная выбирается вкладкой (`?team=junior`), по умолчанию — национальная. Карточка ведёт в публичную карточку
   рейтинга `/rating/<id>`. Данные — `server/site/teams.ts`: только поля, названные ТЗ сайта. */

import Link from 'next/link';

import type { Team, TeamAthlete, TeamCoach, TeamKey } from '@/server/site/teams';
import { num2 } from '@/entities/rating/lib/format';
import { placeholderFigure } from '@/shared/lib/figure';

import { DISPLAY, NUM, SiteBand, SiteFrame } from './SiteFrame';

const TABS: [TeamKey, string][] = [
  ['adult', 'Национальная'],
  ['junior', 'Юношеская (до 19)'],
  ['cadet', 'Кадетская (до 15)'],
];

const MEDAL: Record<number, string> = { 1: 'bg-amber-400 text-amber-950', 2: 'bg-neutral-300 text-neutral-800', 3: 'bg-orange-400 text-orange-950' };

const years = (n: number) => {
  const d = n % 10;
  const dd = n % 100;
  return `${n} ${d === 1 && dd !== 11 ? 'год' : d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? 'года' : 'лет'}`;
};

function AthleteCard({ a }: { a: TeamAthlete }) {
  const [surname, ...rest] = a.name.split(/\s+/);
  const facts: [string, string][] = [
    ['Возраст', a.age === null ? '—' : years(a.age)],
    ['Регион', a.region || '—'],
    ['Рейтинг', a.rating === null ? '—' : num2(a.rating) + (a.listPlace ? ` · ${a.listPlace}-е место` : '')],
  ];
  return (
    <li className="flex" data-testid="team-athlete" data-athlete={a.name} data-squad={a.squad}>
      <Link href={`/rating/${a.id}`} className="group flex w-full flex-col border border-neutral-200 bg-white transition-colors hover:border-brand-400">
        <span className="relative block h-40 overflow-hidden sm:h-56 bg-[radial-gradient(ellipse_at_70%_10%,color-mix(in_srgb,var(--color-brand-500)_35%,transparent),transparent_60%),linear-gradient(160deg,var(--color-brand-950),var(--color-brand-600))]">
          {a.figure ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={a.figure} alt="" className="absolute bottom-0 left-1/2 h-[96%] w-auto max-w-none -translate-x-1/2 transition-transform duration-300 group-hover:scale-[1.03]" data-testid="team-athlete-photo" data-photo="figure" />
          ) : a.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={a.photo} alt="" className="absolute inset-0 size-full object-cover object-top" data-testid="team-athlete-photo" data-photo="photo" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={placeholderFigure(a.id, a.sex)} alt="" aria-hidden className="absolute bottom-0 left-1/2 h-[90%] w-auto max-w-none -translate-x-1/2 opacity-60" data-testid="team-athlete-photo" data-photo="none" />
          )}
          {a.listPlace && (
            <span className={`${NUM} pointer-events-none absolute top-2 right-3 text-6xl text-white/15 select-none`} aria-hidden>
              {a.listPlace}
            </span>
          )}
          {a.squad === 'extended' && <span className="absolute top-3 left-3 bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-white">Расширенный состав</span>}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-3 p-3 sm:p-4">
          <span className="flex flex-col">
            <span className={`${DISPLAY} text-xl leading-tight font-bold break-words text-brand-600 group-hover:text-brand-500 sm:text-2xl`} data-testid="team-athlete-surname">{surname}</span>
            <span className="text-[13px] text-neutral-800 sm:text-[15px]">{rest.join(' ')}</span>
          </span>
          <dl className="m-0 grid grid-cols-1 gap-x-4 gap-y-0.5 text-[12px] sm:grid-cols-[auto_1fr] sm:gap-y-1 sm:text-[13px]">
            {facts.map(([k, v]) => (
              <span key={k} className="contents">
                <dt className="text-neutral-500 max-sm:sr-only">{k}</dt>
                <dd className="m-0 font-medium text-neutral-900" data-testid={'team-fact-' + k}>{v}</dd>
              </span>
            ))}
          </dl>
          {a.achievements.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-1.5 border-t border-neutral-100 p-0 pt-3" data-testid="team-achievements">
              {a.achievements.slice(0, 3).map((x) => (
                <li key={x.tournamentId} className="flex items-start gap-2 text-[13px] leading-snug" data-testid="team-achievement" data-place={x.place}>
                  <span className={`${NUM} flex size-5 shrink-0 items-center justify-center text-[13px] ${MEDAL[x.place] ?? 'bg-neutral-100'}`}>{x.place}</span>
                  <span className="text-neutral-700">
                    {x.tournament}
                    {x.year && <span className="text-neutral-400"> · {x.year}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </span>
      </Link>
    </li>
  );
}

function Coach({ c }: { c: TeamCoach }) {
  const initials = c.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('');
  return (
    <li className="flex min-w-0 items-center gap-3" data-testid="team-coach">
      {c.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={c.photo} alt="" className="size-12 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white">{initials}</span>
      )}
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-semibold text-neutral-900">{c.name}</span>
        <span className="text-[13px] text-neutral-500">{c.role}</span>
      </span>
    </li>
  );
}

function Squad({ title, list, testId }: { title: string; list: TeamAthlete[]; testId: string }) {
  if (!list.length) return null;
  return (
    <section className="flex flex-col gap-5" data-testid={testId}>
      <h2 className={`${DISPLAY} m-0 text-2xl font-bold text-brand-600 md:text-3xl`}>{title}</h2>
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
        {list.map((a) => (
          <AthleteCard key={a.id} a={a} />
        ))}
      </ul>
    </section>
  );
}

export function TeamsView({ team }: { team: Team }) {
  return (
    <SiteFrame testId="site-teams">
      <SiteBand title="Сборные">
        <nav aria-label="Сборные" className="-mx-4 mt-2 flex gap-1 overflow-x-auto px-4 md:mx-0 md:px-0">
          {TABS.map(([key, label]) => (
            <Link
              key={key}
              href={key === 'adult' ? '/teams' : `/teams?team=${key}`}
              scroll={false}
              aria-current={team.key === key ? 'page' : undefined}
              className={'shrink-0 border-b-2 px-3 py-2 text-sm font-semibold whitespace-nowrap ' + (team.key === key ? 'border-brand-400 text-white' : 'border-transparent text-white/60 hover:text-white')}
              data-testid="team-tab"
              data-team={key}
            >
              {label}
            </Link>
          ))}
        </nav>
      </SiteBand>
      <div className="mx-auto flex max-w-7xl flex-col gap-14 px-4 py-10 md:px-8 md:py-14" data-testid="team" data-team={team.key}>
        {team.coaches.length > 0 && (
          <section className="flex flex-col gap-5" data-testid="team-coaches">
            <h2 className={`${DISPLAY} m-0 text-2xl font-bold text-brand-600 md:text-3xl`}>Тренерский состав</h2>
            <ul className="m-0 grid list-none gap-5 p-0 sm:grid-cols-2 lg:grid-cols-4">
              {team.coaches.map((c) => (
                <Coach key={c.id + c.role} c={c} />
              ))}
            </ul>
          </section>
        )}
        <Squad title="Мужчины" list={team.men} testId="team-men" />
        <Squad title="Женщины" list={team.women} testId="team-women" />
        {!team.men.length && !team.women.length && (
          <p className="border border-dashed border-neutral-300 px-6 py-10 text-center text-neutral-500" data-testid="team-empty">Состав не объявлен</p>
        )}
      </div>
    </SiteFrame>
  );
}
