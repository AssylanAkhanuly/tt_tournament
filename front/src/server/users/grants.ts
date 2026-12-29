import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, eq, inArray, isNull, ne } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { clubsClub, clubsClubadmin, leagueLeaguedivision as divisions, leagueLeagueseason as seasons, leagueTeam, tournamentsTournament, usersRole, usersUser } from '../db/schema';
import { nowMicro } from '../http/drf';
import { conflict, DIVISION_ADMIN, LEAGUE_KINDS } from '../league/rights';
import { REGIONS } from '../rating/regions';
import { roleLabel, ROLE_LABELS } from './service';

/* Выдача и отзыв ролей ✳ (30.11.2026, flows/01 Э1.11; ACCESS.md «Роли»). Одно правило на два входа:
   экран «Пользователи и роли» администратора федерации и команды обслуживания (`npm run manage --
   create_*`, commands/roles.ts) — раньше правило жило только в командах.

   Область роли зависит от вида: у большинства — вся система; у старшего тренера региона и председателя
   судейской коллегии региона — регион (ROLES.md §12, §15); у тренера сборной — возрастная группа
   (NATIONAL.md); у администратора, руководителя и тренеров клуба — клуб. Должности турнира (главный судья, заместитель, секретарь, врач соревнований, судья в
   турнире) здесь не выдаются: у них свои правила — одна должность в турнире, единственные должности
   по одному (tournaments/roles.ts), — и назначают их в разделе «Судьи» турнира. Отозвать с экрана
   пользователей можно любую роль — это то же, что «Убрать из турнира». */

export type ScopeKind = 'system' | 'region' | 'age_group' | 'club' | 'division';

/** Роли, которые выдаются здесь, и вид их области. Порядок — порядок списка в окне выдачи. */
export const GRANTABLE: Record<string, ScopeKind> = {
  federation_admin: 'system',
  gsk_chairman: 'system',
  referee: 'system',
  player: 'system',
  regional_head_coach: 'region',
  club_admin: 'club',
  national_head_coach: 'system',
  national_consultant: 'system',
  national_team_coach: 'age_group',
  national_doctor: 'system',
  national_psychologist: 'system',
  personal_coach: 'system',
  // ✳ (30.11.2026) Наблюдатели (роли 3–4), председатель судейской коллегии региона (15), роли клуба
  // (23, 24 — тренер и главный тренер клуба), юрист (25). Тренера клуба руководитель допускает к командам
  // своего клуба в кабинете «Сотрудники» (organization/staff.ts); выданный здесь — пока без команд.
  sports_manager: 'system',
  competitions_manager: 'system',
  regional_referee_chair: 'region',
  club_head: 'club',
  club_coach: 'club',
  club_head_coach: 'club',
  lawyer: 'system',
  // Экономист / бухгалтер ✳ (08.12.2026, роль 2; FEES.md): взносы федерации — на всю систему.
  economist: 'system',
  // Технический специалист ✳ (20.12.2026, роль 26): подтверждает регистрации спортсменов.
  technician: 'system',
  // Технический админ ✳ (28.12.2026, роль 27): ведёт сайт — без учёток, ролей и спортивных решений.
  technical_admin: 'system',
  // Роли Лиги ✳ (29.12.2026, LEAGUE.md «Роли Лиги»): администратор лиги — на одну лигу сезона, строка на лигу. Тренеру доступ даёт
  // представитель команды (league/teams.ts), здесь роли нет.
  ...Object.fromEntries(LEAGUE_KINDS.map((k) => [k, k === DIVISION_ADMIN ? 'division' : 'system'] as [string, ScopeKind])),
  team_owner: 'system',
};

/** Возрастные группы сборной (как `AGES` в national/services.ts и подписи на экране сборной). */
export const AGE_GROUPS: Record<string, string> = { cadet: 'Кадеты', junior: 'Юноши', adult: 'Взрослые' };

export const TOURNAMENT_ONLY = 'Должность в турнире назначают в разделе «Судьи» турнира.';

export class GrantError extends Error {}

export type GrantInput = { kind: string; region?: string | null; ageGroup?: string | null; clubId?: string | null; divisionId?: string | null };
export type RoleScope = { scope: string; scopeId: string | null; region: string; ageGroup: string };
export type RoleRow = typeof usersRole.$inferSelect;

/** Область роли из ввода — без базы: вид роли, регион из справочника, группа сборной. Клуб — uuid,
 *  есть ли такой клуб, проверяет `grantRole`. */
export function scopeFor(input: GrantInput): RoleScope {
  const kind = String(input.kind ?? '');
  if (!(kind in GRANTABLE)) {
    if (kind in ROLE_LABELS) throw new GrantError(TOURNAMENT_ONLY);
    throw new GrantError('Неизвестная роль.');
  }
  switch (GRANTABLE[kind]) {
    case 'region': {
      const region = String(input.region ?? '').trim();
      if (!REGIONS.includes(region)) throw new GrantError('Регион — из списка регионов Казахстана.');
      return { scope: 'region', scopeId: null, region, ageGroup: '' };
    }
    case 'age_group': {
      const group = String(input.ageGroup ?? '');
      if (!(group in AGE_GROUPS)) throw new GrantError('Возрастная группа — кадеты, юноши или взрослые.');
      // Как у команды create_national_team_coach: область — система, группа — отдельным полем.
      return { scope: 'system', scopeId: null, region: '', ageGroup: group };
    }
    case 'club': {
      const club = String(input.clubId ?? '');
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(club)) throw new GrantError('Выберите клуб.');
      return { scope: 'club', scopeId: club, region: '', ageGroup: '' };
    }
    case 'division': {
      const division = String(input.divisionId ?? '');
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(division)) throw new GrantError('Выберите лигу.');
      return { scope: 'division', scopeId: division, region: '', ageGroup: '' };
    }
    default:
      return { scope: 'system', scopeId: null, region: '', ageGroup: '' };
  }
}

const sameRole = (userId: string, kind: string, s: RoleScope) =>
  and(
    eq(usersRole.userId, userId), eq(usersRole.kind, kind), eq(usersRole.scope, s.scope),
    s.scopeId ? eq(usersRole.scopeId, s.scopeId) : isNull(usersRole.scopeId),
    eq(usersRole.region, s.region), eq(usersRole.ageGroup, s.ageGroup),
  );

/** Выдать роль. Такая же роль с той же областью уже есть — второй не заводится (`created: false`).
 *  Администратор федерации получает и `is_staff` + `is_superuser` (staff-права в ручках турниров);
 *  администратор клуба — членство в клубе (`clubs_clubadmin`): права клуба проверяются по нему. */
export async function grantRole(x: Exec, userId: string, input: GrantInput, grantedById: string | null): Promise<{ role: RoleRow; created: boolean }> {
  const s = scopeFor(input);
  const kind = input.kind;
  if (s.scope === 'club') {
    const [club] = await x.select({ id: clubsClub.id }).from(clubsClub).where(eq(clubsClub.id, s.scopeId!));
    if (!club) throw new GrantError('Клуб не найден.');
  }
  if (s.scope === 'division' && !(await x.select({ id: divisions.id }).from(divisions).where(eq(divisions.id, s.scopeId!))).length) throw new GrantError('Лига не найдена.');
  const held = (await x.select({ kind: usersRole.kind }).from(usersRole).where(eq(usersRole.userId, userId))).map((r) => r.kind);
  const clash = conflict(held, kind);
  if (clash) throw new GrantError(clash);
  const [existing] = await x.select().from(usersRole).where(sameRole(userId, kind, s)).limit(1);
  let role = existing;
  if (!existing) {
    [role] = await x.insert(usersRole).values({
      id: randomUUID(), userId, kind, scope: s.scope, scopeId: s.scopeId, region: s.region, ageGroup: s.ageGroup,
      grantedById, createdAt: nowMicro(),
    }).returning();
  }
  if (kind === 'federation_admin') await x.update(usersUser).set({ isStaff: true, isSuperuser: true }).where(eq(usersUser.id, userId));
  if (kind === 'club_admin') {
    const member = await x.select({ id: clubsClubadmin.id }).from(clubsClubadmin)
      .where(and(eq(clubsClubadmin.clubId, s.scopeId!), eq(clubsClubadmin.userId, userId))).limit(1);
    if (!member.length) await x.insert(clubsClubadmin).values({ clubId: s.scopeId!, userId, addedAt: nowMicro(), addedById: grantedById });
  }
  return { role, created: !existing };
}

/** Отозвать роль: доступ закрывается сразу (следующий запрос уже без неё), история в журнале остаётся.
 *  Снимаются и следствия выдачи: членство в клубе; staff-флаги — когда ролей администратора федерации
 *  у человека не осталось. */
export async function revokeRole(x: Exec, role: RoleRow) {
  await x.delete(usersRole).where(eq(usersRole.id, role.id));
  if (role.kind === 'club_admin') {
    // Роль, выданная командой до 30.11.2026, — без клуба в области: снимается членство во всех клубах.
    const which = role.scopeId ? and(eq(clubsClubadmin.userId, role.userId), eq(clubsClubadmin.clubId, role.scopeId)) : eq(clubsClubadmin.userId, role.userId);
    await x.delete(clubsClubadmin).where(which);
  }
  if (role.kind === 'federation_admin') {
    const left = await x.select({ id: usersRole.id }).from(usersRole)
      .where(and(eq(usersRole.userId, role.userId), eq(usersRole.kind, 'federation_admin'), ne(usersRole.id, role.id))).limit(1);
    if (!left.length) await x.update(usersUser).set({ isStaff: false, isSuperuser: false }).where(eq(usersUser.id, role.userId));
  }
}

/** Подпись области роли: регион, группа сборной, клуб, турнир; у роли на всю систему — пусто. */
export async function scopeLabels(x: Exec, roles: Pick<RoleRow, 'scope' | 'scopeId' | 'region' | 'ageGroup'>[]): Promise<string[]> {
  const ids = (scope: string) => [...new Set(roles.filter((r) => r.scope === scope && r.scopeId).map((r) => r.scopeId!))];
  const clubIds = ids('club');
  const tournamentIds = ids('tournament');
  const clubs = new Map(clubIds.length ? (await x.select({ id: clubsClub.id, name: clubsClub.name }).from(clubsClub).where(inArray(clubsClub.id, clubIds))).map((c) => [c.id, c.name]) : []);
  const tournaments = new Map(tournamentIds.length
    ? (await x.select({ id: tournamentsTournament.id, name: tournamentsTournament.name }).from(tournamentsTournament).where(inArray(tournamentsTournament.id, tournamentIds))).map((t) => [t.id, t.name])
    : []);
  const divisionIds = ids('division');
  const teamIds = ids('team');
  const leagues = new Map(divisionIds.length ? (await x.select({ id: divisions.id, name: divisions.name, gender: divisions.gender, season: seasons.name }).from(divisions)
    .innerJoin(seasons, eq(seasons.id, divisions.seasonId)).where(inArray(divisions.id, divisionIds))).map((d) => [d.id, `${d.name}, ${d.gender === 'm' ? 'мужчины' : 'женщины'} · ${d.season}`]) : []);
  const leagueTeams = new Map(teamIds.length ? (await x.select({ id: leagueTeam.id, name: leagueTeam.name }).from(leagueTeam).where(inArray(leagueTeam.id, teamIds))).map((t) => [t.id, t.name]) : []);
  return roles.map((r) => {
    if (r.scope === 'division') return leagues.get(r.scopeId ?? '') ?? '';
    if (r.scope === 'team') return leagueTeams.get(r.scopeId ?? '') ?? '';
    if (r.scope === 'region') return r.region;
    if (r.scope === 'club') return clubs.get(r.scopeId ?? '') ?? '';
    if (r.scope === 'tournament') return tournaments.get(r.scopeId ?? '') ?? '';
    if (r.ageGroup) return AGE_GROUPS[r.ageGroup] ?? r.ageGroup;
    return '';
  });
}

/** «Роль · область» одной строкой — для журнала. */
export async function roleTitle(x: Exec, role: Pick<RoleRow, 'kind' | 'scope' | 'scopeId' | 'region' | 'ageGroup'>) {
  const [scope] = await scopeLabels(x, [role]);
  return scope ? `${roleLabel(role.kind)} · ${scope}` : roleLabel(role.kind);
}
