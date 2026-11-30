/* Тренер клуба: карточка игрока (на чтение). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ClubCoachPlayerView } from '@/views/club-coach';

export const metadata: Metadata = { title: 'Игрок — ФНТ РК' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense><ClubCoachPlayerView id={id} /></Suspense>;
}
