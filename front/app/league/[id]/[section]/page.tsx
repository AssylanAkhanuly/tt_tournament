/* Лига сезона ЕЛНТ. Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LeagueDivisionView } from '@/views/league';

export const metadata: Metadata = { title: 'Лига — ЕЛНТ — ФНТ РК' };

const SECTIONS = ['table', 'teams', 'tours'] as const;

export default async function Page({ params }: { params: Promise<{ id: string; section: string }> }) {
  const { id, section } = await params;
  if (!(SECTIONS as readonly string[]).includes(section)) notFound();
  return <LeagueDivisionView id={id} section={section as (typeof SECTIONS)[number]} />;
}
