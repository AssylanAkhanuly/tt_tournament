/* «Обращения» — письма с формы обратной связи сайта ✳ (03.12.2026, SITE.md). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';

import { AdminFeedbackView } from '@/views/dashboard/AdminSiteContacts';

export const metadata: Metadata = { title: 'Обращения — ФНТ РК' };

export default function Page() {
  return <AdminFeedbackView />;
}
