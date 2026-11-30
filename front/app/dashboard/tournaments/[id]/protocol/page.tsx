/* Турнир, вкладка «Протокол» ✳ (01.12.2026): закрытый главным судьёй протокол. Маршрут тонкий. */

import type { Metadata } from 'next';
import { AdminTournamentView } from '@/views/dashboard';

export const metadata: Metadata = { title: 'Результаты — турнир — ФНТ РК' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AdminTournamentView id={id} section="protocol" />;
}
