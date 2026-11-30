/* Менеджеры-наблюдатели: «Календарь» (вид — `?view=`). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ManagerCalendarView } from '@/views/manager';

export const metadata: Metadata = { title: 'Календарь — ФНТ РК' };

export default function Page() {
  return <Suspense><ManagerCalendarView /></Suspense>;
}
