import 'server-only';

import { and, eq, inArray } from 'drizzle-orm';

import { db } from '../db/client';
import { usersRole, usersUser } from '../db/schema';
import { json } from '../http/drf';
import { ACCESS_COOKIE, readCookies } from './cookies';
import { verify } from './jwt';

/* Кто сделал запрос ✳ (29.11.2026) — как `CookieJWTAuthentication` (back/users/authentication.py):
   токен из куки `access_token`; нет его, подделан или просрочен — запрос гостевой, а ручки «для всех»
   работают и при протухшей куке. Токен цел, а учётка выключена — 401 сразу, как у SimpleJWT.
   Учётки больше нет (удалена) — тоже гость ✳ 28.12.2026: иначе открытые страницы показывали ему ошибку вместо комментариев. */

export type User = typeof usersUser.$inferSelect;

export type Auth = { user: User | null } | { failure: Response };

export async function authenticate(request: Request): Promise<Auth> {
  const raw = readCookies(request)[ACCESS_COOKIE];
  if (!raw) return { user: null };
  const id = await verify(raw, 'access');
  if (!id) return { user: null };
  const [user] = await db().select().from(usersUser).where(eq(usersUser.id, id));
  if (!user) return { user: null };
  if (!user.isActive) return { failure: json({ detail: 'Пользователь неактивен', code: 'user_inactive' }, { status: 401 }) };
  return { user };
}

/** Ответ DRF гостю на закрытой ручке: 401 с заголовком схемы входа. */
export const notAuthenticated = () =>
  json({ detail: 'Учетные данные не были предоставлены.' }, { status: 401, headers: { 'WWW-Authenticate': 'Bearer realm="api"' } });

/** Отказ в праве: гостю — 401 (войдите), вошедшему — 403 с текстом права. */
export const denied = (user: User | null, message = 'У вас недостаточно прав для выполнения данного действия.') =>
  user ? json({ detail: message }, { status: 403 }) : notAuthenticated();

/** Есть ли у человека роль одного из видов (`users.permissions.has_role`). */
export async function hasRole(user: User | null, ...kinds: string[]): Promise<boolean> {
  if (!user) return false;
  const rows = await db().select({ id: usersRole.id }).from(usersRole)
    .where(and(eq(usersRole.userId, user.id), inArray(usersRole.kind, kinds))).limit(1);
  return rows.length > 0;
}

export const GSK_MESSAGE = 'Действие доступно только председателю Главной судейской коллегии.';

/** `IsGskChairman`: председатель ГСК или администратор федерации. */
export const isGskChairman = (user: User | null) => hasRole(user, 'gsk_chairman', 'federation_admin');

type Ctx<C> = C;
type Handler<C> = (request: Request, context: Ctx<C>, user: User | null) => Promise<Response> | Response;

/** Ручка с известным пользователем (или гостем); сбой учётки — 401 до ручки. */
export function withUser<C>(handler: Handler<C>) {
  return async (request: Request, context: C) => {
    const auth = await authenticate(request);
    if ('failure' in auth) return auth.failure;
    return handler(request, context, auth.user);
  };
}

/** Только вошедшим (`IsAuthenticated`). */
export function withLogin<C>(handler: (request: Request, context: C, user: User) => Promise<Response> | Response) {
  return withUser<C>((request, context, user) => (user ? handler(request, context, user) : notAuthenticated()));
}
