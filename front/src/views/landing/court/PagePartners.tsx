'use client';

import { usePathname } from 'next/navigation';

import type { PartnerGroup } from '@/server/site/partners';

import { PartnerRow } from './parts';

/** Партнёры над подвалом каждой страницы ✳ 20.12.2026 (структура сайта федерации от 19.12.2026). На самой странице партнёров
 *  ряда нет: там они карточками. */
export function PagePartners({ partners }: { partners: PartnerGroup[] }) {
  if (usePathname() === '/partners') return null;
  return <div className="pt-14 md:pt-20"><PartnerRow partners={partners} /></div>;
}
