/* Руководитель клуба: «Команды». Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ClubHeadTeamsView } from '@/views/club-head';

export const metadata: Metadata = { title: 'Команды — ФНТ РК' };

export default function Page() {
  return <Suspense><ClubHeadTeamsView /></Suspense>;
}
