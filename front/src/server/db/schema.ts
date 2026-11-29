/* Схема базы для серверной части на Next.js ✳ (29.11.2026, MIGRATION.md).
   Пока таблицы создаёт Django, схема снята с базы (`npm run db:pull` → `pulled/`) и здесь только
   переэкспортируется. Имена таблиц — джанговские (`<app>_<model>`): обе стороны работают с одной базой.
   ⚠ Значения по умолчанию у Django живут в Python, а не в базе: в `insert` их передаём сами. */
export * from './pulled/schema';
export * from './pulled/relations';
