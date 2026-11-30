/* Кабинет спортсмена: «Изменение данных» ✳ (30.11.2026, flows/14 Э14.9). */

import type { Metadata } from 'next';
import { PlayerDataView } from '@/views/national';

export const metadata: Metadata = { title: 'Изменение данных — ФНТ РК' };

export default function Page() {
  return <PlayerDataView />;
}
