/* Кабинет судьи: «Журнал начислений» ✳ (08.12.2026) — своей страницей, вход — плитка в профиле. */

import type { Metadata } from 'next';
import { RefereeJournalView } from '@/views/referee';

export const metadata: Metadata = { title: 'Журнал начислений — ФНТ РК' };

export default function Page() {
  return <RefereeJournalView />;
}
