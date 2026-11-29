import 'server-only';

import * as engine from './engine';

/* Калибровка ✳ (перенос back/rating/analysis.py и services.preview, 29.11.2026): предпросчёт присланного
   набора тем же движком, что боевой, и следствия коэффициентов — доля ожидаемых побед и путь новичка. */

/** Ожидаемая доля побед более сильного при выбранном D (п. 9.3). */
export const winShare = (strong: number, weak: number, d: number) => engine.expectedScore(strong, weak, d);

/** Сколько побед подряд над соперниками уровня `level` нужно, чтобы дойти до него. null — не доходит. */
export function matchesToLevel(from: number, level: number, p: engine.Params, limit = 400): number | null {
  let rating = engine.round2(from);
  for (let n = 0; n < limit; n++) {
    if (rating >= level) return n;
    const transition = n < p.transitionMatches;
    const k = transition ? p.kTransition : p.kStandard;
    const cap = !p.maxDelta || (transition && !p.capInTransition) ? 0 : p.maxDelta;
    const delta = engine.round2(engine.matchDelta({ rating, opponent: level, won: true, d: p.d, k, c: 1, p: 1, maxDelta: cap }));
    if (delta <= 0) return null;
    rating = engine.round2(rating + delta);
  }
  return null;
}

/** Опорные точки шкалы п. 6: КМС 40,00 и МС 50,00. */
export const LEVEL_KMS = 40;
export const LEVEL_MS = 50;

const r4 = (x: number) => Number(x.toFixed(4));

export const insights = (p: engine.Params) => ({
  win_share_ms_over_kms: r4(winShare(LEVEL_MS, LEVEL_KMS, p.d)),
  win_share_gap_5: r4(winShare(LEVEL_KMS + 5, LEVEL_KMS, p.d)),
  win_share_gap_20: r4(winShare(LEVEL_KMS + 20, LEVEL_KMS, p.d)),
  matches_new_to_kms: matchesToLevel(1, LEVEL_KMS, p),
});

const SNAKE_TO_CAMEL: Record<string, keyof engine.Params> = {
  d: 'd', k_standard: 'kStandard', k_transition: 'kTransition', transition_matches: 'transitionMatches', max_delta: 'maxDelta',
  cap_in_transition: 'capInTransition', level_c: 'levelC', prize_p: 'prizeP', prize_mode: 'prizeMode', baseline: 'baseline',
  min_rating: 'minRating', ittf_r_max: 'ittfRMax', ittf_k: 'ittfK',
};

/** Присланные коэффициенты поверх действующих (неизвестные и пустые — мимо). */
export function overrideParams(base: engine.Params, raw: Record<string, unknown> | undefined): engine.Params {
  const out: engine.Params = { ...base };
  for (const [k, v] of Object.entries(raw ?? {})) {
    const key = SNAKE_TO_CAMEL[k];
    if (!key || v === null || v === undefined) continue;
    if (key === 'prizeP') out.prizeP = Object.fromEntries(Object.entries(v as object).map(([pk, pv]) => [Number(pk), Number(pv)]));
    else if (key === 'levelC') out.levelC = Object.fromEntries(Object.entries(v as object).map(([lk, lv]) => [String(lk), Number(lv)]));
    else (out as unknown as Record<string, unknown>)[key] = v;
  }
  return out;
}

const SNAKE: Record<string, string> = {
  matchId: 'match_id', tournamentName: 'tournament_name', playerName: 'player_name', opponentName: 'opponent_name',
  transitionLeft: 'transition_left', prizeBonus: 'prize_bonus',
};

/** Строка движка в форме Python `asdict()`. */
export const snake = (o: object) => Object.fromEntries(Object.entries(o).map(([k, v]) => [SNAKE[k] ?? k, v]));
