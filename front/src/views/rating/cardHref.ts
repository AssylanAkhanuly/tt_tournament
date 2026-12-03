'use client';

import { usePathname } from 'next/navigation';

/* Адрес карточки спортсмена ✳ (04.12.2026, решение владельца продукта: «гость платформы не видит, в неё — только
   через вход»). Публичная карточка `/rating/<id>` — страница сайта для всех, правки в ней нет. Председатель ГСК
   открывает карточку из своего кабинета по адресу кабинета `/gsk/rating/<id>` — там правка. */

export const cardHref = (id: string, inCabinet: boolean) => (inCabinet ? '/gsk/rating/' : '/rating/') + id;

export function useCardHref() {
  const inCabinet = (usePathname() ?? '').startsWith('/gsk');
  return (id: string) => cardHref(id, inCabinet);
}
