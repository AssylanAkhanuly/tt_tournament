/* Кабинет Оргкомитета ЕЛНТ. Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { LeagueOfficeView } from '@/views/league';

export const metadata: Metadata = { title: 'Взносы — ЕЛНТ — ФНТ РК' };

export default function Page() {
  return <LeagueOfficeView tab="payments" />;
}
