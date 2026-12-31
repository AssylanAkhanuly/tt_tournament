import type { Metadata } from 'next';

import { db } from '@/server/db/client';
import { localToday } from '@/server/http/drf';
import { PUBLISHED_RATING, PUBLISHED_YEAR } from '@/server/referees/publishedRating';
import { ratingList } from '@/server/referees/ratingData';
import { PageHero } from '@/views/landing/PageHero';
import { SiteFrame } from '@/views/landing/SiteFrame';
import { RefereeRatingView } from '@/views/landing/RefereeRatingView';

/* Рейтинг судей на сайте ✳ (12.12.2026, просьба владельца продукта; REFEREES.md «Рейтинг судей»). Наружу — только поля
   ниже: слагаемые, журнал и число документов на проверке сюда не передаются. */

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Рейтинг судей — ФНТ РК', description: 'Рейтинг судей по настольному теннису Республики Казахстан: место, регион, категория.' };

/** Положение действует с 2026 года — раньше рейтинга нет. */
const SINCE = 2026;

/** Поля для сайта; за год, опубликованный федерацией, — её список, от платформы только фото того же судьи. */
async function publicRows(year: number) {
  const own = (await ratingList(db(), year)).map(({ id, name, avatar, region, category, total, place }) => ({ id, name, avatar, region, category: category as string | null, total, place }));
  if (year !== PUBLISHED_YEAR) return own;
  const photo = new Map(own.map((r) => [r.name, r.avatar]));
  return PUBLISHED_RATING.map(([place, name, region, category, total]) => ({ id: `published-${place}`, name, avatar: photo.get(name) ?? null, region, category, total, place }));
}

export default async function RefereeRatingPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const current = Number(localToday().slice(0, 4));
  const asked = Number((await searchParams).year);
  const chosen = Number.isInteger(asked) && asked >= SINCE && asked <= current ? asked : null;
  const years = [current, current - 1, current - 2].filter((y) => y >= SINCE);
  let year = chosen ?? current;
  let rows = await publicRows(year);
  // Год не выбран, а в этом году в зачёте ещё никого — прошлый.
  if (chosen === null && year > SINCE && !rows.some((r) => r.place !== null)) rows = await publicRows(--year);
  return (
    <SiteFrame testId="site-referee-rating">
      <PageHero title="Рейтинг" />
      <RefereeRatingView rows={rows} year={year} years={years} />
    </SiteFrame>
  );
}
