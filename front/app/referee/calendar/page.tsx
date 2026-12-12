/* Кабинет судьи: «Календарь» ✳ (08.12.2026) — турниры, на которые можно подать заявку на судейство. */

import type { Metadata } from 'next';
import { RefereeCalendarView } from '@/views/referee';

export const metadata: Metadata = { title: 'Календарь — ФНТ РК' };

export default function Page() {
  return <RefereeCalendarView />;
}
