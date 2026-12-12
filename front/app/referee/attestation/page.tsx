/* Кабинет судьи: «Аттестация» ✳ (08.12.2026, flows/00j Э0.14). */

import type { Metadata } from 'next';
import { RefereeAttestationView } from '@/views/referee';

export const metadata: Metadata = { title: 'Аттестация — ФНТ РК' };

export default function Page() {
  return <RefereeAttestationView />;
}
