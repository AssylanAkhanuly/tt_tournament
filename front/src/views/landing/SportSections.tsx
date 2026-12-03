import type { SportBlock } from '@/server/site/sportBlock';

import { CompetitionsSection } from './CompetitionsSection';
import { RatingLeaders } from './RatingLeaders';
import { TeamsSection } from './TeamsSection';

/* Спортивные блоки главной ✳ (03.12.2026, «ТЗ новый сайт» §4): соревнования (ближайшие, международные,
   завершённые), «Сборные команды РК» со «Спортивными мероприятиями» (как у ttfrk.kz), рейтинг игроков. Данные —
   `server/site/sportBlock.ts`. */

export function SportSections({ data }: { data: SportBlock }) {
  return (
    <>
      <CompetitionsSection upcoming={data.upcoming} recent={data.recent} international={data.international} />
      <TeamsSection squads={data.squads} events={data.events} />
      <RatingLeaders men={data.leaders.men} women={data.leaders.women} />
    </>
  );
}
