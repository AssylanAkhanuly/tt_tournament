/* Движок Национального рейтинга спортсменов РК ✳ (29.11.2026, перенос back/rating/engine.py один в
   один — MIGRATION.md).

   Правила — Положение о формировании и ведении Национального рейтинга (проект 28.08.2026), разделы
   6–20. Оригинал и разбор: docs/refs/polozhenie-reyting-igrokov-2026-08-28.*

   Слой чистый: ни базы, ни запросов. Сервис достаёт данные и складывает результат, движок только
   считает. Совпадение с Python до второго знака держит `engine.parity.test.ts`: записанные ответы
   Python-движка на сотни случайных серий (`engine.parity.json`) сверяются с этим кодом. */

// ── Округление ──────────────────────────────────────────────────────

// Половина уходит ОТ нуля в обе стороны: падение и рост обязаны считаться одинаково (п. 12.3).
// Арифметика двоичная, как была у Python-движка: floor(|x| × 100 + EPSILON + 0,5).
const EPSILON = 2.220446049250313e-16;

export function round2(x: number): number {
  const sign = x < 0 ? -1 : 1;
  return (sign * Math.floor(Math.abs(x) * 100 + EPSILON + 0.5)) / 100;
}

// ── Уровни соревнований (таблица п. 13) ─────────────────────────────

export const LEVEL_TOP = 'top';
export const LEVEL_REPUBLIC = 'republic';
export const LEVEL_REGION = 'region';
export const LEVEL_AMATEUR = 'amateur';

export const LEVELS = [LEVEL_TOP, LEVEL_REPUBLIC, LEVEL_REGION, LEVEL_AMATEUR] as const;

export const LEVEL_LABELS: Record<string, string> = {
  [LEVEL_TOP]: 'Чемпионат и кубок РК, спартакиада, молодёжные игры, ТОП-12',
  [LEVEL_REPUBLIC]: 'Чемпионаты РК по возрастам, ЕЛНТ, республиканские',
  [LEVEL_REGION]: 'Областные и городские',
  [LEVEL_AMATEUR]: 'Любительские турниры',
};

export const DEFAULT_LEVEL_C: Record<string, number> = { top: 1.2, republic: 1.0, region: 0.8, amateur: 0.6 };

// Происхождение стартового значения. Переходный период (п. 11.2) положен только тому, кто вошёл
// с 1,00, — отсюда и различение.
export const ORIGIN_NEW = 'new';
export const ORIGIN_LEGACY = 'legacy';
export const ORIGIN_ITTF = 'ittf';

// Как применяется коэффициент места: п. 9.2 ставит P внутрь формулы матча, п. 10.6 — после итога
// турнира (QUESTIONS 5.8).
export const PRIZE_MATCH = 'match';
export const PRIZE_TOURNAMENT = 'tournament';
export const PRIZE_NONE = 'none';

// От какого значения считаются матчи одного турнира (QUESTIONS 5.10).
export const BASELINE_SEQUENTIAL = 'sequential';
export const BASELINE_PRE_TOURNAMENT = 'pre_tournament';

/** Коэффициенты расчёта. Шесть из них в Положении названы, но не заданы (D, оба K, потолок, Rmax и k
 *  перевода из ITTF) — значения ниже наши; что из документа, а что нет — в PARAM_SOURCES. */
export interface Params {
  d: number;
  kStandard: number;
  kTransition: number;
  transitionMatches: number;
  maxDelta: number;
  capInTransition: boolean;
  levelC: Record<string, number>;
  prizeP: Record<number, number>;
  prizeMode: string;
  baseline: string;
  minRating: number;
  ittfRMax: number;
  ittfK: number;
  /** Прежнее правило: K переходного периода и на поражение. Только для сверки с Python-движком (engine.parity) —
   *  с 07.12.2026 новичок проигрывает со стандартным K. */
  transitionKOnLoss?: boolean;
}

export const DEFAULT_PARAMS: Params = Object.freeze({
  d: 15.0,
  kStandard: 0.6,
  kTransition: 3.0,
  transitionMatches: 20,
  maxDelta: 1.0,
  capInTransition: false,
  levelC: { ...DEFAULT_LEVEL_C },
  prizeP: { 1: 1.2, 2: 1.15, 3: 1.1 },
  prizeMode: PRIZE_MATCH,
  baseline: BASELINE_SEQUENTIAL,
  minRating: 0.0,
  ittfRMax: 90.0,
  ittfK: 10.0,
}) as Params;

export const params = (over: Partial<Params> = {}): Params => ({ ...DEFAULT_PARAMS, ...over });

export const cFor = (p: Params, level: string) => p.levelC[level] ?? 1.0;

/** Происхождение каждого числа: true — задано Положением, false — наше допущение. */
export const PARAM_SOURCES: Record<string, [boolean, string]> = {
  d: [false, 'п. 9.4'],
  k_standard: [false, 'п. 11.4'],
  k_transition: [false, 'п. 11.2'],
  transition_matches: [true, 'п. 11.2–11.3'],
  max_delta: [false, 'п. 12.1'],
  cap_in_transition: [false, 'п. 12.1 + п. 11.2'],
  level_c: [true, 'п. 13'],
  prize_p: [true, 'п. 10.3'],
  prize_mode: [false, 'п. 9.2 против п. 10.6'],
  baseline: [false, 'п. 8.1–8.2 против п. 20'],
  min_rating: [true, 'п. 15.15'],
  ittf_r_max: [false, 'п. 17.4'],
  ittf_k: [false, 'п. 17.4'],
};

// ── Основная формула (п. 9) ─────────────────────────────────────────

/** E = 1 / (1 + 10^((Rсоперника − Rспортсмена) / D)) — п. 9.3. */
export function expectedScore(rating: number, opponent: number, d: number): number {
  return 1.0 / (1.0 + Math.pow(10.0, (opponent - rating) / d));
}

/** Изменение за матч: P × K × C × (S − E) — п. 9.2. `maxDelta` = 0 — без потолка (п. 12.1). */
export function matchDelta(a: { rating: number; opponent: number; won: boolean; d: number; k: number; c: number; p: number; maxDelta: number }): number {
  const s = a.won ? 1.0 : 0.0;
  const raw = a.p * a.k * a.c * (s - expectedScore(a.rating, a.opponent, a.d));
  if (!a.maxDelta) return raw;
  // п. 12.3: ограничение действует одинаково на рост и на падение.
  const sign = raw < 0 ? -1 : 1;
  return sign * Math.min(Math.abs(raw), a.maxDelta);
}

// ── Коэффициент за призовое место (п. 10) ───────────────────────────

/** п. 10.3–10.5; без матча за 3-е место бронзовых двое (п. 10.4). */
export function prizeFactor(place: number | null | undefined, p: Params, noThirdPlaceMatch = false): number {
  if (!place) return 1.0;
  if (noThirdPlaceMatch && place === 4) return p.prizeP[3] ?? 1.0;
  return p.prizeP[place] ?? 1.0;
}

// ── Стартовые значения (п. 6.1, 6.3, 17) ────────────────────────────

/** п. 6.1: спортсмену без подтверждённой рейтинговой истории — 1,00. Другое значение (на проде — 10,00 ✳ 22.12.2026)
 *  передаёт сервис из окружения — `shared/lib/ratingStart.ts`; движок окружения не читает. */
export const newPlayerRating = (start = 1.0) => start;

/** п. 6.3: прежнее значение переносится один к одному. */
export const fromLegacyRating = (legacy: number) => round2(legacy);

/** п. 17.4: R = Rmax − k × ln(N), два знака (п. 17.5), не ниже 1,00 (п. 17.6). */
export function fromIttfPosition(position: number | null | undefined, rMax: number, k: number): number {
  if (!position || position < 1) return 1.0;
  return Math.max(1.0, round2(rMax - k * Math.log(position)));
}

export function startRating(player: LabPlayer, p: Params, newStart = 1.0): number {
  if (player.origin === ORIGIN_NEW) return newPlayerRating(newStart);
  if (player.origin === ORIGIN_ITTF) return fromIttfPosition(player.ittfPosition ?? 0, p.ittfRMax, p.ittfK);
  return fromLegacyRating(player.start);
}

// ── Неявка (п. 15.4–15.6, 15.15) ────────────────────────────────────

/** Первая неявка −0,20, повторная −0,30, каждая последующая −0,50. */
export function noShowPenalty(occurrence: number): number {
  if (occurrence <= 0) return 0.0;
  if (occurrence === 1) return 0.2;
  if (occurrence === 2) return 0.3;
  return 0.5;
}

/** п. 15.15: рейтинговое значение не может быть отрицательным. */
export const applyNoShow = (rating: number, occurrence: number, minRating = 0.0) =>
  Math.max(minRating, round2(rating - noShowPenalty(occurrence)));

// ── Неактивность (п. 18) и возрастная выборка (п. 7.4) ──────────────

export const STATUS_NO_MATCHES = 'no_matches';
export const STATUS_ACTIVE = 'active';
export const STATUS_INACTIVE = 'inactive';
export const STATUS_VOID = 'void';

export interface Activity { status: string; months: number; ratingKept: boolean }

/** День без времени — строкой `ГГГГ-ММ-ДД`. */
export type Day = string;

const parts = (d: Day) => d.split('-').map(Number) as [number, number, number];

function monthsBetween(start: Day, end: Day): number {
  const [sy, sm, sd] = parts(start);
  const [ey, em, ed] = parts(end);
  const months = (ey - sy) * 12 + (em - sm);
  return ed < sd ? months - 1 : months;
}

export const today = (): Day => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
};

/** п. 18.1 — 24 месяца без матчей — «неактивен», рейтинг сохраняется (п. 18.2) и возвращается при
 *  возобновлении в пределах 60 месяцев (п. 18.3); п. 18.4 — после 60 месяцев аннулируется.
 *  ⚠ Ровно 60 — уже обнуление: границу Положение не разводит. */
export function activityStatus(lastMatch: Day | null, now: Day = today()): Activity {
  if (lastMatch === null) return { status: STATUS_NO_MATCHES, months: 0, ratingKept: true };
  const months = monthsBetween(lastMatch, now);
  if (months >= 60) return { status: STATUS_VOID, months, ratingKept: false };
  if (months >= 24) return { status: STATUS_INACTIVE, months, ratingKept: true };
  return { status: STATUS_ACTIVE, months, ratingKept: true };
}

// Порог «Un = разница не больше n−1» — по правилу ITTF; в Положении не написан (QUESTIONS 5.12).
const AGE_STEPS: [string, number][] = [['U11', 10], ['U13', 12], ['U15', 14], ['U17', 16], ['U19', 18], ['U21', 20]];

export function ageCategory(competitionYear: number, birthYear: number): string | null {
  const diff = competitionYear - birthYear;
  for (const [name, top] of AGE_STEPS) if (diff <= top) return name;
  return null;
}

// ── Прогон серии турниров ───────────────────────────────────────────

export interface LabPlayer { id: string; name: string; origin: string; start: number; played?: number; ittfPosition?: number | null }

export interface LabTournament {
  id: string;
  name: string;
  level?: string;
  places?: Record<string, number>;
  noThirdPlaceMatch?: boolean;
  date?: Day | null;
}

export interface LabMatch { id: string; tournament: string; a: string; b: string; games?: [number, number]; date?: Day | null }

/** Строка рейтинговой истории — колонки таблицы п. 20 плюс слагаемые изменения (прозрачность п. 4.6). */
export interface HistoryRow {
  matchId: string;
  tournament: string;
  tournamentName: string;
  player: string;
  playerName: string;
  opponent: string;
  opponentName: string;
  score: string;
  won: boolean;
  before: number;
  delta: number;
  after: number;
  expected: number;
  k: number;
  c: number;
  p: number;
  capped: boolean;
  transition: boolean;
  date: Day | null;
}

export interface Standing {
  id: string;
  name: string;
  origin: string;
  start: number;
  rating: number;
  delta: number;
  matches: number;
  wins: number;
  losses: number;
  transitionLeft: number;
  prizeBonus: number;
}

export interface RunResult {
  history: HistoryRow[];
  table: Standing[];
  /** Сколько баллов шкала создала из ниоткуда (разный K у сторон, P > 1) — показатель инфляции. */
  injected: number;
  skipped: { match_id: string; reason: string }[];
}

interface State { player: LabPlayer; rating: number; played: number; wins: number; losses: number; matches: number; inTournament: number }

/** Список спортсменов и матчей → рейтинговая история и таблица. */
export function runSeries(players: LabPlayer[], tournaments: LabTournament[], matches: LabMatch[], p: Params): RunResult {
  // Стартом берётся `player.start` как есть — это ТЕКУЩЕЕ значение. Выводить его из происхождения
  // нельзя: действующего «нового» с 12,50 это обнуляло бы до 1,00 на каждом турнире.
  const state = new Map<string, State>(players.map((pl) => [pl.id, {
    player: pl, rating: round2(pl.start), played: pl.played || 0, wins: 0, losses: 0, matches: 0, inTournament: 0,
  }]));
  const history: HistoryRow[] = [];
  const skipped: RunResult['skipped'] = [];
  const bonus = new Map<string, number>();

  const byTournament = new Map<string, LabMatch[]>();
  const tournamentIds = new Set(tournaments.map((t) => t.id));
  for (const m of matches) {
    const games = m.games ?? [3, 1];
    if (!tournamentIds.has(m.tournament)) { skipped.push({ match_id: m.id, reason: 'соревнование не найдено' }); continue; }
    if (!state.has(m.a) || !state.has(m.b)) { skipped.push({ match_id: m.id, reason: 'участника нет в списке спортсменов' }); continue; }
    if (m.a === m.b) { skipped.push({ match_id: m.id, reason: 'соперник совпадает со спортсменом' }); continue; }
    if (games[0] === games[1]) { skipped.push({ match_id: m.id, reason: 'ничейный счёт — победитель не определён' }); continue; }
    byTournament.set(m.tournament, [...(byTournament.get(m.tournament) ?? []), m]);
  }

  for (const t of tournaments) {
    const rows = byTournament.get(t.id);
    if (!rows?.length) continue;
    const places = t.places ?? {};
    const c = cFor(p, t.level ?? LEVEL_REPUBLIC);
    // Рейтинги на начало турнира — база режима «от рейтинга до турнира».
    const opening = new Map([...state].map(([id, s]) => [id, s.rating]));
    for (const s of state.values()) s.inTournament = 0;
    const base = (id: string) => (p.baseline === BASELINE_PRE_TOURNAMENT ? opening.get(id)! : state.get(id)!.rating);

    for (const m of rows) {
      const games = m.games ?? [3, 1];
      const aWon = games[0] > games[1];

      const side = (id: string, otherId: string, won: boolean): HistoryRow => {
        const s = state.get(id)!;
        const before = base(id);
        const opponent = base(otherId);
        // п. 11.2: переходный период — только у стартовавшего с 1,00. Новичок выигрывает с K переходного периода, а
        // проигрывает со стандартным ✳ (07.12.2026, решение владельца продукта: «выигрывает с K 3,0, а проигрывает с 0,6»):
        // быстро догоняет свой уровень, но поражения на старте не роняют его сильнее обычного.
        const transition = s.player.origin === ORIGIN_NEW && s.played < p.transitionMatches;
        const k = transition && (won || p.transitionKOnLoss) ? p.kTransition : p.kStandard;
        const pf = p.prizeMode === PRIZE_MATCH ? prizeFactor(places[id], p, t.noThirdPlaceMatch ?? false) : 1.0;
        // Потолок действует на матч; переходный период режем по настройке.
        const cap = !p.maxDelta || (transition && !p.capInTransition) ? 0.0 : p.maxDelta;
        const raw = matchDelta({ rating: before, opponent, won, d: p.d, k, c, p: pf, maxDelta: 0 });
        const capped = Boolean(cap) && Math.abs(raw) > cap;
        let delta = round2(capped ? (raw < 0 ? -cap : cap) : raw);
        let after = round2(before + delta);
        if (after < p.minRating) {
          after = p.minRating;
          delta = round2(after - before);
        }
        return {
          matchId: m.id,
          tournament: t.id,
          tournamentName: t.name,
          player: id,
          playerName: s.player.name,
          opponent: otherId,
          opponentName: state.get(otherId)!.player.name,
          score: id === m.a ? `${games[0]}:${games[1]}` : `${games[1]}:${games[0]}`,
          won,
          before,
          delta,
          after,
          expected: expectedScore(before, opponent, p.d),
          k,
          c,
          p: pf,
          capped,
          transition,
          date: m.date ?? t.date ?? null,
        };
      };

      // Обе строки — от одного среза состояния: иначе второй увидел бы соперника уже изменившимся.
      const rowA = side(m.a, m.b, aWon);
      const rowB = side(m.b, m.a, !aWon);
      for (const row of [rowA, rowB]) {
        const s = state.get(row.player)!;
        s.rating = p.baseline === BASELINE_PRE_TOURNAMENT ? round2(s.rating + row.delta) : row.after;
        s.inTournament = round2(s.inTournament + row.delta);
        s.played += 1;
        s.matches += 1;
        if (row.won) s.wins += 1;
        else s.losses += 1;
        history.push(row);
      }
    }

    // п. 10.6 во втором прочтении: P множит итог турнира, а не каждый матч.
    if (p.prizeMode === PRIZE_TOURNAMENT) {
      for (const [id, s] of state) {
        const pf = prizeFactor(places[id], p, t.noThirdPlaceMatch ?? false);
        if (pf === 1.0 || !s.inTournament) continue;
        const add = round2(s.inTournament * (pf - 1.0));
        s.rating = Math.max(p.minRating, round2(s.rating + add));
        bonus.set(id, round2((bonus.get(id) ?? 0) + add));
      }
    }
    for (const s of state.values()) s.rating = Math.max(p.minRating, round2(s.rating));
  }

  const table: Standing[] = players.map((pl) => {
    const s = state.get(pl.id)!;
    const start = round2(pl.start);
    return {
      id: pl.id,
      name: pl.name,
      origin: pl.origin,
      start,
      rating: s.rating,
      delta: round2(s.rating - start),
      matches: s.matches,
      wins: s.wins,
      losses: s.losses,
      transitionLeft: pl.origin === ORIGIN_NEW ? Math.max(0, p.transitionMatches - s.played) : 0,
      prizeBonus: bonus.get(pl.id) ?? 0,
    };
  });

  // Python `sum()` складывает слева направо — тот же порядок.
  const injected = round2(table.reduce((acc, r) => acc + r.delta, 0));
  return { history, table, injected, skipped };
}
