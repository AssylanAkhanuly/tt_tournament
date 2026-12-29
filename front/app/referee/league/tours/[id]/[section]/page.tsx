/* Тур Лиги в кабинете судьи, раздел «Мой стол · Встречи · Расписание · Столы». Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { RefereeTourView } from '@/views/referee';

export const metadata: Metadata = { title: 'Тур — Лига — Судья — ФНТ РК' };

const SECTIONS = ['my-table', 'matches', 'schedule', 'tables'] as const;

export default async function Page({ params }: { params: Promise<{ id: string; section: string }> }) {
  const { id, section } = await params;
  if (!(SECTIONS as readonly string[]).includes(section)) notFound();
  return (
    <Suspense>
      <RefereeTourView id={id} section={section as (typeof SECTIONS)[number]} />
    </Suspense>
  );
}
