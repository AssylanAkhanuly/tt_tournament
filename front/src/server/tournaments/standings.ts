import 'server-only';

import { and, eq, inArray, isNotNull, ne, or } from 'drizzle-orm';

import type { Exec } from '../db/client';
import {
  tournamentsGroupmatch as groupMatches, tournamentsGroupparticipant as groupParts, tournamentsMatch as matches,
  tournamentsTournamentgroup as groups, tournamentsTournamentparticipant as participants,
} from '../db/schema';
import type { Tournament } from './admission';
import { advanceWinnerAndLoser, FINISHED, PENDING, resetMatch, saveMatch } from './bracket';

/* Итоги групп и неявки ✳ (перенос back/tournaments/standings.py — 29.11.2026). Очки группы: победа 2,
   сыгранное поражение 1, поражение неявкой 0. Итоги пересчитываются из сыгранных матчей. Неявка смотрит
   вперёд: сыгранное остаётся, несыгранное — техническая победа соперника 0:0 с пометкой неявки (рейтинг
   такие матчи не берёт). */

export async function absentUserIds(x: Exec, tournamentId: string): Promise<Set<string>> {
  const rows = await x.select({ u: participants.userId }).from(participants).where(and(eq(participants.tournamentId, tournamentId), eq(participants.isAbsent, true)));
  return new Set(rows.map((r) => r.u));
}

/** Победы, поражения, очки и разница партий группы — заново из сыгранных матчей. */
export async function recomputeGroupStandings(x: Exec, groupId: number) {
  const parts = new Map((await x.select().from(groupParts).where(eq(groupParts.groupId, groupId))).map((gp) => [gp.userId, { ...gp, wins: 0, losses: 0, points: 0, diff: 0 }]));
  const played = await x.select().from(groupMatches).where(and(eq(groupMatches.groupId, groupId), eq(groupMatches.status, FINISHED), isNotNull(groupMatches.winnerId)));
  for (const m of played) {
    if (m.score1 === null || m.score2 === null) continue;
    const w = m.winnerId!;
    const l = w === m.player1Id ? m.player2Id : m.player1Id;
    const [ws, ls] = w === m.player1Id ? [m.score1, m.score2] : [m.score2, m.score1];
    const gw = parts.get(w), gl = l ? parts.get(l) : undefined;
    if (gw) { gw.wins += 1; gw.diff += ws - ls; gw.points += 2; }
    if (gl) { gl.losses += 1; gl.diff -= ws - ls; gl.points += m.isWalkover ? 0 : 1; }
  }
  for (const gp of parts.values()) {
    await x.update(groupParts).set({ wins: gp.wins, losses: gp.losses, points: gp.points, diff: gp.diff }).where(eq(groupParts.id, gp.id));
  }
}

const theirs = (userId: string) => or(eq(groupMatches.player1Id, userId), eq(groupMatches.player2Id, userId));

async function forfeitGroupMatches(x: Exec, t: Tournament, userId: string): Promise<Set<number>> {
  const affected = new Set<number>();
  const rows = await x.select({ m: groupMatches }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId))
    .where(and(eq(groups.tournamentId, t.id), theirs(userId), ne(groupMatches.status, FINISHED)));
  for (const { m } of rows) {
    const winner = m.player1Id !== userId ? m.player1Id : m.player2Id;
    await x.update(groupMatches).set({ score1: 0, score2: 0, winnerId: winner, status: FINISHED, tableNumber: null, isWalkover: true }).where(eq(groupMatches.id, m.id));
    affected.add(m.groupId);
  }
  return affected;
}

async function unforfeitGroupMatches(x: Exec, t: Tournament, userId: string): Promise<Set<number>> {
  const affected = new Set<number>();
  const rows = await x.select({ m: groupMatches }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId))
    .where(and(eq(groups.tournamentId, t.id), eq(groupMatches.isWalkover, true), theirs(userId)));
  for (const { m } of rows) {
    await x.update(groupMatches).set({ score1: null, score2: null, winnerId: null, status: PENDING, tableNumber: null, isWalkover: false }).where(eq(groupMatches.id, m.id));
    affected.add(m.groupId);
  }
  return affected;
}

/** Каждый готовый матч сетки (оба игрока, не сыгран), где присутствующий против отсутствующего, —
    неявкой; присутствующий проходит дальше. Повторяется, пока каскад не кончится. */
export async function forfeitReadyBracketMatches(x: Exec, t: Tournament, absentIn?: Set<string>): Promise<boolean> {
  const absent = absentIn ?? (await absentUserIds(x, t.id));
  if (!absent.size) return false;
  let changed = false;
  for (;;) {
    const ready = await x.select().from(matches).where(and(
      eq(matches.tournamentId, t.id), ne(matches.status, FINISHED), isNotNull(matches.player1Id), isNotNull(matches.player2Id),
    )).orderBy(matches.id);
    const hit = ready.find((m) => absent.has(m.player1Id!) || absent.has(m.player2Id!));
    if (!hit) return changed;
    const p1Absent = absent.has(hit.player1Id!);
    const p2Absent = absent.has(hit.player2Id!);
    const winner = p1Absent && !p2Absent ? hit.player2Id! : hit.player1Id!;
    const loser = winner === hit.player2Id ? hit.player1Id! : hit.player2Id!;
    Object.assign(hit, { score1: 0, score2: 0, winnerId: winner, status: FINISHED, tableNumber: null, isWalkover: true });
    await advanceWinnerAndLoser(x, await saveMatch(x, hit), winner, loser);
    changed = true;
  }
}

async function unforfeitBracketMatches(x: Exec, t: Tournament, userId: string) {
  const rows = await x.select().from(matches).where(and(
    eq(matches.tournamentId, t.id), eq(matches.isWalkover, true), or(eq(matches.player1Id, userId), eq(matches.player2Id, userId)),
  )).orderBy(matches.id);
  for (const m of rows) {
    try {
      await resetMatch(x, m);
    } catch {
      continue; // дальше уже сыграно — оставляем
    }
    await x.update(matches).set({ isWalkover: false }).where(eq(matches.id, m.id));
  }
}

/** Отметить / снять неявку и привести в порядок несыгранные матчи игрока. */
export async function applyAbsence(x: Exec, t: Tournament, userId: string, isAbsent: boolean, autoForfeit = true) {
  await x.update(participants).set({ isAbsent }).where(and(eq(participants.tournamentId, t.id), eq(participants.userId, userId)));
  let affected = new Set<number>();
  if (isAbsent) {
    if (autoForfeit) {
      affected = await forfeitGroupMatches(x, t, userId);
      await forfeitReadyBracketMatches(x, t, new Set([userId, ...(await absentUserIds(x, t.id))]));
    }
  } else {
    affected = await unforfeitGroupMatches(x, t, userId);
    await unforfeitBracketMatches(x, t, userId);
  }
  const own = await x.select({ g: groupParts.groupId }).from(groupParts).innerJoin(groups, eq(groups.id, groupParts.groupId))
    .where(and(eq(groups.tournamentId, t.id), eq(groupParts.userId, userId)));
  for (const { g } of own) affected.add(g);
  if (!affected.size) return;
  for (const g of await x.select({ id: groups.id }).from(groups).where(inArray(groups.id, [...affected]))) await recomputeGroupStandings(x, g.id);
}
