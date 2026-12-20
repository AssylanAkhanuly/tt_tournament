import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { db } from '../db/client';
import { tournamentsTournament, usersUser } from '../db/schema';
import { checkPassword } from '../auth/password';
import { issue, verify } from '../auth/jwt';
import { freshTournament } from '../tournaments/model';
import { withTestDatabase } from '../testing/db';
import { cookieHeader, cookieJar, grant, makeUser } from '../testing/factories';
import {
  checkPhoneRoute, loginEmailRoute, loginRoute, logoutRoute, meRoute, personRoute, refreshRoute, registerRoute, switchRoute, userSearchRoute,
} from './routes';

/* Перенос back/users/tests ✳ (29.11.2026): вход по почте, переход между аккаунтами, профиль человека,
   плюс совместимость токенов и паролей с Django — пока он жив, обе стороны принимают друг друга. */

withTestDatabase(['users_user', 'users_role', 'clubs_clubadmin', 'rating_ratingprofile', 'tournaments_tournament']);

const post = (route: (r: Request, c: never) => Promise<Response>, data: unknown, jar: Record<string, string> = {}) =>
  route(new Request('http://test/api/auth/x/', {
    method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'application/json', Cookie: cookieHeader(jar) },
  }), {} as never);
const get = (route: (r: Request, c: never) => Promise<Response>, jar: Record<string, string> = {}, url = 'http://test/api/auth/x/', ctx: unknown = {}) =>
  route(new Request(url, { headers: { Cookie: cookieHeader(jar) } }), ctx as never);

async function signIn(email: string, password: string) {
  const response = await post(loginEmailRoute, { email, password });
  return { response, jar: cookieJar(response) };
}

describe('passwords and tokens are Django-compatible', () => {
  it('accepts a hash Django made', () => {
    const django = 'pbkdf2_sha256$600000$pHcAujCgo2ZHMUMTJmoc8b$wsgzEy/BzDucFqYG6VOxVz7AdtMriJtxPDJ9mK+xDBw=';
    expect(checkPassword('django-made-pass', django)).toBe(true);
    expect(checkPassword('wrong', django)).toBe(false);
    expect(checkPassword('anything', '!unusable')).toBe(false);
    expect(checkPassword('', '')).toBe(false);
  });

  it('an access token is not accepted as refresh and the other way round', async () => {
    const id = randomUUID();
    expect(await verify(await issue(id, 'access'), 'access')).toBe(id);
    expect(await verify(await issue(id, 'access'), 'refresh')).toBeNull();
    expect(await verify(await issue(id, 'refresh'), 'access')).toBeNull();
    expect(await verify('garbage', 'access')).toBeNull();
  });
});

describe('login by email', () => {
  it('the chairman signs in and gets the cookies', async () => {
    const user = await makeUser({ email: 'gsk@fnt.kz', password: 'pass-12345', roles: ['gsk_chairman'] });
    const { response, jar } = await signIn('gsk@fnt.kz', 'pass-12345');
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.roles).toEqual([{ kind: 'gsk_chairman', label: 'Председатель Главной судейской коллегии', scope: 'system', scope_id: null, region: '' }]);
    expect(Object.keys(jar).sort()).toEqual(['access_token', `acct_${user.id}`, 'refresh_token']);
    const lines = response.headers.getSetCookie();
    expect(lines.find((l) => l.startsWith('acct_'))).toMatch(/HttpOnly; Max-Age=2592000; Path=\/; SameSite=None; Secure/);
    expect(lines.find((l) => l.startsWith('access_token'))).not.toMatch(/HttpOnly/);
  });

  it('the same field takes a phone number, written any usual way', async () => {
    await makeUser({ email: 'ref@fnt.kz', phone: '+77011234567', password: 'pass-12345', roles: ['referee'] });
    for (const login of ['+7 701 123 45 67', '87011234567', '7 (701) 123-45-67']) expect((await signIn(login, 'pass-12345')).response.status).toBe(200);
    for (const login of ['+7 701 123 45 68', '1234567']) expect((await signIn(login, 'pass-12345')).response.status).toBe(401);
  });

  it('email is case-insensitive', async () => {
    await makeUser({ email: 'Gsk@Fnt.kz', password: 'pass-12345', roles: ['gsk_chairman'] });
    expect((await signIn('gsk@FNT.KZ', 'pass-12345')).response.status).toBe(200);
  });

  it('a wrong password, an unknown email and an account without a role all get the same 401', async () => {
    await makeUser({ email: 'gsk@fnt.kz', password: 'pass-12345', roles: ['gsk_chairman'] });
    await makeUser({ email: 'norole@fnt.kz', password: 'pass-12345' });
    for (const [email, password] of [['gsk@fnt.kz', 'nope'], ['ghost@fnt.kz', 'pass-12345'], ['norole@fnt.kz', 'pass-12345']]) {
      const { response } = await signIn(email, password);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ detail: 'Неверная почта, телефон или пароль.' });
    }
  });

  it('after sign-in /me shows the role; a guest gets 401', async () => {
    await makeUser({ email: 'gsk@fnt.kz', password: 'pass-12345', roles: ['gsk_chairman'] });
    const { jar } = await signIn('gsk@fnt.kz', 'pass-12345');
    const me = await (await get(meRoute, jar)).json();
    expect(me.roles[0].kind).toBe('gsk_chairman');
    expect(me.rating).toBeNull();
    const guest = await get(meRoute);
    expect(guest.status).toBe(401);
    expect(guest.headers.get('WWW-Authenticate')).toBe('Bearer realm="api"');
  });

  it('a valid token of a deleted account is 401, a forged one is a guest', async () => {
    const user = await makeUser();
    const token = await issue(user.id, 'access');
    await db().delete(usersUser).where(eq(usersUser.id, user.id));
    expect((await get(meRoute, { access_token: token })).status).toBe(401);
    expect((await get(meRoute, { access_token: token + 'x' })).status).toBe(401); // гость на закрытой ручке
    expect((await post(checkPhoneRoute, { phone: '+1' }, { access_token: token + 'x' })).status).toBe(200); // открытая работает
  });
});

describe('device accounts', () => {
  async function two() {
    const a = await makeUser({ email: 'a@fnt.kz', password: 'pass-a', roles: ['referee'] });
    const b = await makeUser({ email: 'b@fnt.kz', password: 'pass-b', roles: ['referee'] });
    const jar = cookieJar((await signIn('a@fnt.kz', 'pass-a')).response);
    cookieJar((await signIn('b@fnt.kz', 'pass-b')).response, jar);
    return { a, b, jar };
  }

  it('switches back to a remembered account without a password', async () => {
    const { a, jar } = await two();
    const response = await post(switchRoute, { user_id: a.id }, jar);
    expect(response.status).toBe(200);
    expect((await response.json()).id).toBe(a.id);
    cookieJar(response, jar);
    expect((await (await get(meRoute, jar)).json()).id).toBe(a.id);
  });

  it('no device cookie — 401; one account’s cookie does not open another', async () => {
    const { a, b, jar } = await two();
    expect((await post(switchRoute, { user_id: a.id }, {})).status).toBe(401);
    const forged = { [`acct_${a.id}`]: jar[`acct_${b.id}`] };
    expect((await post(switchRoute, { user_id: a.id }, forged)).status).toBe(401);
  });

  it('logout forgets only the current account', async () => {
    const { a, b, jar } = await two();
    const response = await post(logoutRoute, {}, jar);
    expect(response.status).toBe(200);
    cookieJar(response, jar);
    expect(jar[`acct_${b.id}`]).toBeUndefined();
    expect(jar[`acct_${a.id}`]).toBeDefined();
    expect(jar.access_token).toBeUndefined();
  });

  it('refresh issues a new access token from the refresh cookie', async () => {
    const { b, jar } = await two();
    const response = await post(refreshRoute, {}, { refresh_token: jar.refresh_token });
    expect(response.status).toBe(200);
    expect(await verify(cookieJar(response).access_token, 'access')).toBe(b.id);
    expect((await post(refreshRoute, {}, {})).status).toBe(401);
    expect((await post(refreshRoute, {}, { refresh_token: jar.access_token })).status).toBe(401);
  });
});

describe('people profile', () => {
  const person = (jar: Record<string, string>, id: string) =>
    get(personRoute as never, jar, `http://test/api/auth/people/${id}/`, { params: Promise.resolve({ pk: id }) });

  it('shows roles with tournament names to the chairman', async () => {
    await makeUser({ email: 'gsk@fnt.kz', password: 'p-123456', roles: ['gsk_chairman'] });
    const { jar } = await signIn('gsk@fnt.kz', 'p-123456');
    const referee = await makeUser({ name: 'Судья', phone: '+77001112233' });
    const tid = randomUUID();
    await db().insert(tournamentsTournament).values(freshTournament({ id: tid, name: 'Кубок РК', createdById: referee.id }));
    await grant(referee.id, 'chief_referee', 'tournament', tid);
    const data = await (await person(jar, referee.id)).json();
    expect(data.phone).toBe('+77001112233');
    expect(data.roles).toEqual([{ kind: 'chief_referee', label: 'Главный судья соревнований', scope: 'tournament', tournament: { id: tid, name: 'Кубок РК' } }]);
  });

  it('hides a service label instead of a phone; closed without the role', async () => {
    await makeUser({ email: 'gsk@fnt.kz', password: 'p-123456', roles: ['gsk_chairman'] });
    const chairman = (await signIn('gsk@fnt.kz', 'p-123456')).jar;
    const other = await makeUser({ phone: 'feder-1a2b', email: 'x@fnt.kz', password: 'p-123456', roles: ['referee'] });
    expect((await (await person(chairman, other.id)).json()).phone).toBeNull();
    const referee = (await signIn('x@fnt.kz', 'p-123456')).jar;
    expect((await person(referee, other.id)).status).toBe(403);
    expect((await person({}, other.id)).status).toBe(401);
  });
});

describe('phone registration and search', () => {
  it('registers, rejects a duplicate phone and mismatched passwords', async () => {
    const ok = await post(registerRoute, { phone: '+77010000001', name: 'Игрок', password: 'secret1', confirm_password: 'secret1' });
    expect(ok.status).toBe(201);
    expect(cookieJar(ok).access_token).toBeDefined();
    const dup = await post(registerRoute, { phone: '+77010000001', name: 'Другой', password: 'secret1', confirm_password: 'secret1' });
    expect(await dup.json()).toEqual({ phone: ['Пользователь с таким Телефон уже существует.'] });
    const mismatch = await post(registerRoute, { phone: '+77010000002', name: 'И', password: 'secret1', confirm_password: 'secret2' });
    expect(await mismatch.json()).toEqual({ confirm_password: ['Пароли не совпадают.'] });
    expect((await post(loginRoute, { phone: '+77010000001', password: 'secret1' })).status).toBe(200);
    expect((await post(checkPhoneRoute, { phone: '+77010000001' })).status).toBe(200);
  });

  it('user search is for staff only and finds by name', async () => {
    const staff = await makeUser({ email: 's@fnt.kz', password: 'p-123456', roles: ['referee'], isStaff: true });
    await makeUser({ name: 'Иванов Пётр' });
    await makeUser({ name: 'Сидоров' });
    const jar = (await signIn('s@fnt.kz', 'p-123456')).jar;
    const rows = await (await get(userSearchRoute, jar, 'http://test/api/auth/users/?q=иванов')).json();
    expect(rows.map((r: { name: string }) => r.name)).toEqual(['Иванов Пётр']);
    expect(rows.find((r: { id: string }) => r.id === staff.id)).toBeUndefined();
    await makeUser({ email: 'n@fnt.kz', password: 'p-123456', roles: ['referee'] });
    expect((await get(userSearchRoute, (await signIn('n@fnt.kz', 'p-123456')).jar)).status).toBe(403);
  });
});

