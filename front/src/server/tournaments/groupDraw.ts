import { snakeSeat } from './snake';

/* Жеребьёвка групп — чистая часть, без базы ✳ (30.12.2026; Правила ОО «ФНТ РК» 2026, п. 4.7.2; ENGINE.md «Жеребьёвка групп»).

   Участники стоят по силе. Место в группе — ряд: первый ряд — сильнейшие, по одному в группу. Ряд без отметки встаёт «змейкой»,
   отмеченный — тянет («модифицированная змейка», п. 4.7.2.3): ряд делится на корзины по `pot` человек, корзина тянет те группы,
   куда змейка поставила бы её саму. Без рейтинга тянут последними на все свободные места (п. 4.7.2.4).

   Земляки — в разных группах, и это важнее змейки (п. 4.7.2.5–4.7.2.6). Для этого в состоянии лежит `plan` — расстановка всех, где
   земляков развели. Карту предлагаем, только если после неё план удаётся перестроить не хуже; вытянули — план перестроен. Смотреть
   лишь на ближайший ряд мало: тогда последним рядам в каждом десятом турнире не хватало группы без земляка. */

/** Отметка «без рейтинга» в списке мест. */
export const UNRATED = 0;
export const DRAW_POTS = [4, 8, 16, 0] as const;

/** `weight` — цена встречи земляков; ставит `openDraw`. */
export type DrawEntry = { id: string; region: string; rated: boolean; weight?: number };
export type DrawPick = { id: string; group: number; by: 'seed' | 'tap' | 'auto' };
/** Корзина: `place` — место в группе, 0 — без рейтинга; `players` — номера участников по силе. */
export type DrawPot = { place: number; drawn: boolean; players: number[] };
export type DrawState = { groups: number; entries: DrawEntry[]; pots: DrawPot[]; plan: number[]; picks: DrawPick[] };

const OPEN = ''; // регион не указан — земляков нет

/** Регион, где людей больше, чем групп, целиком не развести, и правило не о нём (п. 4.7.2.5). Его всё равно раскладываем пошире, но
 *  встреча там в сто раз дешевле: места тем, кого правило касается, он не занимает. */
const weighed = (entries: DrawEntry[], groups: number): DrawEntry[] => {
  const size = new Map<string, number>();
  for (const e of entries) size.set(e.region, (size.get(e.region) ?? 0) + 1);
  return entries.map((e) => ({ ...e, weight: e.region === OPEN ? 0 : size.get(e.region)! > groups ? 1 : 100 }));
};

/** Предсказуемая случайность: одна и та же расстановка перестраивается одинаково. */
const dice = (seed: number) => (n: number) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed / 4294967296) * n);
};

/** Цена расстановки: встречи земляков в одной группе с весом региона. */
export function clashes(entries: DrawEntry[], plan: number[]): number {
  const seen = new Set<string>();
  let n = 0;
  entries.forEach((e, i) => {
    if (e.region === OPEN) return;
    const key = plan[i] + '|' + e.region;
    if (seen.has(key)) n += e.weight ?? 1;
    seen.add(key);
  });
  return n;
}

/** Развести земляков обменами внутри корзин, не трогая `fixed`; останавливается на `goal` встреч или по `steps`. */
function repair(entries: DrawEntry[], start: number[], pots: number[][], fixed: Set<number>, goal: number, steps: number, seed = 1): number[] {
  const roll = dice(seed);
  const plan = [...start];
  const potOf = new Map(pots.flatMap((p) => p.map((i) => [i, p] as const)));
  const at = new Map<string, number>();
  const n = (r: string, g: number) => (r === OPEN ? 0 : at.get(g + '|' + r) ?? 0);
  const put = (r: string, g: number, d: number) => { if (r !== OPEN) at.set(g + '|' + r, n(r, g) + d); };
  entries.forEach((e, i) => put(e.region, plan[i], 1));
  let now = clashes(entries, plan);
  let best = [...plan];
  let least = now;
  for (let step = 0; step < steps && least > goal; step++) {
    // Кому стать на место того, с кем он сошёлся: любой, кого ещё можно двигать, а изредка — случайный, чтобы не застрять.
    const stuck = [...potOf.keys()].filter((i) => !fixed.has(i) && (n(entries[i].region, plan[i]) > 1 || roll(40) === 0));
    if (!stuck.length) continue;
    const i = stuck[roll(stuck.length)];
    const { region: a, weight: wa = 1 } = entries[i];
    let gain = Infinity;
    let with_: number[] = [];
    for (const j of potOf.get(i)!) {
      const { region: b, weight: wb = 1 } = entries[j];
      if (j === i || fixed.has(j) || plan[i] === plan[j] || a === b) continue;
      const d = (a === OPEN ? 0 : wa * (Number(n(a, plan[j]) > 0) - Number(n(a, plan[i]) > 1))) + (b === OPEN ? 0 : wb * (Number(n(b, plan[i]) > 0) - Number(n(b, plan[j]) > 1)));
      if (d < gain) { gain = d; with_ = [j]; } else if (d === gain) with_.push(j);
    }
    if (!with_.length || (gain > 0 && roll(8))) continue;
    const j = with_[roll(with_.length)];
    const b = entries[j].region;
    put(a, plan[i], -1); put(b, plan[j], -1);
    [plan[i], plan[j]] = [plan[j], plan[i]];
    put(a, plan[i], 1); put(b, plan[j], 1);
    now += gain;
    if (now < least) { least = now; best = [...plan]; }
  }
  return best;
}

const chunks = <T,>(list: T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Начать: корзины, расстановка без земляков и все, кому тянуть нечего, — на местах. */
export function openDraw(list: DrawEntry[], o: { groups: number; places: number[]; pot: number }): DrawState {
  const entries = weighed(list, o.groups);
  const first = o.places.includes(UNRATED) ? entries.findIndex((e) => !e.rated) : -1;
  const ranked = first === -1 ? entries.length : first;
  const all = entries.map((_, i) => i);
  const snake = all.map((i) => snakeSeat(i, o.groups));
  const rows: DrawPot[] = chunks(all.slice(0, ranked), o.groups).map((players, r) => ({ place: r + 1, drawn: o.places.includes(r + 1), players }));
  const tail: DrawPot[] = ranked < all.length ? [{ place: UNRATED, drawn: true, players: all.slice(ranked) }] : [];
  // Первый ряд — сильнейшие: они стоят, где стоят.
  const fixed = new Set(rows[0]?.players ?? []);
  const solve = (pots: DrawPot[], goal: number) => {
    let best = snake;
    for (let seed = 1; seed <= 6 && clashes(entries, best) > goal; seed++) {
      const next = repair(entries, snake, pots.map((p) => p.players), fixed, goal, 1500, seed);
      if (clashes(entries, next) < clashes(entries, best)) best = next;
    }
    return best;
  };
  const split = (whole: Set<number>) => [
    ...rows.flatMap((r) => (r.drawn && !whole.has(r.place) ? chunks(r.players, o.pot || r.players.length).map((players) => ({ ...r, players })) : [r])), ...tail,
  ];
  // Внутри корзин земляков не развести — ряд тянет целиком: это и есть «следующая или предыдущая группа» п. 4.7.2.5.
  const whole = new Set<number>();
  let pots = split(whole);
  let plan = solve(pots, 0);
  // Ради большого региона корзину не расширяем: её размер выбрал судья.
  const covered = (p: number[]) => Math.floor(clashes(entries, p) / 100);
  if (covered(plan) > 0) {
    const goal = covered(solve(split(new Set(rows.map((r) => r.place))), 0));
    for (const r of rows.filter((x) => x.drawn && o.pot && x.players.length > o.pot)) {
      if (covered(plan) <= goal) break;
      whole.add(r.place);
      pots = split(whole);
      plan = solve(pots, 0);
    }
  }
  return settle({ groups: o.groups, entries, pots, plan, picks: [] });
}

/** Корзина, на которой остановились, и кто в ней ещё не тянул; `null` — все на местах. */
export function currentPot(s: { entries: { id: string }[]; pots: DrawPot[]; picks: { id: string }[] }): { pot: DrawPot; left: number[] } | null {
  const done = new Set(s.picks.map((p) => p.id));
  for (const pot of s.pots) {
    const left = pot.players.filter((i) => !done.has(s.entries[i].id));
    if (left.length) return { pot, left };
  }
  return null;
}

/** План, где участник `i` — в группе `g`, а земляков сошлось не больше прежнего; не выходит — `null`. */
function planWith(s: DrawState, left: number[], i: number, g: number): number[] | null {
  if (s.plan[i] === g) return s.plan;
  const j = left.find((k) => s.plan[k] === g);
  if (j === undefined) return null;
  const plan = [...s.plan];
  [plan[i], plan[j]] = [plan[j], plan[i]];
  const goal = clashes(s.entries, s.plan);
  if (clashes(s.entries, plan) <= goal) return plan;
  const done = new Set(s.picks.map((p) => p.id));
  const fixed = new Set([i, ...s.entries.flatMap((e, k) => (done.has(e.id) ? [k] : []))]);
  const fixedPlan = repair(s.entries, plan, s.pots.map((p) => p.players), fixed, goal, 150);
  return clashes(s.entries, fixedPlan) <= goal ? fixedPlan : null;
}

/** Карты перед участником: группа на карту и план, который за ней стоит. */
function cardsFor(s: DrawState, left: number[], i: number): { group: number; plan: number[] }[] {
  const plans = new Map([...new Set(left.map((k) => s.plan[k]))].map((g) => [g, planWith(s, left, i, g)]));
  return left.flatMap((k) => (plans.get(s.plan[k]) ? [{ group: s.plan[k], plan: plans.get(s.plan[k])! }] : []));
}

const seatAt = (s: DrawState, i: number, group: number, plan: number[], by: DrawPick['by']): DrawState => ({ ...s, plan, picks: [...s.picks, { id: s.entries[i].id, group, by }] });

/** Поставить всех, кому тянуть нечего: ряды без отметки — «змейкой» (земляк — в ближайшую группу), последнего в корзине — на
 *  оставшееся место. */
export function settle(start: DrawState): DrawState {
  let s = start;
  for (let now = currentPot(s); now && (!now.pot.drawn || now.left.length === 1); now = currentPot(s)) {
    const [i] = now.left;
    const want = snakeSeat(i, s.groups);
    const near = [...new Set(now.left.map((k) => s.plan[k]))].sort((a, b) => Math.abs(a - want) - Math.abs(b - want) || b - a);
    for (const g of near) {
      const plan = planWith(s, now.left, i, g);
      if (plan) { s = seatAt(s, i, g, plan, 'seed'); break; }
    }
  }
  return s;
}

/** Сколько карт лежит перед каждым из корзины. Земляки видят одно и то же — считаем один раз. */
export function cardCounts(s: DrawState): Map<string, number> {
  const now = currentPot(s);
  const seen = new Map<string, number>();
  return new Map((now?.left ?? []).map((i) => {
    const e = s.entries[i];
    if (!seen.has(e.region)) seen.set(e.region, cardsFor(s, now!.left, i).length);
    return [e.id, seen.get(e.region)!];
  }));
}

/** Игрок открыл карту. Карты тасуются на каждый ход, поэтому какие не легли на стол, следующему ничего не говорит.
 *  `random(n)` — целое 0 … n − 1. `null` — этот игрок сейчас не тянет или такой карты нет. */
export function draw(s: DrawState, playerId: string, card: number, by: 'tap' | 'auto', random: (n: number) => number): DrawState | null {
  const now = currentPot(s);
  const i = now?.left.find((k) => s.entries[k].id === playerId);
  if (!now || i === undefined) return null;
  const cards = cardsFor(s, now.left, i);
  for (let a = cards.length - 1; a > 0; a--) {
    const b = random(a + 1);
    [cards[a], cards[b]] = [cards[b], cards[a]];
  }
  const got = Number.isInteger(card) ? cards[card] : undefined;
  return got ? settle(seatAt(s, i, got.group, got.plan, by)) : null;
}

/** Дотянуть за всех оставшихся. */
export function drawRest(start: DrawState, random: (n: number) => number): DrawState {
  let s = start;
  for (let now = currentPot(s); now; now = currentPot(s)) s = draw(s, s.entries[now.left[0]].id, 0, 'auto', random)!;
  return s;
}

/** Группы: внутри — по силе. */
export const drawnGroups = (s: DrawState): string[][] => {
  const at = new Map(s.picks.map((p) => [p.id, p.group]));
  return Array.from({ length: s.groups }, (_, g) => s.entries.filter((e) => at.get(e.id) === g).map((e) => e.id));
};
