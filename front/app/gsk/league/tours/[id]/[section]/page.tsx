/* Тур Лиги у председателя ГСК, раздел «Встречи · Судьи · Расписание». Маршрут тонкий: композиция во `views`.
   Suspense — экран читает вид расписания из адреса (`?view=day`). */

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { GskTourView } from '@/views/rating-calendar';

export const metadata: Metadata = { title: 'Тур — Лига — ФНТ РК' };

const SECTIONS = ['matches', 'referees', 'schedule', 'tables'] as const;

export default async function Page({ params }: { params: Promise<{ id: string; section: string }> }) {
  const { id, section } = await params;
  if (!(SECTIONS as readonly string[]).includes(section)) notFound();
  return (
    <Suspense>
      <GskTourView id={id} section={section as (typeof SECTIONS)[number]} />
    </Suspense>
  );
}
