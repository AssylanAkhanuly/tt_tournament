import 'server-only';

import type { Exec } from '../db/client';
import type { Tournament } from './admission';
import { standardSeedOrder, writeBracketGraph } from './bracket';
import { FINAL_DRAW } from './bracketDraw';
import { planGraph, sheetPlan, type PlanMatch } from './doubleElimPlan';
import { poolsPlan } from './poolsPlan';

/* Сетка «до двух поражений» по листам федерации ✳ (04.12.2026, ENGINE.md «Двойное выбывание»; тесты —
   `doubleElim.test.ts`, по TDD). План сетки — `doubleElimPlan.ts` (без базы), запись — общая для сеток
   `bracket.writeBracketGraph`, продвижение — общее `advanceWinnerAndLoser` по связям `winner_next` / `loser_next`.
   Номер матча (`match_number`) — номер встречи на листе федерации. */

/** Вытянутое до сборки ✳ (30.12.2026): подгруппы или места листа — номерами участников по силе. */
export type Drawn = { split?: number[][]; at?: Map<number, number> };

/** План сетки турнира с его настройками и кто на какой позиции; не собрать — ошибка с числами. */
export function tournamentPlan(t: Tournament, entries: number, drawn: Drawn = {}): { plan: PlanMatch[]; seat: (position: number) => number | null } {
  const o = { third: !t.noThirdPlaceMatch, places: t.playPlaces };
  if (t.format === 'pools') return poolsPlan(entries, { ...o, pools: t.poolCount, advance: t.poolAdvance, finalFormat: t.finalFormat, lowerFinal: t.lowerFinal, split: drawn.split, finalDraw: t.drawPlaces.includes(FINAL_DRAW) });
  if (drawn.at) return { plan: sheetPlan(t.format, entries, o), seat: (k) => drawn.at!.get(k) ?? null };
  // Лист 32-1 нумерует позиции подряд (1 — 2, 3 — 4, …): поставить участников подряд значило бы свести всех в первые
  // встречи, а пустые позиции — в конец. Участники встают по стандартному посеву (сильнейший — позиция 1, второй —
  // 17, …): пустые позиции расходятся, сильнейшие проходят первые круги без игры. Правило **наше** (в книге нет, как
  // разводить неполную сетку), ✳ 07.12.2026.
  const order = t.format === 'single_elimination' ? standardSeedOrder(32) : null;
  return { plan: sheetPlan(t.format, entries, o), seat: (k) => (order ? order[k - 1] : k) - 1 };
}

/** Завести сетку по листу формата ✳ (с 07.12.2026 — и «до одного поражения», лист 32-1): `players[k - 1]`
    встаёт на позицию k листа. Сетка «до двух поражений» — наименьшая из книги не меньше числа участников, «до
    одного» — лист на 32; позиции сверх числа участников пусты, их соперники проходят дальше (выбор сетки и пустых
    позиций — **наш**, в книге его нет). Готовые матчи сразу начаты и получают свободный стол, как у остальных сеток. */
export async function generateSheetBracket(x: Exec, t: Tournament, players: string[], o: { autoTables?: boolean; drawn?: Drawn } = {}) {
  const { plan, seat } = tournamentPlan(t, players.length, o.drawn);
  await writeBracketGraph(x, t, planGraph(plan, (k) => players[seat(k) ?? -1] ?? null), o);
}
