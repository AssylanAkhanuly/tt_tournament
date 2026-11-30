/* Менеджеры-наблюдатели: рейтинг-лист на чтение. Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ManagerRatingView } from '@/views/manager';

export const metadata: Metadata = { title: 'Рейтинг — ФНТ РК' };

export default function Page() {
  return <Suspense><ManagerRatingView /></Suspense>;
}
