import 'server-only';

import { and, eq } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { tournamentsGroupmatch as groupMatches, tournamentsTournamentgroup as groups } from '../db/schema';
import { denied, withLogin, type User } from '../auth/session';
import { json, notFound, readData } from '../http/drf';
import { truthy } from '../http/py';
import type { Tournament } from './admission';
import * as manual from './manualResults';
import { settleIfDue } from './protocol';
import { isSecretary, isChief, canSee } from './roles';
import * as schedule from './schedule';
import { tournamentRow } from './wire';

/* Ручки расписания и ручного ввода ✳ (перенос ScheduleView, ScheduleMatchView, ManualResultsView —
   29.11.2026). Правила — `schedule.ts`, `manualResults.ts`; здесь права и ответ — расписание целиком. */

type PkCtx = { params: Promise<{ pk: string }> };
type MatchCtx = { params: Promise<{ pk: string; matchId: string }> };

class NotFound extends Error {}

/** Черновик правят главный судья и секретарь, отправляет только главный судья, передаёт — секретарь;
    смотрят ещё заместитель, председатель ГСК и администратор. */
async function gate(x: Exec, t: Tournament, user: User, edit: false | true | 'finalize' | 'submit') {
  if (edit === 'finalize' && !(await isChief(x, t.id, user))) return denied(user, 'Отправляет расписание только главный судья турнира.');
  if (edit === 'submit' && !(await isSecretary(x, t.id, user))) return denied(user, 'Передаёт расписание главному судье секретарь турнира.');
  if (edit && !(await schedule.canWork(x, t, user))) return denied(user, 'Расписание правят главный судья и главный секретарь турнира.');
  if (!edit && !(await canSee(x, t.id, user))) return denied(user, 'Нет прав.');
  return null;
}

async function run(
  pk: string, user: User, edit: true | 'finalize' | 'submit',
  action: (x: Exec, t: Tournament) => Promise<unknown>,
) {
  const x = db();
  const t = await tournamentRow(x, pk);
  if (!t) return notFound();
  const refused = await gate(x, t, user, edit);
  if (refused) return refused;
  try {
    await x.transaction(async (tx) => { await action(tx, t); });
  } catch (e) {
    if (e instanceof NotFound) return notFound();
    if (e instanceof schedule.ScheduleError) return json({ detail: e.message }, { status: 400 });
    throw e;
  }
  return json(await schedule.snapshot(x, (await tournamentRow(x, t.id))!, user));
}

/** GET /api/tournaments/<pk>/schedule/ */
export const scheduleRoute = withLogin(async (_request, ctx: PkCtx, user) => {
  const x = db();
  const t = await tournamentRow(x, (await ctx.params).pk);
  if (!t) return notFound();
  // Сутки после закрытия протокола прошли — турнир завершается при чтении (`protocol.ts`).
  return (await gate(x, t, user, false)) ?? json(await schedule.snapshot(x, await settleIfDue(t), user));
});

/** POST /api/tournaments/<pk>/schedule/<build|move|submit|finalize>/ */
export const scheduleActionRoute = (action: 'build' | 'move' | 'submit' | 'finalize') =>
  withLogin(async (request, ctx: PkCtx, user) => {
    const { pk } = await ctx.params;
    const d = await readData(request);
    if (action === 'build') return run(pk, user, true, (x, t) => schedule.build(x, t, { tables: d.tables, matchMinutes: d.match_minutes, days: d.days }));
    if (action === 'move') return run(pk, user, true, (x, t) => schedule.move(x, t, d.user_id, d.group_id));
    if (action === 'submit') return run(pk, user, 'submit', (x, t) => schedule.submit(x, t));
    return run(pk, user, 'finalize', (x, t) => schedule.finalize(x, t));
  });

/** PATCH /api/tournaments/<pk>/schedule/matches/<id>/ {referee_id, table, scheduled_at} — правка в черновике. */
export const scheduleMatchRoute = withLogin(async (request, ctx: MatchCtx, user) => {
  const { pk, matchId } = await ctx.params;
  const d = await readData(request);
  return run(pk, user, true, async (x, t) => {
    const [row] = /^\d+$/.test(matchId)
      ? await x.select({ m: groupMatches }).from(groupMatches).innerJoin(groups, eq(groups.id, groupMatches.groupId))
        .where(and(eq(groupMatches.id, Number(matchId)), eq(groups.tournamentId, t.id)))
      : [];
    if (!row) throw new NotFound();
    await schedule.editMatch(x, t, row.m, { refereeId: d.referee_id, table: d.table, scheduledAt: d.scheduled_at });
  });
});

// ── Вручную ──────────────────────────────────────────────────────────

async function manualRun(pk: string, user: User, action: (x: Exec, t: Tournament) => Promise<unknown>) {
  const x = db();
  const t = await tournamentRow(x, pk);
  if (!t) return notFound();
  if (!(await manual.canEnter(x, t, user))) return denied(user, 'Нет прав.');
  try {
    await x.transaction(async (tx) => { await action(tx, t); });
  } catch (e) {
    if (e instanceof manual.ResultsError) return json({ detail: e.message }, { status: 400 });
    throw e;
  }
  return json(await schedule.snapshot(x, (await tournamentRow(x, t.id))!, user));
}

/** POST /api/tournaments/<pk>/schedule/manual/ {on} — выбрать «вручную» или вернуться к выбору. */
export const manualModeRoute = withLogin(async (request, ctx: PkCtx, user) => {
  const d = await readData(request);
  return manualRun((await ctx.params).pk, user, (x, t) => manual.setManual(x, t, truthy(d.on)));
});

/** POST …/schedule/manual/matches/ {a, b, score_a, score_b} | {a, b, winner}. */
export const manualAddRoute = withLogin(async (request, ctx: PkCtx, user) => {
  const d = await readData(request);
  return manualRun((await ctx.params).pk, user, (x, t) => manual.addMatch(x, t, d.a, d.b, d.score_a, d.score_b, d.winner));
});

/** DELETE …/schedule/manual/matches/<id>/ */
export const manualRemoveRoute = withLogin(async (_request, ctx: MatchCtx, user) => {
  const { pk, matchId } = await ctx.params;
  if (!/^\d+$/.test(matchId)) return notFound();
  return manualRun(pk, user, (x, t) => manual.removeMatch(x, t, Number(matchId)));
});

/** POST …/schedule/manual/finish/ — завершить турнир и пересчитать рейтинг. */
export const manualFinishRoute = withLogin(async (_request, ctx: PkCtx, user) =>
  manualRun((await ctx.params).pk, user, (x, t) => manual.finish(x, t, user)));

/** POST …/schedule/manual/unfinish/ — вернуть последний завершённый турнир. */
export const manualUnfinishRoute = withLogin(async (_request, ctx: PkCtx, user) =>
  manualRun((await ctx.params).pk, user, (x, t) => manual.unfinish(x, t, user)));
