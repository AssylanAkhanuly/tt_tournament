/* Тренер клуба: состав команды. Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { ClubCoachTeamView } from '@/views/club-coach';

export const metadata: Metadata = { title: 'Команда — ФНТ РК' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ClubCoachTeamView id={id} />;
}
