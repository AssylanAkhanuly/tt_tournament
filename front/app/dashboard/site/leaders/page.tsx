/* «Руководство» сайта — карточки руководства федерации ✳ (03.12.2026, SITE.md). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';

import { AdminLeadersView } from '@/views/dashboard/AdminSiteLists';

export const metadata: Metadata = { title: 'Руководство — ФНТ РК' };

export default function Page() {
  return <AdminLeadersView />;
}
