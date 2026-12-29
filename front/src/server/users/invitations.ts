import 'server-only';

import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { clubsClub, usersInvitation, usersUser } from '../db/schema';
import { actingRole, audit } from '../audit/log';
import { checkPassword } from '../auth/password';
import { withUser, type User } from '../auth/session';
import { json, noContent, notFound, readData, isUuid, type FieldErrors } from '../http/drf';
import { readAccount, createAccount, signedIn } from './accounts';
import { adminOnly } from './admin';
import { GrantError, grantRole, roleTitle, scopeFor } from './grants';
import { roleLabel, serializeUser } from './service';

/* Приглашение человека на роль ✳ (30.11.2026, flows/01 Э1.10, flows/00 Э0.6; ACCESS.md «Приглашения»).
   Администратор федерации выпускает одноразовую ссылку со сроком 7 дней (✳ flows/01 Э1.10) — учётки
   ещё нет. Канала отправки в системе нет намеренно: ссылку отправляют чем угодно. Человек открывает
   её, заводит вход (или входит в свою учётку) и получает роль приглашения — учётка появляется в этот
   момент. В базе — только отпечаток ссылки (sha256): саму ссылку видит один раз тот, кто её выпустил.

   По флоу человек подтверждает себя ИИН и кодом из SMS, и пересланная ссылка чужого не пустит. Пока
   Smart Bridge не подключён (QUESTIONS 19), доказательство одно — сама ссылка: кто её открыл, тот и
   принял. Это записано в «Чего ещё нет» ACCESS.md. */

export const INVITATION_DAYS = 7;

export type InvitationState = 'pending' | 'expired' | 'accepted' | 'declined' | 'revoked';
type Invitation = typeof usersInvitation.$inferSelect;

export const STATE_LABELS: Record<InvitationState, string> = {
  pending: 'Ждёт ответа',
  expired: 'Срок вышел',
  accepted: 'Принято',
  declined: 'Это не я',
  revoked: 'Отозвано',
};

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Состояние: «ждёт» с прошедшим сроком — «срок вышел». */
export function stateOf(inv: Pick<Invitation, 'status' | 'expiresAt'>, now = new Date()): InvitationState {
  if (inv.status === 'pending' && new Date(inv.expiresAt).getTime() <= now.getTime()) return 'expired';
  return inv.status as InvitationState;
}

export class InvitationError extends Error {}

const REFUSED: Record<Exclude<InvitationState, 'pending'>, string> = {
  expired: 'Срок приглашения вышел — попросите новое.',
  accepted: 'Приглашение уже принято — войдите.',
  declined: 'Приглашение закрыто.',
  revoked: 'Приглашение отозвано.',
};

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v)).trim();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type InvitationInput = Record<string, unknown>;

/** Выпустить приглашение. Обязательны ФИО и хотя бы один контакт (Э1.10); роль и область — по тем же
 *  правилам, что и выдача роли. Ответ — запись и сама ссылка (один раз). */
export async function createInvitation(x: Exec, by: User, data: InvitationInput, now = new Date()) {
  const errors: FieldErrors = {};
  const name = str(data.name);
  const email = str(data.email).toLowerCase();
  const phone = str(data.phone).replace(/[\s()-]/g, '');
  const yearRaw = str(data.birth_year);
  const birthYear = yearRaw ? Number(yearRaw) : null;
  if (!name) errors.name = ['Укажите фамилию, имя и отчество.'];
  else if (name.length > 150) errors.name = ['Не длиннее 150 знаков.'];
  if (!email && !phone) errors.email = ['Нужен хотя бы один контакт — почта или телефон.'];
  if (email && (!EMAIL.test(email) || email.length > 254)) errors.email = ['Почта указана неверно.'];
  if (phone && !/^\+?\d{10,15}$/.test(phone)) errors.phone = ['Телефон — цифрами, например +77011234567.'];
  if (birthYear !== null && !(Number.isInteger(birthYear) && birthYear >= 1920 && birthYear <= now.getFullYear())) errors.birth_year = ['Год рождения указан неверно.'];
  const input = { kind: str(data.kind), region: str(data.region), ageGroup: str(data.age_group), clubId: str(data.club_id), divisionId: str(data.division_id) };
  let scope;
  try {
    scope = scopeFor(input);
    if (scope.scope === 'club' && !(await x.select({ id: clubsClub.id }).from(clubsClub).where(eq(clubsClub.id, scope.scopeId!))).length) throw new GrantError('Клуб не найден.');
  } catch (e) {
    if (!(e instanceof GrantError)) throw e;
    errors.kind = [e.message];
  }
  if (Object.keys(errors).length || !scope) return { ok: false as const, errors };

  const token = randomBytes(24).toString('base64url');
  const [inv] = await x.insert(usersInvitation).values({
    id: randomUUID(), tokenHash: hashToken(token), name, email, phone, birthYear, kind: input.kind,
    scope: scope.scope, scopeId: scope.scopeId, region: scope.region, ageGroup: scope.ageGroup, status: 'pending',
    createdById: by.id, createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + INVITATION_DAYS * 24 * 3600 * 1000).toISOString(),
  }).returning();
  // Учётка с теми же контактами уже есть — экран предлагает выдать роль ей, а не плодить вторую.
  const contacts = [email ? sql`lower(${usersUser.email}) = ${email}` : null, phone ? eq(usersUser.phone, phone) : null].filter((c): c is SQL => c !== null);
  const [existing] = await x.select({ id: usersUser.id, name: usersUser.name }).from(usersUser).where(or(...contacts)).limit(1);
  await audit(x, {
    actor: by, role: await actingRole(x, by, ['federation_admin']), action: 'invitation_created',
    object: { type: 'invitation', id: inv.id, label: name }, subjectId: existing?.id ?? null,
    details: [{ label: 'Роль', before: null, after: await roleTitle(x, inv) }],
  });
  return { ok: true as const, invitation: inv, token, existing: existing ?? null };
}

export async function findByToken(x: Exec, token: string): Promise<Invitation | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const [inv] = await x.select().from(usersInvitation).where(eq(usersInvitation.tokenHash, hashToken(token)));
  return inv ?? null;
}

/** Принять: роль приглашения — этому человеку, приглашение закрыто. Такая роль у него уже была —
 *  приглашение всё равно принято. */
export async function acceptInvitation(x: Exec, inv: Invitation, user: User, now = new Date()) {
  const state = stateOf(inv, now);
  if (state !== 'pending') throw new InvitationError(REFUSED[state]);
  const { role } = await grantRole(x, user.id, { kind: inv.kind, region: inv.region, ageGroup: inv.ageGroup, clubId: inv.scopeId, divisionId: inv.scopeId }, inv.createdById);
  await x.update(usersInvitation).set({ status: 'accepted', acceptedById: user.id, acceptedAt: now.toISOString() }).where(eq(usersInvitation.id, inv.id));
  await audit(x, {
    actor: user, role: inv.kind, action: 'invitation_accepted',
    object: { type: 'user', id: user.id, label: user.name }, subjectId: user.id,
    details: [{ label: 'Роль', before: null, after: await roleTitle(x, role) }],
  });
}

// ── Ручки администратора ──────────────────────────────────────────────

async function wireAll(x: Exec, rows: Invitation[], now = new Date()) {
  const people = [...new Set(rows.flatMap((r) => [r.createdById, r.acceptedById]).filter((v): v is string => !!v))];
  const names = new Map(people.length ? (await x.select({ id: usersUser.id, name: usersUser.name }).from(usersUser).where(inArray(usersUser.id, people))).map((u) => [u.id, u.name]) : []);
  const titles = await Promise.all(rows.map((r) => roleTitle(x, r)));
  return rows.map((r, i) => {
    const state = stateOf(r, now);
    return {
      id: r.id,
      name: r.name,
      email: r.email || null,
      phone: r.phone || null,
      birth_year: r.birthYear,
      kind: r.kind,
      role_label: roleLabel(r.kind),
      role_title: titles[i],
      state,
      state_label: STATE_LABELS[state],
      created_by: r.createdById ? (names.get(r.createdById) ?? null) : null,
      created_at: new Date(r.createdAt).toISOString(),
      expires_at: new Date(r.expiresAt).toISOString(),
      accepted_by: r.acceptedById ? { id: r.acceptedById, name: names.get(r.acceptedById) ?? '' } : null,
      accepted_at: r.acceptedAt ? new Date(r.acceptedAt).toISOString() : null,
    };
  });
}

/** GET /api/auth/admin/invitations/ — все приглашения, новые первыми. */
export const invitationsListRoute = adminOnly(async () => {
  const x = db();
  const rows = await x.select().from(usersInvitation).orderBy(desc(usersInvitation.createdAt), desc(usersInvitation.id)).limit(500);
  return json(await wireAll(x, rows));
});

/** POST /api/auth/admin/invitations/ — выпустить; в ответе путь ссылки (`/invite/<token>`). */
export const invitationCreateRoute = adminOnly(async (request, _ctx, user) => {
  const data = await readData(request);
  const x = db();
  const made = await x.transaction(async (raw) => createInvitation(raw as unknown as Exec, user, data));
  if (!made.ok) return json(made.errors, { status: 400 });
  const [wire] = await wireAll(x, [made.invitation]);
  return json({ ...wire, path: `/invite/${made.token}`, existing: made.existing }, { status: 201 });
});

type PkCtx = { params: Promise<{ pk: string }> };

/** DELETE /api/auth/admin/invitations/<id>/ — отозвать, пока не принято: ссылка больше не работает. */
export const invitationRevokeRoute = adminOnly<PkCtx>(async (_request, { params }, user) => {
  const { pk } = await params;
  if (!isUuid(pk)) return notFound();
  const x = db();
  const [inv] = await x.select().from(usersInvitation).where(eq(usersInvitation.id, pk));
  if (!inv) return notFound();
  if (inv.status !== 'pending') return json({ detail: 'Приглашение уже закрыто.' }, { status: 400 });
  await x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    await tx.update(usersInvitation).set({ status: 'revoked' }).where(eq(usersInvitation.id, inv.id));
    await audit(tx, {
      actor: user, role: await actingRole(tx, user, ['federation_admin']), action: 'invitation_revoked',
      object: { type: 'invitation', id: inv.id, label: inv.name },
      details: [{ label: 'Приглашение', before: STATE_LABELS[stateOf(inv)], after: STATE_LABELS.revoked }],
    });
  });
  return noContent();
});

// ── Ручки приглашённого (без входа) ───────────────────────────────────

type TokenCtx = { params: Promise<{ token: string }> };

/** GET /api/auth/invitations/<token>/ — что о человеке указали и куда зовут (Э0.6, на чтение). */
export const invitationPublicRoute = withUser<TokenCtx>(async (_request, { params }) => {
  const x = db();
  const inv = await findByToken(x, (await params).token);
  if (!inv) return notFound();
  const [by] = inv.createdById ? await x.select({ name: usersUser.name }).from(usersUser).where(eq(usersUser.id, inv.createdById)) : [];
  return json({
    name: inv.name,
    email: inv.email || null,
    phone: inv.phone || null,
    birth_year: inv.birthYear,
    role_label: roleLabel(inv.kind),
    role_title: await roleTitle(x, inv),
    invited_by: by?.name ?? null,
    state: stateOf(inv),
    expires_at: new Date(inv.expiresAt).toISOString(),
  });
});

/** POST /api/auth/invitations/<token>/accept/ — три пути: вошедший принимает на себя (`mode: current`);
 *  новый человек заводит вход (`register`: почта, телефон, пароль; ФИО — из приглашения); у человека
 *  уже есть учётка — входит в неё (`login`: почта и пароль). Ответ — учётка и куки сессии. */
export const invitationAcceptRoute = withUser<TokenCtx>(async (request, { params }, current) => {
  const x = db();
  const inv = await findByToken(x, (await params).token);
  if (!inv) return notFound();
  const state = stateOf(inv);
  if (state !== 'pending') return json({ detail: REFUSED[state] }, { status: 400 });
  const data = await readData(request);
  const mode = String(data.mode ?? '');

  let user: User | null = null;
  if (mode === 'current') {
    if (!current) return json({ detail: 'Войдите, чтобы принять приглашение.' }, { status: 401 });
    user = current;
  } else if (mode === 'login') {
    const email = str(data.email).toLowerCase();
    const [found] = email ? await x.select().from(usersUser).where(sql`lower(${usersUser.email}) = ${email}`).limit(1) : [];
    // Ответ на любую неудачу один — как у обычного входа.
    if (!found || !found.isActive || !checkPassword(String(data.password ?? ''), found.password)) return json({ detail: 'Неверная почта или пароль.' }, { status: 401 });
    user = found;
  } else if (mode !== 'register') {
    return json({ detail: 'Неизвестный способ.' }, { status: 400 });
  }

  try {
    const accepted = await x.transaction(async (raw) => {
      const tx = raw as unknown as Exec;
      let who = user;
      if (!who) {
        const fields = await readAccount(tx, data, inv.name);
        if (!fields.ok) return { errors: fields.errors };
        who = await createAccount(tx, fields.value);
      }
      await acceptInvitation(tx, inv, who);
      return { user: who };
    });
    if ('errors' in accepted) return json(accepted.errors, { status: 400 });
    return signedIn(await serializeUser(accepted.user, request), accepted.user.id, mode === 'register' ? 201 : 200);
  } catch (e) {
    if (e instanceof InvitationError || e instanceof GrantError) return json({ detail: e.message }, { status: 400 });
    throw e;
  }
});

/** POST /api/auth/invitations/<token>/decline/ — «Это не я» (Э0.6): ссылка гаснет, у администратора
 *  приглашение в состоянии «Это не я» — так ловятся ошибки в контакте. */
export const invitationDeclineRoute = withUser<TokenCtx>(async (_request, { params }) => {
  const x = db();
  const inv = await findByToken(x, (await params).token);
  if (!inv) return notFound();
  const state = stateOf(inv);
  if (state !== 'pending') return json({ detail: REFUSED[state] }, { status: 400 });
  await x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    await tx.update(usersInvitation).set({ status: 'declined' }).where(eq(usersInvitation.id, inv.id));
    await audit(tx, {
      actor: { id: null, name: inv.name }, role: '', action: 'invitation_declined',
      object: { type: 'invitation', id: inv.id, label: inv.name },
      details: [{ label: 'Приглашение', before: STATE_LABELS.pending, after: STATE_LABELS.declined }],
    });
  });
  return noContent();
});
