import 'server-only';

/* Регистрация с документом ✳ (20.12.2026, просьба владельца продукта; ACCESS.md «Регистрация спортсмена»; ✳ 21.12.2026 — и
   судьи). Человек указывает данные о себе, прикладывает документ и входит сразу — с пометкой «не подтверждён». Технический
   специалист сверяет данные с документом: подтверждает или просит исправить; исправленное снова уходит на проверку.
   Файл документа — в закрытом хранилище, отдаёт его только своя ручка: самому человеку и техническому специалисту. */

import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { and, asc, eq, inArray, ne } from 'drizzle-orm';

import { audit, type Change } from '../audit/log';
import type { User } from '../auth/session';
import type { Exec } from '../db/client';
import { notificationsNotification as notes, playerRegistration as registrations, usersRole, usersUser as users } from '../db/schema';
import { fileUrl, save } from '../files/storage';
import { isoPy, nowMicro } from '../http/drf';
import { SEX_LABEL, STATUS_LABEL, type Decision, type Identity, type Personal, type Status } from './rules';

/** Кто проверяет. Администратор федерации сюда не входит намеренно: документы видит один вид роли. */
export const TECHNICIAN = 'technician';

export type Registration = typeof registrations.$inferSelect;

export class RegistrationError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

/** Сохранить документ под случайным именем: по имени файла не узнать, чей он. */
export const storeIdentity = (file: Identity) => save('registrations', randomUUID() + file.ext, file.data);

export async function createRegistration(x: Exec, userId: string, p: Personal, identityFile: string) {
  const now = nowMicro();
  await x.insert(registrations).values({ userId, ...p, identityFile, status: 'pending', consentAt: now, truthConfirmedAt: now, submittedAt: now });
}

export async function registrationOf(x: Exec, userId: string): Promise<Registration | null> {
  return (await x.select().from(registrations).where(eq(registrations.userId, userId)))[0] ?? null;
}

/** В турнир — только подтверждённым ✳ (20.12.2026, решение владельца продукта). Одно правило на все входы: заявка сам и
 *  за других (`tournaments/admission.ts`), добавление организатором (`tournaments/roster.ts`), состав команды Лиги
 *  (`league/services.ts`). Нет строки регистрации — подтверждать нечего, такой спортсмен проходит. */
export const UNCONFIRMED = 'Профиль не подтверждён.';

export async function unconfirmedAmong(x: Exec, userIds: string[]): Promise<Set<string>> {
  if (!userIds.length) return new Set();
  const rows = await x.select({ id: registrations.userId }).from(registrations).where(and(inArray(registrations.userId, userIds), ne(registrations.status, 'confirmed')));
  return new Set(rows.map((r) => r.id));
}

export const isUnconfirmed = async (x: Exec, userId: string) => (await unconfirmedAmong(x, [userId])).size > 0;

const locked = async (x: Exec, userId: string) => {
  const [row] = await x.select().from(registrations).where(eq(registrations.userId, userId)).for('update');
  if (!row) throw new RegistrationError('Регистрация не найдена.', 404);
  return row;
};

const dmy = (d: string) => d.split('-').reverse().join('.');

/** Исправленные данные — снова на проверку. Правится только возвращённое: то, что сейчас смотрит проверяющий, под ним не
 *  меняется. Возвращает прежний файл, если его заменили, — убирает вызывающий, когда транзакция прошла. */
export async function resubmit(x: Exec, user: User, name: string, p: Personal, newFile: string | null, role: 'player' | 'referee' = 'player'): Promise<string | null> {
  const row = await locked(x, user.id);
  if (row.status !== 'changes') throw new RegistrationError('Данные сейчас не правятся.');
  const details: Change[] = [];
  if (name !== user.name) details.push({ label: 'ФИО', before: user.name, after: name });
  if (p.birthDate !== row.birthDate) details.push({ label: 'Дата рождения', before: dmy(row.birthDate), after: dmy(p.birthDate) });
  if (p.sex !== row.sex) details.push({ label: 'Пол', before: SEX_LABEL[row.sex], after: SEX_LABEL[p.sex] });
  if (p.region !== row.region) details.push({ label: 'Регион', before: row.region, after: p.region });
  if (newFile) details.push({ label: 'Документ', before: 'Прежний файл', after: 'Новый файл' });
  const now = nowMicro();
  if (name !== user.name) await x.update(users).set({ name }).where(eq(users.id, user.id));
  await x.update(registrations)
    .set({ ...p, identityFile: newFile ?? row.identityFile, status: 'pending', comment: '', truthConfirmedAt: now, submittedAt: now, decidedAt: null, decidedById: null })
    .where(eq(registrations.userId, user.id));
  // Регион судьи — поле его роли «Судья» (`users/signup.ts`): исправили регион — меняется и он.
  if (role === 'referee') await x.update(usersRole).set({ region: p.region }).where(and(eq(usersRole.userId, user.id), eq(usersRole.kind, 'referee')));
  await audit(x, { actor: user, role, action: 'registration_resubmitted', object: { type: 'user', id: user.id, label: name }, subjectId: user.id, details });
  return newFile ? row.identityFile : null;
}

/** Решение технического специалиста. `seen` — когда подана та версия, что у него открыта: пока он смотрел, другой
 *  специалист мог вернуть её, а спортсмен — прислать новую, и подтверждать невиденное нельзя. */
export async function decide(x: Exec, technician: User, userId: string, d: Decision, seen: string) {
  const row = await locked(x, userId);
  if (userId === technician.id) throw new RegistrationError('Свою регистрацию проверяет другой специалист.', 403);
  if (row.status !== 'pending') throw new RegistrationError('По регистрации уже есть решение.', 409);
  if (seen !== isoPy(row.submittedAt)) throw new RegistrationError('Данные изменились — откройте карточку заново.', 409);
  const [player] = await x.select({ name: users.name }).from(users).where(eq(users.id, userId));
  const confirmed = d.decision === 'confirm';
  const comment = d.decision === 'changes' ? d.comment : '';
  const now = nowMicro();
  await x.update(registrations).set({ status: confirmed ? 'confirmed' : 'changes', comment, decidedAt: now, decidedById: technician.id }).where(eq(registrations.userId, userId));
  await audit(x, {
    actor: technician, role: TECHNICIAN, action: confirmed ? 'registration_confirmed' : 'registration_returned',
    object: { type: 'user', id: userId, label: player.name }, subjectId: userId,
    details: comment ? [{ label: 'Что исправить', before: null, after: comment }] : [],
  });
  await x.insert(notes).values({
    userId, type: 'registration', title: confirmed ? 'Профиль подтверждён' : 'Нужны исправления в регистрации', body: comment.slice(0, 400),
    matchKind: '', matchId: null, tableNumber: null, tournamentId: null, isRead: false, createdAt: now,
  });
}

// ── Чтение ──────────────────────────────────────────────────────────

export const identityUrl = (userId: string) => `/api/auth/registrations/${userId}/file/`;

/** Настоящий номер; служебная метка вместо телефона номером не является. */
const realPhone = (phone: string) => (/^\+?\d/.test(phone) ? phone : null);

const wire = (r: Registration, u: Pick<User, 'name' | 'email' | 'phone' | 'avatar'>, decidedBy: string | null) => ({
  id: r.userId,
  name: u.name,
  email: u.email,
  phone: realPhone(u.phone),
  avatar: fileUrl(u.avatar),
  birthDate: r.birthDate,
  sex: r.sex,
  region: r.region,
  status: r.status,
  statusLabel: STATUS_LABEL[r.status as Status],
  comment: r.comment,
  submittedAt: isoPy(r.submittedAt),
  decidedAt: isoPy(r.decidedAt),
  decidedBy,
  // Адрес меняется с каждой подачей — браузер не покажет прежний документ вместо нового.
  fileUrl: `${identityUrl(r.userId)}?v=${encodeURIComponent(isoPy(r.submittedAt)!)}`,
  filePdf: path.extname(r.identityFile) === '.pdf',
});

/** Своя регистрация; имени проверяющего здесь нет — спортсмену оно ни к чему. */
export async function myRegistration(x: Exec, user: User) {
  const row = await registrationOf(x, user.id);
  return row ? wire(row, user, null) : null;
}

/** Все регистрации: дольше всех ждущие — первыми. */
export async function listRegistrations(x: Exec) {
  const rows = await x.select({ r: registrations, u: users }).from(registrations).innerJoin(users, eq(users.id, registrations.userId)).orderBy(asc(registrations.submittedAt));
  const ids = [...new Set(rows.map(({ r }) => r.decidedById).filter((v): v is string => !!v))];
  const names = new Map(ids.length ? (await x.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, ids))).map((u) => [u.id, u.name]) : []);
  return rows.map(({ r, u }) => wire(r, u, r.decidedById ? (names.get(r.decidedById) ?? null) : null));
}
