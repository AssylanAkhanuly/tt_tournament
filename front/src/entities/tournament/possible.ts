/* Какие настройки системы возможны при таком составе ✳ (31.12.2026, просьба владельца продукта: «не предлагай невозможного»). Пределы — те же
   функции, которыми сервер отказывает при сборке расписания: экран и сервер не разойдутся. Состава ещё нет (приём заявок идёт) — остаются
   только пределы, от него не зависящие. */

import { doubleEliminationSize, singleEliminationSize } from '@/server/tournaments/doubleElimPlan';
import { poolsError } from '@/server/tournaments/poolsPlan';
import { TABLE_POOL_MAX, tableError } from '@/server/tournaments/tablePools';

import type { Discipline } from '@/shared/lib/side';

import { FINAL_FORMATS, POOL_ADVANCE, POOL_COUNTS, systemOf, type BracketSettings, type Squad, type TournamentFormat } from './api';

type Pools = Pick<BracketSettings, 'format' | 'poolCount' | 'poolAdvance' | 'finalFormat'>;
const fits = (f: () => unknown) => { try { f(); return true; } catch { return false; } };

const poolsFit = (v: Pools, squad?: Squad) =>
  // Без состава — подгруппы заведомо годного размера: проверяется только финал.
  v.format === 'group_playoff'
    ? tableError(squad?.total ?? v.poolCount * TABLE_POOL_MAX, { pools: v.poolCount, advance: v.poolAdvance, finalFormat: v.finalFormat }) === null
    : poolsError(squad?.total ?? v.poolCount * 16, { pools: v.poolCount, advance: v.poolAdvance, finalFormat: v.finalFormat, lowerFinal: false, third: true, places: true }) === null;
const finals = (v: Pools, squad?: Squad) => FINAL_FORMATS.filter((finalFormat) => poolsFit({ ...v, finalFormat }, squad));

export const possibleFinals = finals;
export const possibleAdvance = (v: Pools, squad?: Squad) => POOL_ADVANCE.filter((poolAdvance) => finals({ ...v, poolAdvance }, squad).length);
export const possiblePools = (v: Pools, squad?: Squad) => POOL_COUNTS.filter((poolCount) => possibleAdvance({ ...v, poolCount }, squad).length);

export function systemPossible(format: TournamentFormat, squad?: Squad): boolean {
  if (!squad) return true;
  if (squad.total < 2) return false;
  if (format === 'single_elimination') return fits(() => singleEliminationSize(squad.total));
  if (format === 'double_elimination') return fits(() => doubleEliminationSize(squad.total));
  return (format !== 'pools' && format !== 'group_playoff') || possiblePools({ format, poolCount: 2, poolAdvance: 4, finalFormat: 'single_elimination' }, squad).length > 0;
}

const OF: Record<Discipline, string> = { singles: 'участников', doubles: 'пар', team: 'команд' };
const NEAREST = new Map<string, number>();
/** Почему системы нет: ближайший состав, при котором она возможна, и сколько есть сейчас; `null` — возможна. */
export function systemLimit(format: TournamentFormat, squad: Squad | undefined, discipline: Discipline): string | null {
  if (!squad || systemPossible(format, squad)) return null;
  const key = `${format} ${squad.total}`;
  if (!NEAREST.has(key)) {
    const can = (total: number) => total > 1 && systemPossible(format, { ...squad, total });
    let d = 1;
    while (d < 999 && !can(squad.total + d) && !can(squad.total - d)) d += 1;
    NEAREST.set(key, can(squad.total + d) ? squad.total + d : squad.total - d);
  }
  const near = NEAREST.get(key)!;
  const now = squad.entered > squad.total ? `допущено врачом ${squad.total} из ${squad.entered}` : `сейчас ${squad.total}`;
  return `${near > squad.total ? 'от' : 'до'} ${near} ${OF[discipline]}, ${now}`;
}

/** Сколько групп или подгрупп выйдет. */
export const groupsOf = (v: BracketSettings, squad?: Squad) => (systemOf(v.format) === 'pools' ? v.poolCount : squad ? Math.ceil(squad.total / v.groupSize) : Infinity);

/** Подгруппы, выход и финал, которые можно собрать: выбранное число подгрупп остаётся, пока оно возможно, остальное — под него. */
export function fitPools<T extends BracketSettings>(v: T, squad?: Squad): T {
  if (systemOf(v.format) !== 'pools' || poolsFit(v, squad)) return v;
  const counts = possiblePools(v, squad);
  if (!counts.length) return v;
  const poolCount = counts.includes(v.poolCount) ? v.poolCount : counts.reduce((a, b) => (Math.abs(b - v.poolCount) < Math.abs(a - v.poolCount) ? b : a));
  const advance = possibleAdvance({ ...v, poolCount }, squad);
  const poolAdvance = advance.find((a) => a === v.poolAdvance) ?? advance[0];
  const last = finals({ ...v, poolCount, poolAdvance }, squad);
  return { ...v, poolCount, poolAdvance, finalFormat: last.find((f) => f === v.finalFormat) ?? last[0] };
}
