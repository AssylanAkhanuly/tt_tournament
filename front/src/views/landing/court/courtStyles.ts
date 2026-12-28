/* Общие классы блоков сайта ✳ 20.12.2026. Отдельным модулем, без 'use client': их берут и серверные компоненты, а из
   клиентского модуля строка пришла бы на сервер ссылкой на клиент, не классом. */

export const INNER = 'px-3 md:px-8';
export const H2 = 'm-0 font-medium tracking-[-0.045em] text-balance text-sky-950';
export const H2_SIZE = 'text-[1.875rem] leading-[1.06] md:text-[3rem]';
export const PILL = 'inline-flex h-8 w-fit items-center rounded-full border px-3 text-[0.8125rem] leading-none';
/** Ссылка на раздел справа от заголовка блока. */
export const HEAD_LINK = `${PILL} border-sky-950/25 whitespace-nowrap text-sky-950 transition-colors hover:border-(--pv-accent) hover:bg-(--pv-accent) hover:text-(--pv-on)`;
export const FILL = 'absolute inset-0 size-full object-cover';
/** Блок или лента во всю ширину экрана из колонки страницы. */
export const WIDE = 'ml-[calc(50%-50vw)] w-screen';
