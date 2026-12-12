/* Кабинет старшего тренера региона ✳ (09.12.2026): «Спортсмены» — рейтинг-лист его региона. */

import type { Metadata } from 'next';
import { Suspense } from 'react';

import { CoachPlayersView } from '@/views/coach';

export const metadata: Metadata = { title: 'Спортсмены региона — ФНТ РК' };

export default function Page() {
  return (
    <Suspense>
      <CoachPlayersView />
    </Suspense>
  );
}
