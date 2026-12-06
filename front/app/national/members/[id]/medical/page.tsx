/* Медкарта члена сборной — таблица осмотров (`medical/[exam]` рядом — страница осмотра). */

import type { Metadata } from 'next';
import { NationalMemberView } from '@/views/national';

export const metadata: Metadata = { title: 'Член сборной — ФНТ РК' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <NationalMemberView cabinet="national" id={id} section="medical" />;
}
