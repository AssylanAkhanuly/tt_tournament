/* Турнир судьи стола, раздел «Мой стол». Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';

import { refereePage } from '@/server/tournaments/refereePage';
import { RefereeMyTableView } from '@/views/referee';

export const metadata: Metadata = { title: 'Мой стол — турнир — ФНТ РК' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RefereeMyTableView id={id} page={await refereePage(id, 'my-table')} />;
}
