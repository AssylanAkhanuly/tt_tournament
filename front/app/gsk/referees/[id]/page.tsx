/* Карточка судьи у председателя ГСК ✳ (30.11.2026, flows/05 Э5.12). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { RefereeCardView } from '@/views/gsk-referees';

export const metadata: Metadata = { title: 'Карточка судьи — ФНТ РК' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RefereeCardView id={id} />;
}
