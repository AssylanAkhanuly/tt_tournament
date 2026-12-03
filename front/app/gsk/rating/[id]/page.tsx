/* Карточка спортсмена в кабинете председателя ГСК ✳ (04.12.2026, решение владельца продукта: «гость платформы не
   видит, в неё — только через вход»). Та же карточка, что публичная `/rating/<id>`, но в оболочке кабинета и с
   правкой; публичная — страница сайта для всех, без правки. */

import type { Metadata } from 'next';

import { PlayerCardView } from '@/views/rating';

export const metadata: Metadata = { title: 'Карточка спортсмена — ФНТ РК' };

export default async function GskPlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PlayerCardView userId={id} />;
}
