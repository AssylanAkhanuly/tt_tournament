import 'server-only';

import { and, asc, eq, isNotNull, lte, ne } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import {
  tournamentsGroupmatch as groupMatches, tournamentsMatch as matches, tournamentsScorelog as scoreLog, tournamentsTournament as tournaments,
  tournamentsTournamentgroup as groups, usersUser,
} from '../db/schema';
import { denied, hasRole, withLogin, type User } from '../auth/session';
import { fileUrl } from '../files/storage';
import { isoPy, json, notFound, nowMicro } from '../http/drf';
import { applyTournament } from '../rating/services';
import type { Tournament } from './admission';
import { canRun } from './authority';
import { FINISHED } from './bracket';
import { MANUAL, ratingChanges } from './manualResults';
import { placings } from './placings';
import { canSee, isChief } from './roles';
import { tournamentRow } from './wire';
import { isSheetFormat } from './doubleElimPlan';

/* Итоговый протокол ✳ (30.11.2026; TZ.md §4.3 «Итоговый протокол», §4.8; решение совещания 04.11.2026;
   RATING.md §5 «Итоговый протокол»; тесты — `protocol.test.ts`, по TDD).

   Турнир сыгран (все матчи групп и сетки завершены) → главный судья закрывает протокол — сам, передать этот шаг
   нельзя (TZ §4.7.1) → сутки после закрытия результат ещё исправляют, и правит только главный судья, с
   основанием, в журнал счёта → сутки прошли: турнир завершён, рейтинг пересчитан один раз (`applyTournament`,
   тот же расчёт, что у всех путей). Утверждения председателем ГСК нет.

   ✳ 27.12.2026 (решение владельца продукта: «админ сам отправляет и сам утверждает»): администратор федерации тоже
   закрывает протокол и правит счёт, а закрытый — утверждает (`approve`): турнир завершён сразу, суток не ждут.

   Отдельного планировщика нет. «Сутки прошли» проверяется при чтении — ручки протокола и расписания вызывают
   `settleIfDue` — и командой `npm run manage -- settle_protocols` (её можно поставить в расписание сервера).
   Время завершения — ровно конец окна, а не момент, когда его заметили. Печатной формы протокола нет: бланк —
   QUESTIONS 15.1. */

/** Окно правки после закрытия — сутки (решение совещания 04.11.2026). */
export const WINDOW_MS = 24 * 3600_000;

export class ProtocolError extends Error {}
export class ProtocolDenied extends ProtocolError {}

export type ProtocolState = 'playing' | 'played' | 'closed' | 'final';

const msOf = (value: string) => Date.parse(isoPy(value)!);
export const editableUntil = (t: Tournament) => (t.protocolClosedAt ? new Date(msOf(t.protocolClosedAt) + WINDOW_MS) : null);

/** Турнир сыгран: он идёт, матчи есть, и все матчи групп и сетки завершены. У «группы + плей-офф» — ещё и
    сетка заведена: сыгранные группы без плей-офф — не конец турнира. Ручной режим закрывается своим путём. */
export async function isPlayed(x: Exec, t: Tournament): Promise<boolean> {
  if (t.status !== 'in_progress' || t.resultsMode === MANUAL) return false;
  const g = await x.select({ status: groupMatches.status }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId)).where(eq(groups.tournamentId, t.id));
  const b = await x.select({ status: matches.status }).from(matches).where(eq(matches.tournamentId, t.id));
  if ((t.format === 'group_playoff' || isSheetFormat(t.format)) && !b.length) return false;
  const all = [...g, ...b];
  return all.length > 0 && all.every((m) => m.status === FINISHED);
}

export async function stateOf(x: Exec, t: Tournament): Promise<ProtocolState> {
  if (t.status === 'finished') return 'final';
  if (t.protocolClosedAt) return 'closed';
  return (await isPlayed(x, t)) ? 'played' : 'playing';
}

const isAdmin = (user: User | null) => hasRole(user, 'federation_admin');
/** Закрывает протокол главный судья турнира или администратор федерации ✳ (27.12.2026). */
const mayClose = async (x: Exec, t: Tournament, user: User) => (await isChief(x, t.id, user)) || (await isAdmin(user));

/** Кто правит подтверждённый счёт: до закрытия — держатель полномочий главного судьи; после — только главный
    судья (TZ §4.8); после завершения — никто. Администратор федерации — до завершения всегда ✳ (27.12.2026). */
export async function canCorrect(x: Exec, t: Tournament, user: User | null): Promise<boolean> {
  if (!user || t.status === 'finished') return false;
  if (await isAdmin(user)) return true;
  return t.protocolClosedAt ? isChief(x, t.id, user) : canRun(x, t, user);
}

/** Закрыть протокол — главный судья или администратор, когда турнир сыгран. */
export async function close(x: Exec, t: Tournament, user: User) {
  if (!(await mayClose(x, t, user))) throw new ProtocolDenied('Итоговый протокол закрывает главный судья турнира.');
  if (t.status === 'finished') throw new ProtocolError('Турнир завершён.');
  if (t.protocolClosedAt) throw new ProtocolError('Протокол уже закрыт.');
  if (!(await isPlayed(x, t))) throw new ProtocolError('Не все матчи сыграны.');
  await x.update(tournaments).set({ protocolClosedAt: nowMicro(), protocolClosedById: user.id }).where(eq(tournaments.id, t.id));
}

/** Сутки после закрытия прошли — турнир завершён, рейтинг пересчитан. Идемпотентно: `true`, если завершило сейчас. */
export async function settle(x: Exec, tIn: Tournament, now = new Date()): Promise<boolean> {
  const [t] = await x.select().from(tournaments).where(eq(tournaments.id, tIn.id)).for('update');
  if (!t || !t.protocolClosedAt || t.status === 'finished') return false;
  const until = editableUntil(t)!;
  if (now.getTime() < until.getTime()) return false;
  await complete(x, t, until.toISOString(), t.protocolClosedById);
  return true;
}

async function complete(x: Exec, t: Tournament, finishedAt: string, actorId: string | null) {
  const [done] = await x.update(tournaments).set({ status: 'finished', finishedAt }).where(eq(tournaments.id, t.id)).returning();
  await applyTournament(x, done, actorId);
}

/** Утвердить закрытый протокол ✳ (27.12.2026) — администратор: турнир завершён сейчас, рейтинг пересчитан. */
export async function approve(x: Exec, t: Tournament, user: User) {
  if (!(await isAdmin(user))) throw new ProtocolDenied('Итоговый протокол утверждает администратор федерации.');
  if (t.status === 'finished') throw new ProtocolError('Турнир завершён.');
  if (!t.protocolClosedAt) throw new ProtocolError('Протокол ещё не закрыт.');
  await complete(x, t, nowMicro(), user.id);
}

/** Все протоколы, у которых сутки прошли (команда `settle_protocols`). Возвращает число завершённых. */
export async function settleDue(x: Exec, now = new Date()): Promise<number> {
  const due = await x.select().from(tournaments).where(and(
    isNotNull(tournaments.protocolClosedAt), ne(tournaments.status, 'finished'),
    lte(tournaments.protocolClosedAt, new Date(now.getTime() - WINDOW_MS).toISOString()),
  ));
  let n = 0;
  for (const t of due) if (await settle(x, t, now)) n += 1;
  return n;
}

/** Ленивая проверка при чтении: окно прошло — завершить. Возвращает свежую запись турнира. */
export async function settleIfDue(t: Tournament): Promise<Tournament> {
  const until = editableUntil(t);
  if (!until || t.status === 'finished' || Date.now() < until.getTime()) return t;
  await db().transaction((tx) => settle(tx, t));
  return (await tournamentRow(db(), t.id))!;
}

/** Правки счёта (журнал, `action = correct`): матч, новый счёт, основание, кто и когда. */
async function corrections(x: Exec, t: Tournament) {
  const rows = await x.select().from(scoreLog).where(and(eq(scoreLog.tournamentId, t.id), eq(scoreLog.action, 'correct'))).orderBy(asc(scoreLog.createdAt), asc(scoreLog.id));
  return rows.map((r) => ({
    match: r.matchLabel, player1: r.player1Name, player2: r.player2Name, score1: r.score1, score2: r.score2, reason: r.reason, by: r.enteredByName, at: isoPy(r.createdAt),
  }));
}

export async function view(x: Exec, t: Tournament, user: User) {
  const state = await stateOf(x, t);
  const [by] = t.protocolClosedById ? await x.select({ name: usersUser.name }).from(usersUser).where(eq(usersUser.id, t.protocolClosedById)) : [];
  return {
    state,
    can_close: state === 'played' && (await mayClose(x, t, user)),
    can_approve: state === 'closed' && (await isAdmin(user)),
    closed_at: isoPy(t.protocolClosedAt),
    closed_by: by?.name ?? null,
    editable_until: editableUntil(t)?.toISOString() ?? null,
    finished_at: isoPy(t.finishedAt),
    is_rating: t.isRating,
    corrections: await corrections(x, t),
    rating_changes: state === 'final' ? await ratingChanges(x, t, (u) => (u ? { id: u.id, name: u.name, avatar: fileUrl(u.avatar) } : null)) : [],
    // Итоговые места ✳ (01.12.2026) — вкладка «Результаты»; пока турнир играется — пусто.
    placings: state === 'playing' ? [] : await placings(x, t),
  };
}

// ── Ручки ────────────────────────────────────────────────────────────

type PkCtx = { params: Promise<{ pk: string }> };

/** GET /api/tournaments/<pk>/protocol/ — состояние протокола, правки, после завершения — изменение рейтинга. */
export const protocolRoute = withLogin(async (_request, ctx: PkCtx, user) => {
  const found = await tournamentRow(db(), (await ctx.params).pk);
  if (!found) return notFound();
  if (!(await canSee(db(), found.id, user))) return denied(user, 'Нет прав.');
  const t = await settleIfDue(found);
  return json(await view(db(), t, user));
});

const act = (step: typeof close) => withLogin(async (_request, ctx: PkCtx, user) => {
  const t = await tournamentRow(db(), (await ctx.params).pk);
  if (!t) return notFound();
  try {
    await db().transaction(async (tx) => {
      const [locked] = await tx.select().from(tournaments).where(eq(tournaments.id, t.id)).for('update');
      await step(tx, locked, user);
    });
  } catch (e) {
    if (e instanceof ProtocolDenied) return denied(user, e.message);
    if (e instanceof ProtocolError) return json({ detail: e.message }, { status: 400 });
    throw e;
  }
  return json(await view(db(), (await tournamentRow(db(), t.id))!, user));
});

/** POST /api/tournaments/<pk>/protocol/close/ — закрыть протокол (главный судья, администратор). */
export const protocolCloseRoute = act(close);
/** POST /api/tournaments/<pk>/protocol/approve/ — утвердить закрытый, не дожидаясь суток (администратор). */
export const protocolApproveRoute = act(approve);
