/* Кабинет председателя судейской коллегии региона ✳ (30.11.2026, роль 15): «Судьи региона». Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RegionRefereesView } from '@/views/regional';

export const metadata: Metadata = { title: 'Судьи региона — ФНТ РК' };

export default function Page() {
  return <Suspense><RegionRefereesView /></Suspense>;
}
