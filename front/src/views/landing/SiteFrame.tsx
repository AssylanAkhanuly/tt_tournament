/* Тело страницы сайта ✳ (30.11.2026; ✳ 20.12.2026 — новый вид): шапку, подвал и песочный фон кладёт `SiteChrome`, первый
   экран — `PageHero`. Размеры заголовков — одни на весь сайт: своих `text-*` у `h1`–`h3` страниц не пишем. */

import type { ReactNode } from 'react';

import { FACE } from './landingStyles';

/** Заголовок раздела и подзаголовок внутри него. */
export const HEADING = `${FACE} text-[1.75rem] leading-[1.1] text-balance md:text-[2.5rem]`;
export const SUBHEADING = `${FACE} text-[1.25rem] leading-[1.2] md:text-[1.5rem]`;

export function SiteFrame({ testId, children }: { testId: string; children: ReactNode }) {
  return <div data-testid={testId}>{children}</div>;
}

/** «Таблетка» отбора под первым экраном: выбранная — акцентом палитры, остальные белые. */
export const PILL = 'inline-flex h-11 shrink-0 items-center rounded-full px-5 text-[0.9375rem] font-medium whitespace-nowrap outline-offset-2 outline-sky-950 transition-colors focus-visible:outline-2';
export const PILL_ON = 'bg-(--pv-accent) text-(--pv-on)';
export const PILL_OFF = 'bg-white text-sky-950 hover:bg-(--pv-accent) hover:text-(--pv-on)';

/** Вкладка раздела поверх снимка первого экрана: выбранная белая, остальные стеклянные. */
export const GLASS = 'inline-flex h-11 shrink-0 items-center rounded-full border px-5 text-[0.9375rem] font-medium whitespace-nowrap outline-offset-2 outline-white transition-colors focus-visible:outline-2';
export const GLASS_ON = 'border-white bg-white text-sky-950';
export const GLASS_OFF = 'border-white/70 bg-white/10 text-white backdrop-blur-sm hover:bg-white hover:text-sky-950';

/** Поле и кнопка отбора под первым экраном ✳ 25.12.2026: белые, высота 48, углы 12 — как кнопки шапки; тонкая кромка, без тени. */
export const FIELD = 'flex h-12 items-center rounded-[0.75rem] bg-white ring-1 ring-sky-950/10 transition-shadow';
export const FIELD_BUTTON = `${FIELD} shrink-0 cursor-pointer px-4 text-[0.9375rem] font-medium whitespace-nowrap outline-offset-2 outline-sky-950 focus-visible:outline-2`;
/** Отбор включён. `!` — белая подложка и кромка `FIELD` стоят в сборке позже и перебивали: выходило белым по белому. */
export const FIELD_ON = 'bg-sky-950! text-white ring-sky-950!';
export const FIELD_OFF = 'text-sky-950 hover:ring-sky-950/30';
