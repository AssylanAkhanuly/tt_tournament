/* «Турниры» спортсмена ✳ (13.12.2026, просьба владельца продукта): вкладка нижней панели, вид — образец «Matches».
   Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { PlayerPlayedView } from '@/views/national';

export const metadata: Metadata = { title: 'Турниры — ФНТ РК' };

export default function Page() {
  return <PlayerPlayedView />;
}
