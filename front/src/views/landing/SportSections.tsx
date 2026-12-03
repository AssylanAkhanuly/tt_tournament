import type { SportBlock } from '@/server/site/sportBlock';

import { CompetitionsSection } from './CompetitionsSection';
import { RatingLeaders } from './RatingLeaders';

/* Спортивные блоки главной ✳ (03.12.2026, «ТЗ новый сайт» §4): ближайшие и международные соревнования,
   национальная сборная, рейтинг игроков. Данные — `server/site/sportBlock.ts`. */

export function SportSections({ data }: { data: SportBlock }) {
  return (
    <>
      <CompetitionsSection upcoming={data.upcoming} recent={data.recent} />
      <RatingLeaders men={data.leaders.men} women={data.leaders.women} />
    </>
  );
}
