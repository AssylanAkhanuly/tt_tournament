/* «Тренеры» — `/coaches` ✳ (31.12.2026, просьба федерации; SITE.md «Тренеры»): карточки, заведённые в кабинете («Сайт» → «Тренеры»), и за
   ними — тренеры сборных по ролям платформы. Один человек — одна карточка: заведённая важнее. */

import { db } from '@/server/db/client';
import { publishedCoaches } from '@/server/site/coaches';
import { nationalTeams } from '@/server/site/teams';
import { T } from '@/shared/i18n/Site';

import { INNER } from './court/courtStyles';
import { EMPTY } from './landingStyles';
import { PageHero } from './PageHero';
import { PersonCard } from './PersonCard';
import { SiteFrame } from './SiteFrame';
import { ofCoach, type Person } from './teamPeople';

export async function CoachesView() {
  const [own, teams] = await Promise.all([publishedCoaches(db()), nationalTeams(db(), 'main')]);
  const byName = new Map<string, Person>();
  for (const c of own) byName.set(c.name, ofCoach({ id: c.id, name: c.name, role: c.position, photo: c.photo, figure: null }));
  for (const c of teams.flatMap((t) => t.coaches)) if (!byName.has(c.name)) byName.set(c.name, ofCoach(c));
  const coaches = [...byName.values()];
  return (
    <SiteFrame testId="site-coaches">
      <PageHero title="Тренеры" />
      <div className={`${INNER} pt-9 md:pt-14`}>
        {coaches.length
          ? <ul className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-6 p-0 md:grid-cols-3 md:gap-x-4 md:gap-y-9 lg:grid-cols-4">{coaches.map((p) => <PersonCard key={p.id} p={p} tone="coach" testId="coach-card" />)}</ul>
          : <p className={EMPTY} data-testid="coaches-empty"><T>Состав не объявлен</T></p>}
      </div>
    </SiteFrame>
  );
}
