/* Кабинет спортсмена: «Мой матч» ✳ (30.11.2026, flows/14 Э14.5). */

import type { Metadata } from 'next';
import { PlayerMatchView } from '@/views/national';

export const metadata: Metadata = { title: 'Мой матч — ФНТ РК' };

export default function Page() {
  return <PlayerMatchView />;
}
