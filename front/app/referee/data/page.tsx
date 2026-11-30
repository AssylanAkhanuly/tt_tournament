/* Кабинет судьи: «Изменение данных» ✳ (30.11.2026, flows/00j Э0.8). */

import type { Metadata } from 'next';
import { RefereeDataView } from '@/views/referee';

export const metadata: Metadata = { title: 'Изменение данных — ФНТ РК' };

export default function Page() {
  return <RefereeDataView />;
}
