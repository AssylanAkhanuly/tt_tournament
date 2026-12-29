/* Тур Лиги в кабинете судьи без раздела — на «Встречи». */

import { redirect } from 'next/navigation';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/referee/league/tours/${(await params).id}/matches`);
}
