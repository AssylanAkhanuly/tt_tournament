/* Турнир, раздел «Мой стол». Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { BrigadeTournamentView } from '@/views/brigade';

export const metadata: Metadata = { title: 'Мой стол — турнир — ФНТ РК' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BrigadeTournamentView who="secretary" id={id} section="my-table" />;
}
