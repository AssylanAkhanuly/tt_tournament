/* Кабинет судьи: «Рейтинг судей» ✳ (07.12.2026, TZ.md §7.2). */

import type { Metadata } from 'next';
import { RefereeRatingListView } from '@/views/referee';

export const metadata: Metadata = { title: 'Рейтинг судей — ФНТ РК' };

export default function Page() {
  return <RefereeRatingListView />;
}
