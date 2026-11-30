/* Турнир у наблюдателя, «Расписание» — только смотреть. Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ManagerTournamentView } from '@/views/manager';

export const metadata: Metadata = { title: 'Расписание — турнир — ФНТ РК' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense><ManagerTournamentView id={id} section="schedule" /></Suspense>;
}
