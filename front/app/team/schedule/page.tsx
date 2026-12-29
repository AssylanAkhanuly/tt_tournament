/* Кабинет команды: расписание встреч. Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { TeamScheduleView } from '@/views/team';

export const metadata: Metadata = { title: 'Расписание команды — ФНТ РК' };

export default function Page() {
  return <TeamScheduleView />;
}
