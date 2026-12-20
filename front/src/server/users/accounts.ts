import 'server-only';

import { randomUUID } from 'node:crypto';

import { eq, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { usersUser } from '../db/schema';
import { setAuthCookies } from '../auth/cookies';
import { makePassword } from '../auth/password';
import type { FieldErrors } from '../http/drf';
import type { User } from '../auth/session';

/** Номер телефона цифрами, как его могли записать: «+7 701…», «8 701…» и «7701…» — один номер ✳ 21.12.2026. */
export function phoneVariants(login: string): string[] {
  const digits = login.replace(/\D/g, '');
  if (digits.length < 10) return [];
  if (digits.length === 11 && (digits[0] === '7' || digits[0] === '8')) return ['7' + digits.slice(1), '8' + digits.slice(1)];
  return [digits];
}

/** Условие «у учётки этот номер» — в любой записи. `\\D` в шаблоне: одинарная обратная черта в нём пропала бы. */
export const samePhone = (phone: string) => {
  const variants = phoneVariants(phone);
  return variants.length
    ? sql`regexp_replace(${usersUser.phone}, '\\D', '', 'g') in (${sql.join(variants.map((v) => sql`${v}`), sql`, `)})`
    : sql`false`;
};

/* Заведение учётки самим человеком ✳ (30.11.2026, ACCESS.md «Регистрация»): регистрация спортсмена и
   судьи (flows/00 Э0.5, Э0.7) и принятие приглашения (Э0.6). По флоу человек подтверждает себя ИИН и
   кодом из SMS (Smart Bridge, QUESTIONS 19), но сервис не подключён — до него вход по почте и паролю,
   как у остальных учёток (ТЗ §2, временно). Поэтому здесь почта обязательна: ею входят. */

/** Не короче восьми знаков — значение наше (у прежней регистрации прототипа по телефону — шесть). */
export const PASSWORD_MIN = 8;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AccountFields = { name: string; email: string; phone: string; password: string };

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));

/** Поля новой учётки и ошибки по полям (как отвечает DRF: `{поле: ["текст"]}`). Имя может прийти из
 *  приглашения — тогда его не спрашивают. */
export async function readAccount(x: Exec, data: Record<string, unknown>, name?: string): Promise<{ ok: true; value: AccountFields } | { ok: false; errors: FieldErrors }> {
  const errors: FieldErrors = {};
  const value = {
    name: (name ?? str(data.name)).trim(),
    email: str(data.email).trim().toLowerCase(),
    phone: str(data.phone).replace(/[\s()-]/g, ''),
    password: str(data.password),
  };
  if (!value.name) errors.name = ['Укажите фамилию, имя и отчество.'];
  else if (value.name.length > 150) errors.name = ['Не длиннее 150 знаков.'];
  if (!EMAIL.test(value.email) || value.email.length > 254) errors.email = ['Укажите почту — ею входят в систему.'];
  else if ((await x.select({ id: usersUser.id }).from(usersUser).where(sql`lower(${usersUser.email}) = ${value.email}`).limit(1)).length) {
    errors.email = ['Учётная запись с этой почтой уже есть — войдите.'];
  }
  if (value.phone) {
    if (!/^\+?\d{10,15}$/.test(value.phone)) errors.phone = ['Телефон — цифрами, например +77011234567.'];
    else if ((await x.select({ id: usersUser.id }).from(usersUser).where(samePhone(value.phone)).limit(1)).length) {
      errors.phone = ['Учётная запись с этим телефоном уже есть — войдите.'];
    }
  }
  if (value.password.length < PASSWORD_MIN) errors.password = [`Пароль — не короче ${PASSWORD_MIN} знаков.`];
  else if (value.password !== str(data.confirm_password)) errors.confirm_password = ['Пароли не совпадают.'];
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

/** Завести учётку. Без телефона — служебная метка вместо номера: поле обязательное и уникальное, а входят
 *  по почте (так же делают команды обслуживания). */
export async function createAccount(x: Exec, f: AccountFields): Promise<User> {
  const phone = f.phone || `self-${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const [user] = await x.insert(usersUser).values({
    id: randomUUID(), phone, name: f.name, email: f.email, password: makePassword(f.password), isActive: true, isStaff: false, isSuperuser: false,
    createdAt: new Date().toISOString(), avatar: null,
  }).returning();
  return user;
}

/** Ответ со входом: куки сессии ставит сервер, как при обычном входе. */
export async function signedIn(payload: unknown, userId: string, status = 200) {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  await setAuthCookies(headers, userId);
  return new Response(JSON.stringify(payload), { status, headers });
}
