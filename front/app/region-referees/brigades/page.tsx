/* Председатель коллегии региона: «Наряды региона». Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { RegionBrigadesView } from '@/views/regional';

export const metadata: Metadata = { title: 'Наряды региона — ФНТ РК' };

export default function Page() {
  return <Suspense><RegionBrigadesView /></Suspense>;
}
