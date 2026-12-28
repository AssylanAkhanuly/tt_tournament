'use client';

/* «Рельс» выбора отрезка ✳ (01.12.2026, решение владельца продукта; образец — полоса кварталов «Q3 2017 · Q4 2016 ·
   Q1 2017…» с выделенным отрезком и ручками): полоса делений в две строки (крупно — само деление, мелко — под ним),
   выбранный отрезок обведён рамкой фирменного цвета с ручками на концах. Ручку тянут — конец едет по делениям;
   щелчок по делению двигает ближний конец к нему. По краям — стрелки: экран листает окно делений (`onPrev`,
   `onNext`), сам рельс показывает только то, что ему дали. С клавиатуры: ручка в фокусе — стрелки влево/вправо.
   Отрезок — индексы делений включительно; выходящий за окно рисуется до края. HeroUI + Tailwind. */

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, type KeyboardEvent, type PointerEvent } from 'react';

export type RailItem = { key: string; top: string; bottom?: string };

export function RangeRail({
  items,
  from,
  to,
  onChange,
  onPrev,
  onNext,
  label,
  testId,
}: {
  items: RailItem[];
  /** Начало и конец отрезка — индексы в `items` (могут выходить за окно: тогда рамка — до края). */
  from: number;
  to: number;
  onChange: (from: number, to: number) => void;
  onPrev?: () => void;
  onNext?: () => void;
  label: string;
  testId?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const n = items.length;
  const a = Math.max(0, Math.min(n - 1, from)), b = Math.max(0, Math.min(n - 1, to));
  const at = (x: number) => {
    const r = track.current!.getBoundingClientRect();
    return Math.max(0, Math.min(n - 1, Math.floor(((x - r.left) / r.width) * n)));
  };
  const drag = (end: 'from' | 'to') => (e: PointerEvent<HTMLSpanElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const move = (ev: globalThis.PointerEvent) => {
      const i = at(ev.clientX);
      if (end === 'from') onChange(Math.min(i, to), to);
      else onChange(from, Math.max(i, from));
    };
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };
  const key = (end: 'from' | 'to') => (e: KeyboardEvent<HTMLSpanElement>) => {
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    if (end === 'from') onChange(Math.max(0, Math.min(from + d, to)), to);
    else onChange(from, Math.min(n - 1, Math.max(to + d, from)));
  };
  const pick = (i: number) => {
    if (i < from) onChange(i, to);
    else if (i > to) onChange(from, i);
    else if (i - from <= to - i) onChange(i, to);
    else onChange(from, i);
  };
  const handle = (end: 'from' | 'to', side: 'left' | 'right', name: string, value: number) => (
    <span
      role="slider"
      tabIndex={0}
      aria-label={name}
      aria-valuemin={0}
      aria-valuemax={n - 1}
      aria-valuenow={value}
      aria-valuetext={items[Math.max(0, Math.min(n - 1, value))]?.top}
      onPointerDown={drag(end)}
      onKeyDown={key(end)}
      className={'absolute top-1/2 z-10 h-7 w-2.5 -translate-y-1/2 cursor-ew-resize touch-none rounded-full bg-qtt-teal shadow outline-none focus-visible:ring-2 focus-visible:ring-qtt-teal/40 ' + (side === 'left' ? '-left-[0.3125rem]' : '-right-[0.3125rem]')}
      data-testid={testId ? testId + '-' + end : undefined}
    />
  );
  return (
    <div className="flex h-16 items-stretch overflow-hidden rounded-2xl bg-(--surface)" role="group" aria-label={label} data-testid={testId}>
      <button type="button" onClick={onPrev} disabled={!onPrev} aria-label="Раньше" className="flex w-9 shrink-0 items-center justify-center text-sky-950 hover:bg-(--elevated) disabled:opacity-30">
        <ChevronLeft size="1.125rem" />
      </button>
      <div ref={track} className="relative grid flex-1" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {/* Рамка выбранного — под делениями (текст поверх неё не бледнеет); ручки — отдельно, поверх. */}
        {to >= 0 && from <= n - 1 && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-1.5 rounded-xl bg-white shadow-sm ring-2 ring-qtt-teal"
            style={{ left: `calc(${(a / n) * 100}% + 2px)`, width: `calc(${((b - a + 1) / n) * 100}% - 4px)` }}
          />
        )}
        {items.map((it, i) => {
          const on = i >= from && i <= to;
          return (
            <button
              key={it.key}
              type="button"
              onClick={() => pick(i)}
              className={'relative flex min-w-0 flex-col items-center justify-center leading-tight ' + (on ? 'text-neutral-900' : 'text-neutral-600 hover:text-sky-950')}
              data-testid={testId ? testId + '-item' : undefined}
              data-on={on || undefined}
            >
              <span className={'truncate text-[0.875rem] tabular-nums ' + (on ? 'font-semibold' : 'font-medium')}>{it.top}</span>
              {it.bottom && <span className={'truncate text-[0.6875rem] ' + (on ? 'text-qtt-teal' : '')}>{it.bottom}</span>}
            </button>
          );
        })}
        {from >= 0 && from <= n - 1 && (
          <span className="absolute inset-y-0" style={{ left: `calc(${(a / n) * 100}% + 2px)` }}>{handle('from', 'left', 'Начало', from)}</span>
        )}
        {to >= 0 && to <= n - 1 && (
          <span className="absolute inset-y-0" style={{ left: `calc(${((b + 1) / n) * 100}% - 2px)` }}>{handle('to', 'left', 'Конец', to)}</span>
        )}
      </div>
      <button type="button" onClick={onNext} disabled={!onNext} aria-label="Позже" className="flex w-9 shrink-0 items-center justify-center text-sky-950 hover:bg-(--elevated) disabled:opacity-30">
        <ChevronRight size="1.125rem" />
      </button>
    </div>
  );
}

/** «Рельс» с выбором по одному делению ✳ (01.12.2026, решение владельца продукта: «щелчок включает и выключает дату,
 *  отрезков может быть несколько»): тот же вид, что у `RangeRail`, но каждое деление включается щелчком само по себе;
 *  соседние включённые обводятся одной рамкой — сколько отрезков, столько рамок. */
export function ToggleRail({
  items,
  on,
  onToggle,
  onPrev,
  onNext,
  label,
  testId,
}: {
  items: RailItem[];
  on: boolean[];
  onToggle: (i: number) => void;
  onPrev?: () => void;
  onNext?: () => void;
  label: string;
  testId?: string;
}) {
  const n = items.length;
  const runs: [number, number][] = [];
  on.forEach((v, i) => {
    if (!v) return;
    const last = runs[runs.length - 1];
    if (last && last[1] === i - 1) last[1] = i;
    else runs.push([i, i]);
  });
  return (
    <div className="flex h-16 items-stretch overflow-hidden rounded-2xl bg-(--surface)" role="group" aria-label={label} data-testid={testId}>
      <button type="button" onClick={onPrev} disabled={!onPrev} aria-label="Раньше" className="flex w-9 shrink-0 items-center justify-center text-sky-950 hover:bg-(--elevated) disabled:opacity-30">
        <ChevronLeft size="1.125rem" />
      </button>
      <div className="relative grid flex-1" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {runs.map(([a, b]) => (
          <span
            key={a}
            aria-hidden
            className="pointer-events-none absolute inset-y-1.5 rounded-xl bg-white shadow-sm ring-2 ring-qtt-teal"
            style={{ left: `calc(${(a / n) * 100}% + 2px)`, width: `calc(${((b - a + 1) / n) * 100}% - 4px)` }}
          />
        ))}
        {items.map((it, i) => (
          <button
            key={it.key}
            type="button"
            role="switch"
            aria-checked={on[i]}
            aria-label={it.top + (it.bottom ? ' ' + it.bottom : '')}
            onClick={() => onToggle(i)}
            className={'relative flex min-w-0 flex-col items-center justify-center leading-tight ' + (on[i] ? 'text-neutral-900' : 'text-neutral-600 hover:text-sky-950')}
            data-testid={testId ? testId + '-item' : undefined}
            data-key={it.key}
            data-on={on[i] || undefined}
          >
            <span className={'truncate text-[0.875rem] tabular-nums ' + (on[i] ? 'font-semibold' : 'font-medium')}>{it.top}</span>
            {it.bottom && <span className={'truncate text-[0.6875rem] ' + (on[i] ? 'text-qtt-teal' : '')}>{it.bottom}</span>}
          </button>
        ))}
      </div>
      <button type="button" onClick={onNext} disabled={!onNext} aria-label="Позже" className="flex w-9 shrink-0 items-center justify-center text-sky-950 hover:bg-(--elevated) disabled:opacity-30">
        <ChevronRight size="1.125rem" />
      </button>
    </div>
  );
}
