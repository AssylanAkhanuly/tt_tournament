import type { ReactNode } from 'react';

import { siteChromeData } from '@/server/site/chrome';
import { GuestSiteFrame } from '@/views/landing/GuestSiteFrame';

/* Публичный рейтинг в рамке сайта ✳ (03.12.2026, SITE.md «Соревнования, календарь, результаты, сборные»): гость
   видит лист и карточку спортсмена в шапке и подвале сайта, председатель ГСК — в своём кабинете (с `/rating` его
   уводит на `/gsk`). Маршрут не в группе `(site)`: там рамка была бы и у председателя. */

export default async function RatingLayout({ children }: { children: ReactNode }) {
  return <GuestSiteFrame chrome={await siteChromeData()}>{children}</GuestSiteFrame>;
}
