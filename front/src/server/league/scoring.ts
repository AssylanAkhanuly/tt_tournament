import 'server-only';

import { and, eq } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { leagueTeammatch as teamMatches, leagueToursquad as tourSquads } from '../db/schema';
import type { User } from '../auth/session';
import { nowMicro } from '../http/drf';
import { pyInt } from '../http/py';
import { cleanGames, ScoringError, tally } from '../tournaments/scoring';
import * as engine from './engine';
import { activeRules, checkLineup, LeagueError, scoreRefusal, teamById, toRules, type MatchContext } from './services';

/* Счёт встречи Лиги со стола ✳ (30.12.2026, LEAGUE.md «Счёт со стола») — как у матча турнира (`tournaments/scoring.ts`): судья,
   которого расписание посадило на встречу, вносит расстановки, ведёт личные встречи по партиям и подтверждает результат.
   Хранятся партии (`points`); счёт личных встреч (`rubbers`) и командный считаются из них — второго источника нет.
   Итог целиком по-прежнему вносят администратор Лиги и главный судья тура (`recordResult`). */

type Game = [number, number];

/** Партии по личным встречам → счёт. Незаконченной может быть только последняя; лишних после решённой встречи нет. */
export function liveScore(points: Game[][], rules: engine.Rules) {
  const clean = points.map((games, i) => {
    const last = i === points.length - 1;
    if (!last && !games.length) throw new ScoringError(`Личная встреча №${i + 1} не сыграна.`);
    return cleanGames(games, rules.gamesToWin, !last);
  });
  const rubbers = clean.map(tally).filter(([a, b]) => a === rules.gamesToWin || b === rules.gamesToWin);
  const result = engine.teamMatchResult(rubbers, rules);
  if (result.finished && clean.length > rubbers.length) throw new ScoringError('Встреча уже решена — лишняя личная встреча.');
  return { points: clean, rubbers, result };
}

/** Кто ведёт счёт со стола: судья этой встречи; судьи нет — тот, кто вносит итог. `null` — может. */
export async function liveRefusal(x: Exec, c: MatchContext, user: User | null): Promise<[string, number] | null> {
  if (c.season.closed || c.tour.finalizedAt || c.tour.protocolClosedAt) return ['Протокол тура закрыт — счёт со стола не ведут.', 400];
  if (c.tour.scheduleStatus !== 'final') return ['Расписание тура ещё не отправлено.', 400];
  if (c.match.refereeId ? user?.id !== c.match.refereeId : await scoreRefusal(x, c, user)) return ['Счёт вносит судья, назначенный на эту встречу.', 403];
  return null;
}

/** Кого можно поставить в расстановку: команда отметила игроков на тур — только их (Положение п. 3.3.7). */
export async function markedFor(x: Exec, tourId: string, teamId: string): Promise<string[]> {
  return (await x.select({ u: tourSquads.userId }).from(tourSquads).where(and(eq(tourSquads.tourId, tourId), eq(tourSquads.teamId, teamId)))).map((r) => r.u);
}

export async function act(x: Exec, c: MatchContext, user: User, body: Record<string, unknown>) {
  // Строка под замком: две партии подряд не затрут друг друга.
  const [m] = await x.select().from(teamMatches).where(eq(teamMatches.id, c.match.id)).for('update');
  const refusal = await liveRefusal(x, { ...c, match: m }, user);
  if (refusal) throw new LeagueError(...refusal);
  if (m.status === 'finished') throw new LeagueError('Результат подтверждён — правит главный судья тура.');
  const rules = toRules(await activeRules(x));
  const save = async (values: Partial<typeof m>) => (await x.update(teamMatches).set({ ...values, enteredById: user.id, enteredAt: nowMicro() }).where(eq(teamMatches.id, m.id)).returning())[0];

  if (body.action === 'start') {
    if (m.status !== 'pending') throw new LeagueError('Встреча уже идёт.');
    if ((m.rubbers as Game[]).length) throw new LeagueError('Часть счёта внесена итогом — встречу завершает главный судья тура.');
    const lineupA = await checkLineup(x, c.tour.id, await teamById(x, m.teamAId), body.lineup_a, rules);
    const lineupB = await checkLineup(x, c.tour.id, await teamById(x, m.teamBId), body.lineup_b, rules);
    return save({ status: 'live', lineupA, lineupB, points: [], rubbers: [], rubbersA: 0, rubbersB: 0 });
  }
  if (m.status !== 'live') throw new LeagueError('Встреча ещё не начата.');
  const points = (m.points as Game[][]).map((g) => [...g]);
  try {
    if (body.action === 'game') {
      let rubber: number, index: number, a: number, b: number;
      try { [rubber, index, a, b] = [pyInt(body.rubber), pyInt(body.index), pyInt(body.a), pyInt(body.b)]; } catch { throw new ScoringError('Счёт партии — два числа.'); }
      // Партия пишется на своё место: повтор того же запроса второй партии не заводит.
      if (rubber < 0 || rubber > points.length || index < 0 || index > (points[rubber]?.length ?? 0)) throw new ScoringError('Такой партии нет.');
      (points[rubber] ??= [])[index] = [a, b];
      const next = liveScore(points, rules);
      return save({ points: next.points, rubbers: next.rubbers, rubbersA: next.result.rubbersA, rubbersB: next.result.rubbersB });
    }
    if (body.action === 'submit') {
      const { result } = liveScore(points, rules);
      if (!result.finished) throw new ScoringError('Встреча не доиграна.');
      return save({ status: 'finished', winner: result.winner ?? '' });
    }
  } catch (e) {
    if (e instanceof ScoringError || e instanceof engine.RubberError) throw new LeagueError(e.message);
    throw e;
  }
  throw new LeagueError('Неизвестное действие.');
}
