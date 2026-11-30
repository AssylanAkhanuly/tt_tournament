/* Сезон Лиги у председателя ГСК, раздел «Лиги · Команды · Итоги». Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GskSeasonView } from '@/views/rating-calendar';

export const metadata: Metadata = { title: 'Сезон — Лига — ФНТ РК' };

const SECTIONS = ['leagues', 'teams', 'results'] as const;

export default async function Page({ params }: { params: Promise<{ id: string; section: string }> }) {
  const { id, section } = await params;
  if (!(SECTIONS as readonly string[]).includes(section)) notFound();
  return <GskSeasonView id={id} section={section as (typeof SECTIONS)[number]} />;
}
