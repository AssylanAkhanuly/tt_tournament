/* «Сборные» — `/teams` ✳ (03.12.2026, «ТЗ новый сайт» — «Сборные»: национальная, юношеская до 19, кадетская
   до 15; тренерский состав; карточка спортсмена — фото, ФИО, возраст, регион, рейтинг, достижения; SITE.md).
   Шапка — общая (`PageHero`), под заголовком таблетками сборные (`?team=junior`, по умолчанию национальная); ниже —
   три раздела каруселями: тренеры, мужчины, женщины (`TeamStage`, образец владельца продукта «Chelsea FC», 12.12.2026). Данные —
   `server/site/teams.ts`: только поля, названные ТЗ сайта. */

import Link from 'next/link';

import type { Team, TeamKey } from '@/server/site/teams';

import { PageHero } from './PageHero';
import { PILL, PILL_OFF, PILL_ON, SiteFrame } from './SiteFrame';
import { ofAthlete, ofCoach } from './teamPeople';
import { TeamStage } from './TeamStage';

const TABS: [TeamKey, string][] = [
  ['adult', 'Национальная'],
  ['junior', 'Юношеская (до 19)'],
  ['cadet', 'Кадетская (до 15)'],
];

export function TeamsView({ team }: { team: Team }) {
  const sections = [
    { title: 'Тренерский состав', tone: 'navy' as const, testId: 'team-coaches', itemTestId: 'team-coach', people: team.coaches.map(ofCoach) },
    { title: 'Мужчины', tone: 'teal' as const, testId: 'team-men', itemTestId: 'team-athlete', people: team.men.map(ofAthlete) },
    { title: 'Женщины', tone: 'violet' as const, testId: 'team-women', itemTestId: 'team-athlete', people: team.women.map(ofAthlete) },
  ];
  return (
    <SiteFrame testId="site-teams">
      <PageHero title="Сборные">
        <nav aria-label="Сборные" className="flex max-w-full gap-2 overflow-x-auto [scrollbar-width:none]">
          {TABS.map(([key, label]) => (
            <Link
              key={key}
              href={key === 'adult' ? '/teams' : `/teams?team=${key}`}
              scroll={false}
              aria-current={team.key === key ? 'page' : undefined}
              className={`${PILL} ${team.key === key ? PILL_ON : PILL_OFF}`}
              data-testid="team-tab"
              data-team={key}
            >
              {label}
            </Link>
          ))}
        </nav>
      </PageHero>
      <div data-testid="team" data-team={team.key}>
        {/* `key` — другая сборная открывается с первого, а не с места прежней. */}
        {sections.map(({ testId, ...s }) => s.people.length > 0 && <TeamStage key={team.key + testId} testId={testId} {...s} />)}
        {!team.men.length && !team.women.length && (
          <p className="m-0 px-6 py-24 text-center text-neutral-500" data-testid="team-empty">Состав не объявлен</p>
        )}
      </div>
    </SiteFrame>
  );
}
