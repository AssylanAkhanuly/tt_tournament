import { randomUUID } from 'node:crypto';

import { db } from '../db/client';
import { usersRole, usersUser } from '../db/schema';
import { makePassword } from '../auth/password';

/* Заведение строк для тестов сервера ✳ (29.11.2026). Умолчания — как у моделей Django. */

let seq = 0;

export async function makeUser(opts: { name?: string; email?: string | null; phone?: string; password?: string; roles?: string[]; isStaff?: boolean; isActive?: boolean } = {}) {
  seq += 1;
  const [user] = await db().insert(usersUser).values({
    id: randomUUID(),
    phone: opts.phone ?? `+7700000${String(seq).padStart(4, '0')}`,
    name: opts.name ?? `Пользователь ${seq}`,
    email: opts.email === undefined ? null : opts.email,
    password: opts.password ? makePassword(opts.password) : '!unusable',
    isActive: opts.isActive ?? true,
    isStaff: opts.isStaff ?? false,
    isSuperuser: false,
    createdAt: new Date(Date.now() + seq).toISOString(),
    avatar: null,
  }).returning();
  for (const kind of opts.roles ?? []) await grant(user.id, kind);
  return user;
}

export async function grant(userId: string, kind: string, scope = 'system', scopeId: string | null = null) {
  await db().insert(usersRole).values({
    id: randomUUID(), userId, kind, scope, scopeId, region: '', ageGroup: '', grantedById: null, createdAt: new Date().toISOString(),
  });
}

/** Куки из ответа как заголовок `Cookie` следующего запроса. */
export function cookieJar(response: Response, jar: Record<string, string> = {}) {
  for (const line of response.headers.getSetCookie()) {
    const [pair] = line.split(';');
    const i = pair.indexOf('=');
    const name = pair.slice(0, i);
    const value = pair.slice(i + 1);
    if (/Max-Age=0/.test(line)) delete jar[name];
    else jar[name] = value;
  }
  return jar;
}

export const cookieHeader = (jar: Record<string, string>) => Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
