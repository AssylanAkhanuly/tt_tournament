/* Кабинет экономиста: взносы команд ЕЛНТ. Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { EconomistLeagueView } from '@/views/economist';

export const metadata: Metadata = { title: 'Взносы лиги — ФНТ РК' };

export default function Page() {
  return <EconomistLeagueView />;
}
