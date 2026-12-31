/* «Тренеры» сайта — карточки тренеров ✳ (31.12.2026, SITE.md «Тренеры»). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';

import { AdminCoachesView } from '@/views/dashboard/AdminSiteLists';

export const metadata: Metadata = { title: 'Тренеры — ФНТ РК' };

export default function Page() {
  return <AdminCoachesView />;
}
