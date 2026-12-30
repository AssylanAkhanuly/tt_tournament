/* Печатный протокол соревнований ✳ (30.12.2026). Маршрут тонкий. */

import type { Metadata } from 'next';

import { PrintedProtocolView } from '@/views/print/PrintedProtocolView';

export const metadata: Metadata = { title: 'Протокол соревнований — ФНТ РК', robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <PrintedProtocolView id={(await params).id} />;
}
