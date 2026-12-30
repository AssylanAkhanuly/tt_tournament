'use client';

/* Синяя шапка главных страниц со знаком ✳ (14.12.2026, просьба владельца продукта; образец — экран «Fantasy Sports
   App»): полоса цвета бренда, низ — дугой, знак QTT посередине. ✳ 31.12.2026 (просьба владельца продукта): дуга сразу под
   знаком, блоки страницы — под ней; раньше синее уходило под первую карточку и сливалось с ней.
   Только телефон — на широком экране знак уже в сайдбаре. Ставится первым ребёнком страницы. */

import { Brand } from '@/shared/kit/brand';

export function BrandBand() {
  return (
    <div className="mb-4 flex h-24 shrink-0 items-start justify-center rounded-b-[50%_36px] bg-sky-950 pt-4 md:hidden" data-testid="brand-band">
      <Brand inverse size="sm" />
    </div>
  );
}
