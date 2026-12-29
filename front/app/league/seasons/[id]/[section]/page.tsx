/* Сезон ЕЛНТ. Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LeagueSeasonView } from '@/views/league';

export const metadata: Metadata = { title: 'Сезон — ЕЛНТ — ФНТ РК' };

const SECTIONS = ['leagues', 'teams', 'results'] as const;

export default async function Page({ params }: { params: Promise<{ id: string; section: string }> }) {
  const { id, section } = await params;
  if (!(SECTIONS as readonly string[]).includes(section)) notFound();
  return <LeagueSeasonView id={id} section={section as (typeof SECTIONS)[number]} />;
}
