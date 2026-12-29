/* Команда клуба: «Заявка · Туры · Доступ». Маршрут тонкий: композиция во `views`.
   Suspense — экран читает часть заявки из адреса (`?view=players`). */

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ClubTeamView } from '@/views/club';

export const metadata: Metadata = { title: 'Команда клуба — ФНТ РК' };

const SECTIONS = ['application', 'tours', 'access'] as const;

export default async function Page({ params }: { params: Promise<{ id: string; section: string }> }) {
  const { id, section } = await params;
  if (!(SECTIONS as readonly string[]).includes(section)) notFound();
  return (
    <Suspense>
      <ClubTeamView id={id} section={section as (typeof SECTIONS)[number]} />
    </Suspense>
  );
}
