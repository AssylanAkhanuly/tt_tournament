/* Движок Евразийской лиги ✳ (перенос back/league/engine.py — 29.11.2026; ТЗ §4.10, LEAGUE.md). Чистая
   арифметика, без базы: порядок личных встреч, счёт командной встречи, таблица дивизиона с тай-брейками,
   переходы между лигами. Все числа — в `Rules`; значения по умолчанию — допущения ТЗ §4.10 (система
   Свейтлинга), подлежат утверждению федерацией (QUESTIONS 11.1–11.4).

   Чего нет: разницы очков (пятого тай-брейка ТЗ) — счёт по розыгрышам внутри личной встречи лига не
   хранит, только партии; парных встреч. */

export class RubberError extends Error {}

export interface Rules {
  /** Порядок личных встреч: A, B, C — игроки стороны «a», X, Y, Z — стороны «b». */
  order: string;
  players: number;
  winsNeeded: number;
  gamesToWin: number;
  pointsWin: number;
  pointsLoss: number;
  pointsNoShow: number;
  promote: number;
  relegate: number;
  squadMax: number;
}

export const DEFAULT_RULES: Rules = {
  order: 'A-X,B-Y,C-Z,A-Y,B-X', players: 3, winsNeeded: 3, gamesToWin: 3, pointsWin: 2, pointsLoss: 1, pointsNoShow: 0,
  promote: 2, relegate: 2, squadMax: 8,
};

/** «A-X,B-Y» → [[0, 0], [1, 1]]: индексы игроков в расстановке сторон. Неверная запись — ошибка. */
export function rubberOrder(rules: Pick<Rules, 'order'>): [number, number][] {
  return rules.order.split(',').map((pair) => {
    const parts = pair.split('-');
    if (parts.length !== 2) throw new Error(`not enough values to unpack: ${pair}`);
    const [a, b] = parts.map((x) => x.trim().toUpperCase());
    if ([...a].length !== 1 || [...b].length !== 1) throw new Error('ord() expected a character');
    return [a.codePointAt(0)! - 65, b.codePointAt(0)! - 88] as [number, number];
  });
}

export interface MatchResult {
  rubbersA: number;
  rubbersB: number;
  gamesA: number;
  gamesB: number;
  finished: boolean;
  winner: 'a' | 'b' | null;
  noShow: 'a' | 'b' | null;
}

const empty = (): MatchResult => ({ rubbersA: 0, rubbersB: 0, gamesA: 0, gamesB: 0, finished: false, winner: null, noShow: null });

function checkRubber([a, b]: [number, number], rules: Rules, n: number) {
  const need = rules.gamesToWin;
  if (a < 0 || b < 0 || Math.max(a, b) !== need || Math.min(a, b) >= need) {
    throw new RubberError(`Личная встреча №${n}: счёт ${a}:${b} — у победителя ровно ${need} партии.`);
  }
}

/** Счёт командной встречи по сыгранным личным встречам; встреча кончается на `winsNeeded`-й победе. */
export function teamMatchResult(rubbers: [number, number][], rules: Rules): MatchResult {
  const order = rubberOrder(rules);
  if (rubbers.length > order.length) throw new RubberError(`Личных встреч во встрече — не больше ${order.length}.`);
  const r = empty();
  rubbers.forEach((score, i) => {
    const n = i + 1;
    if (r.finished) throw new RubberError(`Встреча уже решена — личная встреча №${n} лишняя.`);
    checkRubber(score, rules, n);
    const [a, b] = score;
    r.gamesA += a;
    r.gamesB += b;
    if (a > b) r.rubbersA += 1; else r.rubbersB += 1;
    if (r.rubbersA === rules.winsNeeded || r.rubbersB === rules.winsNeeded) {
      r.finished = true;
      r.winner = r.rubbersA > r.rubbersB ? 'a' : 'b';
    }
  });
  return r;
}

/** Неявка — техническое поражение 0 : winsNeeded (ТЗ §4.10: 0 : 3). */
export function noShowResult(absent: 'a' | 'b', rules: Rules): MatchResult {
  const winner = absent === 'a' ? 'b' : 'a';
  return { ...empty(), rubbersA: winner === 'a' ? rules.winsNeeded : 0, rubbersB: winner === 'b' ? rules.winsNeeded : 0, finished: true, winner, noShow: absent };
}

export interface PlayedMatch<T> { teamA: T; teamB: T; rubbers: [number, number][]; noShow: 'a' | 'b' | null }

export interface Row<T> {
  team: T; played: number; won: number; lost: number; noShows: number; points: number;
  rubbersFor: number; rubbersAgainst: number; gamesFor: number; gamesAgainst: number; place: number;
}

const result = <T>(m: PlayedMatch<T>, rules: Rules) => (m.noShow ? noShowResult(m.noShow, rules) : teamMatchResult(m.rubbers, rules));

/** Таблица дивизиона. Незавершённые встречи не считаются. Тай-брейки ТЗ §4.10: очки → очки во встречах
    только между равными по очкам → разница личных встреч → разница партий; дальше — порядок заявки. */
export function standings<T>(teams: T[], matches: PlayedMatch<T>[], rules: Rules): Row<T>[] {
  const rows = new Map<T, Row<T>>(teams.map((t) => [t, {
    team: t, played: 0, won: 0, lost: 0, noShows: 0, points: 0, rubbersFor: 0, rubbersAgainst: 0, gamesFor: 0, gamesAgainst: 0, place: 0,
  }]));
  const finished: [PlayedMatch<T>, MatchResult][] = [];
  const pointsFor = (res: MatchResult, side: 'a' | 'b') =>
    res.winner === side ? rules.pointsWin : res.noShow === side ? rules.pointsNoShow : rules.pointsLoss;
  for (const m of matches) {
    const res = result(m, rules);
    if (!res.finished) continue;
    finished.push([m, res]);
    for (const [side, team] of [['a', m.teamA], ['b', m.teamB]] as const) {
      const row = rows.get(team)!;
      const won = res.winner === side;
      row.played += 1;
      row.won += won ? 1 : 0;
      row.lost += won ? 0 : 1;
      row.noShows += res.noShow === side ? 1 : 0;
      row.points += pointsFor(res, side);
      const [mine, theirs] = side === 'a' ? [res.rubbersA, res.rubbersB] : [res.rubbersB, res.rubbersA];
      row.rubbersFor += mine;
      row.rubbersAgainst += theirs;
      const [gm, gt] = side === 'a' ? [res.gamesA, res.gamesB] : [res.gamesB, res.gamesA];
      row.gamesFor += gm;
      row.gamesAgainst += gt;
    }
  }
  const ordered = [...rows.values()];
  const byPoints = new Map<number, Row<T>[]>();
  for (const r of ordered) byPoints.set(r.points, [...(byPoints.get(r.points) ?? []), r]);
  const h2h = new Map<T, number>();
  for (const group of byPoints.values()) {
    if (group.length === 1) { h2h.set(group[0].team, 0); continue; }
    const inside = new Set(group.map((r) => r.team));
    for (const r of group) h2h.set(r.team, 0);
    for (const [m, res] of finished) {
      if (!inside.has(m.teamA) || !inside.has(m.teamB)) continue;
      h2h.set(m.teamA, h2h.get(m.teamA)! + pointsFor(res, 'a'));
      h2h.set(m.teamB, h2h.get(m.teamB)! + pointsFor(res, 'b'));
    }
  }
  const diff = (r: Row<T>) => [r.rubbersFor - r.rubbersAgainst, r.gamesFor - r.gamesAgainst];
  ordered.sort((x, y) => y.points - x.points || h2h.get(y.team)! - h2h.get(x.team)! || diff(y)[0] - diff(x)[0] || diff(y)[1] - diff(x)[1]);
  ordered.forEach((r, i) => { r.place = i + 1; });
  return ordered;
}

/** Кто по итогам сезона идёт вверх и вниз; из Суперлиги вверх некуда, из нижней лиги — вниз. */
export function movements<T>(table: T[], rules: Pick<Rules, 'promote' | 'relegate'>, o: { topDivision: boolean; bottomDivision: boolean }): [T[], T[]] {
  const up = o.topDivision ? [] : table.slice(0, rules.promote);
  // Срез как в Python: `table[len - relegate:]`, отрицательное начало отсчитывается с конца.
  let from = table.length - rules.relegate;
  if (from < 0) from = Math.max(0, table.length + from);
  const down = o.bottomDivision || !rules.relegate ? [] : table.slice(from);
  return [up, down];
}

// ── Итоги сезона ✳ (30.11.2026, LEAGUE.md «Итоги сезона») ──────────────

export type Move = 'up' | 'down' | 'stay';

/** Лига сезона с готовой таблицей: команды по местам. */
export interface DivisionTable<T> { id: string; gender: string; level: number; table: T[] }

export interface Outcome<T> { division: string; team: T; place: number; movement: Move; nextLevel: number }

/** Кто куда переходит по итогам сезона и в лигу какого уровня. Розыгрыши (мужчины, женщины) — раздельно:
    верхняя лига розыгрыша — с наименьшим уровнем, нижняя — с наибольшим. Вверх — в ближайшую лигу выше из
    заведённых в сезоне, вниз — в ближайшую ниже (пропущенный уровень перешагивается). Команда, попавшая и
    в повышение, и в понижение (лига меньше `promote + relegate`), идёт вверх: место выше важнее. Числа —
    `promote`, `relegate` из правил (ТЗ §4.10 ✳). */
export function seasonOutcome<T>(divisions: DivisionTable<T>[], rules: Pick<Rules, 'promote' | 'relegate'>): Outcome<T>[] {
  const out: Outcome<T>[] = [];
  for (const d of divisions) {
    const levels = [...new Set(divisions.filter((o) => o.gender === d.gender).map((o) => o.level))].sort((a, b) => a - b);
    const i = levels.indexOf(d.level);
    const above = i > 0 ? levels[i - 1] : null;
    const below = i < levels.length - 1 ? levels[i + 1] : null;
    const [up, down] = movements(d.table, rules, { topDivision: above === null, bottomDivision: below === null });
    const ups = new Set(up);
    const downs = new Set(down.filter((t) => !ups.has(t)));
    d.table.forEach((team, k) => {
      const movement: Move = ups.has(team) ? 'up' : downs.has(team) ? 'down' : 'stay';
      out.push({ division: d.id, team, place: k + 1, movement, nextLevel: movement === 'up' ? above! : movement === 'down' ? below! : d.level });
    });
  }
  return out;
}

// ── Личные встречи → матчи рейтинга ✳ (30.11.2026, LEAGUE.md «Личные встречи в рейтинг») ──

export interface RubberPlay<P> { a: P; b: P; games: [number, number] }

/** Сыгранные личные встречи командной как матчи одиночного разряда: игроки — по расстановке сторон и
    порядку встреч из правил. Неявка матчей не даёт (Положение п. 14.3, 16.3). */
export function rubberPlays<P>(
  m: { lineupA: P[]; lineupB: P[]; rubbers: [number, number][]; noShow: 'a' | 'b' | null },
  rules: Pick<Rules, 'order'>,
): RubberPlay<P>[] {
  if (m.noShow) return [];
  const order = rubberOrder(rules);
  return m.rubbers.map((games, i) => ({ a: m.lineupA[order[i][0]], b: m.lineupB[order[i][1]], games: [games[0], games[1]] as [number, number] }));
}
