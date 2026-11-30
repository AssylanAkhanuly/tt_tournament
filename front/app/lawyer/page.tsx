/* Кабинет юриста ✳ (30.11.2026, роль 25): «Шаблоны». Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { LawyerTemplatesView } from '@/views/lawyer';

export const metadata: Metadata = { title: 'Шаблоны документов — ФНТ РК' };

export default function Page() {
  return <LawyerTemplatesView />;
}
