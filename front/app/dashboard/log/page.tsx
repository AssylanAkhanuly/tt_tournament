/* «Журнал действий» администратора федерации. Маршрут тонкий: композиция во `views`. Suspense — отбор
   по человеку приходит в адресе (`?person=`). */

import type { Metadata } from 'next';
import { Suspense } from 'react';

import { AdminLogView } from '@/views/dashboard';

export const metadata: Metadata = { title: 'Журнал действий — ФНТ РК' };

export default function LogPage() {
  return (
    <Suspense>
      <AdminLogView />
    </Suspense>
  );
}
