/* Основная, пара и сурдо ✳ (24.12.2026, структура сайта федерации от 19.12.2026 — «Категории соревнований (будет
   отдельно для основной, пара и сурдо команд)», «Пара-национальная команда», «Сурдо-национальная команда»;
   docs/refs/struktura-sayta-2026-12-19.md). Одно деление на соревнования и сборные; модуль без зависимостей —
   его читают сервер, кабинеты и сайт. Ключи — те же, что в ограничениях миграции 0028. */

export const DIVISIONS = ['main', 'para', 'deaf'] as const;
export type Division = (typeof DIVISIONS)[number];

export const DIVISION_LABEL: Record<Division, string> = { main: 'Основная', para: 'Пара', deaf: 'Сурдо' };

export const isDivision = (v: unknown): v is Division => typeof v === 'string' && (DIVISIONS as readonly string[]).includes(v);
