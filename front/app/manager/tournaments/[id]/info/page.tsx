/* Турнир у наблюдателя, «Сведения» — только смотреть. Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ManagerTournamentView } from '@/views/manager';

export const metadata: Metadata = { title: 'Сведения — турнир — ФНТ РК' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense><ManagerTournamentView id={id} section="info" /></Suspense>;
}
