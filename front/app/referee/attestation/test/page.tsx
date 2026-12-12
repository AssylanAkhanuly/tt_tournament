/* Кабинет судьи: тест аттестации ✳ (08.12.2026, flows/00j Э0.14) — попытка своей страницей. */

import type { Metadata } from 'next';
import { RefereeAttestationTestView } from '@/views/referee';

export const metadata: Metadata = { title: 'Тест аттестации — ФНТ РК' };

export default function Page() {
  return <RefereeAttestationTestView />;
}
