/* Кабинет менеджеров-наблюдателей ✳ (30.11.2026, роли 3–4): «Обзор». Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { ManagerOverviewView } from '@/views/manager';

export const metadata: Metadata = { title: 'Обзор — ФНТ РК' };

export default function Page() {
  return <ManagerOverviewView />;
}
