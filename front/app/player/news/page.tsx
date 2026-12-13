/* «Новости» спортсмена ✳ (13.12.2026, просьба владельца продукта): вкладка нижней панели, лента сайта карточками.
   Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { PlayerNewsView } from '@/views/national';

export const metadata: Metadata = { title: 'Новости — ФНТ РК' };

export default function Page() {
  return <PlayerNewsView />;
}
