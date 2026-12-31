import 'server-only';

import { and, eq } from 'drizzle-orm';

import { db, type Exec } from '../db/client';
import { tournamentsGroupmatch as groupMatches, tournamentsTournamentgroup as groups } from '../db/schema';
import { denied, isGskChairman, withLogin, type User } from '../auth/session';
import { json, notFound, readData } from '../http/drf';
import { truthy } from '../http/py';
import type { Tournament } from './admission';
import * as manual from './manualResults';
import { settleIfDue } from './protocol';
import { canSee } from './roles';
import * as groupDraw from './draw';
import * as schedule from './schedule';
import { swap } from './swap';
import { tournamentRow } from './wire';

/* Ручки расписания и ручного ввода ✳ (перенос ScheduleView, ScheduleMatchView, ManualResultsView —
   29.11.2026). Правила — `schedule.ts`, `manualResults.ts`; здесь права и ответ — расписание целиком. */

type PkCtx = { params: Promise<{ pk: string }> };
type MatchCtx = { params: Promise<{ pk: string; matchId: string }> };

class NotFound extends Error {}

/** Черновик собирают и отправляют «На согласование» главный судья и тот, кому он передал полномочия
    («Доступ к правке» во вкладке «Судьи»); утверждает или возвращает председатель ГСК ✳ (01.12.2026);
    смотрят ещё заместитель и администратор. */
async function gate(x: Exec, t: Tournament, user: User, edit: Edit) {
  if (edit === 'approve' && !(await isGskChairman(user))) return denied(user, 'Утверждает расписание председатель ГСК.');
  if (edit === 'approve') return null;
  if (edit && !(await schedule.canWork(x, t, user)))
    return denied(user, 'Расписание собирает главный судья турнира или тот, кому он передал полномочия.');
  if (!edit && !(await canSee(x, t.id, user))) return denied(user, 'Нет прав.');
  return null;
}

type Edit = false | true | 'approve';

async function run(
  pk: string, user: User, edit: Exclude<Edit, false>,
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

/** POST /api/tournaments/<pk>/schedule/<build|reset|move|swap|submit|finalize|return>/ — `finalize` — «Утвердить» ГСК. */
export const scheduleActionRoute = (action: 'build' | 'reset' | 'move' | 'swap' | 'submit' | 'finalize' | 'return') =>
  withLogin(async (request, ctx: PkCtx, user) => {
    const { pk } = await ctx.params;
    const d = await readData(request);
    if (action === 'build') return run(pk, user, true, (x, t) => schedule.build(x, t, { tables: d.tables, matchMinutes: d.match_minutes, days: d.days, noTableReferees: d.no_table_referees }));
    if (action === 'reset') return run(pk, user, true, (x, t) => schedule.reset(x, t));
    if (action === 'move') return run(pk, user, true, (x, t) => schedule.move(x, t, d.user_id, d.group_id));
    if (action === 'swap') return run(pk, user, true, (x, t) => swap(x, t, user, d.user_id, d.with_id));
    if (action === 'submit') return run(pk, user, true, (x, t) => schedule.submit(x, t));
    if (action === 'return') return run(pk, user, 'approve', (x, t) => schedule.sendBack(x, t, d.note));
    return run(pk, user, 'approve', (x, t) => schedule.approve(x, t));
  });

/** POST /api/tournaments/<pk>/schedule/draw/ — жеребьёвка групп, сетки и финала ✳ (30.12.2026): {act: 'start', …параметры} · {act: 'pick', user_id, card} ·
    {act: 'rest'} — дотянуть за оставшихся · {act: 'drop'} — отменить · {act: 'seat'} — расставить вытянутый финал. Кто — тот же, кто собирает расписание. */
export const drawRoute = withLogin(async (request, ctx: PkCtx, user) => {
  const { pk } = await ctx.params;
  const d = await readData(request);
  return run(pk, user, true, (x, t) => {
    if (d.act === 'start') return groupDraw.start(x, t, user, { tables: d.tables, matchMinutes: d.match_minutes, days: d.days, noTableReferees: d.no_table_referees });
    if (d.act === 'pick') return groupDraw.pick(x, t, user, d.user_id, d.card);
    if (d.act === 'rest') return groupDraw.rest(x, t, user);
    if (d.act === 'drop') return groupDraw.drop(x, t, user);
    if (d.act === 'seat') return groupDraw.seatFinal(x, t);
    throw new schedule.ScheduleError('Неизвестное действие.');
  });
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
