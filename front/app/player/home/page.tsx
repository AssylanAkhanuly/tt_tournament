/* Кабинет спортсмена: главная ✳ (30.11.2026). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { PlayerHomeView } from '@/views/national';

export const metadata: Metadata = { title: 'Главная — ФНТ РК' };

export default function Page() {
  return <PlayerHomeView />;
}
