import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { actingRole, audit } from '../audit/log';
import { clubsClubadmin, usersUser } from '../db/schema';
import { deviceCookie, expired, readCookies, REFRESH_COOKIE, ACCESS_COOKIE, setAuthCookies } from '../auth/cookies';
import { verify } from '../auth/jwt';
import { checkPassword, makePassword } from '../auth/password';
import { denied, GSK_MESSAGE, hasRole, isGskChairman, withLogin, withUser, type User } from '../auth/session';
import { json, readData, type FieldErrors } from '../http/drf';
import { remove, save } from '../files/storage';
import { SELF_ROLES } from './profile';
import { person, ROLE_LABELS, serializeUser, serializeUsers, userById } from './service';

/* Ручки `/api/auth/` ✳ (29.11.2026, перенос back/users/views.py — MIGRATION.md): те же адреса, тела,
   коды и куки. Вход по почте — временный (ТЗ §2, Smart Bridge): только для учёток с ролью. */

const body = readData;

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v));

async function withCookies(payload: unknown, userId: string, status = 200, refresh?: string) {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  await setAuthCookies(headers, userId, refresh);
  return new Response(JSON.stringify(payload), { status, headers });
}

const UNIQUE_PHONE = 'Пользователь с таким Телефон уже существует.';

/** POST register/ — заведение по телефону (прежний вход прототипа). */
export async function registerRoute(request: Request) {
  const data = await body(request);
  const errors: FieldErrors = {};
  const phone = str(data.phone).trim();
  const name = str(data.name).trim();
  const password = str(data.password);
  if (!('phone' in data) || data.phone === null) errors.phone = ['Обязательное поле.'];
  else if (!phone) errors.phone = ['Это поле не может быть пустым.'];
  else if (phone.length > 20) errors.phone = ['Убедитесь, что это значение содержит не более 20 символов.'];
  if (!('name' in data) || data.name === null) errors.name = ['Обязательное поле.'];
  else if (!name) errors.name = ['Это поле не может быть пустым.'];
  else if (name.length > 150) errors.name = ['Убедитесь, что это значение содержит не более 150 символов.'];
  if (!('password' in data) || data.password === null) errors.password = ['Обязательное поле.'];
  else if (password.length < 6) errors.password = ['Убедитесь, что это значение содержит не менее 6 символов.'];
  if (!('confirm_password' in data) || data.confirm_password === null) errors.confirm_password = ['Обязательное поле.'];
  if (!errors.phone && (await db().select({ id: usersUser.id }).from(usersUser).where(eq(usersUser.phone, phone))).length) {
    errors.phone = [UNIQUE_PHONE];
  }
  if (Object.keys(errors).length) return json(errors, { status: 400 });
  if (password !== str(data.confirm_password)) return json({ confirm_password: ['Пароли не совпадают.'] }, { status: 400 });

  const [user] = await db().insert(usersUser).values({
    id: randomUUID(),
    phone,
    name,
    password: makePassword(password),
    isActive: true,
    isStaff: false,
    isSuperuser: false,
    createdAt: new Date().toISOString(),
    email: null,
    avatar: null,
  }).returning();
  return withCookies(await serializeUser(user), user.id, 201);
}

/** POST login/ — по телефону и паролю. */
export async function loginRoute(request: Request) {
  const data = await body(request);
  const phone = str(data.phone).trim();
  const [user] = phone ? await db().select().from(usersUser).where(eq(usersUser.phone, phone)) : [];
  if (!user || !user.isActive || !checkPassword(str(data.password), user.password)) {
    return json({ detail: 'Неверный номер телефона или пароль.' }, { status: 401 });
  }
  return withCookies(await serializeUser(user), user.id);
}

/** Номер телефона цифрами, как его могли записать: «+7 701…», «8 701…» и «7701…» — один номер. */
export function phoneVariants(login: string): string[] {
  const digits = login.replace(/\D/g, '');
  if (digits.length < 10) return [];
  if (digits.length === 11 && (digits[0] === '7' || digits[0] === '8')) return ['7' + digits.slice(1), '8' + digits.slice(1)];
  return [digits];
}

/** POST login/email/ {email, password} — по почте **или телефону** в том же поле ✳ (21.12.2026, просьба владельца продукта):
 *  есть «@» — почта, иначе — номер. Только учётке с ролью. Ответ на любую неудачу один: иначе по разнице можно перебрать,
 *  какие почты и номера заведены. */
export async function loginEmailRoute(request: Request) {
  const data = await body(request);
  const login = str(data.email).trim();
  const phones = login.includes('@') ? [] : phoneVariants(login);
  const [user] = login.includes('@')
    ? await db().select().from(usersUser).where(sql`upper(${usersUser.email}) = upper(${login})`).limit(1)
    : phones.length
      ? await db().select().from(usersUser).where(sql`regexp_replace(${usersUser.phone}, '\D', '', 'g') in (${sql.join(phones.map((p) => sql`${p}`), sql`, `)})`).limit(1)
      : [];
  if (!user || !user.isActive || !(await hasRole(user, ...ALL_ROLES)) || !checkPassword(str(data.password), user.password)) {
    return json({ detail: 'Неверная почта, телефон или пароль.' }, { status: 401 });
  }
  return withCookies(await serializeUser(user, request), user.id);
}

// «Есть хоть какая-то роль» — проверка по всем видам из списка ролей.
const ALL_ROLES = Object.keys(ROLE_LABELS);

/** POST logout/ — выйти и забыть аккаунт на этом устройстве (кука `acct_<id>`); другие остаются. */
export const logoutRoute = withLogin(async (_request, _ctx, user) => {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  // Как `delete_cookie` Django: без SameSite и Secure.
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
    headers.append('Set-Cookie', `${name}=""; expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; Path=/`);
  }
  headers.append('Set-Cookie', expired(deviceCookie(user.id), true));
  return new Response(JSON.stringify({ detail: 'Выход выполнен.' }), { headers });
});

/** POST switch/ {user_id} — в другой аккаунт устройства без пароля, пока жива его кука. */
export async function switchRoute(request: Request) {
  const data = await body(request);
  const userId = str(data.user_id);
  const refused = json({ detail: 'Войдите заново.' }, { status: 401 });
  const raw = userId ? readCookies(request)[deviceCookie(userId)] : undefined;
  if (!raw) return refused;
  if ((await verify(raw, 'refresh')) !== userId) return refused;
  const user = await userById(userId);
  if (!user || !user.isActive) return refused;
  return withCookies(await serializeUser(user, request), user.id);
}

/** GET me/ */
export const meRoute = withLogin(async (request, _ctx, user) => json(await serializeUser(user, request)));

/** POST me/avatar/ — загрузить снимок; DELETE — убрать. */
export const avatarPostRoute = withLogin(async (request, _ctx, user) => {
  let file: File | null = null;
  try {
    const form = await request.formData();
    const f = form.get('avatar');
    file = f instanceof File ? f : null;
  } catch {
    file = null;
  }
  if (!file) return json({ detail: 'Файл не передан.' }, { status: 400 });
  await remove(user.avatar);
  const name = await save('avatars', file.name, new Uint8Array(await file.arrayBuffer()));
  return json(await serializeUser(await setAvatar(user, name, 'Новое фото'), request));
});

export const avatarDeleteRoute = withLogin(async (request, _ctx, user) => {
  let current: User = user;
  if (user.avatar) {
    await remove(user.avatar);
    current = await setAvatar(user, null, null);
  }
  return json(await serializeUser(current, request));
});

/** POST me/figure/ — своя фигура по пояс (баннер «Меню», шапка профиля) ✳ 13.12.2026; DELETE — убрать. Колонка — у учётки
 *  (`users_user.figure`, миграция 0023); у члена сборной собственная фигура сборной остаётся главной в его профиле. */
export const figurePostRoute = withLogin(async (request, _ctx, user) => {
  let file: File | null = null;
  try {
    const f = (await request.formData()).get('figure');
    file = f instanceof File ? f : null;
  } catch {
    file = null;
  }
  if (!file) return json({ detail: 'Файл не передан.' }, { status: 400 });
  const [row] = await db().select({ figure: usersUser.figure }).from(usersUser).where(eq(usersUser.id, user.id));
  await remove(row?.figure ?? null);
  const name = await save('avatars', file.name, new Uint8Array(await file.arrayBuffer()));
  await setFigure(user, !!row?.figure, name);
  return json({ figure: name });
});

export const figureDeleteRoute = withLogin(async (_request, _ctx, user) => {
  const [row] = await db().select({ figure: usersUser.figure }).from(usersUser).where(eq(usersUser.id, user.id));
  if (row?.figure) {
    await remove(row.figure);
    await setFigure(user, true, null);
  }
  return json({ figure: null });
});

async function setFigure(user: User, had: boolean, name: string | null) {
  await db().transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    await tx.update(usersUser).set({ figure: name }).where(eq(usersUser.id, user.id));
    await audit(tx, {
      actor: user, role: await actingRole(tx, user, SELF_ROLES), action: 'figure_changed',
      object: { type: 'user', id: user.id, label: user.name }, subjectId: user.id,
      details: [{ label: 'Фигура', before: had ? 'Прежняя фигура' : null, after: name ? 'Новая фигура' : null }],
    });
  });
}

/** Фото в учётке и строка журнала «Сменил фото» ✳ (30.11.2026) — одной транзакцией. */
async function setAvatar(user: User, name: string | null, after: string | null): Promise<User> {
  return db().transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    const [saved] = await tx.update(usersUser).set({ avatar: name }).where(eq(usersUser.id, user.id)).returning();
    await audit(tx, {
      actor: user, role: await actingRole(tx, user, SELF_ROLES), action: 'avatar_changed',
      object: { type: 'user', id: user.id, label: user.name }, subjectId: user.id,
      details: [{ label: 'Фото', before: user.avatar ? 'Прежнее фото' : null, after }],
    });
    return saved;
  });
}

/** POST token/refresh/ — новый доступ по refresh-куке. */
export async function refreshRoute(request: Request) {
  const raw = readCookies(request)[REFRESH_COOKIE];
  if (!raw) return json({ detail: 'Refresh-токен отсутствует.' }, { status: 401 });
  const userId = await verify(raw, 'refresh');
  if (!userId) return json({ detail: 'Недействительный или истёкший refresh-токен.' }, { status: 401 });
  return withCookies({ detail: 'Токен обновлён.' }, userId, 200, raw);
}

/** POST check-phone/ — заведён ли номер. */
export async function checkPhoneRoute(request: Request) {
  const phone = str((await body(request)).phone).trim();
  const rows = await db().select({ id: usersUser.id }).from(usersUser).where(eq(usersUser.phone, phone)).limit(1);
  return json({ exists: rows.length > 0 });
}

/** GET users/?q= — поиск учёток (не staff) для администраторов и админов клубов, 20 последних. */
export const userSearchRoute = withLogin(async (request, _ctx, user) => {
  const clubAdmin = (await db().select({ id: clubsClubadmin.id }).from(clubsClubadmin).where(eq(clubsClubadmin.userId, user.id)).limit(1)).length > 0;
  if (!user.isStaff && !clubAdmin) return json({ detail: 'Только администраторы.' }, { status: 403 });
  const q = (new URL(request.url).searchParams.get('q') ?? '').trim();
  const like = `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
  const rows = await db().select().from(usersUser)
    .where(and(eq(usersUser.isStaff, false), q ? or(ilike(usersUser.phone, like), ilike(usersUser.name, like)) : undefined))
    .orderBy(desc(usersUser.createdAt)).limit(20);
  return json(await serializeUsers(rows));
});

/** GET people/<uuid>/ — профиль человека: председатель ГСК и администратор федерации. */
export const personRoute = withUser<{ params: Promise<{ pk: string }> }>(async (_request, { params }, user) => {
  if (!(await isGskChairman(user))) return denied(user, GSK_MESSAGE);
  const target = await userById((await params).pk);
  if (!target) return json({ detail: 'Страница не найдена.' }, { status: 404 });
  return json(await person(target));
});
