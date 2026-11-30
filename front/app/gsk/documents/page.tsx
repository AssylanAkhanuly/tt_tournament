/* Документы на проверке — раздел председателя ГСК ✳ (30.11.2026, flows/05 Э5.6). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { RefereeDocumentsView } from '@/views/gsk-referees';

export const metadata: Metadata = { title: 'Документы судей — ФНТ РК' };

export default function Page() {
  return <RefereeDocumentsView />;
}
