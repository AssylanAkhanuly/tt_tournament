import 'server-only';

import { and, eq, inArray, isNull } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { notificationsNotification as notes } from '../db/schema';
import { nowMicro } from '../http/drf';
import { sideNames, sidePlayers } from './sides';

/* Уведомления о матчах ✳ (перенос back/notifications/services.py — 29.11.2026): «ваш матч начинается»,
   «подтвердите счёт», «счёт отклонён». Ни одно не роняет запрос: уведомление — побочное действие. */

export type Kind = 'bracket' | 'group';
type MatchLike = { id: number; player1Id: string | null; player2Id: string | null; tableNumber: number | null };

const SCORE_TYPES = ['score_proposed', 'score_rejected'];

/** Матч готов (получил стол / начался): уведомление обоим игрокам, без повторов на тот же стол. */
export async function notifyMatchReady(x: Exec, match: MatchLike, kind: Kind, tournamentId: string) {
  try {
    const people = await sideNames(x, tournamentId, [match.player1Id, match.player2Id]);
    // Пара и команда ✳ (30.12.2026): уведомление — каждому игроку.
    const players = await sidePlayers(x, tournamentId, [match.player1Id, match.player2Id]);
    for (const [lead, player] of [...players].flatMap(([lead, all]) => all.map((p) => [lead, p]))) {
      const opponent = match.player1Id === lead ? match.player2Id : match.player1Id;
      const oppName = (opponent && people.get(opponent)) || 'соперник';
      const table = match.tableNumber;
      const exists = await x.select({ id: notes.id }).from(notes).where(and(
        eq(notes.userId, player), eq(notes.matchKind, kind), eq(notes.matchId, match.id),
        table === null ? isNull(notes.tableNumber) : eq(notes.tableNumber, table),
      )).limit(1);
      if (exists.length) continue;
      await x.insert(notes).values({
        userId: player, matchKind: kind, matchId: match.id, tableNumber: table, type: 'match_ready', title: 'Ваш матч начинается',
        body: table ? `Стол ${table}: вы против ${oppName}` : `Вы против ${oppName}`, tournamentId, isRead: false, createdAt: nowMicro(),
      });
    }
  } catch {
    // как у Django: уведомление не роняет переход матча
  }
}

const score = (a: number | null, b: number | null) => `${a ?? 0}:${b ?? 0}`;

async function replacePrompt(x: Exec, target: string, match: MatchLike, kind: Kind, tournamentId: string, type: string, title: string, body: string) {
  await x.delete(notes).where(and(eq(notes.userId, target), eq(notes.matchKind, kind), eq(notes.matchId, match.id), inArray(notes.type, SCORE_TYPES)));
  await x.insert(notes).values({
    userId: target, type, title, body, tournamentId, matchKind: kind, matchId: match.id, tableNumber: match.tableNumber, isRead: false, createdAt: nowMicro(),
  });
}

/** Сопернику: игрок ввёл счёт, его надо подтвердить. */
export async function notifyScoreProposed(
  x: Exec, match: MatchLike & { proposedScore1: number | null; proposedScore2: number | null }, kind: Kind, tournamentId: string, proposer: { id: string; name: string },
) {
  try {
    const opponent = match.player1Id === proposer.id ? match.player2Id : match.player1Id;
    if (!opponent) return;
    await replacePrompt(x, opponent, match, kind, tournamentId, 'score_proposed', 'Подтвердите счёт',
      `${proposer.name || 'Соперник'} ввёл счёт ${score(match.proposedScore1, match.proposedScore2)} — подтвердите или отклоните`);
  } catch {
    // не роняет запрос
  }
}

/** Тому, кто ввёл счёт: соперник его отклонил. */
export async function notifyScoreRejected(x: Exec, match: MatchLike, kind: Kind, tournamentId: string, rejecter: { id: string; name: string }) {
  try {
    const target = match.player1Id === rejecter.id ? match.player2Id : match.player1Id;
    if (!target) return;
    await replacePrompt(x, target, match, kind, tournamentId, 'score_rejected', 'Счёт отклонён',
      `${rejecter.name || 'Соперник'} отклонил счёт — согласуйте результат заново`);
  } catch {
    // не роняет запрос
  }
}

/** Убрать «подтвердите / отклонён» по матчу, когда он решён или сброшен. */
export async function clearScoreNotifications(x: Exec, userId: string | null, kind: Kind, matchId: number) {
  try {
    await x.delete(notes).where(and(eq(notes.matchKind, kind), eq(notes.matchId, matchId), inArray(notes.type, SCORE_TYPES), userId ? eq(notes.userId, userId) : undefined));
  } catch {
    // не роняет запрос
  }
}

/** Вызов пары на стол ✳ (09.12.2026; flows/06 Э6.6): обоим игрокам и судье стола «вы вызваны на стол N». Повторный вызов
 *  заменяет прежнее уведомление о вызове этого матча. «Без судьи» — судье стола уведомления нет. */
export async function notifyMatchCalled(
  x: Exec, match: MatchLike & { refereeId: string | null; noReferee: boolean }, kind: Kind, tournamentId: string,
) {
  try {
    const people = await sideNames(x, tournamentId, [match.player1Id, match.player2Id]);
    const players = await sidePlayers(x, tournamentId, [match.player1Id, match.player2Id]);
    const leadOf = new Map([...players].flatMap(([lead, all]) => all.map((p) => [p, lead] as const)));
    const table = match.tableNumber;
    const to = [...new Set([...leadOf.keys(), match.noReferee ? null : match.refereeId])].filter((v): v is string => !!v);
    await x.delete(notes).where(and(inArray(notes.userId, to), eq(notes.matchKind, kind), eq(notes.matchId, match.id), eq(notes.type, 'match_called')));
    for (const user of to) {
      const isReferee = user === match.refereeId && !leadOf.has(user);
      const opponent = match.player1Id === leadOf.get(user) ? match.player2Id : match.player1Id;
      const body = isReferee
        ? `Стол ${table}: ${people.get(match.player1Id ?? '') ?? ''} — ${people.get(match.player2Id ?? '') ?? ''}`
        : `Стол ${table}: вы против ${(opponent && people.get(opponent)) || 'соперника'}`;
      await x.insert(notes).values({
        userId: user, type: 'match_called', title: `Вы вызваны на стол ${table}`, body, tournamentId, matchKind: kind, matchId: match.id,
        tableNumber: table, isRead: false, createdAt: nowMicro(),
      });
    }
  } catch {
    // уведомление не роняет вызов
  }
}
