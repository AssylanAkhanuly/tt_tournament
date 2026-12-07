/* Картинки систем для шага «Система» ✳ (07.12.2026, просьба владельца продукта: «картинки вместо значков»).
   Схема сетки каждой системы — SVG, цвет только токенами (классы `stroke-*` / `fill-*`): до одного поражения — дерево
   к финалу и полосы мест под ним, группы — таблицы групп без плей-офф, до двух поражений —
   верхняя сетка и под ней нижняя, куда падают проигравшие (пунктир). `on` — выбранная: финал залит акцентом. */

import type { TournamentFormat } from '@/entities/tournament';

const LINE = 'fill-none stroke-neutral-300';
const BOX = 'fill-white stroke-neutral-300';

/** Ячейка матча — скруглённая плашка с двумя строками игроков. */
function Slot({ x, y, w = 26, hot = false }: { x: number; y: number; w?: number; hot?: boolean }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={12} rx={3} className={hot ? 'fill-brand-600 stroke-brand-600' : BOX} strokeWidth={1} />
      <line x1={x + 4} x2={x + w - 4} y1={y + 6} y2={y + 6} className={hot ? 'stroke-brand-300' : 'stroke-neutral-200'} strokeWidth={1} />
    </g>
  );
}

/** Скобка: два матча слева сходятся в один справа. */
function Join({ x, y1, y2, to }: { x: number; y1: number; y2: number; to: number }) {
  const mid = (y1 + y2) / 2;
  return <path d={`M${x} ${y1} H${x + 6} V${y2} H${x} M${x + 6} ${mid} H${to}`} className={LINE} strokeWidth={1.2} />;
}

function Olympic({ on }: { on: boolean }) {
  // «До одного поражения» (лист 32-1): основная сетка 4 → 2 → 1 сверху, под ней полосы мест — проигравшие
  // каждого круга разыгрывают свои места (3–4, 5–8, 9–16, 17–32).
  return (
    <svg viewBox="0 0 160 96" className="h-full w-full" aria-hidden>
      {[2, 16, 30, 44].map((y) => <Slot key={y} x={14} y={y} w={24} />)}
      <Join x={38} y1={8} y2={22} to={54} />
      <Join x={38} y1={36} y2={50} to={54} />
      <Slot x={54} y={9} w={24} />
      <Slot x={54} y={37} w={24} />
      <Join x={78} y1={15} y2={43} to={96} />
      <Slot x={96} y={23} w={30} hot={on} />
      <text x={131} y={32} className="fill-neutral-400 text-[8px] font-semibold">1–2</text>
      <line x1={8} x2={152} y1={63} y2={63} className="stroke-neutral-200" strokeWidth={1} strokeDasharray="2 3" />
      {(['3–4', '5–8', '9–16', '17–32'] as const).map((label, i) => (
        <g key={label}>
          <Slot x={10 + i * 37} y={70} w={24} />
          <text x={12 + i * 37} y={92} className="fill-neutral-400 text-[7px] font-semibold">{label}</text>
        </g>
      ))}
    </svg>
  );
}

function Groups({ on }: { on: boolean }) {
  // «Группы» (протоколы «Ш4», «Ш6»): только групповой этап — таблицы групп «каждый с каждым», без плей-офф.
  const grid = (x: number, y: number, hot: boolean) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={60} height={36} rx={4} className={hot ? 'fill-white stroke-brand-500' : BOX} strokeWidth={hot ? 1.5 : 1} />
      {[9, 18, 27].map((d) => <line key={'h' + d} x1={x} x2={x + 60} y1={y + d} y2={y + d} className="stroke-neutral-200" strokeWidth={1} />)}
      {[15, 30, 45].map((d) => <line key={'v' + d} x1={x + d} x2={x + d} y1={y} y2={y + 36} className="stroke-neutral-200" strokeWidth={1} />)}
      {[0, 1, 2, 3].map((i) => <rect key={i} x={x + i * 15 + 4} y={y + i * 9 + 2.5} width={7} height={4} rx={1} className={hot && i === 0 ? 'fill-brand-500' : 'fill-neutral-200'} />)}
    </g>
  );
  return (
    <svg viewBox="0 0 160 96" className="h-full w-full" aria-hidden>
      {grid(10, 8, on)}
      {grid(90, 8, false)}
      {grid(10, 52, false)}
      {grid(90, 52, false)}
    </svg>
  );
}

function DoubleElimination({ on }: { on: boolean }) {
  // Верхняя сетка (4 → 2 → 1) сверху, нижняя — короче, снизу; проигравшие верхней падают пунктиром.
  return (
    <svg viewBox="0 0 160 96" className="h-full w-full" aria-hidden>
      {[4, 20].map((y) => <Slot key={y} x={12} y={y} w={22} />)}
      <Join x={34} y1={10} y2={26} to={50} />
      <Slot x={50} y={12} w={22} />
      <path d="M72 18 H92" className={LINE} strokeWidth={1.2} />
      <Slot x={92} y={12} w={30} hot={on} />
      <text x={128} y={21} className="fill-neutral-400 text-[8px] font-semibold">1–2</text>
      {/* Нижняя сетка. */}
      <line x1={8} x2={152} y1={46} y2={46} className="stroke-neutral-200" strokeWidth={1} strokeDasharray="2 3" />
      <path d="M23 32 V60 M61 24 V74" className="fill-none stroke-brand-300" strokeWidth={1.2} strokeDasharray="3 2" />
      <Slot x={12} y={58} w={22} />
      <Slot x={50} y={68} w={22} />
      <path d="M34 64 H42 V74 H50" className={LINE} strokeWidth={1.2} />
      <path d="M72 74 H92" className={LINE} strokeWidth={1.2} />
      <Slot x={92} y={68} w={30} />
      <text x={128} y={77} className="fill-neutral-400 text-[8px] font-semibold">3–4</text>
    </svg>
  );
}

export function FormatArt({ format, on }: { format: Exclude<TournamentFormat, 'manual' | 'group_playoff'>; on: boolean }) {
  if (format === 'single_elimination') return <Olympic on={on} />;
  if (format === 'groups') return <Groups on={on} />;
  return <DoubleElimination on={on} />;
}
