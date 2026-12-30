import 'server-only';

import { and, asc, count, eq, inArray, ne } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import {
  tournamentsGroupmatch as groupMatches, tournamentsMatch as matches, tournamentsScorelog as scoreLog, tournamentsTournament as tournaments,
  tournamentsTournamentgroup as groups, tournamentsTournamentparticipant as participants, tournamentsTournamenttable as tables,
} from '../db/schema';
import { withLogin, type User } from '../auth/session';
import { bool, fields, int, present, text } from '../http/fields';
import { json, noContent, notFound, nowMicro, readData } from '../http/drf';
import { pyInt, truthy } from '../http/py';
import { applyTournament, revertTournament } from '../rating/services';
import { sideNames } from './sides';
import type { Tournament } from './admission';
import { familyOf } from './events';
import {
  advanceWinnerAndLoser, byRating, FINISHED, generateBracket, generateGroupBracket, generatePlayoffFromGroups, IN_PROGRESS, lockTournament, PENDING, resetMatch, saveMatch, SCORE_PROPOSED,
} from './bracket';
import { canManage } from './core';
import { generateSheetBracket } from './doubleElim';
import { isSheetFormat } from './doubleElimPlan';
import { afterGroupResult, scheduled } from './playoff';
import { serializeGroupMatch, serializeGroups, serializeMatches, tableWire, tournamentGroups, tournamentMatches } from './live';
import { clearScoreNotifications, notifyMatchReady, notifyScoreProposed, notifyScoreRejected, type Kind } from './notify';
import { applyAbsence, forfeitReadyBracketMatches, recomputeGroupStandings } from './standings';
import { serializeParticipants, serializeTournament, tournamentRow } from './wire';

/* Ход турнира: старт, столы, счёт матчей сетки и групп (с предложением игрока и подтверждением соперника),
   отмена результата, неявка, плей-офф из групп ✳ (перенос StartTournamentView, AssignTableView,
   SubmitScoreView, ScoreConfirmView, MatchResetView, Group*View, StartPlayoffView, ParticipantAbsentView,
   TournamentTable*View — 29.11.2026). Права — как у Django: организатор турнира (staff, администратор
   клуба) и, для своего матча, его игроки. */

type MatchRow = typeof matches.$inferSelect;
type GroupMatchRow = typeof groupMatches.$inferSelect;
type PkCtx = { params: Promise<{ pk: string }> };
type MatchCtx = { params: Promise<{ pk: string; matchId: string }> };
type GroupMatchCtx = { params: Promise<{ pk: string; groupId: string; matchId: string }> };

const forbidden = () => json({ detail: 'Нет прав.' }, { status: 403 });
const bad = (detail: string) => json({ detail }, { status: 400 });
const num = (v: string) => (/^\d+$/.test(v) ? Number(v) : null);
const PLAYOFF_LOCK = 'Плей-офф уже начат — групповые результаты заблокированы.';
/** Протокол закрыт ✳ (30.11.2026): дальше — только правка главного судьи (`scoring.ts`), не отмена. */
const PROTOCOL_LOCK = 'Итоговый протокол закрыт — результат исправляет главный судья.';

/** Плей-офф начат — у турнира есть матчи сетки. */
const playoffStarted = async (x: Exec, t: Tournament) =>
  (await x.select({ id: matches.id }).from(matches).where(eq(matches.tournamentId, t.id)).limit(1)).length > 0;

class Reply extends Error {
  constructor(public response: Response) { super('reply'); }
}

/** Работа в одной транзакции; `Reply` — готовый ответ изнутри (отказ после чтения под блокировкой). */
async function atomic(work: (tx: Exec) => Promise<Response>): Promise<Response> {
  try {
    return await db().transaction(async (tx) => work(tx));
  } catch (e) {
    if (e instanceof Reply) return e.response;
    throw e;
  }
}

// ── Журнал счёта ─────────────────────────────────────────────────────

async function logScore(
  x: Exec, t: Tournament, user: User, m: MatchRow | GroupMatchRow, kind: Kind, label: string, action = 'score',
  over: { score1?: number | null; score2?: number | null; winnerId?: string | null } = {},
) {
  const ids = [m.player1Id, m.player2Id, over.winnerId !== undefined ? over.winnerId : m.winnerId].filter((v): v is string => !!v);
  const names = await sideNames(x, t.id, ids);
  const winner = over.winnerId !== undefined ? over.winnerId : m.winnerId;
  await x.insert(scoreLog).values({
    tournamentId: t.id, enteredById: user.id, enteredByName: user.name || '', kind, matchLabel: label,
    player1Name: m.player1Id ? names.get(m.player1Id) ?? '' : '', player2Name: m.player2Id ? names.get(m.player2Id) ?? '' : '',
    score1: over.score1 !== undefined && over.score1 !== null ? over.score1 : m.score1,
    score2: over.score2 !== undefined && over.score2 !== null ? over.score2 : m.score2,
    winnerName: winner ? names.get(winner) ?? '' : '', action, createdAt: nowMicro(),
  });
}

const bracketLabel = (m: MatchRow) => `Р${m.roundNumber} · М${m.matchNumber}`;

// ── Старт и плей-офф ─────────────────────────────────────────────────

/** POST /api/tournaments/<pk>/start/ — группы (формат «группы + плей-офф»), сетка «до двух поражений» по листу
    федерации ✳ (04.12.2026: позиции листа по рейтингу — сильнейший на позиции 1; правило жребия федерации открыто,
    ENGINE.md) или олимпийская сетка. */
export const startRoute = withLogin(async (request, ctx: PkCtx, user) => {
  const t = await tournamentRow(db(), (await ctx.params).pk);
  if (!t) return notFound();
  if (!(await canManage(db(), user, t))) return forbidden();
  if (t.status !== 'open') return bad('Турнир уже начат или завершён.');
  const [{ n }] = await db().select({ n: count() }).from(participants).where(eq(participants.tournamentId, t.id));
  if (n < 2) return bad('Нужно минимум 2 участника.');
  return atomic(async (x) => {
    if (t.format === 'group_playoff' || t.format === 'groups') {
      await generateGroupBracket(x, t);
      const fresh = (await tournamentRow(x, t.id))!;
      return json({ tournament: await serializeTournament(x, fresh, request, user), groups: await serializeGroups(x, await tournamentGroups(x, t.id)) });
    }
    if (isSheetFormat(t.format)) {
      try {
        await generateSheetBracket(x, t, (await byRating(x, t.id)).map((p) => p.userId));
      } catch (e) {
        if (e instanceof Error) throw new Reply(bad(e.message));
        throw e;
      }
    } else await generateBracket(x, t);
    await x.update(tournaments).set({ status: 'in_progress' }).where(eq(tournaments.id, t.id));
    const fresh = (await tournamentRow(x, t.id))!;
    return json({ tournament: await serializeTournament(x, fresh, request, user), matches: await serializeMatches(x, await tournamentMatches(x, t.id)) });
  });
});

/** POST /api/tournaments/<pk>/playoff/ {advance_count?} — сетка «за все места» из групп. */
export const playoffRoute = withLogin(async (request, ctx: PkCtx, user) => {
  const t = await tournamentRow(db(), (await ctx.params).pk);
  if (!t) return notFound();
  if (!(await canManage(db(), user, t))) return forbidden();
  if (t.format !== 'group_playoff') return bad('Плей-офф доступен только для группового формата.');
  const raw = (await readData(request)).advance_count;
  let advance: number | undefined;
  if (raw !== null && raw !== undefined) {
    try { advance = pyInt(raw); } catch { return bad('advance_count — число.'); }
  }
  return atomic(async (x) => {
    await lockTournament(x, t.id);
    // Расписание отправлено ✳ (30.11.2026) — сетка только по карте и только когда группы сыграны (`playoff.ts`).
    if (scheduled(t)) {
      if (!(await afterGroupResult(x, t))) throw new Reply(bad('Плей-офф заводится сам, когда сыграны все матчи групп.'));
      return json({ tournament: await serializeTournament(x, t, request, user), matches: await serializeMatches(x, await tournamentMatches(x, t.id)) });
    }
    try {
      await generatePlayoffFromGroups(x, t, advance);
    } catch (e) {
      if (e instanceof Error && !(e instanceof Reply)) throw new Reply(bad(e.message));
      throw e;
    }
    return json({ tournament: await serializeTournament(x, t, request, user), matches: await serializeMatches(x, await tournamentMatches(x, t.id)) });
  });
});

// ── Неявка ───────────────────────────────────────────────────────────

/** PATCH /api/tournaments/<pk>/participants/<id>/absent/ {is_absent, auto_forfeit}. */
export const absentRoute = withLogin(async (request, ctx: { params: Promise<{ pk: string; participantId: string }> }, user) => {
  const { pk, participantId } = await ctx.params;
  const t = await tournamentRow(db(), pk);
  if (!t) return notFound();
  if (!(await canManage(db(), user, t))) return forbidden();
  if (t.status === 'finished') return bad('Турнир завершён.');
  const id = num(participantId);
  const [p] = id === null ? [] : await db().select().from(participants).where(and(eq(participants.id, id), eq(participants.tournamentId, t.id)));
  if (!p) return notFound();
  const d = await readData(request);
  const isAbsent = 'is_absent' in d ? truthy(d.is_absent) : true;
  return atomic(async (x) => {
    await lockTournament(x, t.id);
    await applyAbsence(x, t, p.userId, isAbsent, truthy(d.auto_forfeit));
    await afterGroupResult(x, t);
    const [fresh] = await x.select().from(participants).where(eq(participants.id, p.id));
    return json((await serializeParticipants(x, [fresh]))[0]);
  });
});

// ── Столы ────────────────────────────────────────────────────────────

/** Номер стола из запроса: целое ≥ 1 или null (освободить). */
function tableFrom(raw: unknown): number | null | Response {
  if (raw === null || raw === undefined) return null;
  try {
    const n = pyInt(raw);
    if (n < 1) throw new Error();
    return n;
  } catch {
    return bad('Номер стола должен быть положительным числом.');
  }
}

async function tableBusy(x: Exec, t: Tournament, table: number, except: { bracket?: number; group?: number }) {
  const busy = [IN_PROGRESS, SCORE_PROPOSED];
  const ids = (await familyOf(x, t)).map((r) => r.id); // столы у разрядов общие ✳ 30.12.2026
  const b = await x.select({ id: matches.id }).from(matches).where(and(
    inArray(matches.tournamentId, ids), eq(matches.tableNumber, table), inArray(matches.status, busy), except.bracket ? ne(matches.id, except.bracket) : undefined,
  )).limit(1);
  const g = await x.select({ id: groupMatches.id }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId)).where(and(
    inArray(groups.tournamentId, ids), eq(groupMatches.tableNumber, table), inArray(groupMatches.status, busy), except.group ? ne(groupMatches.id, except.group) : undefined,
  )).limit(1);
  return b.length > 0 || g.length > 0;
}

/** Стол назначен — матч начинается; снят — снова ждёт. */
function seat<T extends { status: string; tableNumber: number | null }>(m: T, table: number | null): boolean {
  m.tableNumber = table;
  if (table !== null && m.status === PENDING) { m.status = IN_PROGRESS; return true; }
  if (table === null && m.status === IN_PROGRESS) m.status = PENDING;
  return false;
}

/** PATCH /api/tournaments/<pk>/matches/<id>/table/ {table_number}. */
export const matchTableRoute = withLogin(async (request, ctx: MatchCtx, user) => {
  const { pk, matchId } = await ctx.params;
  const t = await tournamentRow(db(), pk);
  if (!t) return notFound();
  if (!(await canManage(db(), user, t))) return forbidden();
  const id = num(matchId);
  const [seen] = id === null ? [] : await db().select().from(matches).where(and(eq(matches.id, id), eq(matches.tournamentId, t.id)));
  if (!seen) return notFound();
  const table = tableFrom((await readData(request)).table_number);
  if (table instanceof Response) return table;
  return atomic(async (x) => {
    await lockTournament(x, t.id);
    const [m] = await x.select().from(matches).where(eq(matches.id, seen.id));
    if (!m) return notFound();
    if (table !== null && (await tableBusy(x, t, table, { bracket: m.id }))) return bad(`Стол ${table} уже занят другим матчем.`);
    const started = seat(m, table);
    const saved = await saveMatch(x, m);
    if (started) await notifyMatchReady(x, saved, 'bracket', t.id);
    return json((await serializeMatches(x, [saved]))[0]);
  });
});

/** PATCH /api/tournaments/<pk>/groups/<gid>/matches/<id>/table/ {table_number}. */
export const groupMatchTableRoute = withLogin(async (request, ctx: GroupMatchCtx, user) => {
  const found = await groupMatchOf(ctx);
  if (found instanceof Response) return found;
  const { t, m } = found;
  if (!(await canManage(db(), user, t))) return forbidden();
  if (await playoffStarted(db(), t)) return bad(PLAYOFF_LOCK);
  const table = tableFrom((await readData(request)).table_number);
  if (table instanceof Response) return table;
  return atomic(async (x) => {
    if (table !== null && (await tableBusy(x, t, table, { group: m.id }))) return bad(`Стол ${table} уже занят другим матчем.`);
    const started = seat(m, table);
    const [saved] = await x.update(groupMatches).set({ tableNumber: m.tableNumber, status: m.status }).where(eq(groupMatches.id, m.id)).returning();
    if (started) await notifyMatchReady(x, saved, 'group', t.id);
    return json(await serializeGroupMatch(x, saved));
  });
});

/** GET|POST /api/tournaments/<pk>/tables/ */
export const tablesRoute = withLogin(async (_request, ctx: PkCtx) => {
  const t = await tournamentRow(db(), (await ctx.params).pk);
  if (!t) return notFound();
  return json((await db().select().from(tables).where(eq(tables.tournamentId, t.id)).orderBy(asc(tables.number), asc(tables.id))).map(tableWire));
});

const TABLE_SPEC = { number: int(0, 2147483647), name: text(100), is_active: bool };

export const tableCreateRoute = withLogin(async (request, ctx: PkCtx, user) => {
  const t = await tournamentRow(db(), (await ctx.params).pk);
  if (!t) return notFound();
  if (!(await canManage(db(), user, t))) return forbidden();
  const data = await readData(request);
  const v = fields<{ number: number; name?: string; is_active?: boolean }>(data, { number: TABLE_SPEC.number, ...present({ name: TABLE_SPEC.name, is_active: TABLE_SPEC.is_active }, data) });
  if (!v.ok) return json(v.errors, { status: 400 });
  if ((await db().select({ id: tables.id }).from(tables).where(and(eq(tables.tournamentId, t.id), eq(tables.number, v.value.number))).limit(1)).length) {
    return json({ number: ['Стол с таким номером уже есть.'] }, { status: 400 });
  }
  const [row] = await db().insert(tables).values({ tournamentId: t.id, number: v.value.number, name: v.value.name ?? '', isActive: v.value.is_active ?? true }).returning();
  return json(tableWire(row), { status: 201 });
});

async function tableOf(ctx: { params: Promise<{ pk: string; tableId: string }> }) {
  const { pk, tableId } = await ctx.params;
  const t = await tournamentRow(db(), pk);
  const id = num(tableId);
  const [row] = t && id !== null ? await db().select().from(tables).where(and(eq(tables.id, id), eq(tables.tournamentId, t.id))) : [];
  return t && row ? { t, row } : null;
}

/** PATCH /api/tournaments/<pk>/tables/<id>/ */
export const tablePatchRoute = withLogin(async (request, ctx: { params: Promise<{ pk: string; tableId: string }> }, user) => {
  const found = await tableOf(ctx);
  if (!found) return notFound();
  if (!(await canManage(db(), user, found.t))) return forbidden();
  const data = await readData(request);
  const v = fields<{ number?: number; name?: string; is_active?: boolean }>(data, present(TABLE_SPEC, data));
  if (!v.ok) return json(v.errors, { status: 400 });
  if (v.value.number !== undefined && v.value.number !== found.row.number
    && (await db().select({ id: tables.id }).from(tables).where(and(eq(tables.tournamentId, found.t.id), eq(tables.number, v.value.number))).limit(1)).length) {
    return json({ number: ['Стол с таким номером уже есть.'] }, { status: 400 });
  }
  const [row] = await db().update(tables).set({
    ...(v.value.number !== undefined ? { number: v.value.number } : {}), ...(v.value.name !== undefined ? { name: v.value.name } : {}),
    ...(v.value.is_active !== undefined ? { isActive: v.value.is_active } : {}),
  }).where(eq(tables.id, found.row.id)).returning();
  return json(tableWire(row));
});

/** DELETE /api/tournaments/<pk>/tables/<id>/ */
export const tableDeleteRoute = withLogin(async (_request, ctx: { params: Promise<{ pk: string; tableId: string }> }, user) => {
  const found = await tableOf(ctx);
  if (!found) return notFound();
  if (!(await canManage(db(), user, found.t))) return forbidden();
  await db().delete(tables).where(eq(tables.id, found.row.id));
  return noContent();
});

// ── Счёт ─────────────────────────────────────────────────────────────

type Score = { score1: number; score2: number; winner: string; walkover: boolean };

/** Счёт из запроса: партии или неявка (только организатор). Ответ — отказ, если что-то не так. */
function scoreFrom(d: Record<string, unknown>, m: { player1Id: string | null; player2Id: string | null }, admin: boolean): Score | Response {
  if (truthy(d.walkover)) {
    if (!admin) return json({ detail: 'Неявку отмечает организатор.' }, { status: 403 });
    const win = d.winner === null || d.winner === undefined ? '' : String(d.winner);
    if (win !== '1' && win !== '2') return bad('Укажите победителя неявки.');
    return { score1: 0, score2: 0, winner: (win === '1' ? m.player1Id : m.player2Id)!, walkover: true };
  }
  let s1: number, s2: number;
  try {
    if (!('score1' in d) || !('score2' in d)) throw new Error();
    [s1, s2] = [pyInt(d.score1), pyInt(d.score2)];
  } catch {
    return bad('Укажите score1 и score2.');
  }
  if (s1 < 0 || s2 < 0) return bad('Счёт не может быть отрицательным.');
  if (s1 === s2) return bad('Ничья недопустима.');
  return { score1: s1, score2: s2, winner: (s1 > s2 ? m.player1Id : m.player2Id)!, walkover: false };
}

const CLEAR_PROPOSAL = { proposedScore1: null, proposedScore2: null, proposedWinnerId: null, proposedById: null, proposedAt: null };

/** Игрок ввёл счёт — он ждёт подтверждения соперника. */
function proposal(s: Score, user: User) {
  return { proposedScore1: s.score1, proposedScore2: s.score2, proposedWinnerId: s.winner, proposedById: user.id, proposedAt: nowMicro(), status: SCORE_PROPOSED };
}

/** Сыгран матч сетки: счёт, продвижение, неявки дальше, журнал; последний матч — турнир завершён и рейтинг пересчитан. */
async function recordBracket(x: Exec, t: Tournament, user: User, m: MatchRow, s: Score, autoForfeit: boolean, action = 'score') {
  Object.assign(m, { score1: s.score1, score2: s.score2, winnerId: s.winner, status: FINISHED, tableNumber: null, isWalkover: s.walkover, ...CLEAR_PROPOSAL });
  const saved = await saveMatch(x, m);
  const loser = s.winner === saved.player2Id ? saved.player1Id : saved.player2Id;
  await advanceWinnerAndLoser(x, saved, s.winner, loser);
  if (autoForfeit) await forfeitReadyBracketMatches(x, t);
  await logScore(x, t, user, saved, 'bracket', bracketLabel(saved), action);
  // Последний матч сетки завершал турнир и сразу пересчитывал рейтинг. По расписанию ✳ (30.11.2026) — нет:
  // турнир сыгран, дальше итоговый протокол главного судьи (`protocol.ts`). Старый путь организатора — как был.
  const all = await x.select({ status: matches.status }).from(matches).where(eq(matches.tournamentId, t.id));
  if (!scheduled(t) && all.length && all.every((r) => r.status === FINISHED)) {
    const [done] = await x.update(tournaments).set({ status: 'finished', finishedAt: nowMicro() }).where(eq(tournaments.id, t.id)).returning();
    await applyTournament(x, done, user.id);
  }
  return saved;
}

async function bracketMatchOf(ctx: MatchCtx, lock: Exec | null = null) {
  const { pk, matchId } = await ctx.params;
  const x = lock ?? db();
  const seen = await tournamentRow(x, pk);
  const t = seen && lock ? await lockTournament(x, seen.id) : seen;
  if (!t) return notFound();
  const id = num(matchId);
  const q = id === null ? null : x.select().from(matches).where(and(eq(matches.id, id), eq(matches.tournamentId, t.id)));
  const [m] = q ? (lock ? await q.for('update') : await q) : [];
  return m ? { t, m } : notFound();
}

const isPlayer = (m: { player1Id: string | null; player2Id: string | null }, user: User) => m.player1Id === user.id || m.player2Id === user.id;

/** POST /api/tournaments/<pk>/matches/<id>/score/ {score1, score2} | {walkover, winner}. */
export const scoreRoute = withLogin(async (request, ctx: MatchCtx, user) => {
  const d = await readData(request);
  return atomic(async (x) => {
    const found = await bracketMatchOf(ctx, x);
    if (found instanceof Response) return found;
    const { t, m } = found;
    const admin = await canManage(x, user, t);
    const player = isPlayer(m, user);
    if (!admin && !player) return forbidden();
    if (m.status === FINISHED) return bad('Матч уже завершён.');
    if (m.status !== IN_PROGRESS && m.status !== SCORE_PROPOSED) return bad('Матч ещё не начался.');
    if (m.status === SCORE_PROPOSED && !admin) {
      return bad(m.proposedById === user.id ? 'Вы уже ввели счёт — ожидайте подтверждения соперника.' : 'Соперник предложил счёт — подтвердите или отклоните его.');
    }
    const s = scoreFrom(d, m, admin);
    if (s instanceof Response) return s;
    if (player && !admin) {
      Object.assign(m, proposal(s, user));
      const saved = await saveMatch(x, m);
      await logScore(x, t, user, saved, 'bracket', bracketLabel(saved), 'propose', { score1: s.score1, score2: s.score2, winnerId: s.winner });
      await notifyScoreProposed(x, saved, 'bracket', t.id, user);
      return json((await serializeMatches(x, [saved]))[0]);
    }
    const saved = await recordBracket(x, t, user, m, s, truthy(d.auto_forfeit));
    return json((await serializeMatches(x, [saved]))[0]);
  });
});

/** POST /api/tournaments/<pk>/matches/<id>/confirm/ {accept} — соперник подтверждает или отклоняет счёт. */
export const confirmRoute = withLogin(async (request, ctx: MatchCtx, user) => {
  const d = await readData(request);
  return atomic(async (x) => {
    const found = await bracketMatchOf(ctx, x);
    if (found instanceof Response) return found;
    const { t, m } = found;
    if (m.status !== SCORE_PROPOSED) return bad('Нет счёта на подтверждении.');
    if (!isPlayer(m, user)) return forbidden();
    if (m.proposedById === user.id) return bad('Свой счёт подтверждает соперник.');
    if (truthy(d.accept)) {
      const s = { score1: m.proposedScore1!, score2: m.proposedScore2!, winner: m.proposedWinnerId!, walkover: false };
      const saved = await recordBracket(x, t, user, m, s, truthy(d.auto_forfeit), 'confirm');
      await clearScoreNotifications(x, user.id, 'bracket', m.id);
      return json((await serializeMatches(x, [saved]))[0]);
    }
    await logScore(x, t, user, m, 'bracket', bracketLabel(m), 'reject', { score1: m.proposedScore1, score2: m.proposedScore2, winnerId: m.proposedWinnerId });
    const proposer = m.proposedById;
    Object.assign(m, { ...CLEAR_PROPOSAL, status: IN_PROGRESS });
    const saved = await saveMatch(x, m);
    await clearScoreNotifications(x, user.id, 'bracket', m.id);
    if (proposer) await notifyScoreRejected(x, saved, 'bracket', t.id, user);
    return json((await serializeMatches(x, [saved]))[0]);
  });
});

/** POST /api/tournaments/<pk>/matches/<id>/reset/ — отменить сыгранный матч; у завершённого турнира рейтинг откатывается. */
export const resetRoute = withLogin(async (_request, ctx: MatchCtx, user) => atomic(async (x) => {
  const found = await bracketMatchOf(ctx, x);
  if (found instanceof Response) return found;
  const { t, m } = found;
  if (!(await canManage(x, user, t))) return forbidden();
  if (t.protocolClosedAt) return bad(PROTOCOL_LOCK);
  await logScore(x, t, user, m, 'bracket', bracketLabel(m), 'reset');
  try {
    await resetMatch(x, m);
  } catch (e) {
    if (e instanceof Error) throw new Reply(bad(e.message));
    throw e;
  }
  if (t.status === 'finished') {
    await revertTournament(x, t, user.id);
    await x.update(tournaments).set({ status: 'in_progress', finishedAt: null }).where(eq(tournaments.id, t.id));
  }
  const [fresh] = await x.select().from(matches).where(eq(matches.id, m.id));
  return json((await serializeMatches(x, [fresh]))[0]);
}));

// ── Счёт матча группы ────────────────────────────────────────────────

async function groupMatchOf(ctx: GroupMatchCtx, lock: Exec | null = null) {
  const { pk, groupId, matchId } = await ctx.params;
  const x = lock ?? db();
  const seen = await tournamentRow(x, pk);
  const t = seen && lock ? await lockTournament(x, seen.id) : seen;
  if (!t) return notFound();
  const gid = num(groupId);
  const [g] = gid === null ? [] : await x.select().from(groups).where(and(eq(groups.id, gid), eq(groups.tournamentId, t.id)));
  if (!g) return notFound();
  const id = num(matchId);
  const q = id === null ? null : x.select().from(groupMatches).where(and(eq(groupMatches.id, id), eq(groupMatches.groupId, g.id)));
  const [m] = q ? (lock ? await q.for('update') : await q) : [];
  return m ? { t, g, m } : notFound();
}

const groupLabel = (g: { name: string }, m: GroupMatchRow) => `${g.name} · М${m.matchNumber}`;

async function recordGroup(x: Exec, t: Tournament, user: User, g: typeof groups.$inferSelect, m: GroupMatchRow, s: Score, action = 'score') {
  const [saved] = await x.update(groupMatches).set({
    score1: s.score1, score2: s.score2, winnerId: s.winner, status: FINISHED, isWalkover: s.walkover, ...CLEAR_PROPOSAL,
  }).where(eq(groupMatches.id, m.id)).returning();
  await recomputeGroupStandings(x, g.id);
  await logScore(x, t, user, saved, 'group', groupLabel(g, saved), action);
  await afterGroupResult(x, t);
  // «Группы» ✳ (07.12.2026) — плей-офф нет: без расписания последний матч групп завершает турнир, как последний матч
  // сетки; по расписанию — итоговый протокол главного судьи (`protocol.ts`).
  if (t.format === 'groups' && t.scheduleStatus !== 'final') {
    const left = await x.select({ id: groupMatches.id }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId))
      .where(and(eq(groups.tournamentId, t.id), ne(groupMatches.status, FINISHED))).limit(1);
    if (!left.length) {
      const [done] = await x.update(tournaments).set({ status: 'finished', finishedAt: nowMicro() }).where(eq(tournaments.id, t.id)).returning();
      await applyTournament(x, done, user.id);
    }
  }
  return saved;
}

/** POST /api/tournaments/<pk>/groups/<gid>/matches/<id>/score/ */
export const groupScoreRoute = withLogin(async (request, ctx: GroupMatchCtx, user) => {
  const d = await readData(request);
  return atomic(async (x) => {
    const found = await groupMatchOf(ctx, x);
    if (found instanceof Response) return found;
    const { t, g, m } = found;
    const admin = await canManage(x, user, t);
    const player = isPlayer(m, user);
    if (!admin && !player) return forbidden();
    if (!admin && m.status !== IN_PROGRESS && m.status !== SCORE_PROPOSED) return bad('Матч ещё не начался.');
    if (await playoffStarted(x, t)) return bad(PLAYOFF_LOCK);
    if (m.status === FINISHED) return bad('Матч уже завершён.');
    if (m.status === SCORE_PROPOSED && !admin) {
      return bad(m.proposedById === user.id ? 'Вы уже ввели счёт — ожидайте подтверждения соперника.' : 'Соперник предложил счёт — подтвердите или отклоните его.');
    }
    const s = scoreFrom(d, m, admin);
    if (s instanceof Response) return s;
    if (player && !admin) {
      const [saved] = await x.update(groupMatches).set(proposal(s, user)).where(eq(groupMatches.id, m.id)).returning();
      await logScore(x, t, user, saved, 'group', groupLabel(g, saved), 'propose', { score1: s.score1, score2: s.score2, winnerId: s.winner });
      await notifyScoreProposed(x, saved, 'group', t.id, user);
      return json(await serializeGroupMatch(x, saved));
    }
    return json(await serializeGroupMatch(x, await recordGroup(x, t, user, g, m, s)));
  });
});

/** POST /api/tournaments/<pk>/groups/<gid>/matches/<id>/confirm/ {accept}. */
export const groupConfirmRoute = withLogin(async (request, ctx: GroupMatchCtx, user) => {
  const d = await readData(request);
  return atomic(async (x) => {
    const found = await groupMatchOf(ctx, x);
    if (found instanceof Response) return found;
    const { t, g, m } = found;
    if (await playoffStarted(x, t)) return bad(PLAYOFF_LOCK);
    if (m.status !== SCORE_PROPOSED) return bad('Нет счёта на подтверждении.');
    if (!isPlayer(m, user)) return forbidden();
    if (m.proposedById === user.id) return bad('Свой счёт подтверждает соперник.');
    if (truthy(d.accept)) {
      const saved = await recordGroup(x, t, user, g, m, { score1: m.proposedScore1!, score2: m.proposedScore2!, winner: m.proposedWinnerId!, walkover: false }, 'confirm');
      await clearScoreNotifications(x, user.id, 'group', m.id);
      return json(await serializeGroupMatch(x, saved));
    }
    await logScore(x, t, user, m, 'group', groupLabel(g, m), 'reject', { score1: m.proposedScore1, score2: m.proposedScore2, winnerId: m.proposedWinnerId });
    const [saved] = await x.update(groupMatches).set({ ...CLEAR_PROPOSAL, status: IN_PROGRESS }).where(eq(groupMatches.id, m.id)).returning();
    await clearScoreNotifications(x, user.id, 'group', m.id);
    if (m.proposedById) await notifyScoreRejected(x, saved, 'group', t.id, user);
    return json(await serializeGroupMatch(x, saved));
  });
});

/** POST /api/tournaments/<pk>/groups/<gid>/matches/<id>/reset/ — отменить сыгранный матч группы. */
export const groupResetRoute = withLogin(async (_request, ctx: GroupMatchCtx, user) => {
  const { pk } = await ctx.params;
  const t0 = await tournamentRow(db(), pk);
  if (!t0) return notFound();
  if (!(await canManage(db(), user, t0))) return forbidden();
  if (t0.protocolClosedAt) return bad(PROTOCOL_LOCK);
  if (await playoffStarted(db(), t0)) return bad(PLAYOFF_LOCK);
  return atomic(async (x) => {
    const found = await groupMatchOf(ctx, x);
    if (found instanceof Response) return found;
    const { t, g, m } = found;
    if (m.status !== FINISHED || m.score1 === null) return bad('Матч не сыгран — отменять нечего.');
    await logScore(x, t, user, m, 'group', groupLabel(g, m), 'reset');
    const [saved] = await x.update(groupMatches).set({ score1: null, score2: null, winnerId: null, status: PENDING, tableNumber: null, isWalkover: false })
      .where(eq(groupMatches.id, m.id)).returning();
    await recomputeGroupStandings(x, g.id);
    return json(await serializeGroupMatch(x, saved));
  });
});
