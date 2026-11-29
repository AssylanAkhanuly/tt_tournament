import 'server-only';

import { desc, eq } from 'drizzle-orm';

import type { Exec } from '../db/client';
import { ratingRatingparams as table } from '../db/schema';
import { isoDateTime, nowMicro } from '../http/drf';
import { num } from './decimal';
import { LEVEL_AMATEUR, LEVEL_REGION, LEVEL_REPUBLIC, LEVEL_TOP, PARAM_SOURCES, type Params } from './engine';

/* Коэффициенты расчёта в базе ✳ (перенос RatingParams, 29.11.2026). Шесть значений Положение называет,
   но не задаёт — набор правит председатель ГСК; каждая строка журнала хранит применённые к ней D, K, C,
   P, поэтому правка не переписывает историю (п. 24.3–24.4). */

export type ParamsRow = typeof table.$inferSelect;

/** Действующий набор; нет ни одного — заводится с умолчаниями модели Django. */
export async function activeParams(x: Exec): Promise<ParamsRow> {
  const [row] = await x.select().from(table).where(eq(table.isActive, true)).orderBy(desc(table.updatedAt), desc(table.id)).limit(1);
  if (row) return row;
  const [created] = await x.insert(table).values({
    name: 'Действующий набор', isActive: true, d: '15.00', kStandard: '0.600', kTransition: '3.000', maxDelta: '1.00',
    capInTransition: false, ittfRMax: '90.00', ittfK: '10.00', transitionMatches: 20,
    cTop: '1.20', cRepublic: '1.00', cRegion: '0.80', cAmateur: '0.60', pFirst: '1.20', pSecond: '1.15', pThird: '1.10',
    minRating: '0.00', prizeMode: 'match', baseline: 'sequential', updatedAt: nowMicro(), updatedById: null,
  }).returning();
  return created;
}

export function toEngine(r: ParamsRow): Params {
  return {
    d: num(r.d), kStandard: num(r.kStandard), kTransition: num(r.kTransition), transitionMatches: r.transitionMatches,
    maxDelta: num(r.maxDelta), capInTransition: r.capInTransition,
    levelC: { [LEVEL_TOP]: num(r.cTop), [LEVEL_REPUBLIC]: num(r.cRepublic), [LEVEL_REGION]: num(r.cRegion), [LEVEL_AMATEUR]: num(r.cAmateur) },
    prizeP: { 1: num(r.pFirst), 2: num(r.pSecond), 3: num(r.pThird) },
    prizeMode: r.prizeMode, baseline: r.baseline, minRating: num(r.minRating), ittfRMax: num(r.ittfRMax), ittfK: num(r.ittfK),
  };
}

/** Поля API ↔ столбцы (порядок — как `RatingParamsSerializer.Meta.fields`). */
export const PARAM_FIELDS = [
  'id', 'name', 'is_active', 'd', 'k_standard', 'k_transition', 'transition_matches', 'max_delta', 'cap_in_transition',
  'c_top', 'c_republic', 'c_region', 'c_amateur', 'p_first', 'p_second', 'p_third', 'prize_mode', 'baseline', 'min_rating',
  'ittf_r_max', 'ittf_k', 'updated_at', 'sources',
] as const;

const camel = (s: string) => s.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());

const ALIAS: Record<string, string> = {
  c_top: 'level_c', c_republic: 'level_c', c_region: 'level_c', c_amateur: 'level_c', p_first: 'prize_p', p_second: 'prize_p', p_third: 'prize_p',
};

export function paramsWire(r: ParamsRow) {
  const out: Record<string, unknown> = {};
  for (const f of PARAM_FIELDS) {
    if (f === 'sources') continue;
    const v = (r as unknown as Record<string, unknown>)[camel(f)];
    out[f] = f === 'updated_at' ? isoDateTime(v as string) : v;
  }
  const sources: Record<string, { fixed: boolean; clause: string }> = {};
  for (const f of PARAM_FIELDS) {
    const key = ALIAS[f] ?? f;
    if (PARAM_SOURCES[key]) sources[f] = { fixed: PARAM_SOURCES[key][0], clause: PARAM_SOURCES[key][1] };
  }
  out.sources = sources;
  return out;
}
