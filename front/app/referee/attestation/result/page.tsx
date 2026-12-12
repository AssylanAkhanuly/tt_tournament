/* Кабинет судьи: итог аттестации ✳ (08.12.2026, flows/00j Э0.14) — последняя попытка и разбор. */

import type { Metadata } from 'next';
import { RefereeAttestationResultView } from '@/views/referee';

export const metadata: Metadata = { title: 'Итог аттестации — ФНТ РК' };

export default function Page() {
  return <RefereeAttestationResultView />;
}
