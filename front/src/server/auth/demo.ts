import 'server-only';

import { sql, type Column } from 'drizzle-orm';

/** Человек — не проверочная учётка ✳ 28.12.2026 (`users_user.is_demo`, ACCESS.md «Проверочные учётки»). Условие для каждого списка
 *  людей; `userId` — столбец со ссылкой на учётку. */
export const notDemo = (userId: Column) => sql`not exists (select 1 from users_user demo where demo.id = ${userId} and demo.is_demo)`;
