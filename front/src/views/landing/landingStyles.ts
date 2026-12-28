/* Общие классы страниц сайта ✳ 20.12.2026 (просьба владельца продукта: «остальные страницы — по образцу»; SITE.md «Страницы
   сайта в новом виде»): песочная страница, светлые карточки, тёмно-синий текст, Inter без прописных. Отдельным модулем, без
   'use client': их берут и серверные компоненты, а из клиентского строка пришла бы на сервер ссылкой, не классом. */

/** Начертание заголовков и названий. */
export const FACE = 'font-medium tracking-[-0.035em]';

/** Карточка страницы и пустое место вместо списка. */
export const CARD = 'rounded-[1.5rem] bg-white text-sky-950';
export const EMPTY = 'm-0 rounded-[1.5rem] border border-dashed border-sky-950/25 px-6 py-14 text-center text-neutral-700';

/** Кнопки: главная — акцентом палитры ✳ 21.12.2026 (просьба владельца продукта: «правильные акцентные цвета»), и белая. */
const BUTTON = 'inline-flex h-12 w-fit shrink-0 cursor-pointer items-center justify-center rounded-full border-0 px-6 text-[0.9375rem] font-medium whitespace-nowrap outline-offset-2 outline-sky-950 transition-colors focus-visible:outline-2';
export const MAIN_BUTTON = `${BUTTON} bg-(--pv-accent) text-(--pv-on) hover:bg-[color-mix(in_srgb,var(--pv-accent)_84%,black)]`;
export const LIGHT_BUTTON = `${BUTTON} bg-white text-sky-950 hover:bg-(--pv-accent) hover:text-(--pv-on)`;

/** Фокус ссылки-карточки. */
export const FOCUS = 'outline-offset-4 outline-(--pv-accent) focus-visible:outline-2';
