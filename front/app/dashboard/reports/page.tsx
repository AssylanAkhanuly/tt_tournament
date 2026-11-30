/* «Рапорты» администратора федерации — рапорты на командирование, ушедшие в федерацию, и сводный рапорт.
   Маршрут тонкий: композиция во `views`. Suspense — вид приходит в адресе (`?view=summary`). */

import type { Metadata } from 'next';
import { Suspense } from 'react';

import { AdminReportsView } from '@/views/dashboard';

export const metadata: Metadata = { title: 'Рапорты — ФНТ РК' };

export default function ReportsPage() {
  return (
    <Suspense>
      <AdminReportsView />
    </Suspense>
  );
}
