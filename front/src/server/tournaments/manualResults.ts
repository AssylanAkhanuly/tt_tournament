import 'server-only';

import { and, asc, desc, eq, isNotNull, max, sql } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  ratingRatingentry as entries, ratingRatingprofile as profiles, tournamentsMatch as matches, tournamentsTournament as tournaments,
  tournamentsTournamentparticipant as participants, usersUser,
} from '../db/schema';
import { hasRole, type User } from '../auth/session';
import { nowMicro } from '../http/drf';
import { pyInt, pyStr } from '../http/py';
import { applyTournament, protocolBlockReason, revertTournament } from '../rating/services';
import { fromCents, toCents } from '../rating/decimal';
import type { Tournament } from './admission';
import { blankMatch, FINISHED } from './bracket';
import { isChief } from './roles';

/* Результаты без расписания ✳ (перенос back/tournaments/manual_results.py — 29.11.2026). Способ
   «вручную»: матчи вносятся сразу со счётом, без групп, времени и столов; итог без счёта (победитель)
   в рейтинг не идёт. «Завершить» пересчитывает рейтинг общим `applyTournament`; «вернуть» — только
   последний завершённый турнир, рейтинг откатывается. Правила и почему — ENGINE.md, RATING.md. */

export const MANUAL = 'manual';

export class ResultsError extends Error {}

const hasMatches = async (x: Exec, t: Tournament) =>
  (await x.select({ id: matches.id }).from(matches).where(eq(matches.tournamentId, t.id)).limit(1)).length > 0;

export const hasManualMatches = async (x: Exec, t: Tournament) => t.resultsMode === MANUAL && (await hasMatches(x, t));

/** Главный судья турнира, председатель ГСК, администратор федерации. */
export const canEnter = async (x: Exec, t: Tournament, user: User | null) =>
  (await isChief(x, t.id, user)) || (await hasRole(user, 'gsk_chairman', 'federation_admin'));

export async function setManual(x: Exec, t: Tournament, on: boolean) {
  let mode: string;
  if (on) {
    if (t.scheduleStatus !== 'none') throw new ResultsError('У турнира уже есть расписание — результаты идут по нему.');
    if (t.status === 'finished') throw new ResultsError('Турнир завершён.');
    mode = MANUAL;
  } else {
    if (await hasManualMatches(x, t)) throw new ResultsError('Матчи уже внесены вручную — способ не меняется.');
    mode = '';
  }
  await x.update(tournaments).set({ resultsMode: mode }).where(eq(tournaments.id, t.id));
}

function checkOpen(t: Tournament) {
  if (t.resultsMode !== MANUAL) throw new ResultsError('Сначала выберите «Вручную».');
  if (t.status === 'finished') throw new ResultsError('Турнир завершён — результаты не меняются.');
}

const nextNumber = async (x: Exec, t: Tournament) =>
  ((await x.select({ n: max(matches.matchNumber) }).from(matches).where(eq(matches.tournamentId, t.id)))[0]?.n ?? 0) + 1;

/** Кто с кем сыграл и счёт; с `winner` без счёта — итог без партий (в рейтинг не идёт). */
export async function addMatch(x: Exec, t: Tournament, aId: unknown, bId: unknown, scoreA: unknown, scoreB: unknown, winnerId: unknown = null) {
  checkOpen(t);
  if (pyStr(aId) === pyStr(bId)) throw new ResultsError('Спортсмен не играет сам с собой.');
  const members = new Set((await x.select({ u: participants.userId }).from(participants).where(eq(participants.tournamentId, t.id))).map((r) => r.u));
  const a = members.has(pyStr(aId)) ? pyStr(aId) : null;
  const b = members.has(pyStr(bId)) ? pyStr(bId) : null;
  if (!a || !b) throw new ResultsError('Матч — только между участниками турнира.');
  if (winnerId !== null && winnerId !== undefined && winnerId !== '') {
    if (![a, b].includes(pyStr(winnerId))) throw new ResultsError('Победитель — один из двух спортсменов матча.');
    await x.insert(matches).values(blankMatch({
      tournamentId: t.id, roundNumber: 1, matchNumber: await nextNumber(x, t), player1Id: a, player2Id: b, winnerId: pyStr(winnerId), status: FINISHED,
    }));
    return;
  }
  let sa: number, sb: number;
  try {
    [sa, sb] = [pyInt(scoreA), pyInt(scoreB)];
  } catch {
    throw new ResultsError('Счёт — целые числа.');
  }
  const n = t.gamesToWin;
  if (sa < 0 || sb < 0 || sa === sb || Math.max(sa, sb) !== n || Math.min(sa, sb) >= n) {
    throw new ResultsError(`Матч до ${n} побед: у победителя ${n}, у проигравшего меньше, ничьих нет.`);
  }
  await x.insert(matches).values(blankMatch({
    tournamentId: t.id, roundNumber: 1, matchNumber: await nextNumber(x, t), player1Id: a, player2Id: b, score1: sa, score2: sb, winnerId: sa > sb ? a : b, status: FINISHED,
  }));
}

export async function removeMatch(x: Exec, t: Tournament, matchId: number) {
  checkOpen(t);
  const gone = await x.delete(matches).where(and(eq(matches.tournamentId, t.id), eq(matches.id, matchId))).returning({ id: matches.id });
  if (!gone.length) throw new ResultsError('Матч не найден.');
}

export const canFinish = async (x: Exec, t: Tournament, user: User | null) =>
  t.resultsMode === MANUAL && t.status !== 'finished' && (await hasMatches(x, t)) && (await canEnter(x, t, user));

/** Завершить турнир и пересчитать рейтинг. Возвращает число строк истории. */
export async function finish(x: Exec, t: Tournament, actor: User | null) {
  checkOpen(t);
  if (!(await hasMatches(x, t))) throw new ResultsError('Внесите хотя бы один матч.');
  const [done] = await x.update(tournaments).set({ status: 'finished', finishedAt: nowMicro() }).where(eq(tournaments.id, t.id)).returning();
  return applyTournament(x, done, actor?.id ?? null);
}

/** Последний завершённый турнир — единственный, кого можно вернуть. */
export async function lastFinished(x: Exec) {
  const [t] = await x.select().from(tournaments).where(eq(tournaments.status, 'finished'))
    .orderBy(sql`${tournaments.finishedAt} DESC NULLS LAST`, desc(tournaments.createdAt), desc(tournaments.id)).limit(1);
  return t ?? null;
}

export async function unfinishBlockReason(x: Exec, t: Tournament): Promise<string | null> {
  if (t.resultsMode !== MANUAL) return 'Вернуть можно только турнир с результатами, внесёнными вручную.';
  if (t.status !== 'finished') return 'Турнир не завершён.';
  const last = await lastFinished(x);
  if (!last || last.id !== t.id) return 'Вернуть можно только последний завершённый турнир.';
  return protocolBlockReason(x, t);
}

export const canUnfinish = async (x: Exec, t: Tournament, user: User | null) =>
  t.status === 'finished' && (await canEnter(x, t, user)) && (await unfinishBlockReason(x, t)) === null;

/** Вернуть последний завершённый турнир: рейтинг откатывается, турнир снова идёт. */
export async function unfinish(x: Exec, tIn: Tournament, actor: User | null) {
  const [t] = await x.select().from(tournaments).where(eq(tournaments.id, tIn.id)).for('update');
  const blocked = await unfinishBlockReason(x, t);
  if (blocked) throw new ResultsError(blocked);
  const reverted = await revertTournament(x, t, actor?.id ?? null);
  await x.update(tournaments).set({ status: 'in_progress', finishedAt: null }).where(eq(tournaments.id, t.id));
  return reverted;
}

type Person = (u: typeof usersUser.$inferSelect | null) => { id: string; name: string; avatar: string | null } | null;

/** Изменение рейтинга участников по турниру: было, изменение, стало. */
export async function ratingChanges(x: Exec, t: Tournament, person: Person) {
  if (t.status !== 'finished') return [];
  const rows = await x.select({ e: entries, u: usersUser }).from(entries)
    .innerJoin(profiles, eq(profiles.id, entries.profileId)).innerJoin(usersUser, eq(usersUser.id, profiles.userId))
    .where(and(eq(entries.tournamentId, t.id), eq(entries.isReverted, false))).orderBy(asc(entries.createdAt), asc(entries.id));
  const byUser = new Map<string, { player: ReturnType<Person>; before: string; delta: number; after: string }>();
  for (const { e, u } of rows) {
    const c = byUser.get(u.id) ?? { player: person(u), before: e.before, delta: 0, after: e.after };
    c.delta += toCents(e.delta);
    c.after = e.after;
    byUser.set(u.id, c);
  }
  return [...byUser.values()].sort((a, b) => b.delta - a.delta).map((c) => ({ player: c.player, before: c.before, delta: fromCents(c.delta), after: c.after }));
}

/** Матчи, внесённые вручную, по порядку ввода. */
export async function manualSnapshot(x: Exec, t: Tournament, person: Person) {
  if (t.resultsMode !== MANUAL) return [];
  const rows = await x.select().from(matches).where(and(eq(matches.tournamentId, t.id), isNotNull(matches.player1Id), isNotNull(matches.player2Id)))
    .orderBy(asc(matches.matchNumber), asc(matches.id));
  const ids = [...new Set(rows.flatMap((m) => [m.player1Id!, m.player2Id!]))];
  const users = new Map(ids.length ? (await x.select().from(usersUser).where(sql`${usersUser.id} in ${ids}`)).map((u) => [u.id, u]) : []);
  return rows.map((m) => ({
    id: m.id, number: m.matchNumber, player1: person(users.get(m.player1Id!) ?? null), player2: person(users.get(m.player2Id!) ?? null),
    score1: m.score1, score2: m.score2, winner: m.winnerId, rated: m.score1 !== null && m.score2 !== null,
  }));
}
