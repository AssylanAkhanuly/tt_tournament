/* Регистрация спортсмена (Э0.5). Маршрут тонкий: композиция во `views`. Страница открыта без входа. */

import type { Metadata } from 'next';

import { RegisterView } from '@/views/access';

export const metadata: Metadata = { title: 'Регистрация спортсмена — ФНТ РК' };

export default function RegisterPage() {
  return <RegisterView as="player" />;
}
