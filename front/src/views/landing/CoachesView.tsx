/* «Тренеры» — `/coaches` ✳ (31.12.2026, просьба федерации; SITE.md «Тренеры»). Пока — тренерский состав сборных теми же карточками, что на
   `/teams`: остальных тренеров федерация ещё собирает. Один человек — одна карточка: тренер двух возрастов не повторяется. */

import { db } from '@/server/db/client';
import { nationalTeams } from '@/server/site/teams';

import { INNER } from './court/courtStyles';
import { EMPTY } from './landingStyles';
import { PageHero } from './PageHero';
import { PersonCard } from './PersonCard';
import { SiteFrame } from './SiteFrame';
import { ofCoach } from './teamPeople';

export async function CoachesView() {
  const teams = await nationalTeams(db(), 'main');
  const coaches = [...new Map(teams.flatMap((t) => t.coaches).map((c) => [c.id, c])).values()].map(ofCoach);
  return (
    <SiteFrame testId="site-coaches">
      <PageHero title="Тренеры" />
      <div className={`${INNER} pt-9 md:pt-14`}>
        {coaches.length
          ? <ul className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-6 p-0 md:grid-cols-3 md:gap-x-4 md:gap-y-9 lg:grid-cols-4">{coaches.map((p) => <PersonCard key={p.id} p={p} tone="coach" testId="coach-card" />)}</ul>
          : <p className={EMPTY} data-testid="coaches-empty">Состав не объявлен</p>}
      </div>
    </SiteFrame>
  );
}
