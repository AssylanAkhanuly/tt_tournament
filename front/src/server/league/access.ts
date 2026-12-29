import 'server-only';

import { and, eq, inArray } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { clubsClubadmin, leagueTeam as teams, usersRole } from '../db/schema';
import type { User } from '../auth/session';
import { headClubIds, isClubHead } from '../organization/scope';
import { allows, grantsOf, MATRIX, type Grant, type Level, type Section } from './rights';

/* Кто что может в Лиге ✳ (29.12.2026, LEAGUE.md «Роли Лиги») — роли из базы, приложенные к матрице `rights.ts`. Проверка только
   здесь, на сервере: привязка администратора лиги к лигам — не отбор на экране. */

/** Роли, по старшинству — под какой действие пишется в журнал. */
export const STAFF_KINDS = Object.keys(MATRIX);
/** Представитель команды (владелец) и тренер с доступом к команде. */
export const TEAM_OWNER = 'team_owner';
export const TEAM_COACH = 'team_coach';

export async function grantsFor(x: Exec, user: User | null): Promise<Grant[]> {
  if (!user) return [];
  return grantsOf(await x.select({ kind: usersRole.kind, scopeId: usersRole.scopeId }).from(usersRole).where(and(eq(usersRole.userId, user.id), inArray(usersRole.kind, STAFF_KINDS))));
}

export const allowed = async (x: Exec, user: User | null, section: Section, level: Level, division?: string | null) => allows(await grantsFor(x, user), section, level, division);

export const isClubAdmin = async (x: Exec, user: User | null, clubId: string | null) =>
  !!user && !!clubId && (await x.select({ id: clubsClubadmin.id }).from(clubsClubadmin).where(and(eq(clubsClubadmin.clubId, clubId), eq(clubsClubadmin.userId, user.id))).limit(1)).length > 0;

/** Кто человек для команды: владелец (им же считаются администратор и руководитель её клуба), тренер с доступом или посторонний. */
export async function sideOf(x: Exec, user: User | null, team: Pick<typeof teams.$inferSelect, 'id' | 'ownerId' | 'clubId'>): Promise<'owner' | 'coach' | null> {
  if (!user) return null;
  if (team.ownerId === user.id || (await isClubAdmin(x, user, team.clubId)) || (!!team.clubId && (await isClubHead(x, user, team.clubId)))) return 'owner';
  const coach = await x.select({ id: usersRole.id }).from(usersRole).where(and(eq(usersRole.userId, user.id), eq(usersRole.kind, TEAM_COACH), eq(usersRole.scopeId, team.id))).limit(1);
  return coach.length ? 'coach' : null;
}

/** Команды, к которым у человека есть доступ с командной стороны. */
export async function myTeamIds(x: Exec, user: User): Promise<string[]> {
  const clubs = [...(await x.select({ c: clubsClubadmin.clubId }).from(clubsClubadmin).where(eq(clubsClubadmin.userId, user.id))).map((r) => r.c), ...(await headClubIds(x, user.id))];
  const [owned, club, coached] = [
    await x.select({ id: teams.id }).from(teams).where(eq(teams.ownerId, user.id)),
    clubs.length ? await x.select({ id: teams.id }).from(teams).where(inArray(teams.clubId, clubs)) : [],
    await x.select({ id: usersRole.scopeId }).from(usersRole).where(and(eq(usersRole.userId, user.id), eq(usersRole.kind, TEAM_COACH))),
  ];
  return [...new Set([...owned, ...club, ...coached].map((r) => r.id).filter((v): v is string => !!v))];
}
