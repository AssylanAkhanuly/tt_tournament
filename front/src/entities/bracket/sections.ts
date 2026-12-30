import type { Section, SectionMatch } from '@/server/tournaments/bracketGraph';

/* Раскладка сетки «до двух поражений» по разделам ✳ (04.12.2026, ENGINE.md «Двойное выбывание»; тест —
   `sections.test.ts`). Общая для кабинета (`widgets/bracket/SectionBracket`) и сайта (`views/landing/SiteBracket`).

   Раздел — верхняя сетка, нижняя, встречи за места. Внутри раздела встречи, связанные линией победителя, — одно
   дерево; у встреч за места деревьев много (полоса мест у каждого своя). Колонка встречи — сколько встреч её
   дерева до неё по линии победителя; первая колонка — по номеру сверху вниз, дальше встреча стоит посередине
   тех, чьих победителей принимает (в нижней сетке, где второй вход — проигравший верхней, — вровень с
   единственным). Положение `y` — в строках: центр первой встречи — 0,5. Пустые встречи (`hidden`: проход без
   соперника, места, куда никто не пришёл ✳ 07.12.2026) не рисуются, но круг считают — см. ниже. */

/** Подгруппы листа «Подгруппы и финал» ✳ (30.12.2026): смотрят по одной, номера встреч у каждой свои. `null` — финал. */
export const poolsOf = (matches: { pool: number | null }[]) => [...new Set(matches.flatMap((m) => (m.pool === null ? [] : [m.pool])))].sort((a, b) => a - b);
export const POOL_FINAL = 'final';
/** Что показать первым: финал, если в нём уже есть кто-то, иначе первая подгруппа. */
export const firstPool = <P>(matches: SectionMatch<P>[]) =>
  matches.some((m) => m.pool === null && (m.a.player || m.b.player)) ? POOL_FINAL : String(poolsOf(matches)[0]);
export const poolLabel = (id: string) => (id === POOL_FINAL ? 'Финал' : 'Подгруппа ' + id);
export const poolChoices = (matches: { pool: number | null }[]) => [
  ...[POOL_FINAL, ...poolsOf(matches).map(String)].map((id) => ({ id, label: poolLabel(id) })),
];
export const ofPool = <M extends { pool: number | null }>(matches: M[], id: string) => matches.filter((m) => (id === POOL_FINAL ? m.pool === null : String(m.pool) === id));

export type SectionCell<P> = { match: SectionMatch<P>; col: number; y: number };
export type SectionTree<P> = { cells: SectionCell<P>[]; links: [number, number][]; rows: number; cols: number; placeLo: number; placeHi: number };
export type SectionLayout<P> = { section: Section; trees: SectionTree<P>[] };

const ORDER: Section[] = ['upper', 'lower', 'places'];

export function layoutSections<P>(matches: SectionMatch<P>[], hidden: (m: SectionMatch<P>) => boolean = () => false): SectionLayout<P>[] {
  const out: SectionLayout<P>[] = [];
  for (const section of ORDER) {
    const list = matches.filter((m) => m.section === section).sort((a, b) => a.number - b.number);
    if (!list.length) continue;
    const here = new Set(list.map((m) => m.number));
    const feeders = new Map<number, number[]>(list.map((m) => [
      m.number,
      [m.a.from, m.b.from].flatMap((f) => (f && f.pool === undefined && 'winner' in f && here.has(f.winner) ? [f.winner] : [])),
    ]));
    const shown = new Set(list.filter((m) => !hidden(m)).map((m) => m.number));
    const visibleFeeders = (n: number) => feeders.get(n)!.filter((f) => shown.has(f));
    // Деревья — по линиям победителя.
    const root = new Map<number, number>(list.map((m) => [m.number, m.number]));
    const find = (n: number): number => (root.get(n) === n ? n : find(root.get(n)!));
    for (const [n, fs] of feeders) for (const f of fs) root.set(find(f), find(n));
    const trees = new Map<number, SectionMatch<P>[]>();
    for (const m of list) trees.set(find(m.number), [...(trees.get(find(m.number)) ?? []), m]);

    const layouts: SectionTree<P>[] = [];
    for (const members of trees.values()) {
      const visible = members.filter((m) => shown.has(m.number));
      if (!visible.length) continue;
      // Колонка — круг по всему дереву, с пустыми встречами: проход без соперника не переносит встречу в чужой
      // круг; пустой первый круг целиком сдвигает колонки влево.
      const depth = new Map<number, number>();
      const depthOf = (n: number): number => {
        if (!depth.has(n)) depth.set(n, feeders.get(n)!.length ? Math.max(...feeders.get(n)!.map(depthOf)) + 1 : 0);
        return depth.get(n)!;
      };
      const shift = Math.min(...visible.map((m) => depthOf(m.number)));
      // Строки — листья (встречи без показанных подающих) сверху вниз по сетке: обход от последней встречи дерева,
      // сторона «а» раньше «б»; дальше встреча — посередине тех, чьих победителей принимает.
      const top = members.find((m) => !members.some((o) => feeders.get(o.number)!.includes(m.number)))!;
      const y = new Map<number, number>();
      let leaf = 0;
      const walk = (n: number) => {
        const fs = feeders.get(n)!;
        fs.forEach(walk);
        if (!shown.has(n)) return;
        const vs = visibleFeeders(n);
        y.set(n, vs.length ? vs.reduce((sum, f) => sum + y.get(f)!, 0) / vs.length : leaf++ + 0.5);
      };
      walk(top.number);
      const cells = visible.map((m) => ({ match: m, col: depthOf(m.number) - shift, y: y.get(m.number)! }));
      layouts.push({
        cells,
        links: visible.flatMap((m) => visibleFeeders(m.number).map((f) => [f, m.number] as [number, number])),
        rows: leaf,
        cols: Math.max(...cells.map((c) => c.col)) + 1,
        placeLo: Math.min(...visible.map((m) => m.placeLo)),
        placeHi: Math.max(...visible.map((m) => m.placeHi)),
      });
    }
    if (layouts.length) out.push({ section, trees: layouts });
  }
  return out;
}
