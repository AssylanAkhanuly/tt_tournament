import 'server-only';

import { and, asc, eq, inArray } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { ratingRatingprofile as profiles, tournamentsSidemember as sideMembers, tournamentsTournamentparticipant as participants, usersRole, usersUser } from '../db/schema';
import { denied, hasRole, withLogin, type User } from '../auth/session';
import { isoPy, isUuid, json, notFound, nowMicro, readData } from '../http/drf';
import type { Tournament } from './admission';
import { mainId, scopeOf, siblingsOf } from './events';
import { tournamentRow } from './wire';
import { OBSERVERS } from './roles';
import { entriesOf, isSides } from './sides';
import { fileUrl } from '../files/storage';

/* Допуск участников врачом соревнований ✳ (перенос back/tournaments/medical.py — 29.11.2026; ROLES.md
   роль 18, ADMISSION.md «Допуск врача»). Врач — роль `competition_doctor` с областью «турнир». Допуск
   действует, только если врач в турнире назначен: тогда в жеребьёвку и расписание идут только
   допущенные. Решать можно, пока расписание не отправлено. */

export class MedicalError extends Error {}

const doctorRole = (tournamentId: string) =>
  and(eq(usersRole.kind, 'competition_doctor'), eq(usersRole.scope, 'tournament'), eq(usersRole.scopeId, scopeOf(tournamentId)));

export async function doctorOf(x: Exec, t: Tournament) {
  const [row] = await x.select({ u: usersUser }).from(usersRole).innerJoin(usersUser, eq(usersUser.id, usersRole.userId)).where(doctorRole(t.id)).orderBy(asc(usersRole.id)).limit(1);
  return row?.u ?? null;
}

export async function isDoctor(x: Exec, t: Tournament, user: User | null) {
  if (!user) return false;
  return (await x.select({ id: usersRole.id }).from(usersRole).where(and(doctorRole(t.id), eq(usersRole.userId, user.id))).limit(1)).length > 0;
}

export const requiresAdmission = async (x: Exec, t: Tournament) =>
  (await x.select({ id: usersRole.id }).from(usersRole).where(doctorRole(t.id)).limit(1)).length > 0;

/** Участники, которые идут в жеребьёвку: с врачом — только допущенные. */
export async function playing(x: Exec, t: Tournament) {
  const all = await x.select().from(participants).where(eq(participants.tournamentId, t.id));
  return (await requiresAdmission(x, t)) ? all.filter((p) => p.medicalStatus === 'admitted') : all;
}

/** Решение врача — о человеке ✳ (30.12.2026): в остальных разрядах турнира, где он заявлен, оно то же. */
export async function decide(x: Exec, t: Tournament, userId: unknown, status: string, noteIn: string, by: User) {
  await decideIn(x, t, userId, status, noteIn, by);
  for (const s of await siblingsOf(x, t)) {
    if (s.scheduleStatus !== 'final' && (await entriesOf(x, String(userId), s.id)).length) await decideIn(x, s, userId, status, noteIn, by);
  }
}

async function decideIn(x: Exec, t: Tournament, userId: unknown, status: string, noteIn: string, by: User) {
  if (!(await isDoctor(x, t, by))) throw new MedicalError('Допускает врач соревнований этого турнира.');
  if (t.scheduleStatus === 'final') throw new MedicalError('Расписание отправлено — состав не меняется.');
  if (!['', 'admitted', 'denied'].includes(status)) throw new MedicalError('Решение — «допущен» или «не допущен».');
  const note = noteIn.trim();
  if (status === 'denied' && !note) throw new MedicalError('Укажите причину недопуска.');
  const decision = { medicalStatus: status, medicalNote: [...note].slice(0, 300).join(''), medicalById: status ? by.id : null, medicalAt: status ? nowMicro() : null };
  // Пара и команда ✳ (30.12.2026): решение — по каждому игроку; сторона допущена, когда допущены все, и не допущена, если не
  // допущен хоть один.
  if (isSides(t)) {
    const [m] = typeof userId === 'string' && isUuid(userId)
      ? await x.select().from(sideMembers).where(and(eq(sideMembers.tournamentId, t.id), eq(sideMembers.userId, userId))) : [];
    if (!m) throw new MedicalError('Такого участника в турнире нет.');
    await x.update(sideMembers).set(decision).where(eq(sideMembers.id, m.id));
    const all = await x.select({ s: sideMembers.medicalStatus, note: sideMembers.medicalNote }).from(sideMembers).where(eq(sideMembers.participantId, m.participantId));
    const no = all.find((r) => r.s === 'denied');
    await x.update(participants).set({ ...decision, medicalStatus: no ? 'denied' : all.every((r) => r.s === 'admitted') ? 'admitted' : '', medicalNote: no?.note ?? '' }).where(eq(participants.id, m.participantId));
    return;
  }
  const [p] = typeof userId === 'string' && /^[0-9a-f-]{32,36}$/i.test(userId)
    ? await x.select().from(participants).where(and(eq(participants.tournamentId, t.id), eq(participants.userId, userId))).limit(1) : [];
  if (!p) throw new MedicalError('Такого участника в турнире нет.');
  await x.update(participants).set(decision).where(eq(participants.id, p.id));
}

async function canView(x: Exec, t: Tournament, u: User) {
  // Наблюдатели (роли 3–4) — «допуск врача соревнований» на чтение (flows/03-04 Э3.2); решать может только врач.
  if ((await isDoctor(x, t, u)) || (await hasRole(u, 'gsk_chairman', 'federation_admin', ...OBSERVERS))) return true;
  return (await x.select({ id: usersRole.id }).from(usersRole).where(and(
    inArray(usersRole.kind, ['chief_referee', 'deputy_chief_referee', 'chief_secretary']), eq(usersRole.scope, 'tournament'), eq(usersRole.scopeId, mainId(t)), eq(usersRole.userId, u.id),
  )).limit(1)).length > 0;
}

async function payload(x: Exec, t: Tournament, user: User) {
  const doctor = await doctorOf(x, t);
  // У пар и команд — игроки сторон: врач решает по человеку.
  const table = isSides(t) ? sideMembers : participants;
  const rows = await x.select({
    p: { userId: table.userId, medicalStatus: table.medicalStatus, medicalNote: table.medicalNote, medicalById: table.medicalById, medicalAt: table.medicalAt },
    u: usersUser, card: profiles,
  }).from(table)
    .innerJoin(usersUser, eq(usersUser.id, table.userId))
    .leftJoin(profiles, eq(profiles.userId, table.userId))
    .where(eq(table.tournamentId, t.id)).orderBy(asc(usersUser.name), asc(table.id));
  const byIds = [...new Set(rows.map((r) => r.p.medicalById).filter((v): v is string => !!v))];
  const names = new Map(byIds.length ? (await x.select({ id: usersUser.id, name: usersUser.name }).from(usersUser).where(inArray(usersUser.id, byIds))).map((u) => [u.id, u.name]) : []);
  return {
    doctor: doctor ? doctor.name : null,
    required: doctor !== null,
    can_decide: (await isDoctor(x, t, user)) && t.scheduleStatus !== 'final',
    participants: rows.map(({ p, u, card }) => ({
      user_id: p.userId, name: u.name, avatar: fileUrl(u.avatar), sex: card ? card.sex : '', region: card ? card.region : '', birth_year: card ? card.birthYear : null,
      status: p.medicalStatus, note: p.medicalNote, by: p.medicalById ? names.get(p.medicalById) ?? '' : '', at: isoPy(p.medicalAt),
    })),
  };
}

type PkCtx = { params: Promise<{ pk: string }> };

/** GET /api/tournaments/<pk>/medical/ — участники с решением врача. */
export const medicalRoute = withLogin(async (_request, ctx: PkCtx, user) => {
  const x = db();
  const t = await tournamentRow(x, (await ctx.params).pk);
  if (!t) return notFound();
  if (!(await canView(x, t, user))) return denied(user, 'Допуск участников вам не виден.');
  return json(await payload(x, t, user));
});

/** POST /api/tournaments/<pk>/medical/ {user_id, status, note} — решение врача турнира. */
export const medicalPostRoute = withLogin(async (request, ctx: PkCtx, user) => {
  const x = db();
  const t = await tournamentRow(x, (await ctx.params).pk);
  if (!t) return notFound();
  const d = await readData(request);
  const str = (v: unknown) => (v ? String(v) : '');
  try {
    await decide(x, t, d.user_id, str(d.status), str(d.note), user);
  } catch (e) {
    if (e instanceof MedicalError) return json({ detail: e.message }, { status: e.message.includes('врач соревнований') ? 403 : 400 });
    throw e;
  }
  return json(await payload(x, (await tournamentRow(x, t.id))!, user));
});
