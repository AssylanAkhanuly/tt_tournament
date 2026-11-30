/* Турнир, вкладка «Протокол» ✳ (01.12.2026): закрытый главным судьёй протокол. Маршрут тонкий. */

import type { Metadata } from 'next';
import { GskTournamentView } from '@/views/rating-calendar';

export const metadata: Metadata = { title: 'Результаты — турнир — ФНТ РК' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GskTournamentView id={id} section="protocol" />;
}
