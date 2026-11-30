/* «Новости» администратора федерации ✳ (30.11.2026, flows/01 Э1.8). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';

import { AdminNewsView } from '@/views/dashboard';

export const metadata: Metadata = { title: 'Новости — ФНТ РК' };

export default function NewsPage() {
  return <AdminNewsView />;
}
