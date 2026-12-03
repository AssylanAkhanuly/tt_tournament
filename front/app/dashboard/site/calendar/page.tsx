/* «Календарь сайта» администратора федерации ✳ (03.12.2026, SITE.md). Маршрут тонкий: композиция во `views`.
   Suspense — экран читает вид из адреса (`?view=tournaments`). */

import type { Metadata } from 'next';
import { Suspense } from 'react';

import { AdminSiteCalendarView } from '@/views/dashboard/AdminSiteCalendarView';

export const metadata: Metadata = { title: 'Календарь сайта — ФНТ РК' };

export default function SiteCalendarPage() {
  return (
    <Suspense>
      <AdminSiteCalendarView />
    </Suspense>
  );
}
