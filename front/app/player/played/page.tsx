/* Сыгранные турниры спортсмена ✳ (13.12.2026, просьба владельца продукта): строка «Мой профиль» на «Меню».
   Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { PlayerPlayedView } from '@/views/national';

export const metadata: Metadata = { title: 'Сыгранные турниры — ФНТ РК' };

export default function Page() {
  return <PlayerPlayedView />;
}
