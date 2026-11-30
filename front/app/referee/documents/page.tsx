/* Кабинет судьи: «Документы» ✳ (30.11.2026, flows/00j Э0.8, Э0.11). */

import type { Metadata } from 'next';
import { RefereeDocumentsView } from '@/views/referee';

export const metadata: Metadata = { title: 'Документы — ФНТ РК' };

export default function Page() {
  return <RefereeDocumentsView />;
}
