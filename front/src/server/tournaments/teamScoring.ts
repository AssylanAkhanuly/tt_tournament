import 'server-only';

import { db, type Exec } from '../db/client';
import { ratingRatingprofile as profiles } from '../db/schema';
import { inArray } from 'drizzle-orm';
import { denied, withLogin, type User } from '../auth/session';
import { json, notFound, readData } from '../http/drf';
import { pyInt } from '../http/py';
import * as engine from '../league/engine';
import { liveScore } from '../league/liveScore';
import { SIDE_SIZE } from '@/shared/lib/side';
import { FINISHED, IN_PROGRESS } from './bracket';
import { checkReferee, finishMatch, load, log, mayScore, save, ScoringDenied, ScoringError, serialize, type Loaded } from './scoring';
import { sideUsers } from './sides';

/* Командная встреча турнира ✳ (30.12.2026, ENGINE.md «Командная встреча») — тем же движком, что встреча Лиги: расстановки
   A, B, C против X, Y, Z, личные встречи по порядку, каждая по партиям. Матч турнира при этом обычный: счёт — выигранные
   личные встречи, победитель идёт по сетке как всегда. Ход хранится у матча (`team`), итог считается из партий. */

type Game = [number, number];
export type TeamState = { lineupA: string[]; lineupB: string[]; points: Game[][]; rubbers: Game[] };

/** Правила встречи: система и партии — как у Лиги, до скольких побед — из «Параметров» турнира. */
const rulesOf = (l: Loaded): engine.Rules => ({ ...engine.DEFAULT_RULES, winsNeeded: l.t.gamesToWin });
const stateOf = (l: Loaded) => l.m.team as TeamState | null;

const squads = async (x: Exec, l: Loaded) => {
  const users = await sideUsers(x, l.t.id, [l.m.player1Id, l.m.player2Id]);
  return [l.m.player1Id, l.m.player2Id].map((id) => (id && users.get(id)) || null);
};

/** Расстановка: трое разных игроков своей команды. */
function lineupOf(value: unknown, squad: { id: string }[], team: string): string[] {
  const ids = Array.isArray(value) ? value.map(String) : [];
  if (ids.length !== SIDE_SIZE.team.min || new Set(ids).size !== ids.length || ids.some((id) => !squad.some((m) => m.id === id))) {
    throw new ScoringError(`${team}: в расстановке — ${SIDE_SIZE.team.min} разных игрока команды.`);
  }
  return ids;
}

async function start(x: Exec, l: Loaded, d: Record<string, unknown>) {
  if (stateOf(l)) throw new ScoringError('Встреча уже идёт.');
  const [a, b] = await squads(x, l);
  const team: TeamState = {
    lineupA: lineupOf(d.lineup_a, a?.members ?? [], a?.name ?? ''), lineupB: lineupOf(d.lineup_b, b?.members ?? [], b?.name ?? ''), points: [], rubbers: [],
  };
  await save(x, l, { team, score1: 0, score2: 0, status: IN_PROGRESS });
}

/** Партия — на своё место: повтор того же запроса второй партии не заводит. */
async function game(x: Exec, l: Loaded, state: TeamState, d: Record<string, unknown>) {
  let rubber: number, index: number, a: number, b: number;
  try { [rubber, index, a, b] = [pyInt(d.rubber), pyInt(d.index), pyInt(d.a), pyInt(d.b)]; } catch { throw new ScoringError('Счёт партии — два числа.'); }
  const points = state.points.map((g) => [...g]);
  if (rubber < 0 || rubber > points.length || index < 0 || index > (points[rubber]?.length ?? 0)) throw new ScoringError('Такой партии нет.');
  (points[rubber] ??= [])[index] = [a, b];
  const next = liveScore(points, rulesOf(l));
  await save(x, l, { team: { ...state, points: next.points, rubbers: next.rubbers }, score1: next.result.rubbersA, score2: next.result.rubbersB });
}

async function submit(x: Exec, l: Loaded, user: User, state: TeamState) {
  const { result } = liveScore(state.points, rulesOf(l));
  if (!result.finished) throw new ScoringError('Встреча не доиграна.');
  await finishMatch(x, l, user, result.rubbersA, result.rubbersB, []);
  await log(x, l, user);
}

async function act(x: Exec, l: Loaded, user: User, d: Record<string, unknown>) {
  if (l.t.discipline !== 'team') throw new ScoringError('Это не командный турнир.');
  await checkReferee(x, l, user);
  if (d.action === 'start') return start(x, l, d);
  const state = stateOf(l);
  if (!state) throw new ScoringError('Встреча ещё не начата.');
  if (d.action === 'game') return game(x, l, state, d);
  if (d.action === 'submit') return submit(x, l, user, state);
  throw new ScoringError('Неизвестное действие.');
}

async function wire(x: Exec, l: Loaded, user: User) {
  const [match, sides] = [await serialize(x, l, user), await squads(x, l)];
  const ids = sides.flatMap((s) => (s?.members ?? []).map((m) => m.id));
  const cards = new Map(ids.length ? (await x.select({ u: profiles.userId, sex: profiles.sex, region: profiles.region }).from(profiles).where(inArray(profiles.userId, ids))).map((p) => [p.u, p]) : []);
  const squad = (i: number) => (sides[i]?.members ?? []).map((m) => ({ ...m, sex: cards.get(m.id)?.sex ?? '', region: cards.get(m.id)?.region ?? '' }));
  const [state, rules] = [stateOf(l), rulesOf(l)];
  return {
    ...match, squad_a: squad(0), squad_b: squad(1), order: engine.rubberOrder(rules), started: state !== null,
    lineup_a: state?.lineupA ?? [], lineup_b: state?.lineupB ?? [], points: state?.points ?? [], rubbers: state?.rubbers ?? [],
    rules: { players: rules.players, wins_needed: rules.winsNeeded, games_to_win: rules.gamesToWin },
    can_live: l.m.status !== FINISHED && l.t.scheduleStatus === 'final' && l.t.status !== 'finished' && !!l.m.player1Id && !!l.m.player2Id && (await mayScore(x, l, user)),
  };
}

type Ctx = { params: Promise<{ pk: string; matchId: string }> };

/** GET /api/tournaments/<pk>/group-matches/<id>/team/ — командная встреча: составы, расстановки, личные встречи. */
export const teamScoringRoute = withLogin(async (_request, ctx: Ctx, user) => {
  const { pk, matchId } = await ctx.params;
  const x = db();
  const l = await load(x, pk, matchId);
  return l && l.t.discipline === 'team' ? json(await wire(x, l, user)) : notFound();
});

/** POST … {action: start | game | submit}. */
export const teamScoringPostRoute = withLogin(async (request, ctx: Ctx, user) => {
  const { pk, matchId } = await ctx.params;
  const x = db();
  if (!(await load(x, pk, matchId))) return notFound();
  const d = await readData(request);
  try {
    await x.transaction(async (raw) => {
      const tx = raw as unknown as Exec;
      await act(tx, (await load(tx, pk, matchId, true))!, user, d);
    });
  } catch (e) {
    if (e instanceof ScoringDenied) return denied(user, e.message);
    if (e instanceof ScoringError || e instanceof engine.RubberError) return json({ detail: e.message }, { status: 400 });
    throw e;
  }
  return json(await wire(x, (await load(x, pk, matchId))!, user));
});
