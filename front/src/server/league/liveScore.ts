import { cleanGames, ScoringError, tally } from '../tournaments/scoring';
import * as engine from './engine';

/* Партии командной встречи → счёт ✳ (30.12.2026): один расчёт на встречу Лиги и командный турнир. */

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
