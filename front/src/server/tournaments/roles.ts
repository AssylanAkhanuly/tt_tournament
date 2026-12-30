import 'server-only';

import { and, asc, eq, inArray } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { usersRole, usersUser } from '../db/schema';
import type { User } from '../auth/session';
import { hasRole } from '../auth/session';
import { roleLabel } from '../users/service';
import { scopeOf } from './events';

/* Судейская коллегия турнира ✳ (перенос back/tournaments/roster.py, authority.py — 29.11.2026). Судья
   турнира — роль с областью «турнир» (`scope_id` — турнир). Должности по старшинству; у человека в
   турнире одна должность; главный судья, заместитель, секретарь и врач — по одному. Разряды одного турнира ✳ (30.12.2026)
   судит одна коллегия: роль стоит на главной строке (`events.ts`), и ищут её по ней. */

export const POSITIONS = ['chief_referee', 'deputy_chief_referee', 'chief_secretary', 'referee', 'competition_doctor'];
/** Судейские — без врача: на них подают заявку судьи. */
export const REFEREE_POSITIONS = POSITIONS.filter((p) => p !== 'competition_doctor');
export const SINGLE = new Set(['chief_referee', 'deputy_chief_referee', 'chief_secretary', 'competition_doctor']);
/** Кому главный судья может передать полномочия. */
export const DELEGATES = ['chief_secretary', 'deputy_chief_referee'];

export type RoleRow = typeof usersRole.$inferSelect;
export type Referee = RoleRow & { user: User };

/** Судьи турнира по старшинству должности, внутри — по имени. */
export async function referees(x: Exec, tournamentId: string): Promise<Referee[]> {
  const rows = await x.select({ r: usersRole, u: usersUser }).from(usersRole).innerJoin(usersUser, eq(usersUser.id, usersRole.userId))
    .where(and(inArray(usersRole.kind, POSITIONS), eq(usersRole.scope, 'tournament'), eq(usersRole.scopeId, scopeOf(tournamentId))))
    .orderBy(asc(usersUser.name), asc(usersRole.id));
  return rows.map(({ r, u }) => ({ ...r, user: u }))
    .sort((a, b) => POSITIONS.indexOf(a.kind) - POSITIONS.indexOf(b.kind));
}

/** Должность человека в этом турнире; не судит здесь — null. */
export async function refereeRole(x: Exec, tournamentId: string, userId: string | null | undefined): Promise<Referee | null> {
  if (!userId) return null;
  return (await referees(x, tournamentId)).find((r) => r.userId === userId) ?? null;
}

export const position = async (x: Exec, tournamentId: string, user: User | null) =>
  user ? (await refereeRole(x, tournamentId, user.id))?.kind ?? null : null;

export const isChief = async (x: Exec, tournamentId: string, user: User | null) =>
  (await position(x, tournamentId, user)) === 'chief_referee';

export const isSecretary = async (x: Exec, tournamentId: string, user: User | null) =>
  (await position(x, tournamentId, user)) === 'chief_secretary';

export const isFederation = (user: User | null) => hasRole(user, 'gsk_chairman', 'federation_admin');

/** Менеджеры-наблюдатели ✳ (30.11.2026, роли 3–4, flows/03-04 Э3.2): все модули соревнований **только
 *  на чтение**. Право на чтение здесь отдельное от права на запись — ни одна пишущая проверка
 *  (`isFederation`, `isChief`, `canManage`) их не пускает; добавлять их можно только в проверки «смотреть». */
export const OBSERVERS = ['sports_manager', 'competitions_manager'];
export const isObserver = (user: User | null) => hasRole(user, ...OBSERVERS);

/** Кто видит ход турнира и полосу полномочий: бригада, председатель ГСК, администратор; на чтение — и
 *  наблюдатели (роли 3–4). */
export async function canSee(x: Exec, tournamentId: string, user: User | null) {
  const p = await position(x, tournamentId, user);
  return p === 'chief_referee' || DELEGATES.includes(p ?? '') || (await isFederation(user)) || (await isObserver(user));
}

export const positionLabel = roleLabel;
