/* Кабинет судьи: своя регистрация ✳ (21.12.2026). */

import type { Metadata } from 'next';

import { RefereeRegistrationView } from '@/views/referee';

export const metadata: Metadata = { title: 'Регистрация — ФНТ РК' };

export default function Page() {
  return <RefereeRegistrationView />;
}
