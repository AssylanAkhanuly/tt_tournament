/* Счёт встречи Лиги со стола. Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { LeagueScoringView } from '@/views/referee';

export const metadata: Metadata = { title: 'Счёт встречи — Лига — Судья — ФНТ РК' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <LeagueScoringView matchId={(await params).id} />;
}
