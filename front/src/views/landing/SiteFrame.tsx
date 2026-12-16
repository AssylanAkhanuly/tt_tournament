/* Рамка страниц сайта ✳ (30.11.2026): один вид на весь публичный сайт (SITE.md). Шапку и подвал с 03.12.2026
   рисует макет маршрутов сайта `app/(site)/layout.tsx` (`SiteChrome`) — страница отдаёт только своё тело. */

import type { ReactNode } from 'react';

import { CONDENSED } from './landingStyles';

/* Гарнитура сайта — Inter, как в брендбуке QTT (стр. 6) ✳ 04.12.2026, решение владельца продукта: «цвета, шрифт и
   скругления — из брендбука». До того заголовки шли плакатной узкой гарнитурой прописными, числа — «табличной»;
   владелец продукта счёл это видом шаблона. Заголовки — полужирный Inter строчными, числа — тот же Inter. */
export const DISPLAY = 'font-semibold tracking-tight';

/* Размеры заголовков — одни на весь сайт ✳ (12.12.2026, просьба владельца продукта: «сделать одинаковыми»). Заголовок
   страницы — 30/48 px, заголовок раздела — 24/30 px, подзаголовок — 18/20 px (телефон/десктоп). Своих `text-*xl` у
   `h1`–`h3` страниц не пишем: нужен другой размер — меняется здесь. */
export const TITLE = `${DISPLAY} text-3xl leading-[1.1] break-words md:text-5xl md:leading-[1.05]`;
export const HEADING = `${DISPLAY} text-2xl leading-tight md:text-3xl`;
export const SUBHEADING = `${DISPLAY} text-lg leading-snug md:text-xl`;

export const NUM = 'font-semibold tabular-nums leading-none tracking-tight';

/** Тело страницы. ✳ 16.12.2026 (рамка сайта — по образцу toulousefc.com, тёмная): `dark` — страница переведена на тёмный
 *  вид образца (текст белый, отступ под закреплённую полосу); без него — прежняя светлая страница белой скруглённой
 *  панелью под полосой, пока её не перевели. */
export function SiteFrame({ testId, children, dark = false }: { testId: string; children: ReactNode; dark?: boolean }) {
  return dark ? (
    <div className="pt-20 pb-28 text-white md:pt-28" data-testid={testId}>
      {children}
    </div>
  ) : (
    <div className="mx-2 mt-20 mb-28 overflow-hidden rounded-[28px] bg-white text-neutral-900 md:mx-6 md:mt-28 md:rounded-[40px]" data-testid={testId}>
      {children}
    </div>
  );
}

/** «Таблетка» отбора: месяцы календаря, кнопка «Фильтр», вкладки галереи и сборных ✳ 12.12.2026. */
export const PILL = 'inline-flex h-10 shrink-0 items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap transition-colors md:h-11 md:px-5';
export const PILL_ON = 'bg-neutral-900 text-white';
export const PILL_OFF = 'bg-white text-neutral-900 ring-1 ring-neutral-200 ring-inset hover:bg-neutral-50';
/** Таблетки тёмных страниц — как вкладки команд образца: выбранная красная, остальные полупрозрачные. */
export const PILL_ON_DARK = `${CONDENSED} bg-rose-600 text-white`;
export const PILL_OFF_DARK = `${CONDENSED} bg-white/10 text-white/85 hover:bg-white/20`;

/** Подложка бренда: градиент тёмно-синий → голубой (брендбук, стр. 6). */
export const BRAND_GRADIENT = 'bg-[linear-gradient(125deg,var(--color-brand-950)_0%,var(--color-brand-600)_55%,color-mix(in_srgb,var(--color-brand-500)_75%,var(--color-brand-600))_100%)]';

/** Узор бренда — концентрические дуги (брендбук, стр. 6 и 10). Кладётся слоем поверх подложки, `aria-hidden`. */
export const ARCS =
  'pointer-events-none absolute inset-0 bg-[repeating-radial-gradient(circle_at_92%_70%,transparent_0_34px,color-mix(in_srgb,var(--color-brand-400)_45%,transparent)_34px_35.5px)] [mask-image:radial-gradient(circle_at_92%_70%,black_0,black_30%,transparent_62%)]';
