/* «Пользователи и роли» администратора федерации. Маршрут тонкий: композиция во `views`. Suspense —
   экран читает вид и открытую карточку из адреса (`?view=`, `?user=`). */

import type { Metadata } from 'next';
import { Suspense } from 'react';

import { AdminUsersView } from '@/views/dashboard';

export const metadata: Metadata = { title: 'Пользователи и роли — ФНТ РК' };

export default function UsersPage() {
  return (
    <Suspense>
      <AdminUsersView />
    </Suspense>
  );
}
