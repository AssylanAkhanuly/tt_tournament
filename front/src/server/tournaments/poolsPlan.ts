/* «Подгруппы и финал» ✳ (30.12.2026, просьба федерации: «как на чемпионате Казахстана»; ENGINE.md «Подгруппы и финал»; тесты —
   `poolsPlan.test.ts`). Чистая часть без базы: участники разбиты на подгруппы, каждая играет лист «до двух поражений», пока не
   останутся те, кто выходит; вышедшие встают в финальную сетку, следующие — в сетку за места ниже. Всё это — один граф встреч:
   место в финале ждёт победителя конкретной встречи подгруппы, поэтому расписание, продвижение и отмена работают как у обычной
   сетки, а отдельного шага «начать финал» нет.

   Первоисточник — протокол чемпионата РК 2026 года (юниоры): одиночный — 8 подгрупп по 16, из каждой четверо, финал на 32 «до двух
   поражений»; командный — 2 подгруппы на листе 12, четверо, финал «до одного» и отдельная сетка за 9–16. Кто на какое место
   финала встаёт, в протоколе не сказано — раскладка **наша** (сильнейшие порознь, вышедшие из одной подгруппы — в дальних
   частях сетки). */

import {
  cutPlan, doubleEliminationPlan, doubleEliminationSize, olympicPlan, placesOf, slotsOf, type PlanMatch, type SheetOptions, type Source,
} from './doubleElimPlan';
import { openBracket, seatedAt } from './bracketDraw';
import { playoffDraw, seedOrder } from './playoffDraw';

export type PoolsOptions = SheetOptions & { pools: number; advance: number; finalFormat: string; lowerFinal: boolean;
  /** Подгруппы по жребию — номерами по силе; нет — змейкой. */ split?: number[][];
  /** Финал тянут жребием: до него места — по силе, как их ставит жеребьёвка (`bracketDraw.ts`). */ finalDraw?: boolean };

/** Сколько выходит из подгруппы ✳ (31.12.2026, просьба федерации: «бывает два, три, пять, шесть»; до того — 4 и 8). У двоих второй шанс листа
    ничего не решает: первые два места — финалисты верхней. */
export const POOL_ADVANCE = [2, 3, 4, 5, 6, 8] as const;
export const MAX_POOLS = 16;

/** Номер встречи в общем плане: подгруппа × 1000 + номер листа; у финала — просто номер. */
const STEP = 1000;
export const poolOf = (n: number): number | null => (n >= STEP ? Math.floor(n / STEP) : null);
export const sheetNumber = (n: number) => n % STEP;
export const planNumber = (m: { pool: number | null; matchNumber: number }) => (m.pool ?? 0) * STEP + m.matchNumber;

/** Почему подгруппы не собрать; null — можно. */
export function poolsError(entries: number, o: PoolsOptions): string | null {
  const q = o.pools * o.advance;
  const least = Math.floor(entries / o.pools);
  if (least <= o.advance) return `Участников ${entries}: в подгруппе будет ${least}, а выходят ${o.advance} — подгрупп нужно меньше.`;
  const most = Math.ceil(entries / o.pools);
  if (most > 48) return `В подгруппе будет ${most}, а сетки больше чем на 48 нет — подгрупп нужно больше.`;
  // На листе 16 финала нижней нет — третьих мест два, троих он не определяет.
  if (o.advance === 3 && most > 12 && most <= 16) return `В подгруппе будет ${most}: на листе 16 два третьих места, троим выйти нельзя.`;
  if (o.finalFormat === 'double_elimination' && q > 48) return `В финал выходят ${q}, а сетки «до двух поражений» больше чем на 48 нет.`;
  if (q > 64) return `В финал выходят ${q} — больше 64 нельзя.`;
  return null;
}

/** Расставить готовую раскладку по листу: половины меняются местами, пока пустые места листа не совпадут с пропусками. */
export function alignDraw<T>(draw: (T | null)[], slots: (number | null)[]): (T | null)[] {
  const fit = (d: (T | null)[], s: (number | null)[]): (T | null)[] | null => {
    if (s.every((v) => v !== null)) return d;
    if (d.length === 1) return d[0] === null ? d : null;
    const h = d.length / 2;
    for (const [l, r] of [[d.slice(0, h), d.slice(h)], [d.slice(h), d.slice(0, h)]]) {
      const a = fit(l, s.slice(0, h));
      const b = a && fit(r, s.slice(h));
      if (a && b) return [...a, ...b];
    }
    return null;
  };
  // Участников вдвое меньше, чем мест, — каждому пустое место напротив, чтобы не собрались в одной половине ✳ (31.12.2026).
  while (draw.length < slots.length) draw = draw.flatMap((v) => [v, null]);
  const got = fit(draw, slots);
  if (!got) throw new Error('Раскладка не ложится на лист.');
  return got;
}

/** Кто по силе встаёт на позицию листа: 8 и 16 сам лист нумерует по силе, остальные — подряд, их расставляем посевом. */
export function seedOfPosition(size: number): Map<number, number> {
  const slots = slotsOf(size);
  if (size === 8 || size === 16) return new Map(slots.map((p) => [p!, p!]));
  const seeds = alignDraw(seedOrder(slots.length).map((s) => (s > size ? null : s)), slots);
  return new Map(slots.flatMap((p, i) => (p === null ? [] : [[p, seeds[i]!] as [number, number]])));
}

/** Участники по силе → подгруппы змейкой: 1…G, G…1, … */
export const poolSplit = <T,>(list: T[], pools: number): T[][] => {
  const out: T[][] = Array.from({ length: pools }, () => []);
  list.forEach((p, i) => {
    const row = Math.floor(i / pools);
    const at = i % pools;
    out[row % 2 ? pools - 1 - at : at].push(p);
  });
  return out;
};

/** Лист финала за первые места: план и позиции сверху вниз. */
export function finalSheet(o: Pick<PoolsOptions, 'pools' | 'advance' | 'finalFormat' | 'third' | 'places'>): { plan: PlanMatch[]; slots: (number | null)[] } {
  const q = o.pools * o.advance;
  if (o.finalFormat === 'double_elimination') return { plan: doubleEliminationPlan(doubleEliminationSize(q), o), slots: slotsOf(doubleEliminationSize(q)) };
  const n = 2 ** Math.ceil(Math.log2(q));
  return { plan: olympicPlan(n, o), slots: Array.from({ length: n }, (_, i) => i + 1) };
}

/** Лист подгруппы: что играется и кто выходит — место и встреча, победитель или проигравший которой его занимает. */
export type PoolExit = { place: number; n: number; how: 'winner' | 'loser' };
function poolSheet(size: number, o: Pick<PoolsOptions, 'advance' | 'lowerFinal'>) {
  const a = o.advance;
  const deep = o.lowerFinal ? 2 * a : a;
  const band = (place: number) => (place <= a ? 0 : place <= deep ? 1 : 2);
  const sheet = doubleEliminationPlan(size);
  // Встреча, которая решает только порядок среди вышедших (или среди выбывших), не играется.
  const spans = placesOf(sheet);
  const kept = cutPlan(sheet, (n) => band(spans.get(n)![0]) === band(spans.get(n)![1]));
  const exits: PoolExit[] = kept.flatMap((m) => [
    ...(m.winnerPlace !== null ? [{ place: m.winnerPlace, n: m.n, how: 'winner' as const }] : []),
    ...(m.loserPlace !== null ? [{ place: m.loserPlace, n: m.n, how: 'loser' as const }] : []),
  ]).sort((x, y) => x.place - y.place || x.n - y.n);
  return { deep, band, kept, through: (b: number) => exits.filter((e) => band(e.place) === b) };
}
/** План целиком и кто на какой позиции: `seat(k)` — номер участника по силе (с нуля), `null` — позиция пуста. */
export function poolsPlan(entries: number, o: PoolsOptions): { plan: PlanMatch[]; seat: (position: number) => number | null } {
  const wrong = poolsError(entries, o);
  if (wrong) throw new Error(wrong);
  const split = o.split ?? poolSplit(Array.from({ length: entries }, (_, i) => i), o.pools);
  const size = doubleEliminationSize(Math.max(...split.map((g) => g.length)));
  const seeds = seedOfPosition(size);
  const a = o.advance;
  const { deep, band, kept, through } = poolSheet(size, o);
  const source = (g: number, e: { n: number; how: 'winner' | 'loser' }): Source => (e.how === 'winner' ? { winner: (g + 1) * STEP + e.n } : { loser: (g + 1) * STEP + e.n });

  const q = o.pools * a;
  const out: PlanMatch[] = [];
  const addPools = (base: number) => {
    for (let g = 0; g < o.pools; g++) {
      const move = (s: Source): Source => ('seed' in s ? { seed: (g + 1) * STEP + s.seed } : 'winner' in s ? { winner: (g + 1) * STEP + s.winner } : { loser: (g + 1) * STEP + s.loser });
      // Выбывшие делят место, у всех подгрупп одинаковое: после всех мест финалов. Место вышедшего даст финал — здесь его нет.
      const place = (p: number | null) => (p === null || band(p) < 2 ? null : base + o.pools * (p - deep - 1) + 1);
      out.push(...kept.map((m) => ({ ...m, n: (g + 1) * STEP + m.n, a: move(m.a), b: move(m.b), winnerPlace: place(m.winnerPlace), loserPlace: place(m.loserPlace) })));
    }
  };

  const join = (plan: PlanMatch[], slots: (number | null)[], b: number, shift: number, each = a) => {
    const drawn = b === 0 && o.finalDraw;
    const draw = drawn ? [] : alignDraw(playoffDraw(Array(o.pools).fill(each), each), slots);
    const at = drawn
      ? new Map([...seatedAt(openBracket(Array.from({ length: q }, (_, i) => ({ id: String(i), region: '', power: i })), { slots, places: [] }))]
        .map(([p, i]) => [p, [i % o.pools, Math.floor(i / o.pools) + 1] as const]))
      : new Map(slots.flatMap((p, i) => (p === null ? [] : [[p, draw[i]] as const])));
    const list = through(b);
    const move = (s: Source): Source => {
      if ('winner' in s) return { winner: s.winner + shift };
      if ('loser' in s) return { loser: s.loser + shift };
      const who = at.get(s.seed);
      return who ? source(who[0], list[who[1] - 1]) : { seed: 0 };
    };
    out.push(...plan.map((m) => ({ ...m, n: m.n + shift, a: move(m.a), b: move(m.b) })));
  };
  const olympic = (from: number, count: number, opts: SheetOptions) => {
    const n = 2 ** Math.ceil(Math.log2(count));
    return { plan: olympicPlan(n, opts, from), slots: Array.from({ length: n }, (_, i) => i + 1) };
  };
  const final = finalSheet(o);
  join(final.plan, final.slots, 0, 0);
  if (o.lowerFinal) {
    // Лист подгруппы может быть короче двух выходов (выходят 8, лист на 12) ✳ (31.12.2026): в нижний финал идут те, кто есть.
    const each = through(1).length;
    const low = olympic(q + 1, o.pools * each, { third: true, places: true });
    join(low.plan, low.slots, 1, Math.max(...final.plan.map((m) => m.n)), each);
  }
  addPools(Math.max(...[...placesOf(final.plan).values()].map(([, hi]) => hi), o.lowerFinal ? 2 * q : q));
  return {
    plan: out,
    seat: (k) => {
      const g = poolOf(k);
      return g === null ? null : split[g - 1][seeds.get(sheetNumber(k))! - 1] ?? null;
    },
  };
}
