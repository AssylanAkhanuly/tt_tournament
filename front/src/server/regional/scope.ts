import 'server-only';

import { and, asc, eq, inArray } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { usersRole } from '../db/schema';
import type { User } from '../auth/session';

/* Область председателя судейской коллегии региона ✳ (30.11.2026, роль 15): какие регионы он ведёт и чей
   судья кто. Отдельно от ручек (`referees.ts`), потому что карточка судьи (`tournaments/roster.ts`) спрашивает
   «его ли это судья», а ручки региона сами зовут правила состава турнира. */

export const ROLE = 'regional_referee_chair';

/** Регионы, которые ведёт человек (роль может быть выдана на несколько). */
export async function regionsOf(x: Exec, user: User): Promise<string[]> {
  const rows = await x.select({ region: usersRole.region }).from(usersRole)
    .where(and(eq(usersRole.userId, user.id), eq(usersRole.kind, ROLE), eq(usersRole.scope, 'region')))
    .orderBy(asc(usersRole.createdAt));
  return [...new Set(rows.map((r) => r.region).filter(Boolean))];
}

/** Судья ли человек этого региона (по роли «Судья» с регионом учёта). */
export async function isRefereeOf(x: Exec, userId: string, regions: string[]) {
  if (!regions.length) return false;
  return (await x.select({ id: usersRole.id }).from(usersRole)
    .where(and(eq(usersRole.userId, userId), eq(usersRole.kind, 'referee'), inArray(usersRole.region, regions))).limit(1)).length > 0;
}

/** Ведёт ли смотрящий судью `userId` как председатель его региона — для карточки судьи (Э15.2). */
export async function chairsRefereeOf(x: Exec, viewer: User, userId: string) {
  return isRefereeOf(x, userId, await regionsOf(x, viewer));
}

