import 'server-only';

import { ACCESS_LIFETIME_S, issue, REFRESH_LIFETIME_S } from './jwt';

/* Куки входа ✳ (29.11.2026) — как `_set_auth_cookies` в back/users/views.py: `access_token` и
   `refresh_token` (без HttpOnly — `AUTH_COOKIE_HTTP_ONLY = False` в настройках Django) и кука аккаунта
   устройства `acct_<id>` (HttpOnly) для перехода между аккаунтами без пароля. SameSite и Secure — из тех
   же переменных окружения, что у Django. */

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';
export const deviceCookie = (userId: string) => `acct_${userId}`;

const sameSite = () => process.env.AUTH_COOKIE_SAMESITE || 'None';
const secure = () => (process.env.AUTH_COOKIE_SECURE ?? 'True') === 'True';

export function cookie(name: string, value: string, maxAge: number, httpOnly: boolean): string {
  const expires = new Date(Date.now() + maxAge * 1000).toUTCString();
  return [
    `${name}=${value}`,
    `expires=${expires}`,
    ...(httpOnly ? ['HttpOnly'] : []),
    `Max-Age=${maxAge}`,
    'Path=/',
    `SameSite=${sameSite()}`,
    ...(secure() ? ['Secure'] : []),
  ].join('; ');
}

/** Снять куку тем же набором атрибутов: `SameSite=None` без `Secure` браузер не примет, и кука жила бы. */
export const expired = (name: string, httpOnly: boolean) =>
  [`${name}=""`, 'expires=Thu, 01 Jan 1970 00:00:00 GMT', ...(httpOnly ? ['HttpOnly'] : []), 'Max-Age=0', 'Path=/', `SameSite=${sameSite()}`, ...(secure() ? ['Secure'] : [])].join('; ');

/** Новая пара токенов (и кука устройства) на ответ. `refresh` — переиспользовать уже выданный. */
export async function setAuthCookies(headers: Headers, userId: string, refresh?: string) {
  const refreshToken = refresh ?? (await issue(userId, 'refresh'));
  const access = await issue(userId, 'access');
  headers.append('Set-Cookie', cookie(deviceCookie(userId), refreshToken, REFRESH_LIFETIME_S, true));
  headers.append('Set-Cookie', cookie(ACCESS_COOKIE, access, ACCESS_LIFETIME_S, false));
  headers.append('Set-Cookie', cookie(REFRESH_COOKIE, refreshToken, REFRESH_LIFETIME_S, false));
}

export function readCookies(request: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const key = part.slice(0, i).trim();
    let value = part.slice(i + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    if (key && !(key in out)) out[key] = decodeURIComponent(value);
  }
  return out;
}
