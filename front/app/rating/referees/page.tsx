import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { localToday } from '@/server/http/drf';
import { ratingList } from '@/server/referees/ratingData';
import { RatingHero } from '@/views/landing/RatingHero';
import { SiteFrame } from '@/views/landing/SiteFrame';
import { RefereeRatingView } from '@/views/landing/RefereeRatingView';

/* Рейтинг судей на сайте ✳ (12.12.2026, просьба владельца продукта; REFEREES.md «Рейтинг судей»). Наружу — только поля
   ниже: слагаемые, журнал и число документов на проверке сюда не передаются. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Рейтинг судей — ФНТ РК', description: 'Рейтинг судей по настольному теннису Республики Казахстан: место, регион, категория.' };

/** Положение действует с 2026 года — раньше рейтинга нет. */
const SINCE = 2026;

export default async function RefereeRatingPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const current = Number(localToday().slice(0, 4));
  const asked = Number((await searchParams).year);
  const year = Number.isInteger(asked) && asked >= SINCE && asked <= current ? asked : current;
  const years = [current, current - 1, current - 2].filter((y) => y >= SINCE);
  const rows = (await ratingList(db(), year)).map(({ id, name, avatar, region, category, total, place }) => ({ id, name, avatar, region, category, total, place }));
  return (
    <SiteFrame testId="site-referee-rating" dark>
      <RatingHero active="referees" />
      <RefereeRatingView rows={rows} year={year} years={years} />
    </SiteFrame>
  );
}
