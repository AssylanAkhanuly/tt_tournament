import 'server-only';

import type { Exec } from '../db/client';
import type { Tournament } from './admission';
import { writeBracketGraph } from './bracket';
import { doubleEliminationPlan, doubleEliminationSize, planGraph } from './doubleElimPlan';

/* Сетка «до двух поражений» по листам федерации ✳ (04.12.2026, ENGINE.md «Двойное выбывание»; тесты —
   `doubleElim.test.ts`, по TDD). План сетки — `doubleElimPlan.ts` (без базы), запись — общая для сеток
   `bracket.writeBracketGraph`, продвижение — общее `advanceWinnerAndLoser` по связям `winner_next` / `loser_next`.
   Номер матча (`match_number`) — номер встречи на листе федерации. */

/** Завести сетку: `players[k - 1]` встаёт на позицию k листа. Сетка — наименьшая из книги не меньше числа
    участников; позиции сверх него пусты, их соперники проходят дальше (выбор сетки и пустых позиций — **наш**,
    в книге его нет). Готовые матчи сразу начаты и получают свободный стол, как у остальных сеток. */
export async function generateDoubleElimination(x: Exec, t: Tournament, players: string[], o: { autoTables?: boolean } = {}) {
  const size = doubleEliminationSize(players.length);
  await writeBracketGraph(x, t, planGraph(doubleEliminationPlan(size), (k) => players[k - 1] ?? null), o);
}
