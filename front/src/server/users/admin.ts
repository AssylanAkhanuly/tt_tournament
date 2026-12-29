import 'server-only';

import { and, asc, count, desc, eq, exists, ilike, inArray, notExists, or, type SQL } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { clubsClub, leagueLeaguedivision, leagueLeagueseason, usersRole, usersUser } from '../db/schema';
import { actingRole, audit } from '../audit/log';
import { hasRole, notAuthenticated, withUser, type User } from '../auth/session';
import { json, noContent, notFound, readData, isUuid } from '../http/drf';
import { REGIONS } from '../rating/regions';
import { AGE_GROUPS, GRANTABLE, GrantError, grantRole, revokeRole, roleTitle, scopeLabels } from './grants';
import { roleLabel } from './service';
import { fileUrl } from '../files/storage';

/* Ручки экрана «Пользователи и роли» ✳ (30.11.2026, flows/01 Э1.5, Э1.11; ACCESS.md). Только
   администратору федерации (и служебной учётке `is_staff`): единственная роль, которая ведёт учётные
   записи и выдаёт роли (ROLES.md §1). Каждое действие — строка журнала в той же транзакции. */

const ADMIN_ROLES = ['federation_admin'];

export const isAccessAdmin = async (user: User | null) => !!user && (user.isStaff || (await hasRole(user, ...ADMIN_ROLES)));

/** Кто ведёт контент сайта ✳ (28.12.2026, роль 27): администратор федерации и технический админ. Порядок — старшинство:
 *  у кого обе роли, тот в журнале — администратор федерации. */
export const SITE_ROLES = ['federation_admin', 'technical_admin'];

export const isSiteAdmin = async (user: User | null) => !!user && (user.isStaff || (await hasRole(user, ...SITE_ROLES)));

type Handler<C> = (request: Request, context: C, user: User) => Promise<Response>;

const guarded = (allowed: (user: User) => Promise<boolean>, detail: string) => <C>(handler: Handler<C>) =>
  withUser<C>(async (request, context, user) => {
    if (!user) return notAuthenticated();
    if (!(await allowed(user))) return json({ detail }, { status: 403 });
    return handler(request, context, user);
  });

/** Ручка только для администратора федерации: учётки, роли, приглашения, журнал, обращения с сайта. */
export const adminOnly = guarded(isAccessAdmin, 'Только администратору федерации.');

/** Ручка контента сайта: новости, баннер, руководство, документы, галерея, партнёры, контакты. */
export const siteAdminOnly = guarded(isSiteAdmin, 'Только администратору федерации или техническому админу.');

const bad = (detail: string) => json({ detail }, { status: 400 });

/** Телефон — только настоящий номер: у учёток по почте вместо него служебная метка («feder-1a2b…»). */
const realPhone = (phone: string) => (/^\+?\d/.test(phone) ? phone : null);

async function rolesWire(x: Exec, userIds: string[]) {
  if (!userIds.length) return new Map<string, ReturnType<typeof roleWire>[]>();
  const rows = await x.select({ r: usersRole, by: usersUser.name }).from(usersRole).leftJoin(usersUser, eq(usersUser.id, usersRole.grantedById))
    .where(inArray(usersRole.userId, userIds)).orderBy(asc(usersRole.createdAt), asc(usersRole.id));
  const scopes = await scopeLabels(x, rows.map((row) => row.r));
  const by = new Map<string, ReturnType<typeof roleWire>[]>();
  rows.forEach((row, i) => by.set(row.r.userId, [...(by.get(row.r.userId) ?? []), roleWire(row.r, scopes[i], row.by)]));
  return by;
}

const roleWire = (r: typeof usersRole.$inferSelect, scopeLabel: string, grantedBy: string | null) => ({
  id: r.id,
  kind: r.kind,
  label: roleLabel(r.kind),
  scope: r.scope,
  scope_id: r.scopeId,
  scope_label: scopeLabel,
  granted_by: grantedBy,
  granted_at: new Date(r.createdAt).toISOString(),
});

const userWire = (u: User, roles: ReturnType<typeof roleWire>[]) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  phone: realPhone(u.phone),
  is_active: u.isActive,
  is_staff: u.isStaff,
  created_at: new Date(u.createdAt).toISOString(),
  last_login: u.lastLogin ? new Date(u.lastLogin).toISOString() : null,
  avatar: fileUrl(u.avatar),
  roles,
});

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;

/** GET /api/auth/admin/users/?q=&role=&status=active|inactive&page=&page_size= — по имени, 50 на странице. */
export const usersListRoute = adminOnly(async (request) => {
  const x = db();
  const p = new URL(request.url).searchParams;
  const where: SQL[] = [];
  const q = (p.get('q') ?? '').trim();
  if (q) where.push(or(ilike(usersUser.name, like(q)), ilike(usersUser.email, like(q)), ilike(usersUser.phone, like(q)))!);
  const role = p.get('role');
  if (role === 'none') {
    where.push(withoutRoles(x));
  } else if (role) {
    where.push(exists(x.select({ id: usersRole.id }).from(usersRole).where(and(eq(usersRole.userId, usersUser.id), eq(usersRole.kind, role)))));
  }
  const status = p.get('status');
  if (status === 'active') where.push(eq(usersUser.isActive, true));
  if (status === 'inactive') where.push(eq(usersUser.isActive, false));
  const pageSize = Math.min(Math.max(Number(p.get('page_size')) || 50, 1), 200);
  const page = Math.max(Number(p.get('page')) || 1, 1);
  const cond = where.length ? and(...where) : undefined;
  const [{ n }] = await x.select({ n: count() }).from(usersUser).where(cond);
  const rows = await x.select().from(usersUser).where(cond).orderBy(asc(usersUser.name), asc(usersUser.id)).limit(pageSize).offset((page - 1) * pageSize);
  const roles = await rolesWire(x, rows.map((u) => u.id));
  return json({ count: n, results: rows.map((u) => userWire(u, roles.get(u.id) ?? [])) });
});

// «Без роли» — учётки, у которых нет ни одной роли (заведены телефоном в прототипе, остались после отзыва).
const withoutRoles = (x: Exec) => notExists(x.select({ id: usersRole.id }).from(usersRole).where(eq(usersRole.userId, usersUser.id)));

type PkCtx = { params: Promise<{ pk: string }> };

async function target(params: PkCtx['params']) {
  const { pk } = await params;
  if (!isUuid(pk)) return null;
  const [u] = await db().select().from(usersUser).where(eq(usersUser.id, pk));
  return u ?? null;
}

async function card(x: Exec, u: User) {
  return userWire(u, (await rolesWire(x, [u.id])).get(u.id) ?? []);
}

/** GET /api/auth/admin/users/<id>/ — карточка с ролями: кто выдал и когда. */
export const userDetailRoute = adminOnly<PkCtx>(async (_request, { params }) => {
  const u = await target(params);
  if (!u) return notFound();
  return json(await card(db(), u));
});

/** PATCH /api/auth/admin/users/<id>/ {is_active} — выключить или включить учётку. Выключенная не входит
 *  и не работает открытыми сессиями (`authenticate` отвечает 401 на каждый запрос). Себя не выключить. */
export const userUpdateRoute = adminOnly<PkCtx>(async (request, { params }, user) => {
  const u = await target(params);
  if (!u) return notFound();
  const data = await readData(request);
  if (typeof data.is_active !== 'boolean') return json({ is_active: ['Нужно true или false.'] }, { status: 400 });
  if (u.id === user.id && !data.is_active) return bad('Свою учётную запись выключить нельзя.');
  const active = data.is_active;
  const x = db();
  if (u.isActive !== active) {
    await x.transaction(async (raw) => {
      const tx = raw as unknown as Exec;
      await tx.update(usersUser).set({ isActive: active }).where(eq(usersUser.id, u.id));
      await audit(tx, {
        actor: user, role: await actingRole(tx, user, ADMIN_ROLES), action: active ? 'account_activated' : 'account_deactivated',
        object: { type: 'user', id: u.id, label: u.name }, subjectId: u.id,
        details: [{ label: 'Учётная запись', before: active ? 'выключена' : 'активна', after: active ? 'активна' : 'выключена' }],
      });
    });
  }
  const [saved] = await x.select().from(usersUser).where(eq(usersUser.id, u.id));
  return json(await card(x, saved));
});

/** POST /api/auth/admin/users/<id>/roles/ {kind, region, age_group, club_id} — выдать роль. */
export const roleGrantRoute = adminOnly<PkCtx>(async (request, { params }, user) => {
  const u = await target(params);
  if (!u) return notFound();
  const data = await readData(request);
  const input = { kind: String(data.kind ?? ''), region: data.region as string, ageGroup: data.age_group as string, clubId: data.club_id as string, divisionId: data.division_id as string };
  const x = db();
  try {
    await x.transaction(async (raw) => {
      const tx = raw as unknown as Exec;
      const { role, created } = await grantRole(tx, u.id, input, user.id);
      if (!created) throw new GrantError('Такая роль у человека уже есть.');
      await audit(tx, {
        actor: user, role: await actingRole(tx, user, ADMIN_ROLES), action: 'role_granted',
        object: { type: 'user', id: u.id, label: u.name }, subjectId: u.id,
        details: [{ label: 'Роль', before: null, after: await roleTitle(tx, role) }],
      });
    });
  } catch (e) {
    if (e instanceof GrantError) return bad(e.message);
    throw e;
  }
  const [saved] = await x.select().from(usersUser).where(eq(usersUser.id, u.id));
  return json(await card(x, saved), { status: 201 });
});

type RoleCtx = { params: Promise<{ pk: string; roleId: string }> };

/** DELETE /api/auth/admin/users/<id>/roles/<role_id>/ — отозвать. Свою роль администратора — нельзя:
 *  иначе последний администратор закрыл бы экран сам себе. */
export const roleRevokeRoute = adminOnly<RoleCtx>(async (_request, { params }, user) => {
  const { pk, roleId } = await params;
  if (!isUuid(pk) || !isUuid(roleId)) return notFound();
  const x = db();
  const [found] = await x.select({ r: usersRole, u: usersUser }).from(usersRole).innerJoin(usersUser, eq(usersUser.id, usersRole.userId))
    .where(and(eq(usersRole.id, roleId), eq(usersRole.userId, pk)));
  if (!found) return notFound();
  if (found.u.id === user.id && found.r.kind === 'federation_admin') return bad('Свою роль администратора федерации отозвать нельзя.');
  await x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    const title = await roleTitle(tx, found.r);
    await revokeRole(tx, found.r);
    await audit(tx, {
      actor: user, role: await actingRole(tx, user, ADMIN_ROLES), action: 'role_revoked',
      object: { type: 'user', id: found.u.id, label: found.u.name }, subjectId: found.u.id,
      details: [{ label: 'Роль', before: title, after: null }],
    });
  });
  return noContent();
});

/** GET /api/auth/admin/options/ — из чего выбирать в окнах выдачи роли и приглашения. */
export const accessOptionsRoute = adminOnly(async () => {
  const clubs = await db().select({ id: clubsClub.id, name: clubsClub.name }).from(clubsClub).orderBy(asc(clubsClub.name));
  // Лиги незакрытых сезонов — область «Администратора лиги» ✳ 29.12.2026.
  const divisions = await db().select({ d: leagueLeaguedivision, season: leagueLeagueseason.name }).from(leagueLeaguedivision).innerJoin(leagueLeagueseason, eq(leagueLeagueseason.id, leagueLeaguedivision.seasonId))
    .where(eq(leagueLeagueseason.closed, false)).orderBy(desc(leagueLeagueseason.year), desc(leagueLeaguedivision.gender), asc(leagueLeaguedivision.level));
  return json({
    divisions: divisions.map(({ d, season }) => ({ id: d.id, name: `${d.name}, ${d.gender === 'm' ? 'мужчины' : 'женщины'} · ${season}` })),
    roles: Object.entries(GRANTABLE).map(([kind, scope]) => ({ kind, label: roleLabel(kind), scope })),
    regions: REGIONS,
    age_groups: Object.entries(AGE_GROUPS).map(([id, label]) => ({ id, label })),
    clubs,
  });
});
