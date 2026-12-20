/* Кабинет: добавить себе вторую роль ✳ (21.12.2026). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { Suspense } from 'react';

import { AddRoleView } from '@/views/access/AddRoleView';

export const metadata: Metadata = { title: 'Добавить роль — ФНТ РК' };

export default function Page() {
  return (
    <Suspense>
      <AddRoleView />
    </Suspense>
  );
}
