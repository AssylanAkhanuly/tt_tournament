/* Кабинет экономиста ✳ (08.12.2026, роль 2): «Взносы». Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { Suspense } from 'react';

import { EconomistFeesView } from '@/views/economist';

export const metadata: Metadata = { title: 'Взносы спортсменов — ФНТ РК' };

export default function Page() {
  return (
    <Suspense>
      <EconomistFeesView />
    </Suspense>
  );
}
