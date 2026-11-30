/* Кабинет спортсмена: «Аналитика» ✳ (30.11.2026, flows/14 Э14.6). */

import type { Metadata } from 'next';
import { PlayerAnalyticsView } from '@/views/national';

export const metadata: Metadata = { title: 'Аналитика — ФНТ РК' };

export default function Page() {
  return <PlayerAnalyticsView />;
}
