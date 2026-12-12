/* Кабинет экономиста ✳ (09.12.2026, роль 2): «Журнал платежей». */

import type { Metadata } from 'next';

import { EconomistJournalView } from '@/views/economist';

export const metadata: Metadata = { title: 'Журнал платежей — ФНТ РК' };

export default function Page() {
  return <EconomistJournalView />;
}
