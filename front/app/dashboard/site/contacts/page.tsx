/* «Контакты» сайта — адрес, телефоны, почта, карта, соцсети ✳ (03.12.2026, SITE.md). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';

import { AdminContactsView } from '@/views/dashboard/AdminSiteContacts';

export const metadata: Metadata = { title: 'Контакты — ФНТ РК' };

export default function Page() {
  return <AdminContactsView />;
}
