/* Кабинет технического специалиста ✳ (20.12.2026, роль 26). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';

import { TechnicianView } from '@/views/technician';

export const metadata: Metadata = { title: 'Регистрации спортсменов — ФНТ РК' };

export default function Page() {
  return <TechnicianView />;
}
