/* Кабинет тренера клуба ✳ (30.11.2026, роль 24): «Мои команды». Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { ClubCoachView } from '@/views/club-coach';

export const metadata: Metadata = { title: 'Мои команды — ФНТ РК' };

export default function Page() {
  return <ClubCoachView />;
}
