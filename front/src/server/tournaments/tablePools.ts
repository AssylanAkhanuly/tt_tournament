/* «Подгруппы и финал», подгруппы — таблицей ✳ (31.12.2026, просьба федерации: «выбрать, как играются подгруппы — в виде сетки либо в
   табличной форме»; ENGINE.md «Подгруппы и финал»). Чистая часть без базы: каждая подгруппа играет круговую, вышедшие встают в тот же
   лист финала, что у подгрупп сеткой (`poolsPlan.finalSheet`), следующие — в сетку за места ниже. Кто на каком месте подгруппы,
   известно только когда она сыграна, поэтому финал — вторая стадия (`playoff.ts`), а не один граф с подгруппами. */

import { olympicPlan, type PlanMatch, type Source } from './doubleElimPlan';
import { playoffDraw } from './playoffDraw';
import { alignDraw, finalSheet, type PoolsOptions } from './poolsPlan';

/** Больше в круговой не бывает: предел размера группы (`groupSheet.ts`). */
export const TABLE_POOL_MAX = 10;

type Rules = Pick<PoolsOptions, 'pools' | 'advance' | 'finalFormat'>;

/** Почему подгруппы таблицей не собрать; `null` — можно. */
export function tableError(entries: number, o: Rules): string | null {
  const least = Math.floor(entries / o.pools);
  if (least <= o.advance) return `Участников ${entries}: в подгруппе будет ${least}, а выходят ${o.advance} — подгрупп нужно меньше.`;
  const most = Math.ceil(entries / o.pools);
  if (most > TABLE_POOL_MAX) return `В подгруппе будет ${most}, а таблицей играют до ${TABLE_POOL_MAX} — подгрупп нужно больше.`;
  const q = o.pools * o.advance;
  if (o.finalFormat === 'double_elimination' && q > 48) return `В финал выходят ${q}, а сетки «до двух поражений» больше чем на 48 нет.`;
  return q > 64 ? `В финал выходят ${q} — больше 64 нельзя.` : null;
}

/** Позиции нижнего финала нумеруются отсюда — чтобы не смешались с позициями первого. */
const LOWER = 1000;

/** Финал из сыгранных подгрупп: план встреч и кто на позиции — `[подгруппа, место]`. `sizes` — сколько в каждой подгруппе. */
export function tableFinal(sizes: number[], o: Rules & Pick<PoolsOptions, 'third' | 'places' | 'lowerFinal'>): { plan: PlanMatch[]; seat: (position: number) => [number, number] | null } {
  const { plan, slots } = finalSheet(o);
  const draw = alignDraw(playoffDraw(sizes.map((n) => Math.min(n, o.advance)), o.advance), slots);
  const seats = new Map<number, [number, number] | null>(slots.flatMap((p, i) => (p === null ? [] : [[p, draw[i]] as const])));
  const rest = sizes.map((n) => Math.min(Math.max(n - o.advance, 0), o.advance));
  if (!o.lowerFinal || rest.reduce((a, b) => a + b, 0) < 2) return { plan, seat: (k) => seats.get(k) ?? null };
  const low = playoffDraw(rest, o.advance);
  low.forEach((s, i) => seats.set(LOWER + i + 1, s && [s[0], s[1] + o.advance]));
  const shift = Math.max(...plan.map((m) => m.n));
  const move = (s: Source): Source => ('seed' in s ? { seed: LOWER + s.seed } : 'winner' in s ? { winner: s.winner + shift } : { loser: s.loser + shift });
  const lower = olympicPlan(low.length, { third: true, places: true }, o.pools * o.advance + 1).map((m) => ({ ...m, n: m.n + shift, a: move(m.a), b: move(m.b) }));
  return { plan: [...plan, ...lower], seat: (k) => seats.get(k) ?? null };
}
