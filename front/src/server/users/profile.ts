import 'server-only';

import { randomUUID } from 'node:crypto';

import { and, eq, ne, sql } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { ratingRatingprofile, usersUser } from '../db/schema';
import { actingRole, audit, type Change } from '../audit/log';
import { withLogin, type User } from '../auth/session';
import { fileUrl } from '../files/storage';
import { json, readData, type FieldErrors } from '../http/drf';

/* Свои данные — правка самим человеком ✳ (30.11.2026, flows/14 Э14.9, flows/00j Э0.8; ACCESS.md «Свои
   данные»). Сам человек меняет только **контакты** — телефон и почту — и фото (ручка `me/avatar/`).
   ФИО, дата рождения, пол и регион — данные рейтинговой карточки: их правит председатель ГСК (RATING.md 3.6.1,
   `PATCH /api/rating/<id>/`), потому что от них зависят допуск по возрасту и полу и место в листе.
   Клуб спортсмен не выбирает — в клуб зовут (Э14.9, решение 17.08.2026), а принадлежности к клубу в данных
   пока нет. Изменение контактов пишется в журнал («Изменил контакты»): почтой входят в систему. */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?\d{10,15}$/;
/** Служебная метка вместо номера (учётка заведена по почте) — не номер, на экране её нет. */
export const realPhone = (phone: string) => (/^\+?\d/.test(phone) ? phone : null);

/** Ответ: что человек видит у себя на экране правки. Регион — из рейтинговой карточки, только на чтение. */
export async function profileOf(x: Exec, user: User, request?: Request) {
  const [card] = await x.select({ region: ratingRatingprofile.region, sex: ratingRatingprofile.sex }).from(ratingRatingprofile).where(eq(ratingRatingprofile.userId, user.id));
  return { id: user.id, name: user.name, email: user.email, phone: realPhone(user.phone), avatar: fileUrl(user.avatar, request), region: card?.region ?? '', sex: card?.sex ?? '' };
}

export type Contacts = { email: string | null; phone: string };

/** Новые контакты и ошибки по полям. Почта — логин: у кого она есть, тот её не стирает; телефон можно
 *  убрать — вместо него встаёт служебная метка (поле в базе обязательное и уникальное). */
export async function readContacts(x: Exec, user: User, data: Record<string, unknown>): Promise<{ ok: true; value: Contacts } | { ok: false; errors: FieldErrors }> {
  const errors: FieldErrors = {};
  const email = String(data.email ?? '').trim().toLowerCase();
  const phone = String(data.phone ?? '').replace(/[\s()-]/g, '');
  if (!email) {
    if (user.email) errors.email = ['Почтой входят в систему — её не убрать.'];
  } else if (!EMAIL.test(email) || email.length > 254) errors.email = ['Почта — в виде name@example.kz.'];
  else if ((await x.select({ id: usersUser.id }).from(usersUser).where(and(sql`lower(${usersUser.email}) = ${email}`, ne(usersUser.id, user.id))).limit(1)).length) {
    errors.email = ['Эта почта уже у другой учётной записи.'];
  }
  if (phone) {
    if (!PHONE.test(phone)) errors.phone = ['Телефон — цифрами, например +77011234567.'];
    else if ((await x.select({ id: usersUser.id }).from(usersUser).where(and(eq(usersUser.phone, phone), ne(usersUser.id, user.id))).limit(1)).length) {
      errors.phone = ['Этот телефон уже у другой учётной записи.'];
    }
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  const keepLabel = !realPhone(user.phone) ? user.phone : `self-${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  return { ok: true, value: { email: email || null, phone: phone || keepLabel } };
}

/** Сохранить контакты; изменилось что-то — строка журнала в той же транзакции. */
export async function saveContacts(x: Exec, user: User, next: Contacts): Promise<User> {
  const details: Change[] = [];
  if (realPhone(user.phone) !== realPhone(next.phone)) details.push({ label: 'Телефон', before: realPhone(user.phone), after: realPhone(next.phone) });
  if ((user.email ?? null) !== next.email) details.push({ label: 'Почта', before: user.email, after: next.email });
  if (!details.length) return user;
  return x.transaction(async (raw) => {
    const tx = raw as unknown as Exec;
    const [saved] = await tx.update(usersUser).set({ email: next.email, phone: next.phone }).where(eq(usersUser.id, user.id)).returning();
    await audit(tx, {
      actor: user, role: await actingRole(tx, user, SELF_ROLES), action: 'contacts_changed',
      object: { type: 'user', id: user.id, label: user.name }, subjectId: user.id, details,
    });
    return saved;
  });
}

/** Под какой ролью человек правит себя — кабинеты, где есть экран правки (судья, спортсмен). */
export const SELF_ROLES = ['referee', 'player'];

/** GET /api/auth/me/profile/ — свои данные для экрана правки. */
export const myProfileRoute = withLogin(async (request, _ctx, user) => json(await profileOf(db(), user, request)));

/** PATCH /api/auth/me/profile/ {email, phone} — свои контакты. */
export const myProfilePatchRoute = withLogin(async (request, _ctx, user) => {
  const x = db();
  const read = await readContacts(x, user, await readData(request));
  if (!read.ok) return json(read.errors, { status: 400 });
  return json(await profileOf(x, await saveContacts(x, user, read.value), request));
});
