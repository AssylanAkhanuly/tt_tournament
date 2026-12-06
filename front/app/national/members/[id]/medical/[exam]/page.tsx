/* Страница осмотра УМО ✳ (04.12.2026): карта состояния осмотра разделами-вкладками. Маршрут тонкий. */

import type { Metadata } from 'next';
import { NationalExamView } from '@/views/national';

export const metadata: Metadata = { title: 'Осмотр — ФНТ РК' };

export default async function Page({ params }: { params: Promise<{ id: string; exam: string }> }) {
  const { id, exam } = await params;
  return <NationalExamView cabinet="national" id={id} exam={exam} />;
}
