import 'server-only';

/* Годовой взнос спортсмена ✳ (08.12.2026; роль 2 по карте ролей `diagrams/flow-roles.d2`, ROLES.md §2, FEES.md).
   Платёж один — годовой взнос спортсмена (решение владельца продукта 09.12.2026: «только годовой взнос игроков, других
   видов нет»). Строка года (`fee_kind`) — сумма вместе с документом-основанием; платёж спортсмена за год; три действия
   экономиста (подтвердить, подтвердить с пометкой, отказать с причиной — и вручную, без квитанции), квитанция спортсмена,
   журнал и проверка «не оплачен регистрационный взнос» для заявки на турнир. Переходы состояния — `rules.ts`. */

import { randomUUID } from 'node:crypto';

import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';

import { ACTIONS, actingRole, audit } from '../audit/log';
import type { User } from '../auth/session';
import type { Exec } from '../db/client';
import {
  auditEntry,
  clubsClub as clubs,
  feeKind as years,
  feePayment as payments,
  leagueTeam as teams,
  leagueTeammember as members,
  notificationsNotification as notes,
  ratingRatingprofile as profiles,
  usersRole,
  usersUser as users,
} from '../db/schema';
import { fileUrl } from '../files/storage';
import { isoPy, localToday, nowMicro } from '../http/drf';
import { dayOfYear, FeeError, freeByAge, next, type Action, type State } from './rules';

export const MANAGERS = ['economist', 'federation_admin'];
export const TITLE = 'Годовой взнос спортсмена';
export const STATUS_LABEL: Record<string, string> = { unpaid: 'Не оплачен', review: 'Квитанция на проверке', paid: 'Оплачен' };
export const METHOD_LABEL: Record<string, string> = { '': '', bank: 'По ссылке банка', receipt: 'По квитанции', manual: 'Отмечено вручную' };

type Year = typeof years.$inferSelect;
type Payment = typeof payments.$inferSelect;

export async function canManage(x: Exec, user: User | null) {
  if (!user) return false;
  if (user.isStaff) return true;
  return (await x.select({ k: usersRole.kind }).from(usersRole).where(and(eq(usersRole.userId, user.id), inArray(usersRole.kind, MANAGERS)))).length > 0;
}

const money = (v: string | number) => Number(v).toFixed(2);

/** Задан ли взнос года: без суммы и основания платить не по чему, и он ничего не блокирует. */
const configured = (y: Year) => Number(y.amount) > 0 && !!y.basisTitle.trim();

export const feeWire = (y: Year) => ({
  id: y.id,
  year: y.year,
  title: TITLE,
  amount: money(y.amount),
  configured: configured(y),
  basisTitle: y.basisTitle,
  basisNumber: y.basisNumber,
  basisFile: fileUrl(y.basisFile || null),
  validFrom: y.validFrom,
});

/** Строка года — дописывается при первом чтении, сумма пуста, пока её не задаст экономист. */
async function yearRow(x: Exec, year: number): Promise<Year> {
  await x.insert(years).values({ id: randomUUID(), year }).onConflictDoNothing();
  return (await x.select().from(years).where(eq(years.year, year)))[0];
}

export const feeOf = async (x: Exec, year: number) => feeWire(await yearRow(x, year));

/** Что правит экономист (Э2.5 «Изменить сумму», «Заменить документ»): сумма — вместе с основанием. */
export type Terms = { amount: string; basisTitle: string; basisNumber: string; validFrom: string | null };

export async function saveTerms(x: Exec, user: User, id: string, v: Terms) {
  const [before] = await x.select().from(years).where(eq(years.id, id));
  if (!before) throw new FeeError('Взнос не найден.');
  const [row] = await x.update(years).set({ ...v, updatedAt: nowMicro() }).where(eq(years.id, before.id)).returning();
  await audit(x, {
    actor: user,
    role: await actingRole(x, user, MANAGERS),
    action: 'fee_kind_saved',
    object: { type: 'fee_kind', id: row.id, label: `${TITLE} · ${row.year}` },
    details: [
      { label: 'Сумма', before: Number(before.amount) ? money(before.amount) : null, after: money(row.amount) },
      { label: 'Основание', before: `${before.basisTitle} ${before.basisNumber}`.trim() || null, after: `${row.basisTitle} ${row.basisNumber}`.trim() || null },
    ].filter((d) => d.before !== d.after),
  });
  return feeWire(row);
}

export async function setBasisFile(x: Exec, id: string, name: string) {
  const [row] = await x.update(years).set({ basisFile: name, updatedAt: nowMicro() }).where(eq(years.id, id)).returning();
  if (!row) throw new FeeError('Взнос не найден.');
  return feeWire(row);
}

async function namesOf(x: Exec, ids: string[]) {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return new Map<string, string>();
  return new Map((await x.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, uniq))).map((r) => [r.id, r.name]));
}

/** Клуб спортсмена — клуб его последней команды Лиги (у рейтинговой карточки клуба нет). */
async function clubsOf(x: Exec, ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const rows = await x
    .select({ u: members.userId, club: clubs.name })
    .from(members)
    .innerJoin(teams, eq(teams.id, members.teamId))
    .innerJoin(clubs, eq(clubs.id, teams.clubId))
    .where(inArray(members.userId, ids))
    .orderBy(asc(members.createdAt));
  return new Map(rows.map((r) => [r.u, r.club]));
}

const paymentWire = (p: Payment | undefined, deciders: Map<string, string>) =>
  p
    ? {
        id: p.id,
        status: p.status,
        statusLabel: STATUS_LABEL[p.status],
        method: p.method,
        methodLabel: METHOD_LABEL[p.method] ?? '',
        amount: money(p.amount),
        paidOn: p.paidOn,
        hasReceipt: !!p.receiptFile,
        receiptUploadedAt: isoPy(p.receiptUploadedAt),
        note: p.note,
        reason: p.reason,
        decidedBy: p.decidedById ? (deciders.get(p.decidedById) ?? '') : '',
        decidedAt: isoPy(p.decidedAt),
      }
    : null;

/** «Спортсмены» (Э2.1): все спортсмены — с рейтинговой карточкой или с платежом — и их взнос года; итоги по трём
    состояниям. Незаданный взнос — не долг: «не оплачен» без платежа не считается. */
export async function athletesOf(x: Exec, year: number) {
  const y = await yearRow(x, year);
  const rows = await x.select().from(payments).where(eq(payments.kindId, y.id));
  const by = new Map(rows.map((r) => [r.payerUserId, r]));
  const deciders = await namesOf(x, rows.map((r) => r.decidedById ?? ''));
  const people = await x
    .select({ id: users.id, name: users.name, region: profiles.region, birthYear: profiles.birthYear, birthDate: profiles.birthDate, avatar: users.avatar, sex: profiles.sex })
    .from(profiles)
    .innerJoin(users, eq(users.id, profiles.userId))
    .where(isNull(profiles.removedAt));
  // Заплатил или приложил квитанцию без рейтинговой карточки — тоже в списке: деньги пришли, их надо видеть.
  const listed = new Set(people.map((p) => p.id));
  const extra = [...by.keys()].filter((id) => !listed.has(id));
  const named = await namesOf(x, extra);
  const all = [...people, ...extra.map((id) => ({ id, name: named.get(id) ?? '', region: '', birthYear: null as number | null, birthDate: null as string | null, avatar: null as string | null, sex: '' }))];
  const clubOf = await clubsOf(x, all.map((p) => p.id));
  const day = dayOfYear(year, localToday());
  const list = all
    .map((p) => ({ payer: p.id, name: p.name, avatar: fileUrl(p.avatar), sex: p.sex ?? '', club: clubOf.get(p.id) ?? '', region: p.region, birthYear: p.birthYear, free: freeByAge(p, day), payment: paymentWire(by.get(p.id), deciders) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const set = configured(y);
  const count = (st: string) => list.filter((r) => (r.payment?.status ?? 'unpaid') === st && (st !== 'unpaid' || (!r.free && (set || r.payment)))).length;
  return { fee: feeWire(y), rows: list, totals: { paid: count('paid'), review: count('review'), unpaid: count('unpaid') } };
}

async function athlete(x: Exec, userId: string) {
  const [u] = await x.select({ name: users.name, region: profiles.region, birthDate: profiles.birthDate, birthYear: profiles.birthYear }).from(users).leftJoin(profiles, eq(profiles.userId, users.id)).where(eq(users.id, userId));
  return u ? { name: u.name, region: u.region ?? '', club: (await clubsOf(x, [userId])).get(userId) ?? '', birthDate: u.birthDate, birthYear: u.birthYear } : null;
}

/** «Карточка взноса» (Э2.2): спортсмен, взнос года, платёж и история из журнала. */
export async function cardOf(x: Exec, yearId: string, userId: string) {
  const [y] = await x.select().from(years).where(eq(years.id, yearId));
  const who = await athlete(x, userId);
  if (!y || !who) throw new FeeError('Не найдено.');
  const [row] = await x.select().from(payments).where(and(eq(payments.kindId, y.id), eq(payments.payerUserId, userId)));
  const deciders = await namesOf(x, [row?.decidedById ?? '']);
  const history = row
    ? await x.select().from(auditEntry).where(and(eq(auditEntry.objectType, 'fee_payment'), eq(auditEntry.objectId, row.id))).orderBy(desc(auditEntry.createdAt), desc(auditEntry.id))
    : [];
  return {
    fee: feeWire(y),
    payer: { id: userId, name: who.name, region: who.region, club: who.club },
    free: freeByAge(who, dayOfYear(y.year, localToday())),
    payment: paymentWire(row, deciders),
    history: history.map((h) => ({ at: isoPy(h.createdAt), who: h.actorName, action: ACTIONS[h.action]?.label ?? h.action, details: h.details })),
  };
}

const ACTION_AUDIT: Record<Action['do'], string> = {
  receipt: 'fee_receipt_uploaded',
  confirm: 'fee_receipt_confirmed',
  confirm_note: 'fee_receipt_confirmed',
  reject: 'fee_receipt_rejected',
};

/** Действие над платежом: переход по `rules.ts`, строка платежа, журнал и уведомление спортсмену. Сумму при
    подтверждении вводит экономист ✳ (09.12.2026, просьба владельца продукта: «чтобы можно было ввести сумму»); не
    ввёл — сумма взноса года; ни той, ни другой — «Укажите сумму». */
export async function act(x: Exec, user: User, yearId: string, userId: string, a: Action, extra: { receiptFile?: string; amount?: string | null } = {}) {
  const [y] = await x.select().from(years).where(eq(years.id, yearId));
  const who = await athlete(x, userId);
  if (!y || !who) throw new FeeError('Не найдено.');
  // Квитанцию к незаданному взносу спортсмен не прикладывает; экономист отмечает вручную и такой.
  if (a.do === 'receipt' && !configured(y)) throw new FeeError('Сумма и основание этого взноса ещё не заданы.');
  const [row] = await x.select().from(payments).where(and(eq(payments.kindId, y.id), eq(payments.payerUserId, userId))).for('update');
  const state: State = row ? { status: row.status as never, method: row.method as never } : null;
  const to = next(state, a);
  const confirming = a.do === 'confirm' || a.do === 'confirm_note';
  const amount = confirming ? Number(extra.amount ?? y.amount) : Number(row?.amount ?? y.amount);
  if (confirming && !(amount > 0)) throw new FeeError('Укажите сумму.');
  const now = nowMicro();
  const values = {
    status: to.status,
    method: to.method,
    amount: money(amount),
    // Дата оплаты — день подтверждения (карта: «год · сумма · дата · кто отметил»).
    ...(a.do === 'confirm' || a.do === 'confirm_note' ? { note: a.do === 'confirm_note' ? a.note.trim().slice(0, 500) : '', paidOn: localToday(), reason: '' } : {}),
    ...(a.do === 'reject' ? { reason: a.reason.trim().slice(0, 500), paidOn: null } : {}),
    ...(a.do === 'receipt' ? { receiptFile: extra.receiptFile ?? '', receiptUploadedAt: now, reason: '' } : { decidedById: user.id, decidedAt: now }),
    updatedAt: now,
  };
  const [saved] = row
    ? await x.update(payments).set(values).where(eq(payments.id, row.id)).returning()
    : await x.insert(payments).values({ id: randomUUID(), kindId: y.id, payerUserId: userId, ...values, createdAt: now }).returning();
  await audit(x, {
    actor: user,
    role: a.do === 'receipt' ? (await actingRole(x, user, ['player'])) || 'player' : await actingRole(x, user, MANAGERS),
    action: (to.method === 'manual' ? 'fee_marked_paid' : ACTION_AUDIT[a.do]) as never,
    object: { type: 'fee_payment', id: saved.id, label: `${who.name} · ${TITLE} ${y.year}` },
    subjectId: userId,
    details: [
      { label: 'Состояние', before: STATUS_LABEL[state?.status ?? 'unpaid'], after: STATUS_LABEL[to.status] },
      ...(confirming ? [{ label: 'Сумма', before: null, after: money(amount) }] : []),
      ...(a.do === 'reject' ? [{ label: 'Причина', before: null, after: a.reason.trim() }] : []),
      ...(a.do === 'confirm_note' ? [{ label: 'Пометка', before: null, after: a.note.trim() }] : []),
    ],
  });
  if (a.do !== 'receipt') {
    const title = a.do === 'reject' ? 'Взнос не оплачен' : 'Взнос оплачен';
    const body = a.do === 'reject' ? `${TITLE}: ${a.reason.trim()}` : `${TITLE} ${y.year}`;
    await x.insert(notes).values({
      userId, type: 'fee', title, body: body.slice(0, 400), matchKind: '', matchId: null, tableNumber: null, tournamentId: null, isRead: false, createdAt: now,
    });
  }
  return saved;
}

/** Файл квитанции: только экономисту и самому спортсмену. */
export async function receiptOf(x: Exec, user: User, paymentId: string) {
  const [row] = await x.select().from(payments).where(eq(payments.id, paymentId));
  if (!row?.receiptFile) return null;
  if (row.payerUserId !== user.id && !(await canManage(x, user))) return null;
  return row.receiptFile;
}

/** Свои взносы спортсмена: заданный взнос этого и следующего года (в конце года платят вперёд). */
export async function myFees(x: Exec, user: User, year: number) {
  const list = (await x.select().from(years).where(inArray(years.year, [year, year + 1])).orderBy(asc(years.year))).filter(configured);
  if (!list.length) return [];
  const rows = await x.select().from(payments).where(and(inArray(payments.kindId, list.map((y) => y.id)), eq(payments.payerUserId, user.id)));
  const by = new Map(rows.map((r) => [r.kindId, r]));
  const [card] = await x.select({ birthDate: profiles.birthDate, birthYear: profiles.birthYear }).from(profiles).where(eq(profiles.userId, user.id));
  return list.map((y) => ({ fee: feeWire(y), free: freeByAge(card, dayOfYear(y.year, localToday())), payment: paymentWire(by.get(y.id), new Map()) }));
}

/** Кто из спортсменов не платит по возрасту на день `on` ✳ (31.12.2026). */
async function freeOf(x: Exec, userIds: string[], on: string): Promise<Set<string>> {
  if (!userIds.length) return new Set();
  const cards = await x.select({ u: profiles.userId, birthDate: profiles.birthDate, birthYear: profiles.birthYear }).from(profiles).where(inArray(profiles.userId, userIds));
  return new Set(cards.filter((c) => freeByAge(c, on)).map((c) => c.u));
}

/** Кто из спортсменов не оплатил взнос года — для заявки на турнир с флагом взноса (решение совещания 04.11.2026:
    «неоплаченный взнос блокирует заявку, а не регистрацию»). Взнос года не задан — никто. */
export async function unpaidRequired(x: Exec, year: number, userIds: string[], on = dayOfYear(year, localToday())): Promise<Set<string>> {
  if (!userIds.length) return new Set();
  const [y] = await x.select().from(years).where(eq(years.year, year));
  if (!y || !configured(y)) return new Set();
  const paid = new Set(
    (await x.select({ u: payments.payerUserId }).from(payments).where(and(eq(payments.kindId, y.id), inArray(payments.payerUserId, userIds), eq(payments.status, 'paid')))).map((r) => r.u),
  );
  const free = await freeOf(x, userIds, on);
  return new Set(userIds.filter((u) => !paid.has(u) && !free.has(u)));
}

/** Взнос года по спортсменам для окна заявки ✳ (09.12.2026, TZ §9.2: «тренер видит взносы своих спортсменов при
    подаче»): оплачен, на проверке или не оплачен. Взнос года не задан — `null`: требовать нечего (как `unpaidRequired`). */
export async function feeStatuses(x: Exec, year: number, userIds: string[], on = dayOfYear(year, localToday())): Promise<Map<string, 'paid' | 'review' | 'unpaid' | 'free'> | null> {
  const [y] = await x.select().from(years).where(eq(years.year, year));
  if (!y || !configured(y)) return null;
  const free = await freeOf(x, userIds, on);
  const out = new Map<string, 'paid' | 'review' | 'unpaid' | 'free'>(userIds.map((u) => [u, free.has(u) ? 'free' : 'unpaid']));
  if (!userIds.length) return out;
  for (const p of await x.select({ u: payments.payerUserId, s: payments.status }).from(payments).where(and(eq(payments.kindId, y.id), inArray(payments.payerUserId, userIds)))) {
    if (p.s === 'paid' || p.s === 'review') out.set(p.u, p.s);
  }
  return out;
}

/** «Журнал платежей» ✳ (09.12.2026, просьба владельца продукта): все действия раздела «Взносы» из журнала действий —
    квитанции, подтверждения, отказы, правки суммы; новые первыми. Последние 1000 строк — значение наше. */
export async function journalOf(x: Exec) {
  const rows = await x.select().from(auditEntry).where(eq(auditEntry.category, 'fees')).orderBy(desc(auditEntry.createdAt), desc(auditEntry.id)).limit(1000);
  return rows.map((h) => ({
    id: String(h.id),
    at: isoPy(h.createdAt),
    who: h.actorName,
    action: h.action,
    actionLabel: ACTIONS[h.action]?.label ?? h.action,
    object: h.objectLabel,
    details: h.details as { label: string; before: string | null; after: string | null }[],
  }));
}
