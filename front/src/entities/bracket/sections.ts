import type { Section, SectionMatch } from '@/server/tournaments/bracketGraph';

/* Раскладка сетки «до двух поражений» по разделам ✳ (04.12.2026, ENGINE.md «Двойное выбывание»; тест —
   `sections.test.ts`). Общая для кабинета (`widgets/bracket/SectionBracket`) и сайта (`views/landing/SiteBracket`).

   Раздел — верхняя сетка, нижняя, встречи за места. Внутри раздела встречи, связанные линией победителя, — одно
   дерево; у встреч за места деревьев много (полоса мест у каждого своя). Колонка встречи — сколько встреч её
   дерева до неё по линии победителя; первая колонка — по номеру сверху вниз, дальше встреча стоит посередине
   тех, чьих победителей принимает (в нижней сетке, где второй вход — проигравший верхней, — вровень с
   единственным). Положение `y` — в строках: центр первой встречи — 0,5. */

export type SectionCell<P> = { match: SectionMatch<P>; col: number; y: number };
export type SectionTree<P> = { cells: SectionCell<P>[]; links: [number, number][]; rows: number; cols: number; placeLo: number; placeHi: number };
export type SectionLayout<P> = { section: Section; trees: SectionTree<P>[] };

const ORDER: Section[] = ['upper', 'lower', 'places'];

export function layoutSections<P>(matches: SectionMatch<P>[]): SectionLayout<P>[] {
  const out: SectionLayout<P>[] = [];
  for (const section of ORDER) {
    const list = matches.filter((m) => m.section === section).sort((a, b) => a.number - b.number);
    if (!list.length) continue;
    const here = new Set(list.map((m) => m.number));
    const feeders = new Map<number, number[]>(list.map((m) => [
      m.number,
      [m.a.from, m.b.from].flatMap((f) => (f && 'winner' in f && here.has(f.winner) ? [f.winner] : [])),
    ]));
    // Деревья — по линиям победителя.
    const root = new Map<number, number>(list.map((m) => [m.number, m.number]));
    const find = (n: number): number => (root.get(n) === n ? n : find(root.get(n)!));
    for (const [n, fs] of feeders) for (const f of fs) root.set(find(f), find(n));
    const trees = new Map<number, SectionMatch<P>[]>();
    for (const m of list) trees.set(find(m.number), [...(trees.get(find(m.number)) ?? []), m]);

    const layouts: SectionTree<P>[] = [];
    for (const members of trees.values()) {
      const col = new Map<number, number>();
      const y = new Map<number, number>();
      const colOf = (n: number): number => {
        if (!col.has(n)) col.set(n, feeders.get(n)!.length ? Math.max(...feeders.get(n)!.map(colOf)) + 1 : 0);
        return col.get(n)!;
      };
      members.forEach((m) => colOf(m.number));
      members.filter((m) => col.get(m.number) === 0).forEach((m, i) => y.set(m.number, i + 0.5));
      const yOf = (n: number): number => {
        if (!y.has(n)) {
          const fs = feeders.get(n)!;
          y.set(n, fs.reduce((sum, f) => sum + yOf(f), 0) / fs.length);
        }
        return y.get(n)!;
      };
      const cells = members.map((m) => ({ match: m, col: col.get(m.number)!, y: yOf(m.number) }));
      layouts.push({
        cells,
        links: members.flatMap((m) => feeders.get(m.number)!.map((f) => [f, m.number] as [number, number])),
        rows: cells.filter((c) => c.col === 0).length,
        cols: Math.max(...cells.map((c) => c.col)) + 1,
        placeLo: Math.min(...members.map((m) => m.placeLo)),
        placeHi: Math.max(...members.map((m) => m.placeHi)),
      });
    }
    out.push({ section, trees: layouts });
  }
  return out;
}
