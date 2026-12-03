/* «Партнёры» сайта — по категориям ТЗ ✳ (03.12.2026, SITE.md). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';

import { AdminPartnersView } from '@/views/dashboard/AdminSiteLists';

export const metadata: Metadata = { title: 'Партнёры — ФНТ РК' };

export default function Page() {
  return <AdminPartnersView />;
}
