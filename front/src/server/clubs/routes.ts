import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, asc, count, eq, inArray } from 'drizzle-orm';

import { db } from '../db/client';
import { clubsClub as clubs, clubsClubadmin as admins, clubsClubtable as tables, tournamentsTournament, usersUser } from '../db/schema';
import { notAuthenticated, withLogin, withUser, type User } from '../auth/session';
import { fields, bool, int, text } from '../http/fields';
import { intParam, isoDateTime, isUuid, json, noContent, notFound, readData } from '../http/drf';
import { fileUrl, remove, save } from '../files/storage';
import { serializeUsers } from '../users/service';

/* Клубы ✳ (29.11.2026, перенос back/clubs — MIGRATION.md): список и карточка открыты всем; правит
   администратор клуба (или staff), заводит и удаляет клуб — staff. */

type Club = typeof clubs.$inferSelect;
type PkCtx = { params: Promise<{ pk: string }> };

async function clubOr404(pk: string): Promise<Club | null> {
  if (!isUuid(pk)) return null;
  const [c] = await db().select().from(clubs).where(eq(clubs.id, pk));
  return c ?? null;
}

async function isClubAdmin(user: User | null, club: Club) {
  if (!user) return false;
  if (user.isStaff) return true;
  return (await db().select({ id: admins.id }).from(admins).where(and(eq(admins.clubId, club.id), eq(admins.userId, user.id))).limit(1)).length > 0;
}

const ONLY_ADMINS = () => json({ detail: 'Только администраторы клуба.' }, { status: 403 });

/** `ClubSerializer` для нескольких клубов: счётчики — тремя запросами на всех. */
async function serializeClubs(rows: Club[], request: Request, user: User | null) {
  const ids = rows.map((c) => c.id);
  if (!ids.length) return [];
  const [t, n, a, mine] = await Promise.all([
    db().select({ id: tables.clubId, n: count() }).from(tables).where(and(inArray(tables.clubId, ids), eq(tables.isActive, true))).groupBy(tables.clubId),
    db().select({ id: tournamentsTournament.clubId, n: count() }).from(tournamentsTournament).where(inArray(tournamentsTournament.clubId, ids)).groupBy(tournamentsTournament.clubId),
    db().select({ id: admins.clubId, n: count() }).from(admins).where(inArray(admins.clubId, ids)).groupBy(admins.clubId),
    user ? db().select({ id: admins.clubId }).from(admins).where(and(inArray(admins.clubId, ids), eq(admins.userId, user.id))) : Promise.resolve([]),
  ]);
  const by = (list: { id: string | null; n: number }[]) => new Map(list.map((r) => [r.id, r.n]));
  const [tc, nc, ac] = [by(t), by(n), by(a)];
  const adminOf = new Set(mine.map((m) => m.id));
  return rows.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description,
    created_at: isoDateTime(c.createdAt),
    photo: fileUrl(c.photo, request),
    table_count: tc.get(c.id) ?? 0,
    tournament_count: nc.get(c.id) ?? 0,
    admin_count: ac.get(c.id) ?? 0,
    is_admin: !!user && (user.isStaff || adminOf.has(c.id)),
  }));
}
const serializeClub = async (c: Club, request: Request, user: User | null) => (await serializeClubs([c], request, user))[0];

const tableWire = (t: typeof tables.$inferSelect) => ({
  id: t.id, number: t.number, name: t.name, display_name: t.name || `Стол ${t.number}`, is_active: t.isActive,
});

async function adminWire(rows: (typeof admins.$inferSelect)[]) {
  const users = rows.length ? await db().select().from(usersUser).where(inArray(usersUser.id, rows.map((r) => r.userId))) : [];
  const ser = new Map((await serializeUsers(users)).map((u) => [u.id, u]));
  return rows.map((r) => ({ id: r.id, user: ser.get(r.userId), added_at: isoDateTime(r.addedAt) }));
}

// ─── Клубы ───────────────────────────────────────────────────────────────────

/** GET /api/clubs/ — всем; POST — только staff (создатель становится администратором). */
export const listRoute = withUser(async (request, _ctx, user) => {
  const rows = await db().select().from(clubs).orderBy(asc(clubs.name));
  return json(await serializeClubs(rows, request, user));
});

/** Поля клуба: название обязательно и не пустое, описание — любое. PATCH проверяет только присланное. */
function clubInput(data: Record<string, unknown>, partial: boolean) {
  const spec = { name: text(200), description: text(1_000_000) };
  const used = partial ? Object.fromEntries(Object.entries(spec).filter(([k]) => k in data)) : spec;
  const v = fields<{ name?: string; description?: string }>(data, used);
  if (v.ok && v.value.name === '') return { ok: false as const, errors: { name: ['Это поле не может быть пустым.'] } };
  return v;
}

export const createRoute = withUser(async (request, _ctx, user) => {
  if (!user) return notAuthenticated();
  if (!user.isStaff) return json({ detail: 'Только суперадминистраторы могут создавать клубы.' }, { status: 403 });
  const data = await readData(request);
  if (!('description' in data)) data.description = '';
  const v = clubInput(data, false);
  if (!v.ok) return json(v.errors, { status: 400 });
  const club = await db().transaction(async (tx) => {
    const [c] = await tx.insert(clubs).values({
      id: randomUUID(), name: v.value.name!, description: v.value.description ?? '', photo: null, createdById: user.id, createdAt: new Date().toISOString(),
    }).returning();
    await tx.insert(admins).values({ clubId: c.id, userId: user.id, addedById: user.id, addedAt: new Date().toISOString() });
    return c;
  });
  return json(await serializeClub(club, request, user), { status: 201 });
});

/** GET /api/clubs/my/ — клубы, где ты администратор (staff — все). */
export const myRoute = withLogin(async (request, _ctx, user) => {
  const rows = user.isStaff
    ? await db().select().from(clubs).orderBy(asc(clubs.name))
    : await db().select({ c: clubs }).from(clubs).innerJoin(admins, eq(admins.clubId, clubs.id)).where(eq(admins.userId, user.id)).orderBy(asc(clubs.name)).then((r) => r.map((x) => x.c));
  return json(await serializeClubs(rows, request, user));
});

export const detailRoute = withUser<PkCtx>(async (request, { params }, user) => {
  const club = await clubOr404((await params).pk);
  return club ? json(await serializeClub(club, request, user)) : notFound();
});

export const patchRoute = withLogin<PkCtx>(async (request, { params }, user) => {
  const club = await clubOr404((await params).pk);
  if (!club) return notFound();
  if (!(await isClubAdmin(user, club))) return ONLY_ADMINS();
  const v = clubInput(await readData(request), true);
  if (!v.ok) return json(v.errors, { status: 400 });
  const [saved] = await db().update(clubs).set(v.value).where(eq(clubs.id, club.id)).returning();
  return json(await serializeClub(saved, request, user));
});

export const deleteRoute = withLogin<PkCtx>(async (_request, { params }, user) => {
  const club = await clubOr404((await params).pk);
  if (!club) return notFound();
  if (!user.isStaff) return json({ detail: 'Только суперадминистраторы.' }, { status: 403 });
  await db().delete(clubs).where(eq(clubs.id, club.id));
  return noContent();
});

/** POST|DELETE /api/clubs/<pk>/photo/ — снимок клуба (администратор клуба). */
export const photoPostRoute = withLogin<PkCtx>(async (request, { params }, user) => {
  const club = await clubOr404((await params).pk);
  if (!club) return notFound();
  if (!(await isClubAdmin(user, club))) return json({ detail: 'Нет прав.' }, { status: 403 });
  const file = await request.formData().then((f) => f.get('photo'), () => null);
  if (!(file instanceof File)) return json({ detail: 'Файл не передан.' }, { status: 400 });
  await remove(club.photo);
  const name = await save('club_photos', file.name, new Uint8Array(await file.arrayBuffer()));
  const [saved] = await db().update(clubs).set({ photo: name }).where(eq(clubs.id, club.id)).returning();
  return json(await serializeClub(saved, request, user));
});

export const photoDeleteRoute = withLogin<PkCtx>(async (request, { params }, user) => {
  let club = await clubOr404((await params).pk);
  if (!club) return notFound();
  if (!(await isClubAdmin(user, club))) return json({ detail: 'Нет прав.' }, { status: 403 });
  if (club.photo) {
    await remove(club.photo);
    [club] = await db().update(clubs).set({ photo: null }).where(eq(clubs.id, club.id)).returning();
  }
  return json(await serializeClub(club, request, user));
});

// ─── Столы ───────────────────────────────────────────────────────────────────

export const tablesRoute = async (_request: Request, { params }: PkCtx) => {
  const club = await clubOr404((await params).pk);
  if (!club) return notFound();
  return json((await db().select().from(tables).where(eq(tables.clubId, club.id)).orderBy(asc(tables.number))).map(tableWire));
};

export const tableCreateRoute = withLogin<PkCtx>(async (request, { params }, user) => {
  const club = await clubOr404((await params).pk);
  if (!club) return notFound();
  if (!(await isClubAdmin(user, club))) return ONLY_ADMINS();
  const data = await readData(request);
  if (data.number === undefined || data.number === null) return json({ detail: 'Укажите номер стола.' }, { status: 400 });
  const number = Number(data.number);
  if (!Number.isInteger(number) || number < 1) return json({ detail: 'Номер стола должен быть положительным числом.' }, { status: 400 });
  const taken = await db().select({ id: tables.id }).from(tables).where(and(eq(tables.clubId, club.id), eq(tables.number, number))).limit(1);
  if (taken.length) return json({ detail: `Стол №${number} уже существует в этом клубе.` }, { status: 400 });
  const [t] = await db().insert(tables).values({ clubId: club.id, number, name: String(data.name ?? '').trim(), isActive: true }).returning();
  return json(tableWire(t), { status: 201 });
});

type TableCtx = { params: Promise<{ pk: string; tableId: string }> };

async function tableOr404(pk: string, tableId: string) {
  const club = await clubOr404(pk);
  const id = intParam(tableId);
  if (!club || id === null) return null;
  const [t] = await db().select().from(tables).where(and(eq(tables.id, id), eq(tables.clubId, club.id)));
  return t ? { club, table: t } : null;
}

export const tablePatchRoute = withLogin<TableCtx>(async (request, { params }, user) => {
  const { pk, tableId } = await params;
  const found = await tableOr404(pk, tableId);
  if (!found) return notFound();
  if (!(await isClubAdmin(user, found.club))) return ONLY_ADMINS();
  const data = await readData(request);
  const spec = { number: int(0, 2147483647), name: text(100), is_active: bool };
  const v = fields<{ number?: number; name?: string; is_active?: boolean }>(data,
    Object.fromEntries(Object.entries(spec).filter(([k]) => k in data)));
  if (!v.ok) return json(v.errors, { status: 400 });
  const { number, name, is_active } = v.value;
  if (number !== undefined && number !== found.table.number) {
    const taken = await db().select({ id: tables.id }).from(tables).where(and(eq(tables.clubId, found.club.id), eq(tables.number, number))).limit(1);
    if (taken.length) return json({ non_field_errors: ['Поля club, number должны производить массив с уникальными значениями.'] }, { status: 400 });
  }
  const [t] = await db().update(tables).set({
    ...(number !== undefined ? { number } : {}), ...(name !== undefined ? { name } : {}), ...(is_active !== undefined ? { isActive: is_active } : {}),
  }).where(eq(tables.id, found.table.id)).returning();
  return json(tableWire(t));
});

export const tableDeleteRoute = withLogin<TableCtx>(async (_request, { params }, user) => {
  const { pk, tableId } = await params;
  const found = await tableOr404(pk, tableId);
  if (!found) return notFound();
  if (!(await isClubAdmin(user, found.club))) return ONLY_ADMINS();
  await db().delete(tables).where(eq(tables.id, found.table.id));
  return noContent();
});

// ─── Администраторы ──────────────────────────────────────────────────────────

export const adminsRoute = withLogin<PkCtx>(async (_request, { params }, user) => {
  const club = await clubOr404((await params).pk);
  if (!club) return notFound();
  if (!(await isClubAdmin(user, club))) return ONLY_ADMINS();
  return json(await adminWire(await db().select().from(admins).where(eq(admins.clubId, club.id)).orderBy(asc(admins.addedAt))));
});

export const adminAddRoute = withLogin<PkCtx>(async (request, { params }, user) => {
  const club = await clubOr404((await params).pk);
  if (!club) return notFound();
  if (!(await isClubAdmin(user, club))) return ONLY_ADMINS();
  const phone = String((await readData(request)).phone ?? '').trim();
  if (!phone) return json({ detail: 'Укажите номер телефона.' }, { status: 400 });
  const [target] = await db().select().from(usersUser).where(eq(usersUser.phone, phone)).limit(1);
  if (!target) return json({ detail: 'Пользователь с таким номером не найден.' }, { status: 404 });
  const [existing] = await db().select().from(admins).where(and(eq(admins.clubId, club.id), eq(admins.userId, target.id)));
  if (existing) return json((await adminWire([existing]))[0]);
  const [created] = await db().insert(admins).values({ clubId: club.id, userId: target.id, addedById: user.id, addedAt: new Date().toISOString() }).returning();
  return json((await adminWire([created]))[0], { status: 201 });
});

export const adminRemoveRoute = withLogin<{ params: Promise<{ pk: string; adminId: string }> }>(async (_request, { params }, user) => {
  const { pk, adminId } = await params;
  const club = await clubOr404(pk);
  if (!club) return notFound();
  if (!(await isClubAdmin(user, club))) return ONLY_ADMINS();
  const id = intParam(adminId);
  const [membership] = id === null ? [] : await db().select().from(admins).where(and(eq(admins.id, id), eq(admins.clubId, club.id)));
  if (!membership) return notFound();
  const [{ n }] = await db().select({ n: count() }).from(admins).where(eq(admins.clubId, club.id));
  if (n <= 1) return json({ detail: 'Нельзя удалить последнего администратора клуба.' }, { status: 400 });
  await db().delete(admins).where(eq(admins.id, membership.id));
  return noContent();
});
