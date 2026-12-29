/* Тур ЕЛНТ. Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { LeagueTourView } from '@/views/league';

export const metadata: Metadata = { title: 'Тур — ЕЛНТ — ФНТ РК' };

const SECTIONS = ['matches', 'referees', 'schedule', 'tables'] as const;

export default async function Page({ params }: { params: Promise<{ id: string; section: string }> }) {
  const { id, section } = await params;
  if (!(SECTIONS as readonly string[]).includes(section)) notFound();
  return (
    <Suspense>
      <LeagueTourView id={id} section={section as (typeof SECTIONS)[number]} />
    </Suspense>
  );
}
