/* Кабинет спортсмена: «Взносы» ✳ (08.12.2026; FEES.md). */

import type { Metadata } from 'next';
import { PlayerFeesView } from '@/views/national';

export const metadata: Metadata = { title: 'Взносы — ФНТ РК' };

export default function Page() {
  return <PlayerFeesView />;
}
