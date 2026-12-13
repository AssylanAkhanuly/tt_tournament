/* Блок своего профиля отдельной страницей ✳ (13.12.2026, просьба владельца продукта): рейтинг, пункты подготовки, личные
   встречи, сведения — строками на «Меню». Маршрут тонкий: композиция во `views`. */

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PlayerProfilePartView } from '@/views/national';
import type { ProfilePart } from '@/widgets/national';

export const metadata: Metadata = { title: 'Мой профиль — ФНТ РК' };

const PARTS: ProfilePart[] = ['rating', 'points', 'h2h', 'facts'];

export default async function Page({ params }: { params: Promise<{ part: string }> }) {
  const { part } = await params;
  if (!PARTS.includes(part as ProfilePart)) notFound();
  return <PlayerProfilePartView part={part as ProfilePart} />;
}
