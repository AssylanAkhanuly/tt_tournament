/* Кабинет судьи: «История судейства» ✳ (08.12.2026) — своей страницей, вход — плитка в профиле. */

import type { Metadata } from 'next';
import { RefereeHistoryView } from '@/views/referee';

export const metadata: Metadata = { title: 'История судейства — ФНТ РК' };

export default function Page() {
  return <RefereeHistoryView />;
}
