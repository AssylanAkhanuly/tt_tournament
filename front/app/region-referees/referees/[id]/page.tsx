/* Председатель коллегии региона: карточка своего судьи. Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { RegionRefereeCardView } from '@/views/regional';

export const metadata: Metadata = { title: 'Судья — ФНТ РК' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RegionRefereeCardView id={id} />;
}
