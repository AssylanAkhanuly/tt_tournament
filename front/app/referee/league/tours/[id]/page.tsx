/* Тур Лиги у главного судьи тура. Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { RefereeChiefTourView } from '@/views/referee';

export const metadata: Metadata = { title: 'Тур — Лига — Судья — ФНТ РК' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RefereeChiefTourView id={id} />;
}
