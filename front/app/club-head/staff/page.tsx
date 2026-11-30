/* Руководитель клуба: «Сотрудники». Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ClubHeadStaffView } from '@/views/club-head';

export const metadata: Metadata = { title: 'Сотрудники — ФНТ РК' };

export default function Page() {
  return <Suspense><ClubHeadStaffView /></Suspense>;
}
