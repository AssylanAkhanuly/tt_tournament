/* Кабинет спортсмена: свои команды ЕЛНТ ✳ (29.12.2026; LEAGUE.md). */

import type { Metadata } from 'next';
import { PlayerLeagueView } from '@/views/national';

export const metadata: Metadata = { title: 'Лига — ФНТ РК' };

export default function Page() {
  return <PlayerLeagueView />;
}
