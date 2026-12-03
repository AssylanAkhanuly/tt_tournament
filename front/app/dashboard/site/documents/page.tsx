/* «Документы» сайта в кабинете администратора федерации ✳ (03.12.2026, SITE.md «Документы и галерея»). */

import type { Metadata } from 'next';

import { AdminDocumentsView } from '@/views/dashboard/AdminDocumentsViews';

export const metadata: Metadata = { title: 'Документы сайта — ФНТ РК' };

export default function SiteDocumentsPage() {
  return <AdminDocumentsView />;
}
