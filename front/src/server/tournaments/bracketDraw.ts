import { currentPot, type DrawPot } from './groupDraw';

/* Жеребьёвка сетки — чистая часть, без базы ✳ (30.12.2026; Правила ОО «ФНТ РК» 2026, п. 3.6.2–3.6.3 и 4.7.3; ENGINE.md
   «Жеребьёвка сетки»). Общая для «до одного», «до двух поражений» и финала «Подгрупп».

   Первый по силе — вверху, второй — внизу; 3–4, 5–8, 9–16, 17–32, 33–64 тянут каждая пачка свои места: низ нечётных и верх
   чётных частей сетки. Участников меньше, чем мест, — без соперника первые по силе (п. 3.6.1.2); поэтому последняя пачка тянет
   не место само по себе, а соперника: он стоит напротив того, кому соперник положен.

   Место хранится номером по силе: `plan[i] = r` — участник i стоит там, где без жребия стоял бы r-й. Двое сильнейших одного региона —
   в разных половинах (п. 3.6.3.1). Карту предлагаем, только если после неё остальных ещё можно так развести. */

/** Пачки: с какого места по силе начинается; то же число — отметка в настройках. */
export const TIERS = [3, 5, 9, 17, 33] as const;
/** Отметка «жеребьёвка финала» в списке мест («Подгруппы и финал»). */
export const FINAL_DRAW = -1;

/** `power` — порядок по рейтингу; `pool` и `row` — подгруппа и какой по счёту вышел (только в финале). */
export type BracketEntry = { id: string; region: string; power: number; pool?: number; row?: number };
export type BracketPick = { id: string; seat: number; by: 'seed' | 'tap' | 'auto' };
/** `slots` — номера позиций листа сверху вниз; `null` — места напротив ждущего нет. */
export type BracketDraw = { kind: 'bracket' | 'final'; /** Финал уже расставлен по сетке. */ applied?: boolean; slots: (number | null)[]; entries: BracketEntry[]; pots: DrawPot[]; plan: number[]; picks: BracketPick[] };

type Drawing = { format: string; drawPlaces: number[]; groupDraw: unknown };
/** Кто где в финале «Подгрупп», решит жеребьёвка, а её ещё не было. */
export const finalOpen = (t: Drawing) => t.format === 'pools' && t.drawPlaces.includes(FINAL_DRAW) && !(t.groupDraw as BracketDraw | null)?.applied;
/** Турнир идёт, и вышедшие ждут этой жеребьёвки: в сетку они ещё не встают. */
export const holdsFinal = (t: Drawing & { scheduleStatus: string }) => finalOpen(t) && t.scheduleStatus === 'final';

/** Размер сетки, которую участники заполняют: наименьшая степень двойки. */
const sizeOf = (n: number) => 2 ** Math.max(1, Math.ceil(Math.log2(n)));

/** Место в сетке каждого по силе: 8 → 1 вверху, 2 внизу, 3–4 у середины, 5–8 на краях четвертей. */
export function canonicalSlots(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const sum = order.length * 2 + 1;
    order = order.flatMap((s, i) => (i % 2 ? [sum - s, s] : [s, sum - s]));
  }
  const at = Array<number>(size);
  order.forEach((s, i) => { at[s - 1] = i; });
  return at;
}

/** Где стоит участник i: место в сетке `size`, сверху вниз с нуля. */
function slotIn(plan: number[], canon: number[], i: number): number {
  const r = plan[i];
  return r < canon.length / 2 ? canon[r] : canon[plan[canon.length - 1 - r]] ^ 1;
}

type Pair = { i: number; j: number; level: number; weight: number };
/** Кого разводим: двое сильнейших региона — по половинам (важнее, п. 4.7.3.1.5); вышедшие из одной подгруппы — первый и второй по
 *  половинам, до четвёртого по четвертям, дальше по восьмым. */
function pairsOf(entries: BracketEntry[]): Pair[] {
  const out: Pair[] = [];
  const top = new Map<string, number[]>();
  entries.map((_, i) => i).sort((a, b) => entries[a].power - entries[b].power).forEach((i) => {
    const r = entries[i].region;
    if (r) top.set(r, [...(top.get(r) ?? []), i]);
  });
  for (const [i, j] of top.values()) if (j !== undefined) out.push({ i, j, level: 2, weight: 100 });
  entries.forEach((a, i) => entries.forEach((b, j) => {
    if (j <= i || a.pool === undefined || a.pool !== b.pool) return;
    const last = Math.max(a.row!, b.row!);
    out.push({ i, j, level: last < 2 ? 2 : last < 4 ? 4 : 8, weight: last < 2 ? 10 : 1 });
  }));
  return out;
}

const dice = (seed: number) => (n: number) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed / 4294967296) * n);
};

/** Расчёт одной жеребьёвки: места и цена расстановки. */
function solver(entries: BracketEntry[], pots: DrawPot[]) {
  const size = sizeOf(entries.length);
  const canon = canonicalSlots(size);
  const pairs = pairsOf(entries);
  const potOf = new Map(pots.flatMap((p) => p.players.map((i) => [i, p.players] as const)));
  const close = (plan: number[], p: Pair) => {
    const part = size / Math.min(p.level, size);
    return Math.floor(slotIn(plan, canon, p.i) / part) === Math.floor(slotIn(plan, canon, p.j) / part);
  };
  const cost = (plan: number[]) => pairs.reduce((n, p) => n + (close(plan, p) ? p.weight : 0), 0);
  /** Обмены внутри пачек, пока цена выше `goal`; `fixed` стоят. */
  const repair = (start: number[], fixed: Set<number>, goal: number, steps: number, seed = 1): number[] => {
    const roll = dice(seed);
    let plan = start;
    let now = cost(plan);
    let best = plan;
    let least = now;
    for (let step = 0; step < steps && least > goal; step++) {
      const bad = pairs.filter((p) => close(plan, p));
      const p = bad[roll(bad.length)];
      // Стоящие на последней пачке сдвигаются и вслед за соперником — тогда пробуем его.
      const movers = [p.i, p.j].flatMap((i) => (plan[i] < size / 2 ? [i] : [i, size - 1 - plan[i]])).filter((i) => !fixed.has(i) && potOf.get(i)!.length > 1);
      if (!movers.length) { if (bad.every((b) => fixed.has(b.i) && fixed.has(b.j))) break; continue; }
      const i = movers[roll(movers.length)];
      let next: number[][] = [];
      let cheap = Infinity;
      for (const j of potOf.get(i)!) {
        if (j === i || fixed.has(j)) continue;
        const swapped = [...plan];
        [swapped[i], swapped[j]] = [swapped[j], swapped[i]];
        const c = cost(swapped);
        if (c < cheap) { cheap = c; next = [swapped]; } else if (c === cheap) next.push(swapped);
      }
      if (!next.length || (cheap > now && roll(6))) continue;
      plan = next[roll(next.length)];
      now = cheap;
      if (now < least) { least = now; best = plan; }
    }
    return best;
  };
  return { size, canon, cost, repair };
}

const doneOf = (s: BracketDraw) => {
  const ids = new Set(s.picks.map((p) => p.id));
  return new Set(s.entries.flatMap((e, i) => (ids.has(e.id) ? [i] : [])));
};

/** План, где участник `i` — на месте `seat`, а остальных ещё можно развести не хуже; не выходит — `null`. */
function planWith(s: BracketDraw, k: ReturnType<typeof solver>, goal: number, done: Set<number>, i: number, seat: number): number[] | null {
  if (s.plan[i] === seat) return s.plan;
  const j = s.plan.indexOf(seat);
  const plan = [...s.plan];
  [plan[i], plan[j]] = [plan[j], plan[i]];
  if (k.cost(plan) <= goal) return plan;
  const next = k.repair(plan, new Set([...done, i]), goal, 60);
  return k.cost(next) <= goal ? next : null;
}

const seatAt = (s: BracketDraw, i: number, seat: number, plan: number[], by: BracketPick['by']): BracketDraw => ({ ...s, plan, picks: [...s.picks, { id: s.entries[i].id, seat, by }] });

/** Кому тянуть нечего — на местах: пачка без отметки — по силе, последний в пачке — на оставшемся. */
function settle(start: BracketDraw): BracketDraw {
  const k = solver(start.entries, start.pots);
  let s = start;
  for (let now = currentPot(s); now && (!now.pot.drawn || now.left.length === 1); now = currentPot(s)) {
    const [i] = now.left;
    const goal = k.cost(s.plan);
    const done = doneOf(s);
    const near = now.left.map((j) => s.plan[j]).sort((a, b) => Math.abs(a - i) - Math.abs(b - i) || a - b);
    for (const seat of near) {
      const plan = planWith(s, k, goal, done, i, seat);
      if (plan) { s = seatAt(s, i, seat, plan, 'seed'); break; }
    }
  }
  return s;
}

/** Начать. `entries` — по силе (у финала — первые места подгрупп, вторые, …); `places` — отмеченные пачки. */
export function openBracket(entries: BracketEntry[], o: { slots: (number | null)[]; places: readonly number[]; kind?: BracketDraw['kind'] }): BracketDraw {
  const all = entries.map((_, i) => i);
  const starts = [1, 2, ...TIERS].filter((p) => p <= entries.length);
  const pots = starts.map((place, n) => ({ place, drawn: o.places.includes(place), players: all.slice(place - 1, (starts[n + 1] ?? Infinity) - 1) }));
  const k = solver(entries, pots);
  let plan = all;
  for (let seed = 1; seed <= 6 && k.cost(plan) > 0; seed++) {
    const next = k.repair(all, new Set([0, 1]), 0, 400, seed);
    if (k.cost(next) < k.cost(plan)) plan = next;
  }
  return settle({ kind: o.kind ?? 'bracket', slots: o.slots, entries, pots, plan, picks: [] });
}

/** Места, которые сейчас может вытянуть участник `i`, и план за каждым. */
function cardsFor(s: BracketDraw, left: number[], i: number) {
  const k = solver(s.entries, s.pots);
  const goal = k.cost(s.plan);
  const done = doneOf(s);
  return left.flatMap((j) => {
    const plan = planWith(s, k, goal, done, i, s.plan[j]);
    return plan ? [{ seat: s.plan[j], plan }] : [];
  });
}

/** Сколько карт лежит перед каждым из пачки. */
export function bracketCards(s: BracketDraw): Map<string, number> {
  const now = currentPot(s);
  return new Map((now?.left ?? []).map((i) => [s.entries[i].id, cardsFor(s, now!.left, i).length]));
}

/** Игрок открыл карту; карты тасуются на каждый ход. `null` — он сейчас не тянет или такой карты нет. */
export function drawSeat(s: BracketDraw, playerId: string, card: number, by: 'tap' | 'auto', random: (n: number) => number): BracketDraw | null {
  const now = currentPot(s);
  const i = now?.left.find((k) => s.entries[k].id === playerId);
  if (!now || i === undefined) return null;
  const cards = cardsFor(s, now.left, i);
  for (let a = cards.length - 1; a > 0; a--) {
    const b = random(a + 1);
    [cards[a], cards[b]] = [cards[b], cards[a]];
  }
  const got = Number.isInteger(card) ? cards[card] : undefined;
  return got ? settle(seatAt(s, i, got.seat, got.plan, by)) : null;
}

export function drawSeats(start: BracketDraw, random: (n: number) => number): BracketDraw {
  let s = start;
  for (let now = currentPot(s); now; now = currentPot(s)) s = drawSeat(s, s.entries[now.left[0]].id, 0, 'auto', random)!;
  return s;
}

/** Сетка сверху вниз, как она стоит: номер позиции листа, участник (номер по силе) и «соперника не будет». */
export function seatedSlots(s: BracketDraw): { position: number; entry: number | null; bye: boolean }[] {
  const size = sizeOf(s.entries.length);
  const canon = canonicalSlots(size);
  const block = s.slots.length / size;
  const done = doneOf(s);
  const at = new Map([...done].map((i) => [slotIn(s.plan, canon, i), i]));
  return Array.from({ length: size }, (_, e) => {
    const rival = at.get(e ^ 1);
    // Полупустая сетка: места — крайние в своих частях листа, остальные позиции пусты.
    const position = s.slots[e * block + (e % 2 ? block - 1 : 0)];
    return { position: position ?? 0, entry: at.get(e) ?? null, bye: rival !== undefined && rival < size - s.entries.length };
  });
}

/** Позиция листа → участник (номер по силе). */
export const seatedAt = (s: BracketDraw): Map<number, number> =>
  new Map(seatedSlots(s).flatMap((v) => (v.entry === null ? [] : [[v.position, v.entry] as const])));
