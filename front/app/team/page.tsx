/* Кабинет команды ЕЛНТ. Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { TeamsView } from '@/views/team';

export const metadata: Metadata = { title: 'Команды — ФНТ РК' };

export default function Page() {
  return <TeamsView />;
}
