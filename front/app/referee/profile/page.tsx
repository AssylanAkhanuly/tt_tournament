/* Кабинет судьи: своя карточка ✳ (30.11.2026, flows/00j Э0.8). */

import type { Metadata } from 'next';
import { RefereeProfileView } from '@/views/referee';

export const metadata: Metadata = { title: 'Профиль судьи — ФНТ РК' };

export default function Page() {
  return <RefereeProfileView />;
}
