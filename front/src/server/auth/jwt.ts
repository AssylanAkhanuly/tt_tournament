import 'server-only';

import { randomUUID } from 'node:crypto';

import { jwtVerify, SignJWT } from 'jose';

/* Токены — те же, что выдавал SimpleJWT ✳ (29.11.2026, MIGRATION.md): HS256 на `SECRET_KEY` Django,
   поля `token_type`, `exp`, `iat`, `jti` (32 шестнадцатеричных знака), `user_id` (UUID строкой), жизнь
   30 дней (`SIMPLE_JWT` в back/tt_back/settings.py). Пока Django жив, токен одной стороны принимает
   другая: вошёл через Next — Django тебя узнаёт, и наоборот. */

export const ACCESS_LIFETIME_S = 30 * 24 * 3600;
export const REFRESH_LIFETIME_S = 30 * 24 * 3600;

export type TokenType = 'access' | 'refresh';

// Тот же запасной ключ, что у Django без переменной: локально обе стороны подписывают одним.
const secret = () => new TextEncoder().encode(process.env.SECRET_KEY || 'change-me-in-production');

export async function issue(userId: string, type: TokenType, now = Math.floor(Date.now() / 1000)): Promise<string> {
  const life = type === 'access' ? ACCESS_LIFETIME_S : REFRESH_LIFETIME_S;
  return new SignJWT({ token_type: type, exp: now + life, iat: now, jti: randomUUID().replace(/-/g, ''), user_id: userId })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .sign(secret());
}

/** id пользователя из токена нужного вида; подделка, просрочка, чужой вид — `null`. */
export async function verify(token: string, type: TokenType): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'] });
    if (payload.token_type !== type || typeof payload.user_id !== 'string') return null;
    return payload.user_id;
  } catch {
    return null;
  }
}
