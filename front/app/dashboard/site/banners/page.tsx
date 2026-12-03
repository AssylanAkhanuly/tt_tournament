/* «Баннер» — главный баннер сайта ✳ (03.12.2026, SITE.md). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';

import { AdminBannersView } from '@/views/dashboard/AdminSiteLists';

export const metadata: Metadata = { title: 'Баннер — ФНТ РК' };

export default function Page() {
  return <AdminBannersView />;
}
