/* Страница «Меню» ✳ (13.12.2026, просьба владельца продукта). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';

import { MenuView } from '@/views/workspace/MenuView';

export const metadata: Metadata = { title: 'Меню — ФНТ РК' };

export default function Page() {
  return <MenuView />;
}
