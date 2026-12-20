import { randomUUID } from 'node:crypto';

import { and, eq, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db, type Exec } from '../db/client';
import { auditEntry, clubsClub, clubsClubadmin, playerRegistration, tournamentsTournament, usersInvitation, usersRole, usersUser } from '../db/schema';
import { listAudit } from '../audit/log';
import { auditListRoute } from '../audit/routes';
import { meRoute } from '../users/routes';
import * as core from '../tournaments/core';
import { withTestDatabase } from '../testing/db';
import { cookieJar, makeUser } from '../testing/factories';
import { call, callJson } from '../testing/http';
import { signupForm } from '../testing/registration';
import { accessOptionsRoute, roleGrantRoute, roleRevokeRoute, userDetailRoute, userUpdateRoute, usersListRoute } from './admin';
import { GrantError, grantRole, revokeRole, scopeFor, TOURNAMENT_ONLY } from './grants';
import {
  invitationAcceptRoute, invitationCreateRoute, invitationDeclineRoute, invitationPublicRoute, invitationRevokeRoute, invitationsListRoute, stateOf,
} from './invitations';
import { addRoleRoute, signupCheckRoute, signupRoute } from './signup';

/* Пользователи и роли, приглашения, регистрация, журнал действий ✳ (30.11.2026, ACCESS.md). Правила
   выдачи ролей — по образцу команд обслуживания; ручки — только администратору федерации; каждое
   действие оставляет строку журнала, а журнал не правится. */

withTestDatabase(['users_user', 'users_role', 'clubs_clubadmin', 'clubs_club', 'users_invitation', 'audit_entry', 'tournaments_tournament', 'player_registration']);

const admin = () => makeUser({ name: 'Админ Федерации', email: `adm-${randomUUID().slice(0, 6)}@fnt.kz`, roles: ['federation_admin'] });
const club = async (name = 'Клуб «Тест»') =>
  (await db().insert(clubsClub).values({ id: randomUUID(), name, description: '', createdAt: new Date().toISOString(), createdById: null, photo: null }).returning())[0];
const rolesOf = (userId: string) => db().select().from(usersRole).where(eq(usersRole.userId, userId));
const entries = () => db().select().from(auditEntry).orderBy(auditEntry.id);
const tx = <T>(work: (x: Exec) => Promise<T>) => db().transaction((raw) => work(raw as unknown as Exec));

describe('role scope rules', () => {
  it('each role gets its own scope; unknown regions, groups and tournament positions are refused', () => {
    expect(scopeFor({ kind: 'gsk_chairman' })).toEqual({ scope: 'system', scopeId: null, region: '', ageGroup: '' });
    expect(scopeFor({ kind: 'regional_head_coach', region: 'Алматы' })).toEqual({ scope: 'region', scopeId: null, region: 'Алматы', ageGroup: '' });
    expect(() => scopeFor({ kind: 'regional_head_coach', region: 'Луна' })).toThrow(/Регион/);
    expect(scopeFor({ kind: 'national_team_coach', ageGroup: 'junior' })).toMatchObject({ scope: 'system', ageGroup: 'junior' });
    expect(() => scopeFor({ kind: 'national_team_coach', ageGroup: 'old' })).toThrow(GrantError);
    expect(() => scopeFor({ kind: 'club_admin' })).toThrow(/клуб/);
    expect(() => scopeFor({ kind: 'chief_referee' })).toThrow(TOURNAMENT_ONLY);
    expect(() => scopeFor({ kind: 'competition_doctor' })).toThrow(TOURNAMENT_ONLY);
    expect(() => scopeFor({ kind: 'superhero' })).toThrow('Неизвестная роль.');
  });

  it('a club admin becomes a member of that club; revoking takes the membership away', async () => {
    const u = await makeUser();
    const c = await club();
    await expect(tx((x) => grantRole(x, u.id, { kind: 'club_admin', clubId: randomUUID() }, null))).rejects.toThrow('Клуб не найден.');
    const { role, created } = await tx((x) => grantRole(x, u.id, { kind: 'club_admin', clubId: c.id }, null));
    expect([created, role.scope, role.scopeId]).toEqual([true, 'club', c.id]);
    expect(await db().select().from(clubsClubadmin).where(eq(clubsClubadmin.userId, u.id))).toHaveLength(1);
    expect((await tx((x) => grantRole(x, u.id, { kind: 'club_admin', clubId: c.id }, null))).created).toBe(false);
    await tx((x) => revokeRole(x, role));
    expect(await db().select().from(clubsClubadmin).where(eq(clubsClubadmin.userId, u.id))).toHaveLength(0);
    expect(await rolesOf(u.id)).toHaveLength(0);
  });

  it('a federation admin gets staff rights while the role lasts', async () => {
    const u = await makeUser();
    const { role } = await tx((x) => grantRole(x, u.id, { kind: 'federation_admin' }, null));
    expect((await db().select().from(usersUser).where(eq(usersUser.id, u.id)))[0].isStaff).toBe(true);
    await tx((x) => revokeRole(x, role));
    const [after] = await db().select().from(usersUser).where(eq(usersUser.id, u.id));
    expect([after.isStaff, after.isSuperuser]).toEqual([false, false]);
  });
});

describe('users and roles screen', () => {
  it('only the federation admin may list users and grant roles', async () => {
    const gsk = await makeUser({ roles: ['gsk_chairman'] });
    const target = await makeUser();
    expect((await callJson(usersListRoute, {})).status).toBe(401);
    expect((await callJson(usersListRoute, { user: gsk.id })).status).toBe(403);
    expect((await callJson(roleGrantRoute, { user: gsk.id, body: { kind: 'referee' }, params: { pk: target.id } })).status).toBe(403);
    expect(await rolesOf(target.id)).toHaveLength(0);
    expect((await callJson(accessOptionsRoute, { user: gsk.id })).status).toBe(403);
  });

  it('search, role filter and paging are done by the server', async () => {
    const a = await admin();
    await makeUser({ name: 'Абаев Тимур', roles: ['referee'] });
    await makeUser({ name: 'Бекова Алия', roles: ['player'] });
    await makeUser({ name: 'Ведров Ян' });
    const list = (q: string) => callJson(usersListRoute, { user: a.id, url: 'http://test/api/auth/admin/users/?' + q });
    expect((await list('q=' + encodeURIComponent('бекова'))).data.results.map((u: { name: string }) => u.name)).toEqual(['Бекова Алия']);
    expect((await list('role=referee')).data.results.map((u: { name: string }) => u.name)).toEqual(['Абаев Тимур']);
    expect((await list('role=none')).data.results.map((u: { name: string }) => u.name)).toEqual(['Ведров Ян']);
    const page = await list('page_size=2&page=2');
    expect([page.data.count, page.data.results.map((u: { name: string }) => u.name)]).toEqual([4, ['Бекова Алия', 'Ведров Ян']]);
  });

  it('granting writes the role with its scope and author, and a journal line «→ role»', async () => {
    const a = await admin();
    const coach = await makeUser({ name: 'Тренеров Пётр' });
    const grant = (body: unknown) => callJson(roleGrantRoute, { user: a.id, body, params: { pk: coach.id } });
    expect((await grant({ kind: 'regional_head_coach', region: 'Марс' })).status).toBe(400);
    const r = await grant({ kind: 'regional_head_coach', region: 'Алматы' });
    expect(r.status).toBe(201);
    expect(r.data.roles).toEqual([expect.objectContaining({ kind: 'regional_head_coach', scope: 'region', scope_label: 'Алматы', granted_by: 'Админ Федерации' })]);
    expect((await grant({ kind: 'regional_head_coach', region: 'Алматы' })).data.detail).toBe('Такая роль у человека уже есть.');
    expect((await grant({ kind: 'chief_referee' })).data.detail).toBe(TOURNAMENT_ONLY);
    const log = await entries();
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({
      action: 'role_granted', category: 'roles', actorId: a.id, actorRole: 'federation_admin', subjectId: coach.id, objectLabel: 'Тренеров Пётр',
      details: [{ label: 'Роль', before: null, after: 'Старший тренер региона · Алматы' }],
    });
  });

  it('revoking closes access at once; the admin cannot revoke his own admin role', async () => {
    const a = await admin();
    const ref = await makeUser({ roles: ['referee'] });
    const [role] = await rolesOf(ref.id);
    expect((await call(roleRevokeRoute, { user: a.id, method: 'DELETE', params: { pk: ref.id, roleId: role.id } })).status).toBe(204);
    expect(await rolesOf(ref.id)).toHaveLength(0);
    const [own] = await rolesOf(a.id);
    const refused = await callJson(roleRevokeRoute, { user: a.id, method: 'DELETE', params: { pk: a.id, roleId: own.id } });
    expect([refused.status, refused.data.detail]).toEqual([400, 'Свою роль администратора федерации отозвать нельзя.']);
    expect(await rolesOf(a.id)).toHaveLength(1);
    expect((await entries()).map((e) => [e.action, (e.details as { before: string }[])[0].before])).toEqual([['role_revoked', 'Судья']]);
  });

  it('a deactivated account is refused on its very next request; the admin cannot switch himself off', async () => {
    const a = await admin();
    const p = await makeUser({ roles: ['player'] });
    expect((await call(meRoute, { user: p.id })).status).toBe(200);
    const off = await callJson(userUpdateRoute, { user: a.id, method: 'PATCH', body: { is_active: false }, params: { pk: p.id } });
    expect([off.status, off.data.is_active]).toEqual([200, false]);
    expect((await call(meRoute, { user: p.id })).status).toBe(401);
    expect((await callJson(userUpdateRoute, { user: a.id, method: 'PATCH', body: { is_active: false }, params: { pk: a.id } })).status).toBe(400);
    await callJson(userUpdateRoute, { user: a.id, method: 'PATCH', body: { is_active: true }, params: { pk: p.id } });
    expect((await call(meRoute, { user: p.id })).status).toBe(200);
    expect((await entries()).map((e) => e.action)).toEqual(['account_deactivated', 'account_activated']);
    const card = await callJson(userDetailRoute, { user: a.id, params: { pk: p.id } });
    expect(card.data.roles.map((r: { label: string }) => r.label)).toEqual(['Спортсмен']);
  });
});

describe('invitations', () => {
  async function invite(a: { id: string }, body: Record<string, unknown> = {}) {
    const r = await callJson(invitationCreateRoute, { user: a.id, body: { name: 'Новикова Анна', email: 'anna@fnt.kz', kind: 'national_doctor', ...body } });
    return { ...r, token: r.status === 201 ? String(r.data.path).replace('/invite/', '') : '' };
  }
  const accept = (token: string, body: unknown, user?: string) => call(invitationAcceptRoute, { user, body, params: { token } });

  it('needs a name and at least one contact; only the hash of the link is stored', async () => {
    const a = await admin();
    expect((await invite(a, { name: '' })).data.name).toBeTruthy();
    expect((await invite(a, { email: '', phone: '' })).data.email).toEqual(['Нужен хотя бы один контакт — почта или телефон.']);
    expect((await invite(a, { kind: 'chief_referee' })).data.kind).toEqual([TOURNAMENT_ONLY]);
    const ok = await invite(a);
    expect(ok.status).toBe(201);
    expect(ok.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    const [row] = await db().select().from(usersInvitation);
    expect(row.tokenHash).not.toContain(ok.token);
    expect(row.tokenHash).toHaveLength(64);
    expect((await callJson(invitationPublicRoute, { params: { token: ok.token } })).data).toMatchObject({ name: 'Новикова Анна', role_label: 'Врач сборной', state: 'pending', invited_by: 'Админ Федерации' });
    expect((await callJson(invitationPublicRoute, { params: { token: 'x'.repeat(32) } })).status).toBe(404);
  });

  it('the invited person registers by the link, gets the role and is signed in; the link works once', async () => {
    const a = await admin();
    const { token } = await invite(a);
    const short = await accept(token, { mode: 'register', email: 'anna@fnt.kz', password: 'short', confirm_password: 'short' });
    expect(short.status).toBe(400);
    const r = await accept(token, { mode: 'register', email: 'anna@fnt.kz', phone: '+77015550001', password: 'Anna-2026!', confirm_password: 'Anna-2026!' });
    expect(r.status).toBe(201);
    const body = await r.json();
    expect([body.name, body.roles.map((x: { kind: string }) => x.kind)]).toEqual(['Новикова Анна', ['national_doctor']]);
    expect(Object.keys(cookieJar(r))).toContain('access_token');
    const again = await accept(token, { mode: 'register', email: 'other@fnt.kz', password: 'Other-2026!', confirm_password: 'Other-2026!' });
    expect([again.status, (await again.json()).detail]).toEqual([400, 'Приглашение уже принято — войдите.']);
    expect((await entries()).map((e) => e.action)).toEqual(['invitation_created', 'invitation_accepted']);
    const list = await callJson(invitationsListRoute, { user: a.id });
    expect(list.data[0]).toMatchObject({ state: 'accepted', accepted_by: { name: 'Новикова Анна' } });
  });

  it('someone who already has an account signs in by the link and the role is added to it', async () => {
    const a = await admin();
    const p = await makeUser({ email: 'coach@fnt.kz', password: 'Coach-2026!', roles: ['player'] });
    const { token } = await invite(a, { email: 'coach@fnt.kz', kind: 'personal_coach' });
    expect((await accept(token, { mode: 'login', email: 'coach@fnt.kz', password: 'wrong' })).status).toBe(401);
    expect((await accept(token, { mode: 'login', email: 'coach@fnt.kz', password: 'Coach-2026!' })).status).toBe(200);
    expect((await rolesOf(p.id)).map((r) => r.kind).sort()).toEqual(['personal_coach', 'player']);
  });

  it('an expired, revoked or declined link does not work', async () => {
    const a = await admin();
    const expired = await invite(a, { email: 'e@fnt.kz' });
    await db().update(usersInvitation).set({ expiresAt: new Date(Date.now() - 1000).toISOString() }).where(eq(usersInvitation.id, expired.data.id));
    expect((await callJson(invitationPublicRoute, { params: { token: expired.token } })).data.state).toBe('expired');
    expect((await (await accept(expired.token, { mode: 'register', email: 'e@fnt.kz', password: 'Exp-20266', confirm_password: 'Exp-20266' })).json()).detail)
      .toBe('Срок приглашения вышел — попросите новое.');
    const revoked = await invite(a, { email: 'r@fnt.kz' });
    expect((await call(invitationRevokeRoute, { user: a.id, method: 'DELETE', params: { pk: revoked.data.id } })).status).toBe(204);
    expect((await accept(revoked.token, { mode: 'register', email: 'r@fnt.kz', password: 'Rev-202666', confirm_password: 'Rev-202666' })).status).toBe(400);
    const declined = await invite(a, { email: 'd@fnt.kz' });
    expect((await call(invitationDeclineRoute, { params: { token: declined.token }, body: {} })).status).toBe(204);
    expect((await callJson(invitationPublicRoute, { params: { token: declined.token } })).data.state).toBe('declined');
    expect(await db().select().from(usersUser).where(sql`${usersUser.email} in ('e@fnt.kz', 'r@fnt.kz', 'd@fnt.kz')`)).toHaveLength(0);
    expect(stateOf({ status: 'pending', expiresAt: new Date(Date.now() + 60_000).toISOString() })).toBe('pending');
  });
});

describe('self registration', () => {
  it('an athlete gets the player role and is signed in; the same email cannot register twice', async () => {
    const r = await call(signupRoute, { form: signupForm() });
    expect(r.status).toBe(201);
    expect((await r.json()).roles.map((x: { kind: string }) => x.kind)).toEqual(['player']);
    expect(Object.keys(cookieJar(r))).toContain('access_token');
    const twice = await call(signupRoute, { form: signupForm({ email: 'IVAN@fnt.kz' }) });
    expect((await twice.json()).email).toEqual(['Учётная запись с этой почтой уже есть — войдите.']);
    expect((await entries()).map((e) => [e.action, e.actorRole])).toEqual([['registered', 'player']]);
  });

  it('a referee goes through the same steps with a document; the region is Kazakh and kept on the role; consent is required', async () => {
    const referee = (fields: Record<string, string> = {}) => call(signupRoute, { form: signupForm({ as: 'referee', ...fields }) });
    expect((await (await referee({ region: 'Москва' })).json()).region).toEqual(['Выберите регион Казахстана.']);
    expect((await (await referee({ consent: 'false' })).json()).consent).toBeTruthy();
    expect((await (await referee({ truthful: 'false' })).json()).truthful).toBeTruthy();
    const r = await referee({ email: 'ref@fnt.kz' });
    expect(r.status).toBe(201);
    const [u] = await db().select().from(usersUser).where(eq(usersUser.email, 'ref@fnt.kz'));
    expect((await rolesOf(u.id)).map((x) => [x.kind, x.region])).toEqual([['referee', 'Алматы']]);
    expect(await db().select().from(usersUser)).toHaveLength(1);
  });
});

describe('adding the second self-service role', () => {
  const form = (fields: Record<string, string | File>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    return f;
  };
  const add = (user: string, fields: Record<string, string | File>) => callJson(addRoleRoute, { user, form: form(fields) });

  it('a referee becomes a player too: same account, same registration, no second document', async () => {
    const id = (await callJson(signupRoute, { form: signupForm({ as: 'referee', email: 'ref@fnt.kz' }) })).data.id as string;
    const r = await add(id, { as: 'player', consent: 'true' });
    expect(r.status).toBe(200);
    expect(r.data.roles.map((x: { kind: string }) => x.kind).sort()).toEqual(['player', 'referee']);
    expect(await db().select().from(playerRegistration).where(eq(playerRegistration.userId, id))).toHaveLength(1);
    expect((await add(id, { as: 'player', consent: 'true' })).data.as).toEqual(['Эта роль у вас уже есть.']);
  });

  it('a player becomes a referee only with a Kazakh region, kept on the referee role', async () => {
    const id = (await callJson(signupRoute, { form: signupForm({ email: 'pl@fnt.kz' }) })).data.id as string;
    expect((await add(id, { as: 'referee', region: 'Москва', consent: 'true' })).data.region).toEqual(['Выберите регион Казахстана.']);
    expect((await add(id, { as: 'referee', region: 'Алматы', consent: 'false' })).data.consent).toBeTruthy();
    expect((await add(id, { as: 'referee', region: 'Алматы', consent: 'true' })).status).toBe(200);
    expect((await rolesOf(id)).map((x) => [x.kind, x.region || '']).sort()).toEqual([['player', ''], ['referee', 'Алматы']]);
  });

  it('an account without a registration sends the details and the document here', async () => {
    const invited = await makeUser({ email: 'inv@fnt.kz', roles: ['coach'] });
    const bare = await add(invited.id, { as: 'player', consent: 'true' });
    expect(Object.keys(bare.data).sort()).toEqual(['birth_date', 'identity', 'region', 'sex', 'truthful']);
    const full = signupForm({ email: 'inv@fnt.kz' });
    full.set('as', 'player');
    expect((await callJson(addRoleRoute, { user: invited.id, form: full })).status).toBe(200);
    expect(await db().select().from(playerRegistration).where(eq(playerRegistration.userId, invited.id))).toHaveLength(1);
  });

  it('the sign-in step learns at once that the email or phone is taken', async () => {
    await callJson(signupRoute, { form: signupForm({ email: 'pl@fnt.kz' }) });
    const phone = signupForm({ email: 'pl@fnt.kz' }).get('phone') as string;
    expect((await callJson(signupCheckRoute, { body: { email: 'PL@fnt.kz', phone } })).data).toEqual({
      email: ['Учётная запись с этой почтой уже есть — войдите.'], phone: ['Учётная запись с этим телефоном уже есть — войдите.'],
    });
    // Тот же номер, записанный через 8 и с пробелами, — тоже занят.
    expect((await callJson(signupCheckRoute, { body: { email: 'free@fnt.kz', phone: '8' + phone.slice(2, 5) + ' ' + phone.slice(5) } })).data).toEqual({
      phone: ['Учётная запись с этим телефоном уже есть — войдите.'],
    });
    expect((await callJson(signupCheckRoute, { body: { email: 'free@fnt.kz', phone: '+77770000000' } })).data).toEqual({});
  });

  it('a guest cannot add a role', async () => {
    expect((await add('', { as: 'player', consent: 'true' })).status).toBe(401);
  });
});

describe('action journal', () => {
  it('a tournament create and edit are logged with what changed; unchanged fields are not', async () => {
    const a = await admin();
    const made = await callJson(core.createRoute, { user: a.id, body: { name: 'Кубок журнала' } });
    expect(made.status).toBe(201);
    await callJson(core.updateRoute, { user: a.id, method: 'PATCH', body: { name: 'Кубок журнала', games_to_win: 4 }, params: { pk: made.data.id } });
    await callJson(core.updateRoute, { user: a.id, method: 'PATCH', body: { name: 'Кубок журнала' }, params: { pk: made.data.id } });
    const log = await entries();
    expect(log.map((e) => e.action)).toEqual(['tournament_created', 'tournament_updated']);
    expect(log[1].details).toEqual([{ label: 'Матч до побед', before: '3', after: '4' }]);
  });

  it('filters by type, period and person; only the admin reads it', async () => {
    const a = await admin();
    const p = await makeUser({ name: 'Спортсменов', roles: ['player'] });
    const [role] = await rolesOf(p.id);
    await call(roleRevokeRoute, { user: a.id, method: 'DELETE', params: { pk: p.id, roleId: role.id } });
    await callJson(core.createRoute, { user: a.id, body: { name: 'Турнир для отбора' } });
    const read = (q: string) => callJson(auditListRoute, { user: a.id, url: 'http://test/api/audit/?' + q });
    expect((await read('')).data.count).toBe(2);
    expect((await read('category=roles')).data.results.map((e: { action: string }) => e.action)).toEqual(['role_revoked']);
    expect((await read('category=tournaments')).data.results[0].object).toEqual(expect.objectContaining({ type: 'tournament', label: 'Турнир для отбора' }));
    expect((await read('person=' + p.id)).data.results.map((e: { action: string }) => e.action)).toEqual(['role_revoked']);
    expect((await read('period=7')).data.count).toBe(2);
    expect((await listAudit(db(), { period: '7', page: 1, pageSize: 50, now: new Date(Date.now() + 8 * 24 * 3600 * 1000) })).count).toBe(0);
    expect((await callJson(auditListRoute, { user: p.id })).status).toBe(403);
  });

  it('journal lines cannot be changed or deleted', async () => {
    const a = await admin();
    await callJson(core.createRoute, { user: a.id, body: { name: 'Неизменный' } });
    await expect(db().update(auditEntry).set({ actorName: 'Подделка' })).rejects.toThrow();
    await expect(db().delete(auditEntry)).rejects.toThrow();
    expect((await entries())[0].actorName).toBe('Админ Федерации');
    expect(await db().select().from(tournamentsTournament).where(and(eq(tournamentsTournament.name, 'Неизменный')))).toHaveLength(1);
  });
});
