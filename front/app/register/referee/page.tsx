/* Регистрация судьи (Э0.7). Маршрут тонкий: композиция во `views`. Страница открыта без входа. */

import type { Metadata } from 'next';

import { RegisterView } from '@/views/access';

export const metadata: Metadata = { title: 'Регистрация судьи — ФНТ РК' };

export default function RegisterRefereePage() {
  return <RegisterView as="referee" />;
}
