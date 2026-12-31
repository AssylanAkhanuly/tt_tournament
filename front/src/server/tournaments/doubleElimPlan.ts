/* Сетки «до двух поражений» федерации: чистая часть ✳ (04.12.2026, ENGINE.md «Двойное выбывание»; тесты —
   `doubleElimPlan.test.ts`, по TDD). Без базы: какие встречи есть в сетке на 8, 12, 16, 24, 32 и 48, под какими
   номерами, кто в них играет и какие места даёт. Источник нумерации — книга федерации
   docs/refs/setki-minus2-8-48-2026-12-04.xlsx; тест сверяет план с её листами встреча за встречей.

   Как устроена сетка (так на всех листах):
   - верхняя сетка — олимпийская по позициям листа; номера — круг за кругом, сверху вниз; у сеток на 12, 24, 48
     в первом круге играют не все: позиции 1, 6, 7, 12, 13, … ждут во втором круге;
   - проигравший верхней падает в нижнюю. Первый круг нижней — проигравшие первого круга верхней между собой
     (у 12, 24, 48 — проигравшие первого и второго кругов навстречу: L1 — L8, L2 — L7, …). Дальше круги
     чередуются: победители нижней между собой и победители нижней против проигравших следующего круга
     верхней — в порядке, который задан листом (`drops` ниже: у каждой сетки свой);
   - **финала между победителями верхней и нижней нет**: финал верхней даёт 1-е и 2-е места, финал нижней —
     3-е и 4-е (у 16 финала нижней нет: победители двух её половин оба третьи, номер 28 на листе пропущен);
   - проигравшие каждого круга нижней разыгрывают свою полосу мест «за все места»: олимпийская между собой,
     проигравшие её кругов — места ниже; полосы идут от последнего круга нижней к первому. */

import type { GraphMatch } from './bracketGraph';

/** Вход встречи: позиция листа, победитель или проигравший встречи. */
export type Source = { seed: number } | { winner: number } | { loser: number };
export type Branch = 'upper' | 'lower' | 'places';

/** Встреча сетки по листу федерации: номер, входы сверху и снизу, места (если лист их пишет), ветвь. */
export type PlanMatch = { n: number; a: Source; b: Source; winnerPlace: number | null; loserPlace: number | null; branch: Branch };

export const DOUBLE_ELIMINATION_SIZES = [8, 12, 16, 24, 32, 48] as const;
export type DoubleEliminationSize = (typeof DOUBLE_ELIMINATION_SIZES)[number];

type Template = {
  /** Позиции листа в первой колонке сверху вниз; `null` — пустое место напротив позиции, которая ждёт во втором
      круге (длина — степень двойки). */
  slots: (number | null)[];
  /** Порядок, в котором проигравшие кругов верхней (со второго падающего) встречают победителей нижней:
      i-я встреча круга нижней — проигравший drops[k][i] против i-го победителя. Взят с листов как есть. */
  drops: number[][];
  /** Финала нижней нет: оба её победителя получают 3-е место (лист 16-2), номер финала пропущен. */
  sharedThird?: boolean;
  /** Номера встреч за места идут не вглубь каждой полосы, а ярусами по всем полосам сразу (лист 16-2). */
  placesByLevel?: boolean;
};

/** Позиции сетки с ожиданием во втором круге (12, 24, 48): шестёрками 1, —, 2, 3, 4, 5, —, 6. */
const sixes = (n: number) =>
  Array.from({ length: n / 6 }, (_, g) => [6 * g + 1, null, 6 * g + 2, 6 * g + 3, 6 * g + 4, 6 * g + 5, null, 6 * g + 6]).flat();
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

const TEMPLATES: Record<DoubleEliminationSize, Template> = {
  8: { slots: [1, 8, 5, 4, 3, 6, 7, 2], drops: [[6, 5]] },
  12: { slots: sixes(12), drops: [[9, 10]] },
  16: {
    slots: [1, 16, 9, 8, 5, 12, 13, 4, 3, 14, 11, 6, 7, 10, 15, 2],
    drops: [[12, 11, 10, 9], [13, 14]],
    sharedThird: true,
    placesByLevel: true,
  },
  24: { slots: sixes(24), drops: [[18, 17, 20, 19], [22, 21]] },
  32: { slots: range(1, 32), drops: [range(17, 24).reverse(), [26, 25, 28, 27], [30, 29]] },
  48: { slots: sixes(48), drops: [[36, 35, 34, 33, 37, 38, 39, 40], [44, 43, 41, 42], [45, 46]] },
};

/** Сетка федерации под число участников: наименьшая не меньше. Выбор сетки — **наше правило** (в книге его нет). */
export function doubleEliminationSize(entries: number): DoubleEliminationSize {
  if (entries < 2) throw new Error('Нужно минимум 2 участника.');
  const size = DOUBLE_ELIMINATION_SIZES.find((s) => s >= entries);
  if (!size) throw new Error(`Сетки «до двух поражений» больше чем на 48 участников у федерации нет (участников ${entries}).`);
  return size;
}

const W = (n: number): Source => ({ winner: n });
const L = (n: number): Source => ({ loser: n });

/** План сетки «до двух поражений» на `size` позиций — по листам федерации. */
export function doubleEliminationPlan(size: number, o: SheetOptions = FULL): PlanMatch[] {
  const tpl = TEMPLATES[size as DoubleEliminationSize];
  if (!tpl) throw new Error(`Сетки «до двух поражений» на ${size} у федерации нет: есть ${DOUBLE_ELIMINATION_SIZES.join(', ')}.`);
  const out: PlanMatch[] = [];
  let next = 1;
  const add = (a: Source, b: Source, branch: Branch): PlanMatch => {
    const m: PlanMatch = { n: next++, a, b, winnerPlace: null, loserPlace: null, branch };
    out.push(m);
    return m;
  };

  // Верхняя сетка: круг за кругом; пустое место первого круга — не встреча, позиция идёт дальше сама.
  const upper: number[][] = [];
  let line: Source[] = [];
  const first: number[] = [];
  for (let i = 0; i < tpl.slots.length; i += 2) {
    const [x, y] = [tpl.slots[i], tpl.slots[i + 1]];
    if (x === null || y === null) line.push({ seed: (x ?? y)! });
    else { const m = add({ seed: x }, { seed: y }, 'upper'); first.push(m.n); line.push(W(m.n)); }
  }
  upper.push(first);
  while (line.length > 1) {
    const round: number[] = [];
    const won: Source[] = [];
    for (let i = 0; i < line.length; i += 2) { const m = add(line[i], line[i + 1], 'upper'); round.push(m.n); won.push(W(m.n)); }
    upper.push(round);
    line = won;
  }
  const upperFinal = out[out.length - 1];
  upperFinal.winnerPlace = 1;
  upperFinal.loserPlace = 2;

  // Нижняя сетка. Первый круг: проигравшие первого круга верхней парами; если в первом круге играли не все
  // (12, 24, 48), — проигравшие первого и второго кругов навстречу друг другу.
  const lowerRounds: PlanMatch[][] = [];
  const byes = tpl.slots.includes(null);
  const r1 = upper[0];
  const lr1 = byes
    ? r1.map((n, i) => add(L(n), L(upper[1][upper[1].length - 1 - i]), 'lower'))
    : range(0, r1.length / 2 - 1).map((i) => add(L(r1[2 * i]), L(r1[2 * i + 1]), 'lower'));
  lowerRounds.push(lr1);
  let alive: Source[] = lr1.map((m) => W(m.n));
  let dropRound = byes ? 2 : 1; // следующий круг верхней, чьи проигравшие падают
  const drops = [...tpl.drops];
  while (dropRound < upper.length - 1) {
    const losers = upper[dropRound];
    if (alive.length === losers.length) {
      const order = drops.shift();
      if (!order || [...order].sort((p, q) => p - q).join() !== [...losers].sort((p, q) => p - q).join()) {
        throw new Error(`Порядок падения ${order} не совпадает с кругом верхней ${losers}.`);
      }
      const round = alive.map((s, i) => add(L(order[i]), s, 'lower'));
      lowerRounds.push(round);
      alive = round.map((m) => W(m.n));
      dropRound += 1;
    } else {
      const round = range(0, alive.length / 2 - 1).map((i) => add(alive[2 * i], alive[2 * i + 1], 'lower'));
      lowerRounds.push(round);
      alive = round.map((m) => W(m.n));
    }
  }
  if (drops.length) throw new Error(`Лишний порядок падения: ${drops}.`);
  let place: number;
  if (tpl.sharedThird) {
    for (const m of lowerRounds[lowerRounds.length - 1]) m.winnerPlace = 3;
    next += 1; // номер финала нижней на листе пропущен
    place = 5;
  } else {
    const final = add(alive[0], alive[1], 'lower');
    final.winnerPlace = 3;
    final.loserPlace = 4;
    lowerRounds.push([final]);
    place = 5;
  }

  // Встречи за места: проигравшие каждого круга нижней — своя полоса, от последнего круга к первому.
  const bands: { losers: Source[]; from: number }[] = [];
  for (let r = lowerRounds.length - (tpl.sharedThird ? 1 : 2); r >= 0; r--) {
    const losers = lowerRounds[r].map((m) => L(m.n));
    bands.push({ losers, from: place });
    place += losers.length;
  }
  if (tpl.placesByLevel) {
    let level = bands;
    while (level.length) {
      const deeper: typeof bands = [];
      for (const b of level) deeper.push(...playBand(b.losers, b.from, add));
      level = deeper;
    }
  } else {
    const deep = (b: { losers: Source[]; from: number }) => { for (const sub of playBand(b.losers, b.from, add)) deep(sub); };
    bands.forEach(deep);
  }
  return trim(out, o);
}

/** Олимпийская внутри полосы мест: финал даёт `from` и `from + 1`; возвращает полосы проигравших её кругов (от
    позднего к раннему) — их играют следом. `branch` — ветвь встреч самой полосы (у сетки 32-1 первая полоса —
    основная сетка, `upper`). */
function playBand(losers: Source[], from: number, add: (a: Source, b: Source, branch: Branch) => PlanMatch, branch: Branch = 'places') {
  const rounds: PlanMatch[][] = [];
  let line = losers;
  while (line.length > 1) {
    const round = range(0, line.length / 2 - 1).map((i) => add(line[2 * i], line[2 * i + 1], branch));
    rounds.push(round);
    line = round.map((m) => W(m.n));
  }
  const final = rounds[rounds.length - 1][0];
  final.winnerPlace = from;
  final.loserPlace = from + 1;
  const subs: { losers: Source[]; from: number }[] = [];
  for (let r = rounds.length - 2; r >= 0; r--) {
    const count = rounds[r].length;
    subs.push({ losers: rounds[r].map((m) => L(m.n)), from: from + count });
  }
  return subs;
}

// ── До одного поражения с розыгрышем мест (лист «32-1») ──────────────

/* Сетка «до одного поражения с розыгрышем мест» ✳ (07.12.2026, решение владельца продукта: «форматы — ровно как в
   книге»; тест — `singleElimPlan.test.ts`). В книге она одна — лист «32-1», на 32 позиции, 80 встреч: олимпийская
   по позициям 1…32 подряд (встречи 1…31 — круг за кругом, финал 31 — 1-е и 2-е места), проигравшие каждого круга
   разыгрывают свою полосу мест той же олимпийской — от поздних кругов к ранним: полуфиналов — 3–4 (встреча 32),
   четвертьфиналов — 5–8, второго круга — 9–16, первого — 17–32; внутри полосы — так же вглубь. Это ровно полоса
   мест сеток «до двух поражений» (`playBand`), поставленная на всю сетку. Других размеров в книге нет. */
export const SINGLE_ELIMINATION_SIZE = 32;

/** Форматы, сетка которых — лист книги федерации: «до одного поражения» (32-1) и «до двух поражений» (8…48-2) и ✳ (30.12.2026) «Подгруппы и финал» из тех же листов (`poolsPlan.ts`).
    У них общий путь: план по листу → граф → расписание, номера встреч — номера листа. */
export const SHEET_FORMATS = ['single_elimination', 'double_elimination', 'pools'] as const;
export const isSheetFormat = (format: string | null | undefined) => (SHEET_FORMATS as readonly string[]).includes(format ?? '');
/** Встречи — с листа: у них записаны места (`placeLo`). У «олимпийской» сетки, заведённой до 07.12.2026, формат тот же,
    а мест во встречах нет — её места считаются по кругу вылета ✳ (12.12.2026: у таких турниров пропали «Результаты»). */
export const isSheetBracket = (format: string | null | undefined, rows: { placeLo: number | null }[]) => (isSheetFormat(format) || format === 'group_playoff') && rows.some((m) => m.placeLo !== null);
/** В сетке есть нижняя (проигравшие верхней играют дальше за 3-е место) — только у «до двух поражений». */
export const hasLowerBracket = (t: { format: string; finalFormat: string }) => (t.format === 'pools' || t.format === 'group_playoff' ? t.finalFormat : t.format) === 'double_elimination';

/** Настройки листа ✳ (30.12.2026, протокол чемпионата РК): играть ли матч за 3-е место и места ниже. По умолчанию — всё, как в
    книге; без матча третьих двое, без мест выбывшие в одном круге делят верхнее место своей полосы. */
export type SheetOptions = { third: boolean; places: boolean };
const FULL: SheetOptions = { third: true, places: true };

/** План сетки формата под число участников; участников больше, чем позиций листа, — ошибка с числами. */
export function sheetPlan(format: string, entries: number, o: SheetOptions = FULL): PlanMatch[] {
  return format === 'single_elimination' ? olympicPlan(singleEliminationSize(entries), o) : doubleEliminationPlan(doubleEliminationSize(entries), o);
}

/** Участников больше, чем позиций листа, — сетки нет; меньше — позиции сверх числа участников пусты (как у сеток
    «до двух поражений»; правило пустых позиций — **наше**, в книге его нет). */
export function singleEliminationSize(entries: number): number {
  if (entries < 2) throw new Error('Нужно минимум 2 участника.');
  if (entries > SINGLE_ELIMINATION_SIZE) throw new Error(`Сетка «до одного поражения» у федерации — на ${SINGLE_ELIMINATION_SIZE} участника (участников ${entries}).`);
  return SINGLE_ELIMINATION_SIZE;
}

/** План сетки «32-1» по листу федерации. */
export const singleEliminationPlan = () => olympicPlan(SINGLE_ELIMINATION_SIZE);

/** Олимпийская на `size` позиций с розыгрышем мест; `from` — с какого места (сетка за 9–16 начинается с девятого). */
export function olympicPlan(size: number, o: SheetOptions = FULL, from = 1): PlanMatch[] {
  const out: PlanMatch[] = [];
  let next = 1;
  const add = (a: Source, b: Source, branch: Branch): PlanMatch => {
    const m: PlanMatch = { n: next++, a, b, winnerPlace: null, loserPlace: null, branch };
    out.push(m);
    return m;
  };
  const deep = (b: { losers: Source[]; from: number }) => { for (const sub of playBand(b.losers, b.from, add)) deep(sub); };
  playBand(range(1, size).map((seed) => ({ seed })), from, add, 'upper').forEach(deep);
  return trim(out, o, from);
}

/** Позиции листа «до двух поражений» сверху вниз; `null` — пустое место напротив того, кто ждёт во втором круге. */
export const slotsOf = (size: number) => TEMPLATES[size as DoubleEliminationSize].slots;

const trim = (plan: PlanMatch[], o: SheetOptions, from = 1): PlanMatch[] => {
  if (o.third && o.places) return plan;
  const spans = placesOf(plan);
  return cutPlan(plan, (n) => {
    const lo = spans.get(n)![0] - from + 1;
    return lo >= 5 ? !o.places : lo === 3 && spans.get(n)![1] - from + 1 === 4 && !o.third;
  });
};

/** Убрать из плана встречи, которые не играются: кто должен был в них прийти, получает верхнее место их полосы. */
export function cutPlan(plan: PlanMatch[], gone: (n: number) => boolean): PlanMatch[] {
  const spans = placesOf(plan);
  const to = new Map<string, number>();
  for (const m of plan) {
    if (!gone(m.n)) continue;
    for (const s of [m.a, m.b]) {
      if ('winner' in s) to.set('W' + s.winner, spans.get(m.n)![0]);
      if ('loser' in s) to.set('L' + s.loser, spans.get(m.n)![0]);
    }
  }
  return plan.filter((m) => !gone(m.n)).map((m) => ({ ...m, winnerPlace: to.get('W' + m.n) ?? m.winnerPlace, loserPlace: to.get('L' + m.n) ?? m.loserPlace }));
}

const outputsOf = (plan: PlanMatch[]) => {
  const winnerTo = new Map<number, [number, 1 | 2]>();
  const loserTo = new Map<number, [number, 1 | 2]>();
  for (const m of plan) {
    ([[m.a, 1], [m.b, 2]] as const).forEach(([s, slot]) => {
      if ('winner' in s) winnerTo.set(s.winner, [m.n, slot]);
      if ('loser' in s) loserTo.set(s.loser, [m.n, slot]);
    });
  }
  return { winnerTo, loserTo };
};

/** Какие места ещё можно получить из встречи: лучшее и худшее. */
export function placesOf(plan: PlanMatch[]): Map<number, [number, number]> {
  const by = new Map(plan.map((m) => [m.n, m]));
  const { winnerTo, loserTo } = outputsOf(plan);
  const span = new Map<number, [number, number]>();
  const of = (n: number): [number, number] => {
    const known = span.get(n);
    if (known) return known;
    const m = by.get(n)!;
    const w = m.winnerPlace !== null ? [m.winnerPlace, m.winnerPlace] : of(winnerTo.get(n)![0]);
    const l = m.loserPlace !== null ? [m.loserPlace, m.loserPlace] : of(loserTo.get(n)![0]);
    const got: [number, number] = [Math.min(w[0], l[0]), Math.max(w[1], l[1])];
    span.set(n, got);
    return got;
  };
  for (const m of plan) of(m.n);
  return span;
}

// ── Граф для базы ────────────────────────────────────────────────────

/** План → строки сетки (круг — длина самого длинного пути до встречи). `player(k)` — кто стоит на позиции листа k (`null` — пустая позиция, проход). Победитель
    встречи без продолжения получает `placeLo`, проигравший без продолжения — `placeHi` (проверено тестом). */
export function planGraph(plan: PlanMatch[], player: (position: number) => string | null): GraphMatch[] {
  const by = new Map(plan.map((m) => [m.n, m]));
  const { winnerTo, loserTo } = outputsOf(plan);
  const spans = placesOf(plan);
  const depth = new Map<number, number>();
  const roundOf = (n: number): number => {
    const known = depth.get(n);
    if (known !== undefined) return known;
    const m = by.get(n)!;
    const feed = [m.a, m.b].map((s) => ('winner' in s ? roundOf(s.winner) : 'loser' in s ? roundOf(s.loser) : 0));
    const r = Math.max(...feed) + 1;
    depth.set(n, r);
    return r;
  };
  const seat = (s: Source) => ('seed' in s ? player(s.seed) : null);
  return plan.map((m) => {
    const [placeLo, placeHi] = spans.get(m.n)!;
    return {
      number: m.n, round: roundOf(m.n), players: [seat(m.a), seat(m.b)],
      winnerTo: winnerTo.get(m.n) ?? null, loserTo: loserTo.get(m.n) ?? null, placeLo, placeHi,
    };
  });
}
