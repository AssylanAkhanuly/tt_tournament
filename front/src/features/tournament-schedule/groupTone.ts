/* Цвет группы ✳ (30.10.2026, решение владельца продукта): у группы один цвет во
   всех видах расписания — блок матча в «Дне», метка группы в «Матчах», шапка
   таблицы в «Группах», — чтобы глаз связывал их без подписи. Цвет — по порядку
   группы (A — первый); палитра повторяется после восьмой. Классы целиком, а не
   склейкой: Tailwind находит только написанные полностью. */

const TONES = [
  { block: 'border-brand-300 bg-brand-50 text-brand-900', chip: 'bg-brand-100 text-brand-800', bar: 'bg-brand-500', head: 'bg-brand-50' },
  { block: 'border-green-300 bg-green-50 text-green-900', chip: 'bg-green-100 text-green-800', bar: 'bg-green-500', head: 'bg-green-50' },
  { block: 'border-amber-300 bg-amber-50 text-amber-900', chip: 'bg-amber-100 text-amber-800', bar: 'bg-amber-500', head: 'bg-amber-50' },
  { block: 'border-violet-300 bg-violet-50 text-violet-900', chip: 'bg-violet-100 text-violet-800', bar: 'bg-violet-500', head: 'bg-violet-50' },
  { block: 'border-rose-300 bg-rose-50 text-rose-900', chip: 'bg-rose-100 text-rose-800', bar: 'bg-rose-500', head: 'bg-rose-50' },
  { block: 'border-cyan-300 bg-cyan-50 text-cyan-900', chip: 'bg-cyan-100 text-cyan-800', bar: 'bg-cyan-500', head: 'bg-cyan-50' },
  { block: 'border-lime-300 bg-lime-50 text-lime-900', chip: 'bg-lime-100 text-lime-800', bar: 'bg-lime-500', head: 'bg-lime-50' },
  { block: 'border-orange-300 bg-orange-50 text-orange-900', chip: 'bg-orange-100 text-orange-800', bar: 'bg-orange-500', head: 'bg-orange-50' },
] as const;

export type GroupTone = { block: string; chip: string; bar: string; head: string };

/** Плей-офф ✳ (30.11.2026) — свой цвет, серый бренда: у матча сетки группы нет (`group` = 0). */
const PLAYOFF: GroupTone = {
  block: 'border-neutral-400 bg-neutral-100 text-neutral-900',
  // ✳ 17.12.2026: в тёмной шкала `neutral` перевёрнута — `bg-neutral-800` выходил светлым под белым текстом.
  chip: 'bg-white/15 text-white ring-1 ring-inset ring-white/25',
  bar: 'bg-white/60',
  head: 'bg-neutral-100',
};

/** Цвет группы по её id — по месту в списке групп расписания; у плей-офф (id 0) — свой. */
export function groupTone(groups: { id: number }[], groupId: number): GroupTone {
  if (groupId === 0) return PLAYOFF;
  return TONES[Math.max(0, groups.findIndex((g) => g.id === groupId)) % TONES.length];
}

/** Цвет по порядковому номеру (с нуля) — круг тура Лиги ✳ (19.11.2026): та же
 *  палитра, чтобы расписания турнира и Лиги читались одинаково. */
export function toneAt(index: number): GroupTone {
  return TONES[((index % TONES.length) + TONES.length) % TONES.length];
}
