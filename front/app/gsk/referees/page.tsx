/* Реестр судей — раздел председателя ГСК ✳ (30.11.2026, flows/05 Э5.5). Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { RefereeRegistryView } from '@/views/gsk-referees';

export const metadata: Metadata = { title: 'Судьи — ФНТ РК' };

export default function Page() {
  return <RefereeRegistryView />;
}
