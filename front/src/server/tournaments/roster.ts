import 'server-only';

import { randomInt, randomUUID } from 'node:crypto';

import { and, asc, count, desc, eq, ilike, inArray, isNull, max, ne, notExists, notInArray, or, sql, type SQL } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import {
  playerRegistration, ratingRatingprofile as profiles, tournamentsGroupmatch as groupMatches, tournamentsGroupparticipant as groupParts,
  tournamentsMatch as matches, tournamentsRefereeapplication as applications, tournamentsTournament as tournaments,
  tournamentsTournamentgroup as groups, tournamentsTournamentparticipant as participants, usersRole, usersUser,
} from '../db/schema';
import { setAuthCookies } from '../auth/cookies';
import { makePassword } from '../auth/password';
import { denied, GSK_MESSAGE, hasRole, notAuthenticated, withLogin, withUser, type User } from '../auth/session';
import { fileUrl } from '../files/storage';
import { isoPy, isoUtc, isUuid, json, noContent, notFound, nowMicro, readData } from '../http/drf';
import { getOrCreateProfile } from '../rating/services';
import { countsAsJudged } from '../referees/registry';
import { clearanceOf } from '../attestation/service';
import { canApply } from '../attestation/rules';
import { chairsRefereeOf } from '../regional/scope';
import { serializeUser } from '../users/service';
import {
  AdmissionError, age, ageWhere, apply, singly, BRIGADE_POSITIONS, brigadeOpenPositions, eligibleWhere, gate, hasConditions, permit, refereesOpen, withdraw, type Tournament, feeDayOf, feeYearOf,
} from './admission';
import { feeStatuses } from '../fees/service';
import { isUnconfirmed, UNCONFIRMED } from '../registration/service';
import { requiresAdmission } from './medical';
import { canManage } from './core';
import { entriesOf, insertSide, isSides, peopleOf, sideRefusal, sideUsers, type Side } from './sides';
import { canSee, isFederation, isObserver, POSITIONS, positionLabel, REFEREE_POSITIONS, refereeRole, referees, SINGLE, type Referee } from './roles';
import { serializeParticipants, serializeTournament, tournamentRow } from './wire';
import { mainId, scopeOf, shareWith } from './events';
import { PublicationError, publishedRow } from './publication';

/* Состав турнира, приём заявок судей, заявки на участие и запись по ссылке ✳ (перенос back/tournaments:
   roster.py, recruitment.py, views.py — 29.11.2026). */

type PkCtx = { params: Promise<{ pk: string }> };
const bad = (detail: string) => json({ detail }, { status: 400 });
const refused = (e: AdmissionError) => json({ detail: e.detail, errors: e.errors }, { status: e.status });

export class RosterError extends Error {}

const person = (u: User) => ({ id: u.id, name: u.name, email: u.email, avatar: fileUrl(u.avatar) });
const withPosition = (r: Referee) => ({ ...person(r.user), position: r.kind, position_label: positionLabel(r.kind) });

async function loadTournament(params: PkCtx['params']) {
  return tournamentRow(db(), (await params).pk);
}

/** Председатель ГСК или администратор федерации. */
const federation = <C>(handler: (request: Request, ctx: C, user: User) => Promise<Response>) =>
  withUser<C>(async (request, ctx, user) => ((await isFederation(user)) ? handler(request, ctx, user!) : denied(user, GSK_MESSAGE)));

/** Смотреть состав — ещё и бригаде турнира (секретарь, заместитель, главный судья). */
const brigade = (handler: (request: Request, t: Tournament, user: User) => Promise<Response>) =>
  withLogin<PkCtx>(async (request, { params }, user) => {
    const t = await loadTournament(params);
    if (!t || !(await canSee(db(), t.id, user))) return denied(user, 'У вас недостаточно прав для выполнения данного действия.');
    return handler(request, t, user);
  });

async function userFrom(data: Record<string, unknown>) {
  const id = String(data.user_id ?? '');
  if (!isUuid(id)) return null;
  const [u] = await db().select().from(usersUser).where(eq(usersUser.id, id));
  return u ?? null;
}

/** Сторона из запроса: игроки в порядке списка, без повторов; кого-то нет — null. */
async function sideFrom(raw: unknown): Promise<Side | null> {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const ids = [...new Set((Array.isArray(s.athlete_ids) ? s.athlete_ids : []).map(String))];
  if (!ids.length || !ids.every(isUuid)) return null;
  const found = new Map((await db().select().from(usersUser).where(inArray(usersUser.id, ids))).map((u) => [u.id, u]));
  return found.size === ids.length ? { title: typeof s.title === 'string' ? s.title.trim() : '', athletes: ids.map((id) => found.get(id)!) } : null;
}

// ── Правила состава (roster.py) ─────────────────────────────────────

export async function addParticipantRule(x: Exec, t: Tournament, side: Side) {
  if (t.scheduleStatus === 'final') throw new RosterError('Расписание отправлено — состав не меняется.');
  if (t.status === 'finished') throw new RosterError('Турнир завершён — нельзя добавить спортсмена.');
  if (t.status === 'cancelled') throw new RosterError('Турнир отменён — нельзя добавить спортсмена.');
  if (t.status === 'in_progress' && (await x.select({ id: matches.id }).from(matches).where(eq(matches.tournamentId, t.id)).limit(1)).length) {
    throw new RosterError('Плей-офф уже идёт — добавить спортсмена в готовую сетку нельзя.');
  }
  const wrong = isSides(t) ? await sideRefusal(x, t, side) : side.athletes.length === 1 ? null : 'Спортсменов добавляют по одному.';
  if (wrong) throw new RosterError(wrong);
  const people = new Set(await peopleOf(x, t.id));
  for (const a of side.athletes) {
    const who = isSides(t) ? a.name + ': ' : '';
    if (people.has(a.id)) throw new RosterError(who ? `${who}уже в турнире.` : 'Спортсмен уже в турнире.');
    if (await isUnconfirmed(x, a.id)) throw new RosterError(who + UNCONFIRMED);
  }
  // Возраст — и при добавлении организатором ✳ (31.12.2026; TZ §4.1: «система при добавлении участников сама отбирает»).
  const [old] = await age(x, t, side.athletes, 1);
  if (old) throw new RosterError(isSides(t) ? `${old.name}: ${old.detail}` : old.detail);
  return x.transaction((tx) => insertSide(tx as unknown as Exec, t, side, { joinedAt: nowMicro() }));
}

export async function addRefereeRule(x: Exec, t: Tournament, user: User, position: string) {
  if (!POSITIONS.includes(position)) throw new RosterError('Неизвестная судейская должность.');
  const current = await referees(x, t.id);
  if (current.some((r) => r.userId === user.id)) throw new RosterError('Этот человек уже в судейской коллегии турнира.');
  if (SINGLE.has(position)) {
    const holder = current.find((r) => r.kind === position);
    if (holder) throw new RosterError(`«${positionLabel(holder.kind)}» уже назначен: ${holder.user.name}.`);
  }
  const [role] = await x.insert(usersRole).values({
    id: randomUUID(), userId: user.id, kind: position, scope: 'tournament', scopeId: mainId(t), region: '', ageGroup: '', grantedById: null, createdAt: nowMicro(),
  }).returning();
  return role;
}

// ── Судьи турнира ────────────────────────────────────────────────────

/** GET referees/ — коллегия по старшинству (бригаде — тоже). */
export const refereesRoute = brigade(async (_request, t) => json((await referees(db(), t.id)).map(withPosition)));

/** POST referees/ {user_id, position} — назначить. */
export const refereeAddRoute = federation<PkCtx>(async (request, { params }) => {
  const t = await loadTournament(params);
  if (!t) return notFound();
  const data = await readData(request);
  const user = await userFrom(data);
  if (!user) return bad('Учётка не найдена.');
  try {
    const role = await addRefereeRule(db(), t, user, String(data.position ?? ''));
    return json({ ...person(user), position: role.kind, position_label: positionLabel(role.kind) }, { status: 201 });
  } catch (e) {
    if (e instanceof RosterError) return bad(e.message);
    throw e;
  }
});

type RefCtx = { params: Promise<{ pk: string; userId: string }> };

async function refereeCard(r: Referee) {
  const others = await db().select({ r: usersRole, t: tournaments }).from(usersRole).innerJoin(tournaments, eq(tournaments.id, usersRole.scopeId))
    .where(and(eq(usersRole.userId, r.userId), inArray(usersRole.kind, POSITIONS), eq(usersRole.scope, 'tournament'), ne(usersRole.scopeId, r.scopeId!)))
    .orderBy(desc(tournaments.startsAt), desc(tournaments.id));
  return {
    ...withPosition(r),
    tournaments: others.map(({ r: role, t }) => ({ id: t.id, name: t.name, starts_at: isoUtc(t.startsAt), position: role.kind, position_label: positionLabel(role.kind) })),
  };
}

const refereeOf = async (params: RefCtx['params']) => {
  const { pk, userId } = await params;
  const t = await tournamentRow(db(), pk);
  if (!t) return null;
  const r = await refereeRole(db(), t.id, userId);
  return r ? { t, r } : null;
};

export const refereeCardRoute = federation<RefCtx>(async (_request, { params }) => {
  const found = await refereeOf(params);
  return found ? json(await refereeCard(found.r)) : json({ detail: 'Не судья этого турнира.' }, { status: 404 });
});

/** PATCH referees/<user_id>/ {position} — сменить должность (единственные — по одному). */
export const refereePatchRoute = federation<RefCtx>(async (request, { params }) => {
  const found = await refereeOf(params);
  if (!found) return json({ detail: 'Не судья этого турнира.' }, { status: 404 });
  const position = String((await readData(request)).position ?? '');
  if (!POSITIONS.includes(position)) return bad('Неизвестная судейская должность.');
  if (position !== found.r.kind) {
    if (SINGLE.has(position)) {
      const holder = (await referees(db(), found.t.id)).find((r) => r.kind === position);
      if (holder) return bad(`«${positionLabel(holder.kind)}» уже назначен: ${holder.user.name}.`);
    }
    await db().update(usersRole).set({ kind: position }).where(eq(usersRole.id, found.r.id));
  }
  return json(await refereeCard({ ...found.r, kind: position }));
});

/** DELETE referees/<user_id>/ — убрать из коллегии этого турнира. */
export const refereeRemoveRoute = federation<RefCtx>(async (_request, { params }) => {
  const found = await refereeOf(params);
  if (!found) return json({ detail: 'Не судья этого турнира.' }, { status: 404 });
  await db().delete(usersRole).where(eq(usersRole.id, found.r.id));
  return noContent();
});

/** GET referees/<user_id>/profile/ — должности по турнирам и отсуженные матчи; председатель, администратор, сам
 *  судья и ✳ (30.11.2026, Э15.2) председатель судейской коллегии его региона. */
export const refereeProfileRoute = withLogin<{ params: Promise<{ userId: string }> }>(async (_request, { params }, user) => {
  const { userId } = await params;
  if (user.id !== userId && !(await isFederation(user)) && !(isUuid(userId) && (await chairsRefereeOf(db(), user, userId)))) {
    return json({ detail: 'Нет прав.' }, { status: 403 });
  }
  const [target] = isUuid(userId) ? await db().select().from(usersUser).where(eq(usersUser.id, userId)) : [];
  if (!target) return notFound();
  const roles = await db().select({ r: usersRole, t: tournaments }).from(usersRole).innerJoin(tournaments, eq(tournaments.id, usersRole.scopeId))
    .where(and(eq(usersRole.userId, target.id), inArray(usersRole.kind, POSITIONS), eq(usersRole.scope, 'tournament')))
    .orderBy(desc(tournaments.startsAt), desc(tournaments.id));
  // Матчи судьёй стола — и групп, и сетки ✳ (07.12.2026): у сеток по листу («до одного / двух поражений») и у
  // плей-офф матчи лежат в таблице матчей сетки; раньше счёт видел только группы.
  const judgedGroups = await db().select({ t: groups.tournamentId, n: count() }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId))
    .where(and(eq(groupMatches.refereeId, target.id), eq(groupMatches.status, 'finished'))).groupBy(groups.tournamentId);
  const judgedBracket = await db().select({ t: matches.tournamentId, n: count() }).from(matches)
    .where(and(eq(matches.refereeId, target.id), eq(matches.status, 'finished'))).groupBy(matches.tournamentId);
  const per = new Map<string, number>();
  for (const j of [...judgedGroups, ...judgedBracket]) per.set(j.t, (per.get(j.t) ?? 0) + j.n);
  const history = roles.map(({ r, t }) => ({
    tournament: { id: t.id, name: t.name, starts_at: isoPy(t.startsAt), ends_at: t.endsAt, status: t.status, city: t.city },
    position: r.kind, position_label: positionLabel(r.kind), matches: per.get(t.id) ?? 0,
  }));
  const isReferee = (await hasRole(target, 'referee')) || history.length > 0;
  // «Турниров» и «последний» — наряд, как в реестре судей (REFEREES.md, QUESTIONS 17.4): врач и отменённые не в счёт.
  const counted = history.filter((h) => countsAsJudged(h.position, h.tournament.status));
  return json({
    user: person(target), is_referee: isReferee, tournaments: counted.length,
    as_chief: counted.filter((h) => h.position === 'chief_referee').length,
    matches: [...per.values()].reduce((s, n) => s + n, 0),
    // «Последний» — по последней дате: турнир без даты (в списке он первым — у Postgres пустое при убывании выше) его не затирает.
    last: counted.find((h) => h.tournament.starts_at)?.tournament.starts_at ?? null, history,
  });
});

// ── Спортсмены турнира ───────────────────────────────────────────────

/** GET participants/ — бригаде и федерации. */
export const participantsRoute = brigade(async (request, t) => {
  const rows = await db().select().from(participants).where(eq(participants.tournamentId, t.id)).orderBy(asc(participants.id));
  return json(await serializeParticipants(db(), rows, request));
});

/** POST participants/ {user_id} — председатель, администратор или главный судья. */
/** Председатель ГСК и администратор федерации ✳ (09.12.2026; карта ролей Э6.2: главный судья заявки участников только
 *  смотрит — условия проверяет система). */
const federationOnly = (handler: (request: Request, t: Tournament, user: User) => Promise<Response>) =>
  withLogin<PkCtx>(async (request, { params }, user) => {
    if (!(await isFederation(user))) return denied(user, 'У вас недостаточно прав для выполнения данного действия.');
    const t = await loadTournament(params);
    if (!t) return notFound();
    return handler(request, t, user);
  });

export const participantAddRoute = federationOnly(async (request, t) => {
  const data = await readData(request);
  // Пара или команда — `user_ids` по порядку и `title`; одиночка — `user_id`.
  const side = await sideFrom({ title: data.title, athlete_ids: Array.isArray(data.user_ids) ? data.user_ids : [data.user_id] });
  if (!side) return bad('Учётка не найдена.');
  try {
    const p = await addParticipantRule(db(), t, side);
    return json((await serializeParticipants(db(), [p], request))[0], { status: 201 });
  } catch (e) {
    if (e instanceof RosterError) return bad(e.message);
    throw e;
  }
});

/** GET candidates/?role=player|referee&q= — учётки, которых в списке ещё нет (20 строк). */
export const candidatesRoute = federationOnly(async (request, t, user) => {
  const q = new URL(request.url).searchParams;
  const role = q.get('role') === 'referee' ? 'referee' : 'player';
  if (role === 'referee' && !(await isFederation(user))) return json({ detail: 'Судей добавляет председатель ГСК.' }, { status: 403 });
  const taken = role === 'referee'
    ? (await referees(db(), t.id)).map((r) => r.userId)
    : await peopleOf(db(), t.id);
  const where: SQL[] = [eq(usersUser.isActive, true)];
  if (taken.length) where.push(notInArray(usersUser.id, taken));
  const byAge = role === 'player' ? await ageWhere(db(), t) : [];
  if (byAge.length) where.push(inArray(usersUser.id, db().select({ u: profiles.userId }).from(profiles).where(and(isNull(profiles.removedAt), ...byAge))));
  const text = (q.get('q') ?? '').trim();
  if (text) {
    const like = `%${text.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
    where.push(or(ilike(usersUser.name, like), ilike(usersUser.email, like), ilike(usersUser.phone, like))!);
  }
  const rows = await db().select({ u: usersUser, sex: profiles.sex }).from(usersUser).leftJoin(profiles, eq(profiles.userId, usersUser.id)).where(and(...where)).orderBy(asc(usersUser.name), asc(usersUser.id)).limit(20);
  return json(rows.map(({ u, sex }) => ({ ...person(u), sex: sex ?? '' })));
});

/** Поздний участник в групповой стадии — в самую малую группу, с матчами против её состава. */
async function seatInGroup(x: Exec, t: Tournament, userId: string) {
  const all = await x.select({ g: groups, n: count(groupParts.id) }).from(groups).leftJoin(groupParts, eq(groupParts.groupId, groups.id))
    .where(eq(groups.tournamentId, t.id)).groupBy(groups.id).orderBy(asc(count(groupParts.id)), asc(groups.order), asc(groups.id));
  const group = all[0]?.g;
  if (!group) return;
  const members = await x.select().from(groupParts).where(eq(groupParts.groupId, group.id)).orderBy(asc(groupParts.id));
  if (members.some((m) => m.userId === userId)) return;
  await x.insert(groupParts).values({ groupId: group.id, userId, seed: members.length, points: 0, wins: 0, losses: 0, diff: 0 });
  const [{ top }] = await x.select({ top: max(groupMatches.matchNumber) }).from(groupMatches).where(eq(groupMatches.groupId, group.id));
  let n = top ?? 0;
  for (const m of members) {
    n += 1;
    await x.insert(groupMatches).values({
      groupId: group.id, matchNumber: n, player1Id: userId, player2Id: m.userId, status: 'pending', score1: null, score2: null, winnerId: null,
      tableNumber: null, isWalkover: false, proposedAt: null, proposedById: null, proposedScore1: null, proposedScore2: null, proposedWinnerId: null,
      refereeId: null, roundNumber: null, scheduledAt: null, games: [], resultAt: null, resultById: null,
    });
  }
}

const isGroupStage = async (x: Exec, t: Tournament) =>
  t.format === 'group_playoff' &&
  (await x.select({ id: groups.id }).from(groups).where(eq(groups.tournamentId, t.id)).limit(1)).length > 0 &&
  (await x.select({ id: matches.id }).from(matches).where(eq(matches.tournamentId, t.id)).limit(1)).length === 0;

/** POST participants/add/ {phone, name?, rating?} — прежнее добавление по телефону (staff, админ клуба). */
export const addByPhoneRoute = withLogin<PkCtx>(async (request, { params }, user) => {
  const x = db();
  const t = await loadTournament(params);
  if (!t) return notFound();
  if (!(await canManage(x, user, t))) return json({ detail: 'Нет прав.' }, { status: 403 });
  const stage = await isGroupStage(x, t);
  if (t.status === 'finished') return bad('Турнир завершён — нельзя добавить игрока.');
  if (t.status === 'cancelled') return bad('Турнир отменён — нельзя добавить игрока.');
  if (t.status === 'in_progress' && !stage) return bad('Плей-офф уже идёт — добавить игрока в готовую сетку нельзя.');
  const data = await readData(request);
  const phone = String(data.phone ?? '').trim();
  if (!phone) return bad('Укажите номер телефона.');
  let [target] = await x.select().from(usersUser).where(eq(usersUser.phone, phone)).limit(1);
  let tempPassword: string | null = null;
  if (!target) {
    const name = String(data.name ?? '').trim() || `Игрок ${phone.slice(-4)}`;
    tempPassword = String(randomInt(100000, 1000000));
    [target] = await x.insert(usersUser).values({
      id: randomUUID(), phone, name, email: null, password: makePassword(tempPassword), isActive: true, isStaff: false, isSuperuser: false, createdAt: nowMicro(), avatar: null,
    }).returning();
    // Присланное значение — прежний рейтинг (п. 6.3); без него — новый со старта 1,00 (п. 6.1).
    const legacy = data.rating === undefined || data.rating === null || data.rating === '' ? NaN : Number(data.rating);
    await getOrCreateProfile(x, target.id, Number.isFinite(legacy) ? { origin: 'legacy', legacy } : {});
  }
  let [p] = await x.select().from(participants).where(and(eq(participants.tournamentId, t.id), eq(participants.userId, target.id)));
  const joined = !p;
  if (joined && (await isUnconfirmed(x, target.id))) return bad(UNCONFIRMED);
  if (!p) p = await insertSide(x, t, { title: '', athletes: [target] }, { joinedAt: nowMicro() });
  if (joined && stage) await seatInGroup(x, t, target.id);
  const out: Record<string, unknown> = (await serializeParticipants(x, [p]))[0];
  if (tempPassword) Object.assign(out, { created_user: true, temp_password: tempPassword });
  return json(out, { status: joined ? 201 : 200 });
});

type PartCtx = { params: Promise<{ pk: string; participantId: string }> };

/** DELETE participants/<id>/remove/ — до начала турнира. */
export const participantRemoveRoute = withLogin<PartCtx>(async (_request, { params }, user) => {
  const { pk, participantId } = await params;
  const x = db();
  const t = await tournamentRow(x, pk);
  if (!t) return notFound();
  // Главный судья спортсменов не убирает ✳ (09.12.2026, карта ролей Э6.2 «только чтение»).
  if (!((await canManage(x, user, t)) || (await isFederation(user)))) return json({ detail: 'Нет прав.' }, { status: 403 });
  if (t.status !== 'open') return bad('Нельзя удалить участника из уже начатого турнира.');
  const id = /^\d+$/.test(participantId) ? Number(participantId) : -1;
  const gone = await x.delete(participants).where(and(eq(participants.id, id), eq(participants.tournamentId, t.id))).returning({ id: participants.id });
  return gone.length ? noContent() : notFound();
});

// ── Приём заявок судей (recruitment.py) ─────────────────────────────

/** PATCH referee-recruitment/ | player-recruitment/ {open, until}. */
/** Приём заявок: `referee` — судьи стола, `brigade` ✳ (07.12.2026) — остальные судейские должности, `player` — игроки. */
const RECRUITMENT_FIELDS = {
  referee: ['refereeRecruitmentOpen', 'refereeRecruitmentUntil'],
  player: ['playerRecruitmentOpen', 'playerRecruitmentUntil'],
} as const;

export const recruitmentRoute = (who: 'referee' | 'brigade' | 'player') => federation<PkCtx>(async (request, { params }, user) => {
  const t = await loadTournament(params);
  if (!t) return notFound();
  const data = await readData(request);
  const set: Partial<typeof tournaments.$inferInsert> = {};
  if (who === 'brigade') {
    // Должности бригады ✳ (07.12.2026): `positions` — какие принимают заявки.
    if ('positions' in data) {
      const raw = data.positions;
      if (!Array.isArray(raw) || raw.some((p) => !(BRIGADE_POSITIONS as readonly string[]).includes(p as string))) return bad('Неизвестная должность бригады.');
      set.brigadeRecruitmentPositions = BRIGADE_POSITIONS.filter((p) => raw.includes(p));
    }
  } else if ('open' in data) set[RECRUITMENT_FIELDS[who][0]] = Boolean(data.open);
  if ('until' in data) {
    const until = data.until;
    if (until && !(typeof until === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(until) && !Number.isNaN(Date.parse(until)))) return bad('Срок — дата ГГГГ-ММ-ДД.');
    set[who === 'brigade' ? 'brigadeRecruitmentUntil' : RECRUITMENT_FIELDS[who][1]] = (until as string) || null;
  }
  const [saved] = Object.keys(set).length ? await db().update(tournaments).set(set).where(eq(tournaments.id, t.id)).returning() : [t];
  await shareWith(db(), t, set);
  return json(await serializeTournament(db(), saved, request, user));
});

type AppRow = typeof applications.$inferSelect;
const applicationWire = (a: AppRow, u: User) => ({
  id: a.id, name: u.name, email: u.email, avatar: fileUrl(u.avatar), user_id: a.userId, positions: a.positions,
  status: a.status, position: a.position || null, created_at: isoUtc(a.createdAt),
});

/** GET referee-applications/ — заявки судей (федерации; на чтение — и наблюдателям, роли 3–4). */
export const refereeApplicationsRoute = withUser<PkCtx>(async (_request, { params }, user) => {
  if (!(await isFederation(user)) && !(await isObserver(user))) return denied(user, GSK_MESSAGE);
  const t = await loadTournament(params);
  if (!t) return notFound();
  const rows = await db().select({ a: applications, u: usersUser }).from(applications).innerJoin(usersUser, eq(usersUser.id, applications.userId))
    .where(eq(applications.tournamentId, mainId(t))).orderBy(asc(applications.createdAt), asc(applications.id));
  return json(rows.map(({ a, u }) => applicationWire(a, u)));
});

/** Только судья (`IsReferee`). */
const refereeOnly = (handler: (request: Request, t: Tournament, user: User) => Promise<Response>) =>
  withUser<PkCtx>(async (request, { params }, user) => {
    if (!(await hasRole(user, 'referee'))) return denied(user, 'Действие доступно только судье.');
    const t = await loadTournament(params);
    return t ? handler(request, t, user!) : notFound();
  });

const mine = async (t: Tournament, user: User) =>
  (await db().select().from(applications).where(and(eq(applications.tournamentId, mainId(t)), eq(applications.userId, user.id))))[0] ?? null;

export const myApplicationRoute = refereeOnly(async (_request, t, user) => {
  const a = await mine(t, user);
  return json({ application: a ? applicationWire(a, user) : null });
});

/** POST referee-applications/my/ {positions} — подать (после отказа — та же заявка заново). */
export const myApplicationPostRoute = refereeOnly(async (request, t, user) => {
  const brigadeOpen = brigadeOpenPositions(t);
  if (!refereesOpen(t) && !brigadeOpen.length) return bad('Приём заявок судей закрыт.');
  const raw = (await readData(request)).positions;
  if (!Array.isArray(raw) || !raw.length) return bad('Отметьте хотя бы одну должность.');
  if (raw.some((p) => !REFEREE_POSITIONS.includes(p as string))) return bad('Неизвестная судейская должность.');
  const positions = REFEREE_POSITIONS.filter((p) => raw.includes(p));
  // Приёмы раздельны ✳ (07.12.2026): судья стола — по приёму судей стола, остальные должности — по своему.
  if (positions.includes('referee') && !refereesOpen(t)) return bad(t.noTableReferees ? 'Турнир идёт без судей стола.' : 'Приём заявок судей стола закрыт.');
  if (positions.some((p) => p !== 'referee' && !brigadeOpen.includes(p))) return bad('На эту должность заявки не принимаются.');
  if (await refereeRole(db(), t.id, user.id)) return bad('Вы уже в судейской коллегии турнира.');
  // Просроченная аттестация закрывает заявку ✳ (08.12.2026, решение владельца продукта; REFEREES.md «Аттестация»).
  if (!canApply(await clearanceOf(db(), user.id))) return bad('Аттестация просрочена — пройдите тест.');
  const current = await mine(t, user);
  if (current?.status === 'pending') return bad('Заявка на этот турнир уже подана.');
  const [a] = current
    ? await db().update(applications).set({ positions, status: 'pending', position: '', decidedAt: null, decidedById: null }).where(eq(applications.id, current.id)).returning()
    : await db().insert(applications).values({ id: randomUUID(), tournamentId: mainId(t), userId: user.id, positions, status: 'pending', position: '', createdAt: nowMicro(), decidedAt: null, decidedById: null }).returning();
  return json(applicationWire(a, user), { status: 201 });
});

/** DELETE referee-applications/my/ — отозвать, пока решения нет. */
export const myApplicationDeleteRoute = refereeOnly(async (_request, t, user) => {
  const current = await mine(t, user);
  if (!current || current.status !== 'pending') return bad('Отозвать можно только заявку, по которой ещё нет решения.');
  await db().delete(applications).where(eq(applications.id, current.id));
  return noContent();
});

/** POST referee-applications/<id>/accept/ {position} | …/reject/. */
export const applicationDecisionRoute = (decision: 'accept' | 'reject') =>
  federation<{ params: Promise<{ pk: string; applicationId: string }> }>(async (request, { params }, user) => {
    const { pk, applicationId } = await params;
    if (!isUuid(pk) || !isUuid(applicationId)) return notFound();
    const [row] = await db().select({ a: applications, u: usersUser }).from(applications).innerJoin(usersUser, eq(usersUser.id, applications.userId))
      .where(and(eq(applications.id, applicationId), eq(applications.tournamentId, scopeOf(pk))));
    if (!row) return notFound();
    if (row.a.status !== 'pending') return bad('По заявке уже есть решение.');
    let saved: AppRow;
    if (decision === 'accept') {
      const position = String((await readData(request)).position ?? '');
      if (!(row.a.positions as string[]).includes(position)) return bad('Назначить можно только на должность из заявки.');
      const t = (await tournamentRow(db(), pk))!;
      try {
        saved = await db().transaction(async (raw) => {
          const tx = raw as unknown as Exec;
          await addRefereeRule(tx, t, row.u, position);
          const [s] = await tx.update(applications).set({ status: 'accepted', position, decidedAt: nowMicro(), decidedById: user.id }).where(eq(applications.id, applicationId)).returning();
          return s;
        });
      } catch (e) {
        if (e instanceof RosterError) return bad(e.message);
        throw e;
      }
    } else {
      [saved] = await db().update(applications).set({ status: 'rejected', decidedAt: nowMicro(), decidedById: user.id }).where(eq(applications.id, applicationId)).returning();
    }
    return json(applicationWire(saved, row.u));
  });

// ── Заявки на участие (admission) ───────────────────────────────────

// `sex` и `avatar` ✳ (09.12.2026, просьба владельца продукта «аватары в окне заявки»): фото или заглушка своего пола.
const athleteRow = (u: User, card: typeof profiles.$inferSelect | undefined, extra: Record<string, unknown> = {}) => ({
  id: u.id, name: u.name, region: card?.region ?? '', birth_year: card?.birthYear ?? null, rating: card ? card.value : null,
  sex: card?.sex ?? '', avatar: fileUrl(u.avatar), ...extra,
});

/** GET applications/mine/ — кого я заявил. */
export const myEntriesRoute = withLogin<PkCtx>(async (_request, { params }, user) => {
  const t = await loadTournament(params);
  if (!t) return notFound();
  const rows = await db().select({ p: participants, u: usersUser, card: profiles }).from(participants).innerJoin(usersUser, eq(usersUser.id, participants.userId))
    .leftJoin(profiles, eq(profiles.userId, participants.userId))
    .where(and(eq(participants.tournamentId, t.id), eq(participants.enteredById, user.id))).orderBy(asc(usersUser.name), asc(participants.id));
  // Допуск врача ✳ (09.12.2026; карта ролей, тренер k7 «Врач допустил — спортсмены в составе»): заявитель видит решение по
  // каждому; у турнира без врача `required` — false.
  const required = await requiresAdmission(db(), t);
  const sides = await sideUsers(db(), t.id, rows.map((r) => r.u.id));
  return json(rows.map(({ p, u, card }) => athleteRow({ ...u, name: sides.get(u.id)!.name }, card ?? undefined, { members: sides.get(u.id)!.members ?? [], entered_as: p.enteredAs, medical: { required, status: p.medicalStatus, note: p.medicalNote } })));
});

/** POST applications/ {as, athlete_ids} — заявка списком: все или никто. */
export const applicationsRoute = withLogin<PkCtx>(async (request, { params }, user) => {
  const t = await loadTournament(params);
  if (!t) return notFound();
  const data = await readData(request);
  if (isSides(t)) {
    // Пары и команды ✳ (30.12.2026) — `sides: [{title, athlete_ids}]`, тоже все или никто.
    if (!Array.isArray(data.sides)) return bad(t.discipline === 'doubles' ? 'Пары — списком.' : 'Команды — списком.');
    const sides: Side[] = [];
    for (const raw of data.sides) {
      const side = await sideFrom(raw);
      if (!side) return bad('Спортсмен не найден.');
      sides.push(side);
    }
    try {
      return json(await serializeParticipants(db(), await apply(db(), t, user, String(data.as ?? ''), sides)), { status: 201 });
    } catch (e) {
      if (e instanceof AdmissionError) return refused(e);
      throw e;
    }
  }
  const ids = data.athlete_ids;
  if (!Array.isArray(ids)) return bad('Спортсмены — списком.');
  const wanted = [...new Set(ids.map(String))];
  const found = await db().select().from(usersUser).where(inArray(usersUser.id, wanted.filter(isUuid).concat(['00000000-0000-0000-0000-000000000000'])));
  if (found.length !== wanted.length) return bad('Спортсмен не найден.');
  const byId = new Map(found.map((u) => [u.id, u]));
  try {
    // В порядке заявки: сверх квоты отказывают последним в списке.
    const created = await apply(db(), t, user, String(data.as ?? ''), singly(wanted.map((id) => byId.get(id)!)));
    return json(await serializeParticipants(db(), created), { status: 201 });
  } catch (e) {
    if (e instanceof AdmissionError) return refused(e);
    throw e;
  }
});

/** DELETE applications/<athlete_id>/ — отозвать своего. */
export const entryRemoveRoute = withLogin<{ params: Promise<{ pk: string; athleteId: string }> }>(async (_request, { params }, user) => {
  const { pk, athleteId } = await params;
  const t = await tournamentRow(db(), pk);
  const [athlete] = isUuid(athleteId) ? await db().select().from(usersUser).where(eq(usersUser.id, athleteId)) : [];
  if (!t || !athlete) return notFound();
  try {
    await withdraw(db(), t, user, athlete.id);
  } catch (e) {
    if (e instanceof AdmissionError) return refused(e);
    throw e;
  }
  return noContent();
});

/** GET applications/candidates/?as=&q= — кого заявитель может заявить, без уже заявленных; проходящие пол, ценз, возраст. */
export const applicationCandidatesRoute = withLogin<PkCtx>(async (request, { params }, user) => {
  const x = db();
  const row = await loadTournament(params);
  if (!row) return notFound();
  // Отбор — по опубликованным условиям; у черновика кандидатов нет (publication.ts).
  let t: Tournament;
  try { t = await publishedRow(x, row); } catch (e) {
    if (e instanceof PublicationError) return json({ detail: e.message }, { status: 400 });
    throw e;
  }
  const q = new URL(request.url).searchParams;
  let a;
  try {
    a = await permit(x, t, user, q.get('as') ?? '');
  } catch (e) {
    if (e instanceof AdmissionError) return refused(e);
    throw e;
  }
  const where: SQL[] = [];
  // Свои — первыми; в пару и команду можно взять и чужого ✳ (30.12.2026).
  const own = await a.candidates(x, user, t);
  where.push(isSides(t) ? a.partners(user) : own);
  const taken = await peopleOf(x, t.id);
  if (taken.length) where.push(notInArray(usersUser.id, taken));
  if (await hasConditions(x, t)) {
    const ok = await x.select({ u: profiles.userId }).from(profiles).where(and(...(await eligibleWhere(x, t))));
    where.push(inArray(usersUser.id, ok.map((r) => r.u).concat(['00000000-0000-0000-0000-000000000000'])));
  }
  const text = (q.get('q') ?? '').trim();
  if (text) where.push(ilike(usersUser.name, `%${text.replace(/[\\%_]/g, (c) => '\\' + c)}%`));
  // Неподтверждённых тренеру не предлагаем ✳ (20.12.2026): заявка с ними не пройдёт.
  where.push(notExists(x.select({ id: playerRegistration.userId }).from(playerRegistration).where(and(eq(playerRegistration.userId, usersUser.id), ne(playerRegistration.status, 'confirmed')))));
  const rows = await x.select({ u: usersUser, card: profiles, own: sql<boolean>`(${own})` }).from(usersUser).leftJoin(profiles, eq(profiles.userId, usersUser.id))
    .where(and(...where)).orderBy(desc(sql`(${own})`), asc(usersUser.name), asc(usersUser.id)).limit(50);
  // Взнос года у каждого ✳ (09.12.2026, TZ §9.2) — только у турнира с флагом «годовой взнос» и заданным взносом года.
  // Чужой взнос не показываем — его назовёт отказ.
  const fees = t.annualFeeRequired ? await feeStatuses(x, feeYearOf(t), rows.filter((r) => r.own).map((r) => r.u.id), feeDayOf(t)) : null;
  return json(rows.map(({ u, card, own: mine }) => athleteRow(u, card ?? undefined, fees && mine ? { fee: fees.get(u.id) ?? 'unpaid', fee_year: feeYearOf(t) } : {})));
});

// ── Самозапись и запись по ссылке ───────────────────────────────────

/** Самозапись — тот же допуск, что у любой заявки; уже в турнире — не ошибка. */
async function joinSelf(t: Tournament, user: User) {
  const [existing] = await entriesOf(db(), user.id, t.id);
  if (existing) return { p: existing, created: false };
  const [p] = await apply(db(), t, user, 'self', singly([user]));
  return { p, created: true };
}

/** POST participants/join/ — записаться самому (в групповой стадии — сразу в группу). */
export const joinSelfRoute = withLogin<PkCtx>(async (request, { params }, user) => {
  const t = await loadTournament(params);
  if (!t) return notFound();
  try {
    await gate(db(), t);
    const { p, created } = await joinSelf(t, user);
    if (created && (await db().select({ id: groups.id }).from(groups).where(eq(groups.tournamentId, t.id)).limit(1)).length) await seatInGroup(db(), t, user.id);
    return json((await serializeParticipants(db(), [p], request))[0], { status: created ? 201 : 200 });
  } catch (e) {
    if (e instanceof AdmissionError) return refused(e);
    throw e;
  }
});

type TokenCtx = { params: Promise<{ token: string }> };
const byToken = async (params: TokenCtx['params']) => {
  const { token } = await params;
  if (!isUuid(token)) return null;
  const [t] = await db().select().from(tournaments).where(eq(tournaments.joinToken, token));
  return t ?? null;
};
const CLOSED = 'Регистрация закрыта — турнир уже начался.';

/** GET join/<token>/ — турнир по ссылке приглашения (открыто всем). */
export const joinTokenRoute = withUser<TokenCtx>(async (request, { params }, user) => {
  const t = await byToken(params);
  return t ? json(await serializeTournament(db(), t, request, user)) : notFound();
});

/** POST join/<token>/ — записаться по ссылке (вошедшему). */
export const joinTokenPostRoute = withUser<TokenCtx>(async (request, { params }, user) => {
  if (!user) return notAuthenticated();
  const t = await byToken(params);
  if (!t) return notFound();
  if (t.status !== 'open') return bad(CLOSED);
  try {
    const { p, created } = await joinSelf(t, user);
    return json((await serializeParticipants(db(), [p], request))[0], { status: created ? 201 : 200 });
  } catch (e) {
    if (e instanceof AdmissionError) return refused(e);
    throw e;
  }
});

/** POST join/<token>/register/ — завести учётку по телефону и записаться; не прошёл допуск — учётка откатывается. */
export const registerJoinRoute = async (request: Request, { params }: TokenCtx) => {
  const t = await byToken(params);
  if (!t) return notFound();
  if (t.status !== 'open') return bad(CLOSED);
  try {
    await gate(db(), t);
    if (!(t.applicantKinds as string[]).includes('self')) await permit(db(), t, null, 'self');
  } catch (e) {
    if (e instanceof AdmissionError) return refused(e);
    throw e;
  }
  const data = await readData(request);
  const phone = String(data.phone ?? '').trim();
  if (phone && (await db().select({ id: usersUser.id }).from(usersUser).where(eq(usersUser.phone, phone)).limit(1)).length) {
    return json({ detail: 'Этот номер уже зарегистрирован — войдите в аккаунт.', phone_exists: true }, { status: 409 });
  }
  // Проверка полей — та же, что у регистрации (`RegisterSerializer`): переиспользуем её ответ.
  const probe = await registerValidate(data);
  if (probe) return probe;
  try {
    const result = await db().transaction(async (raw) => {
      const tx = raw as unknown as Exec;
      const [u] = await tx.insert(usersUser).values({
        id: randomUUID(), phone, name: String(data.name).trim(), email: null, password: makePassword(String(data.password)),
        isActive: true, isStaff: false, isSuperuser: false, createdAt: nowMicro(), avatar: null,
      }).returning();
      const [p] = await apply(tx, t, u, 'self', singly([u]));
      return { u, p };
    });
    const headers = new Headers({ 'Content-Type': 'application/json' });
    await setAuthCookies(headers, result.u.id);
    const body = { user: await serializeUser(result.u), participant: (await serializeParticipants(db(), [result.p]))[0] };
    return new Response(JSON.stringify(body), { status: 201, headers });
  } catch (e) {
    if (e instanceof AdmissionError) return refused(e);
    throw e;
  }
};

/** Поля регистрации по телефону — как `RegisterSerializer`; ошибка — готовый ответ 400. */
async function registerValidate(data: Record<string, unknown>): Promise<Response | null> {
  const errors: Record<string, string[]> = {};
  const phone = String(data.phone ?? '').trim();
  const name = String(data.name ?? '').trim();
  const password = String(data.password ?? '');
  if (data.phone === undefined || data.phone === null) errors.phone = ['Обязательное поле.'];
  else if (!phone) errors.phone = ['Это поле не может быть пустым.'];
  else if (phone.length > 20) errors.phone = ['Убедитесь, что это значение содержит не более 20 символов.'];
  if (data.name === undefined || data.name === null) errors.name = ['Обязательное поле.'];
  else if (!name) errors.name = ['Это поле не может быть пустым.'];
  if (data.password === undefined || data.password === null) errors.password = ['Обязательное поле.'];
  else if (password.length < 6) errors.password = ['Убедитесь, что это значение содержит не менее 6 символов.'];
  if (data.confirm_password === undefined || data.confirm_password === null) errors.confirm_password = ['Обязательное поле.'];
  if (Object.keys(errors).length) return json(errors, { status: 400 });
  if (password !== String(data.confirm_password)) return json({ confirm_password: ['Пароли не совпадают.'] }, { status: 400 });
  return null;
}

