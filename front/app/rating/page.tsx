/* Рейтинг игроков — публичная страница (ТЗ §3, экран Э0.4).
   Маршрут тонкий: композиция во `views`. Suspense — потому что лист читает
   выпуск из адреса (`?edition=`), а без границы Next не соберёт страницу. */

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RatingHero } from '@/views/landing/RatingHero';
import { SiteFrame } from '@/views/landing/SiteFrame';
import { RatingListView } from '@/views/rating';

export const metadata: Metadata = {
  title: 'Рейтинг игроков — ФНТ РК',
  description:
    'Национальный рейтинг спортсменов Республики Казахстан по настольному теннису: таблица с фильтрами по полу, возрасту и региону, карточка спортсмена с историей начислений.',
};

export default function RatingPage() {
  return (
    <SiteFrame testId="site-rating" dark>
      <RatingHero active="players" />
      <Suspense>
        <RatingListView />
      </Suspense>
    </SiteFrame>
  );
}
