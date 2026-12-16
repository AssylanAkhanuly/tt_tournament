import Link from 'next/link';

import { PageHero } from './PageHero';
import { PILL, PILL_OFF_DARK, PILL_ON_DARK } from './SiteFrame';

/* Шапка раздела «Рейтинг» сайта ✳ (12.12.2026, просьба владельца продукта: «рейтинг судей — тоже»): общий заголовок
   страниц и таблетки «Спортсмены · Судьи» — `/rating` и `/rating/referees`. ✳ 16.12.2026 — тёмные, как у календаря. */

const TABS = [['players', '/rating', 'Спортсмены'], ['referees', '/rating/referees', 'Судьи']] as const;

export function RatingHero({ active }: { active: (typeof TABS)[number][0] }) {
  return (
    <PageHero title="Рейтинг" dark>
      <nav aria-label="Рейтинг" className="flex gap-2">
        {TABS.map(([key, href, label]) => (
          <Link key={key} href={href} aria-current={active === key ? 'page' : undefined} className={`${PILL} ${active === key ? PILL_ON_DARK : PILL_OFF_DARK}`} data-testid="rating-tab" data-value={key}>
            {label}
          </Link>
        ))}
      </nav>
    </PageHero>
  );
}
