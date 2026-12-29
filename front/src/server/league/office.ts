import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';

import { actingRole, audit } from '../audit/log';
import type { User } from '../auth/session';
import type { Exec } from '../db/client';
import {
  leagueLeaguedivision as divisions, leagueLeagueseason as seasons, leagueTeam as teams, leagueTransfer as transfers, usersRole, usersUser as users,
} from '../db/schema';
import { isoPy, nowMicro } from '../http/drf';
import { GrantError, grantRole, revokeRole, roleTitle, scopeLabels } from '../users/grants';
import { roleLabel } from '../users/service';
import { allowed, sideOf, STAFF_KINDS, TEAM_OWNER } from './access';
import { DIVISION_ADMIN, LEAGUE_KINDS } from './rights';
import { clip, LeagueError, open, registrationActive, teamContext, type TeamContext } from './services';
import { byContact, log, notify, teamLabel } from './teams';

/* Работа Оргкомитета ЕЛНТ помимо заявок ✳ (29.12.2026, LEAGUE.md «Роли Лиги»): передача команды другой
   учётке, выдача ролей Лиги. */

const text = (v: unknown, max: number) => clip(String(v ?? '').trim(), max);
const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

// ── Передача команды ─────────────────────────────────────────────────

/** Можно ли передать команду: пока идёт регистрация (документ ролей: не между закрытием регистрации и концом сезона). */
function movable(c: TeamContext) {
  open(c.season);
  if (!registrationActive(c.season)) throw new LeagueError('Команду передают, пока идёт регистрация.');
}

export async function requestTransfer(x: Exec, c: TeamContext, contact: unknown, by: User) {
  if ((await sideOf(x, by, c.team)) !== 'owner') throw new LeagueError('Передаёт команду её представитель.', 403);
  movable(c);
  const to = await byContact(x, contact);
  if (to.id === c.team.ownerId || to.id === by.id) throw new LeagueError('Это и есть представитель команды.');
  if ((await x.select({ id: transfers.id }).from(transfers).where(and(eq(transfers.teamId, c.team.id), eq(transfers.status, 'pending')))).length) throw new LeagueError('Передача уже ждёт решения.');
  await x.insert(transfers).values({ id: randomUUID(), teamId: c.team.id, fromId: c.team.ownerId, toId: to.id });
  await log(x, by, 'league_transfer_requested', c, [{ label: 'Кому', before: null, after: to.name }], to.id);
}

const who = (id: string | null, names: Map<string, string>) => (id ? names.get(id) ?? '' : '');

export async function transferList(x: Exec, user: User, teamId?: string) {
  if (!teamId && !(await allowed(x, user, 'transfers', 'view'))) throw new LeagueError('Передачи команд решает администратор ЕЛНТ.', 403);
  const rows = await x.select({ t: transfers, team: teams.name, division: divisions.name, season: seasons.name }).from(transfers).innerJoin(teams, eq(teams.id, transfers.teamId))
    .innerJoin(divisions, eq(divisions.id, teams.divisionId)).innerJoin(seasons, eq(seasons.id, divisions.seasonId)).where(teamId ? eq(transfers.teamId, teamId) : undefined)
    .orderBy(sql`(${transfers.status} = 'pending') desc`, desc(transfers.createdAt));
  const ids = [...new Set(rows.flatMap(({ t }) => [t.fromId, t.toId, t.decidedById]).filter((v): v is string => !!v))];
  const names = new Map(ids.length ? (await x.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, ids))).map((u) => [u.id, u.name]) : []);
  return rows.map(({ t, team, division, season }) => ({
    id: t.id, team_id: t.teamId, team, division, season, from: who(t.fromId, names), to: who(t.toId, names), status: t.status, comment: t.comment, created_at: isoPy(t.createdAt), decided_by: who(t.decidedById, names),
  }));
}

export async function decideTransfer(x: Exec, id: string, d: Record<string, unknown>, by: User) {
  if (!(await allowed(x, by, 'transfers', 'edit', null))) throw new LeagueError('Передачи команд решает администратор ЕЛНТ.', 403);
  const [t] = isId(id) ? await x.select().from(transfers).where(eq(transfers.id, id)).for('update') : [];
  const c = t ? await teamContext(x, t.teamId) : null;
  if (!t || !c) throw new LeagueError('Не найдено.', 404);
  if (t.status !== 'pending') throw new LeagueError('По передаче уже есть решение.');
  if (t.toId === by.id || t.fromId === by.id) throw new LeagueError('Передачу своей команды решает другой сотрудник.', 403);
  const stamp = { decidedById: by.id, decidedAt: nowMicro() };
  const [to] = await x.select().from(users).where(eq(users.id, t.toId));
  if (d.decision === 'approve') {
    movable(c);
    await x.update(transfers).set({ ...stamp, status: 'approved' }).where(eq(transfers.id, t.id));
    await x.update(teams).set({ ownerId: to.id }).where(eq(teams.id, c.team.id));
    await x.delete(usersRole).where(and(eq(usersRole.userId, to.id), eq(usersRole.kind, 'team_coach'), eq(usersRole.scopeId, c.team.id)));
    await asLeague(() => grantRole(x, to.id, { kind: TEAM_OWNER }, by.id));
    await log(x, by, 'league_team_transferred', c, [{ label: 'Представитель', before: t.fromId ? (await x.select({ n: users.name }).from(users).where(eq(users.id, t.fromId)))[0]?.n ?? null : null, after: to.name }], to.id);
    for (const u of [t.fromId, t.toId]) await notify(x, u, 'Команда передана', `${teamLabel(c)}: ${to.name}`);
    return;
  }
  const comment = text(d.comment, 500);
  if (d.decision !== 'decline' || !comment) throw new LeagueError('Укажите причину отказа.');
  await x.update(transfers).set({ ...stamp, status: 'declined', comment }).where(eq(transfers.id, t.id));
  await log(x, by, 'league_transfer_declined', c, [{ label: 'Причина', before: null, after: comment }]);
  await notify(x, t.fromId, 'В передаче команды отказано', `${teamLabel(c)}: ${comment}`);
}

// ── Роли Лиги ────────────────────────────────────────────────────────

const asLeague = async <T>(work: () => Promise<T>): Promise<T> => {
  try { return await work(); } catch (e) {
    if (e instanceof GrantError) throw new LeagueError(e.message);
    throw e;
  }
};

async function rolesOnly(x: Exec, user: User) {
  if (!(await allowed(x, user, 'roles', 'edit', null))) throw new LeagueError('Роли Лиги выдаёт администратор ЕЛНТ.', 403);
}

/** Люди с ролями Лиги и из чего выбирать при выдаче. */
export async function leagueRoles(x: Exec, user: User) {
  await rolesOnly(x, user);
  const rows = await x.select({ r: usersRole, name: users.name, email: users.email }).from(usersRole).innerJoin(users, eq(users.id, usersRole.userId)).where(inArray(usersRole.kind, LEAGUE_KINDS)).orderBy(asc(users.name), asc(usersRole.createdAt));
  const scopes = await scopeLabels(x, rows.map((r) => r.r));
  const leagues = await x.select({ d: divisions, season: seasons.name }).from(divisions).innerJoin(seasons, eq(seasons.id, divisions.seasonId)).where(eq(seasons.closed, false)).orderBy(desc(seasons.year), desc(divisions.gender), asc(divisions.level));
  return {
    rows: rows.map(({ r, name, email }, i) => ({ id: r.id, user_id: r.userId, name, email, kind: r.kind, label: roleLabel(r.kind), scope: scopes[i] })),
    kinds: LEAGUE_KINDS.map((id) => ({ id, label: roleLabel(id), scoped: id === DIVISION_ADMIN })),
    divisions: leagues.map(({ d, season }) => ({ id: d.id, label: `${d.name}, ${d.gender === 'm' ? 'мужчины' : 'женщины'} · ${season}` })),
  };
}

export async function giveRole(x: Exec, d: Record<string, unknown>, by: User) {
  await rolesOnly(x, by);
  const kind = String(d.kind ?? '');
  if (!LEAGUE_KINDS.includes(kind)) throw new LeagueError('Выберите роль Лиги.');
  const u = await byContact(x, d.contact);
  const { role, created } = await asLeague(() => grantRole(x, u.id, { kind, divisionId: d.division_id as string }, by.id));
  if (!created) throw new LeagueError(`У ${u.name} эта роль уже есть.`);
  await audit(x, { actor: by, role: await actingRole(x, by, STAFF_KINDS), action: 'role_granted', object: { type: 'user', id: u.id, label: u.name }, subjectId: u.id, details: [{ label: 'Роль', before: null, after: await roleTitle(x, role) }] });
  await notify(x, u.id, 'Вам выдана роль', await roleTitle(x, role));
}

export async function takeRole(x: Exec, roleId: string, by: User) {
  await rolesOnly(x, by);
  const [row] = isId(roleId) ? await x.select({ r: usersRole, name: users.name }).from(usersRole).innerJoin(users, eq(users.id, usersRole.userId)).where(and(eq(usersRole.id, roleId), inArray(usersRole.kind, LEAGUE_KINDS))) : [];
  if (!row) throw new LeagueError('Не найдено.', 404);
  if (row.r.userId === by.id && row.r.kind === 'league_admin') throw new LeagueError('Свою роль администратора ЕЛНТ снимает другой администратор.');
  const title = await roleTitle(x, row.r);
  await revokeRole(x, row.r);
  await audit(x, { actor: by, role: await actingRole(x, by, STAFF_KINDS), action: 'role_revoked', object: { type: 'user', id: row.r.userId, label: row.name }, subjectId: row.r.userId, details: [{ label: 'Роль', before: title, after: null }] });
}
