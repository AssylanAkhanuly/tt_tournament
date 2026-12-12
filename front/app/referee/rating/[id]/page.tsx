/* Кабинет судьи: карточка рейтинга судьи ✳ (07.12.2026, TZ.md §7.2). */

import type { Metadata } from 'next';
import { RefereeRatingCardView } from '@/views/referee';

export const metadata: Metadata = { title: 'Рейтинг судьи — ФНТ РК' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RefereeRatingCardView id={id} />;
}
