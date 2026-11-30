import 'server-only';

import { and, eq, inArray } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { clubsCoachteam, leagueTeam as teams, usersRole } from '../db/schema';
import type { User } from '../auth/session';

/* Роли клуба ✳ (30.11.2026, flows/23 Э23.2, flows/24 Э24.1; ACCESS.md «Кабинеты ролей»): кто чей.

   - **Руководитель клуба** (`club_head`, роль 23) — роль с областью «клуб» (`scope_id` — клуб). Владелец:
     заявляет команды (как администратор клуба), выдаёт доступ сотрудникам.
   - **Тренер клуба** (`club_coach`, роль 24) — та же область; к каким командам допущен — строки
     `clubs_coachteam` у его роли. **Главный тренер клуба** (`club_head_coach`) — та же роль с доступом ко
     всем командам клуба (флоу ✳; права сверх тренера — открытый вопрос 22.5).
   Администратор клуба (13) по-прежнему — членство `clubs_clubadmin`; руководитель им не становится. */

export const HEAD = 'club_head';
export const COACH = 'club_coach';
export const HEAD_COACH = 'club_head_coach';
/** Кому руководитель выдаёт доступ к своему клубу (Э23.2). */
export const STAFF_KINDS = ['club_admin', COACH, HEAD_COACH];

/** Клубы, которыми человек руководит. */
export async function headClubIds(x: Exec, userId: string): Promise<string[]> {
  const rows = await x.select({ club: usersRole.scopeId }).from(usersRole)
    .where(and(eq(usersRole.userId, userId), eq(usersRole.kind, HEAD), eq(usersRole.scope, 'club')));
  return [...new Set(rows.map((r) => r.club).filter((v): v is string => !!v))];
}

export const isClubHead = async (x: Exec, user: User | null, clubId: string) => !!user && (await headClubIds(x, user.id)).includes(clubId);

/** Команды, к которым допущен тренер: свои строки у роли тренера клуба, все команды клуба — у главного
 *  тренера. Команда другого клуба в допуск не попадает, даже если строка осталась. */
export async function coachedTeamIds(x: Exec, userId: string): Promise<string[]> {
  const roles = await x.select().from(usersRole)
    .where(and(eq(usersRole.userId, userId), inArray(usersRole.kind, [COACH, HEAD_COACH]), eq(usersRole.scope, 'club')));
  const ids = new Set<string>();
  const headClubs = roles.filter((r) => r.kind === HEAD_COACH && r.scopeId).map((r) => r.scopeId!);
  if (headClubs.length) for (const t of await x.select({ id: teams.id }).from(teams).where(inArray(teams.clubId, headClubs))) ids.add(t.id);
  const coach = roles.filter((r) => r.kind === COACH && r.scopeId);
  if (coach.length) {
    const rows = await x.select({ team: clubsCoachteam.teamId, club: teams.clubId, role: clubsCoachteam.roleId }).from(clubsCoachteam)
      .innerJoin(teams, eq(teams.id, clubsCoachteam.teamId)).where(inArray(clubsCoachteam.roleId, coach.map((r) => r.id)));
    const clubOf = new Map(coach.map((r) => [r.id, r.scopeId]));
    for (const r of rows) if (clubOf.get(r.role) === r.club) ids.add(r.team);
  }
  return [...ids];
}
