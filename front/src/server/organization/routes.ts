import 'server-only';

import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import {
  clubsClub, clubsCoachteam, leagueLeaguedivision as divisions, leagueLeagueseason as seasons, leagueLeaguetour as tours, leagueTeam as teams,
  leagueTeammember as members, ratingRatingprofile as profiles, usersRole, usersUser,
} from '../db/schema';
import { denied, withLogin, type User } from '../auth/session';
import { audit, actingRole, type Change } from '../audit/log';
import { fileUrl } from '../files/storage';
import { isoPy, isUuid, json, localToday, noContent, readData } from '../http/drf';
import { registrationActive } from '../league/services';
import { GrantError, grantRole, revokeRole, roleTitle } from '../users/grants';
import { roleLabel } from '../users/service';
import { coachedTeamIds, COACH, headClubIds, STAFF_KINDS } from './scope';

/* Кабинеты руководителя и тренера клуба ✳ (30.11.2026, роли 23–24; flows/23 Э23.1–Э23.3, flows/24 Э24.1,
   Э24.3; ACCESS.md «Кабинеты ролей»). Заявка команды и её состав — ручки Лиги (`league/`): руководитель
   заявляет команду, как администратор клуба, состав видит на чтение. Здесь — то, чего у Лиги нет:
   сводка организации, сотрудники с доступом и команды тренера. */

class OrgError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

const realPhone = (phone: string) => (/^\+?\d/.test(phone) ? phone : null);

// ── Руководитель: сводка и сотрудники ────────────────────────────────

/** Клуб из запроса — только свой; не задан — первый свой. */
async function headClub(x: Exec, user: User, asked: string | null) {
  const ids = await headClubIds(x, user.id);
  if (!ids.length) throw new OrgError('Раздел доступен руководителю клуба.', 403);
  if (asked && !ids.includes(asked)) throw new OrgError('Это не ваш клуб.', 403);
  const clubs = await x.select().from(clubsClub).where(inArray(clubsClub.id, ids)).orderBy(asc(clubsClub.name), asc(clubsClub.id));
  return { club: clubs.find((c) => c.id === asked) ?? clubs[0], clubs };
}

/** Сотрудники клуба с доступом (Э23.2): администраторы, тренеры, главные тренеры — и команды тренеров. */
async function staffOf(x: Exec, clubId: string, viewer: User) {
  const rows = await x.select({ r: usersRole, u: usersUser }).from(usersRole).innerJoin(usersUser, eq(usersUser.id, usersRole.userId))
    .where(and(inArray(usersRole.kind, STAFF_KINDS), eq(usersRole.scope, 'club'), eq(usersRole.scopeId, clubId)))
    .orderBy(asc(usersUser.name), asc(usersRole.createdAt));
  const roleIds = rows.map((r) => r.r.id);
  const coachTeams = roleIds.length
    ? await x.select({ role: clubsCoachteam.roleId, id: teams.id, name: teams.name }).from(clubsCoachteam).innerJoin(teams, eq(teams.id, clubsCoachteam.teamId))
      .where(and(inArray(clubsCoachteam.roleId, roleIds), eq(teams.clubId, clubId))).orderBy(asc(teams.name))
    : [];
  const grantors = [...new Set(rows.map((r) => r.r.grantedById).filter((v): v is string => !!v))];
  const names = new Map(grantors.length ? (await x.select({ id: usersUser.id, name: usersUser.name }).from(usersUser).where(inArray(usersUser.id, grantors))).map((u) => [u.id, u.name]) : []);
  return rows.map(({ r, u }) => ({
    role_id: r.id, kind: r.kind, label: roleLabel(r.kind),
    user: { id: u.id, name: u.name, email: u.email, phone: realPhone(u.phone), avatar: fileUrl(u.avatar), is_active: u.isActive },
    teams: r.kind === COACH ? coachTeams.filter((t) => t.role === r.id).map((t) => ({ id: t.id, name: t.name })) : null,
    granted_by: r.grantedById ? names.get(r.grantedById) ?? '' : '', granted_at: isoPy(r.createdAt),
    self: u.id === viewer.id,
  }));
}

/** Команды клуба (Э23.1, Э23.3): лига, сезон, заявка, игроков, тренеры. */
async function teamsOf(x: Exec, clubId: string) {
  const rows = await x.select({ t: teams, d: divisions, s: seasons }).from(teams).innerJoin(divisions, eq(divisions.id, teams.divisionId))
    .innerJoin(seasons, eq(seasons.id, divisions.seasonId)).where(eq(teams.clubId, clubId)).orderBy(desc(seasons.year), asc(teams.name), asc(teams.id));
  const ids = rows.map((r) => r.t.id);
  const sizes = new Map(ids.length ? (await x.select({ id: members.teamId, n: count() }).from(members).where(inArray(members.teamId, ids)).groupBy(members.teamId)).map((r) => [r.id, r.n]) : []);
  // Тренеры команды: допущенные строкой и главные тренеры клуба (они видят все команды).
  const coaches = ids.length ? await x.select({ team: clubsCoachteam.teamId, name: usersUser.name }).from(clubsCoachteam)
    .innerJoin(usersRole, eq(usersRole.id, clubsCoachteam.roleId)).innerJoin(usersUser, eq(usersUser.id, usersRole.userId))
    .where(and(inArray(clubsCoachteam.teamId, ids), eq(usersRole.scopeId, clubId))).orderBy(asc(usersUser.name)) : [];
  return rows.map(({ t, d, s }) => ({
    id: t.id, name: t.name, status: t.status, season_id: s.id, season_name: s.name, season_closed: s.closed, division_name: d.name, gender: d.gender,
    members_count: sizes.get(t.id) ?? 0, coaches: coaches.filter((c) => c.team === t.id).map((c) => c.name),
  }));
}

/** Очередь дел (Э23.1): из того, что в системе есть, — сезоны с открытой регистрацией, куда клуб ещё не
 *  заявил ни одной команды. Передач команды и приглашений сотрудников у нас нет — и строк о них нет. */
async function queueOf(x: Exec, clubId: string) {
  const open = (await x.select().from(seasons).orderBy(desc(seasons.year))).filter((s) => !s.closed && s.registrationOpen && registrationActive(s));
  if (!open.length) return [];
  const applied = new Set((await x.select({ season: divisions.seasonId }).from(teams).innerJoin(divisions, eq(divisions.id, teams.divisionId))
    .where(eq(teams.clubId, clubId))).map((r) => r.season));
  return open.filter((s) => !applied.has(s.id)).map((s) => ({ kind: 'season_not_applied', season_id: s.id, season_name: s.name, until: s.registrationUntil }));
}

async function overview(x: Exec, user: User, clubId: string | null) {
  const { club, clubs } = await headClub(x, user, clubId);
  const [teamRows, staff, queue] = await Promise.all([teamsOf(x, club.id), staffOf(x, club.id, user), queueOf(x, club.id)]);
  const current = teamRows.filter((t) => !t.season_closed);
  return {
    clubs: clubs.map((c) => ({ id: c.id, name: c.name })),
    club: { id: club.id, name: club.name, description: club.description, photo: fileUrl(club.photo) },
    counts: {
      teams: current.length,
      accepted: current.filter((t) => t.status === 'accepted').length,
      athletes: current.reduce((n, t) => n + t.members_count, 0),
      staff: staff.length,
    },
    queue,
    teams: teamRows,
    staff,
  };
}

/** Человек по контакту — почте (без учёта регистра) или телефону, точным совпадением. Поиска по ФИО нет
 *  намеренно: руководитель клуба не должен перебирать всех людей системы (правило 8 документа ЕЛНТ). */
async function byContact(x: Exec, contact: unknown) {
  const c = String(contact ?? '').trim();
  if (!c) throw new OrgError('Укажите почту или телефон человека.');
  const [u] = await x.select().from(usersUser)
    .where(c.includes('@') ? sql`lower(${usersUser.email}) = ${c.toLowerCase()}` : eq(usersUser.phone, c.replace(/[\s()-]/g, ''))).limit(1);
  if (!u) throw new OrgError('Учётной записи с такой почтой или телефоном нет.', 404);
  return u;
}

/** Команды тренера: только команды этого клуба. */
async function clubTeams(x: Exec, clubId: string, teamIds: unknown): Promise<{ id: string; name: string }[]> {
  if (teamIds === undefined || teamIds === null) return [];
  if (!Array.isArray(teamIds)) throw new OrgError('Команды — списком.');
  const ids = [...new Set(teamIds.map(String))];
  if (!ids.length) return [];
  if (!ids.every(isUuid)) throw new OrgError('Команда не найдена.');
  const found = await x.select({ id: teams.id, name: teams.name }).from(teams).where(and(inArray(teams.id, ids), eq(teams.clubId, clubId)));
  if (found.length !== ids.length) throw new OrgError('Тренера допускают только к командам своего клуба.');
  return found;
}

async function setCoachTeams(x: Exec, roleId: string, list: { id: string }[]) {
  await x.delete(clubsCoachteam).where(eq(clubsCoachteam.roleId, roleId));
  if (list.length) await x.insert(clubsCoachteam).values(list.map((t) => ({ roleId, teamId: t.id })));
}

const teamNames = (list: { name: string }[]) => (list.length ? list.map((t) => t.name).sort().join(', ') : '—');

async function grantStaff(x: Exec, by: User, clubId: string, data: Record<string, unknown>) {
  const kind = String(data.kind ?? '');
  if (!STAFF_KINDS.includes(kind)) throw new OrgError('Руководитель выдаёт доступ администратора клуба, тренера или главного тренера клуба.');
  const person = await byContact(x, data.contact);
  const list = kind === COACH ? await clubTeams(x, clubId, data.team_ids) : [];
  let role;
  try {
    const r = await grantRole(x, person.id, { kind, clubId }, by.id);
    if (!r.created) throw new OrgError('Такой доступ у человека уже есть.');
    role = r.role;
  } catch (e) {
    if (e instanceof GrantError) throw new OrgError(e.message);
    throw e;
  }
  if (kind === COACH) await setCoachTeams(x, role.id, list);
  const details: Change[] = [{ label: 'Роль', before: null, after: await roleTitle(x, role) }];
  if (kind === COACH) details.push({ label: 'Команды', before: null, after: teamNames(list) });
  await audit(x, {
    actor: by, role: await actingRole(x, by, ['club_head']), action: 'role_granted',
    object: { type: 'user', id: person.id, label: person.name }, subjectId: person.id, details,
  });
}

async function staffRole(x: Exec, clubId: string, roleId: string) {
  const [found] = isUuid(roleId) ? await x.select({ r: usersRole, u: usersUser }).from(usersRole).innerJoin(usersUser, eq(usersUser.id, usersRole.userId))
    .where(and(eq(usersRole.id, roleId), inArray(usersRole.kind, STAFF_KINDS), eq(usersRole.scope, 'club'), eq(usersRole.scopeId, clubId))) : [];
  if (!found) throw new OrgError('Такого доступа в клубе нет.', 404);
  return found;
}

async function updateCoachTeams(x: Exec, by: User, clubId: string, roleId: string, teamIds: unknown) {
  const { r, u } = await staffRole(x, clubId, roleId);
  if (r.kind !== COACH) throw new OrgError('Команды выбирают только у тренера клуба: главный тренер видит все.');
  const before = await x.select({ name: teams.name }).from(clubsCoachteam).innerJoin(teams, eq(teams.id, clubsCoachteam.teamId)).where(eq(clubsCoachteam.roleId, r.id));
  const list = await clubTeams(x, clubId, teamIds);
  await setCoachTeams(x, r.id, list);
  if (teamNames(before) !== teamNames(list)) {
    await audit(x, {
      actor: by, role: await actingRole(x, by, ['club_head']), action: 'coach_teams_changed',
      object: { type: 'user', id: u.id, label: u.name }, subjectId: u.id,
      details: [{ label: 'Команды', before: teamNames(before), after: teamNames(list) }],
    });
  }
}

async function revokeStaff(x: Exec, by: User, clubId: string, roleId: string) {
  const { r, u } = await staffRole(x, clubId, roleId);
  if (u.id === by.id) throw new OrgError('Свой доступ снять нельзя.');
  const title = await roleTitle(x, r);
  await revokeRole(x, r);
  await audit(x, {
    actor: by, role: await actingRole(x, by, ['club_head']), action: 'role_revoked',
    object: { type: 'user', id: u.id, label: u.name }, subjectId: u.id, details: [{ label: 'Роль', before: title, after: null }],
  });
}

// ── Тренер: свои команды ─────────────────────────────────────────────

/** Ближайший тур лиги команды — с сегодняшнего дня, а если таких нет — без даты. */
async function nextTours(x: Exec, divisionIds: string[]) {
  const today = localToday();
  const rows = divisionIds.length ? await x.select().from(tours).where(inArray(tours.divisionId, divisionIds)).orderBy(asc(tours.startsOn), asc(tours.number)) : [];
  const by = new Map<string, { number: number; city: string; starts_on: string | null }>();
  for (const t of rows) {
    if (by.has(t.divisionId) || (t.startsOn && t.startsOn < today)) continue;
    by.set(t.divisionId, { number: t.number, city: t.city, starts_on: t.startsOn });
  }
  return by;
}

/** Э24.1: команды тренера. */
async function coachTeams(x: Exec, user: User) {
  const ids = await coachedTeamIds(x, user.id);
  if (!ids.length) return [];
  const rows = await x.select({ t: teams, d: divisions, s: seasons, c: clubsClub }).from(teams).innerJoin(divisions, eq(divisions.id, teams.divisionId))
    .innerJoin(seasons, eq(seasons.id, divisions.seasonId)).innerJoin(clubsClub, eq(clubsClub.id, teams.clubId))
    .where(inArray(teams.id, ids)).orderBy(desc(seasons.year), asc(teams.name), asc(teams.id));
  const sizes = new Map((await x.select({ id: members.teamId, n: count() }).from(members).where(inArray(members.teamId, ids)).groupBy(members.teamId)).map((r) => [r.id, r.n]));
  const next = await nextTours(x, [...new Set(rows.map((r) => r.d.id))]);
  return rows.map(({ t, d, s, c }) => ({
    id: t.id, name: t.name, status: t.status, club_name: c.name, season_name: s.name, season_closed: s.closed, division_name: d.name, gender: d.gender,
    members_count: sizes.get(t.id) ?? 0, next_tour: s.closed ? null : next.get(d.id) ?? null,
  }));
}

/** Э24.2 (часть): состав команды на сезон — на чтение. Взноса и медицинского допуска игрока в системе нет. */
async function coachTeam(x: Exec, user: User, teamId: string) {
  if (!isUuid(teamId) || !(await coachedTeamIds(x, user.id)).includes(teamId)) throw new OrgError('Вы не допущены к этой команде.', 403);
  const team = (await coachTeams(x, user)).find((t) => t.id === teamId)!;
  const rows = await x.select({ u: usersUser, card: profiles }).from(members).innerJoin(usersUser, eq(usersUser.id, members.userId))
    .leftJoin(profiles, eq(profiles.userId, members.userId)).where(eq(members.teamId, teamId)).orderBy(asc(usersUser.name), asc(usersUser.id));
  return {
    ...team,
    members: rows.map(({ u, card }) => ({
      id: u.id, name: u.name, avatar: fileUrl(u.avatar), birth_year: card?.birthYear ?? null, region: card?.region ?? '', sex: card?.sex ?? '',
      rating: card && !card.removedAt ? card.value : null,
    })),
  };
}

// ── Ручки ────────────────────────────────────────────────────────────

const handled = <C>(work: (request: Request, ctx: C, user: User) => Promise<Response>) =>
  withLogin<C>(async (request, ctx, user) => {
    try {
      return await work(request, ctx, user);
    } catch (e) {
      if (e instanceof OrgError) return e.status === 403 ? denied(user, e.message) : json({ detail: e.message }, { status: e.status });
      throw e;
    }
  });

const tx = <T>(work: (x: Exec) => Promise<T>) => db().transaction((raw) => work(raw as unknown as Exec));
const clubParam = (request: Request) => new URL(request.url).searchParams.get('club');

/** GET /api/organization/?club= — организация руководителя: карточка, счётчики, очередь, команды, сотрудники. */
export const overviewRoute = handled(async (request, _ctx, user) => json(await overview(db(), user, clubParam(request))));

type ClubCtx = { params: Promise<{ pk: string }> };
type StaffCtx = { params: Promise<{ pk: string; roleId: string }> };

/** Клуб из адреса — только свой (иначе 403, у чужого клуба сотрудников не видно и не выдать). */
const ownClub = async (user: User, pk: string) => (await headClub(db(), user, isUuid(pk) ? pk : '00000000-0000-0000-0000-000000000000')).club.id;

/** POST /api/organization/<club>/staff/ {contact, kind, team_ids} — выдать доступ (Э23.2). */
export const staffGrantRoute = handled<ClubCtx>(async (request, { params }, user) => {
  const clubId = await ownClub(user, (await params).pk);
  const data = await readData(request);
  await tx((x) => grantStaff(x, user, clubId, data));
  return json(await overview(db(), user, clubId), { status: 201 });
});

/** PATCH /api/organization/<club>/staff/<role>/ {team_ids} — команды тренера. */
export const staffUpdateRoute = handled<StaffCtx>(async (request, { params }, user) => {
  const { pk, roleId } = await params;
  const clubId = await ownClub(user, pk);
  const data = await readData(request);
  await tx((x) => updateCoachTeams(x, user, clubId, roleId, data.team_ids ?? []));
  return json(await overview(db(), user, clubId));
});

/** DELETE /api/organization/<club>/staff/<role>/ — снять доступ (не себе). */
export const staffRevokeRoute = handled<StaffCtx>(async (_request, { params }, user) => {
  const { pk, roleId } = await params;
  const clubId = await ownClub(user, pk);
  await tx((x) => revokeStaff(x, user, clubId, roleId));
  return noContent();
});

/** GET /api/organization/coach/ — команды тренера клуба (Э24.1). */
export const coachRoute = handled(async (_request, _ctx, user) => json({ teams: await coachTeams(db(), user) }));

/** GET /api/organization/coach/teams/<id>/ — команда и её состав на сезон (Э24.2, на чтение). */
export const coachTeamRoute = handled<ClubCtx>(async (_request, { params }, user) => json(await coachTeam(db(), user, (await params).pk)));
