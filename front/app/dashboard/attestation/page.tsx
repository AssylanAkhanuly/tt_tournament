/* «Аттестация» администратора федерации ✳ (08.12.2026). Маршрут тонкий: композиция во `views`. Suspense — вид из адреса. */

import type { Metadata } from 'next';
import { Suspense } from 'react';

import { AdminAttestationView } from '@/views/dashboard';

export const metadata: Metadata = { title: 'Аттестация судей — ФНТ РК' };

export default function Page() {
  return (
    <Suspense>
      <AdminAttestationView />
    </Suspense>
  );
}
