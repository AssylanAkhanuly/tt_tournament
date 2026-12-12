/* Рейтинг судей — раздел председателя ГСК ✳ (07.12.2026, TZ.md §7.2, flows/05 Э5.5). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { RefereeRatingView } from '@/views/gsk-referees';

export const metadata: Metadata = { title: 'Рейтинг судей — ФНТ РК' };

export default function Page() {
  return <RefereeRatingView />;
}
