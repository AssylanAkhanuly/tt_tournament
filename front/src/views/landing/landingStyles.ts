/* Общие классы страниц сайта ✳ 20.12.2026 (просьба владельца продукта: «остальные страницы — по образцу»; SITE.md «Страницы
   сайта в новом виде»): песочная страница, светлые карточки, тёмно-синий текст, Inter без прописных. Отдельным модулем, без
   'use client': их берут и серверные компоненты, а из клиентского строка пришла бы на сервер ссылкой, не классом. */

/** Начертание заголовков и названий. */
export const FACE = 'font-medium tracking-[-0.035em]';

/** Карточка страницы и пустое место вместо списка. */
export const CARD = 'rounded-[24px] bg-white text-sky-950';
export const EMPTY = 'm-0 rounded-[24px] border border-dashed border-sky-950/25 px-6 py-14 text-center text-neutral-700';

/** Кнопки: главная тёмно-синяя и светлая. */
const BUTTON = 'inline-flex h-12 w-fit shrink-0 cursor-pointer items-center justify-center rounded-full border-0 px-6 text-[15px] font-medium whitespace-nowrap outline-offset-2 outline-sky-950 transition-colors focus-visible:outline-2';
export const DARK_BUTTON = `${BUTTON} bg-sky-950 text-white hover:bg-sky-900`;
export const LIGHT_BUTTON = `${BUTTON} bg-white text-sky-950 hover:bg-sky-950 hover:text-white`;

/** Фокус ссылки-карточки. */
export const FOCUS = 'outline-offset-4 outline-(--pv-accent) focus-visible:outline-2';
