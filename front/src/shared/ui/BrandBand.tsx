'use client';

/* Синяя шапка главных страниц со знаком ✳ (14.12.2026, просьба владельца продукта; образец — экран «Fantasy Sports
   App»): полоса цвета бренда, низ — дугой полукругом ✳ (14.12.2026, просьба владельца продукта), знак QTT посередине, синее уходит под первые блоки страницы.
   Только телефон — на широком экране знак уже в сайдбаре.

   Ставится первым ребёнком страницы с `relative`; блоки после неё — тоже `relative`, иначе полоса (абсолютная)
   ляжет поверх них. Высота полосы — `className` (по умолчанию 150 px). */

import { Brand } from '@/shared/kit/brand';

export function BrandBand({ className = 'h-[9.375rem]' }: { className?: string }) {
  return (
    <>
      <div aria-hidden className={'absolute inset-x-0 top-0 rounded-b-[50%_56px] bg-sky-950 md:hidden ' + className} data-testid="brand-band" />
      <div className="relative flex justify-center pt-4 pb-4 md:hidden">
        <Brand inverse size="sm" />
      </div>
    </>
  );
}
