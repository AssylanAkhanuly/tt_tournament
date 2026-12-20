/* Кабинет спортсмена: своя регистрация ✳ (20.12.2026). */

import type { Metadata } from 'next';

import { PlayerRegistrationView } from '@/views/national';

export const metadata: Metadata = { title: 'Регистрация — ФНТ РК' };

export default function Page() {
  return <PlayerRegistrationView />;
}
