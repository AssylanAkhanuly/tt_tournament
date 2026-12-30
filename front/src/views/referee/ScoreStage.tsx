'use client';

/* Табло судьи стола ✳ (23.11.2026, решения владельца продукта; ориентиры —
   карточка матча Apple Sports и карточка с вырезом «Matchday» из присланного
   образца).

   Всё табло — одна карточка во всю рабочую область (с полями вокруг): сверху
   по центру вырез с заголовком матча (турнир; стол, группа, круг), внутри —
   рамка стола (кромка по форме карточки, сетка, средняя линия) и фигуры
   игроков: верхние 60 % снимка по пояс из профиля сборной (нет снимка
   — заглушка своего пола), приглушены и растворяются книзу, без ореола.
   Половины игроков разделены градиентом от центра к краям — у каждого свой
   цвет. Внизу по краям — очки идущей партии крупно со столбиком «+» / «−»,
   под ними аватары и фамилии, в центре номер партии и счёт матча; под ними —
   язычок с главным действием (записать партию, сохранить правку, подтвердить
   результат). В углу — таблица партий: столбец — партия, щелчок переключает
   табло на неё. Формы выреза и язычка считаются по живому размеру
   (`clip-path: path()`), чтобы изгибы не растягивались вместе с карточкой.
   Синего стола под карточкой больше нет (решение 23.11.2026). */

import { Minus, Plus } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { PeopleStack } from '@/shared/ui/PeopleStack';
import type { ScoringPlayer } from '@/entities/tournament';
import { useNarrow } from '@/shared/kit/app';
import { shortName } from '@/shared/lib/name';
import { placeholderOf } from '@/widgets/national/RosterParts';

const NUM = 'font-[family-name:var(--font-jersey)] font-extrabold tracking-tighter tabular-nums leading-none';
// ВРЕМЕННО: варианты цвета для выбора (?palette=a|b|c|d), не коммитить.
const PALETTES = {
  // А — светлая: серо-белая карточка, половины голубая и персиковая, текст тёмно-синий
  a: {
    base: 'bg-[linear-gradient(180deg,var(--color-neutral-100)_0%,var(--color-neutral-200)_100%)]',
    split: 'bg-[linear-gradient(90deg,color-mix(in_srgb,var(--color-brand-500)_26%,transparent)_0%,transparent_50%,color-mix(in_srgb,var(--color-qtt-peach)_30%,transparent)_100%)]',
    splitV: 'bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-brand-500)_26%,transparent)_0%,transparent_50%,color-mix(in_srgb,var(--color-qtt-peach)_30%,transparent)_100%)]',
    fade: 'bg-[linear-gradient(to_top,var(--color-neutral-200)_30%,transparent)]',
    vars: '[--ink:var(--color-brand-900)] [--acc:var(--color-qtt-blue)] [--glass:color-mix(in_srgb,white_75%,transparent)] [--list:var(--color-neutral-100)]',
  },
  // Б — голубой бренда: яркая карточка, справа фиолетовый, текст белый
  b: {
    base: 'bg-[linear-gradient(180deg,var(--color-brand-500)_0%,var(--color-qtt-blue)_100%)]',
    split: 'bg-[linear-gradient(90deg,color-mix(in_srgb,white_14%,transparent)_0%,transparent_50%,color-mix(in_srgb,var(--color-qtt-violet)_45%,transparent)_100%)]',
    splitV: 'bg-[linear-gradient(180deg,color-mix(in_srgb,white_14%,transparent)_0%,transparent_50%,color-mix(in_srgb,var(--color-qtt-violet)_45%,transparent)_100%)]',
    fade: 'bg-[linear-gradient(to_top,var(--color-qtt-blue)_30%,transparent)]',
    vars: '[--ink:white] [--acc:var(--color-brand-950)] [--glass:color-mix(in_srgb,var(--color-brand-950)_30%,transparent)] [--list:var(--color-qtt-blue)]',
  },
  // В — песок брендбука: тёплая светлая, половины голубая и коралловая, текст тёмно-синий
  c: {
    base: 'bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-qtt-sand)_60%,white)_0%,var(--color-qtt-sand)_100%)]',
    split: 'bg-[linear-gradient(90deg,color-mix(in_srgb,var(--color-brand-500)_22%,transparent)_0%,transparent_50%,color-mix(in_srgb,var(--color-qtt-coral)_24%,transparent)_100%)]',
    splitV: 'bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-brand-500)_22%,transparent)_0%,transparent_50%,color-mix(in_srgb,var(--color-qtt-coral)_24%,transparent)_100%)]',
    fade: 'bg-[linear-gradient(to_top,var(--color-qtt-sand)_30%,transparent)]',
    vars: '[--ink:var(--color-brand-900)] [--acc:var(--color-qtt-teal)] [--glass:color-mix(in_srgb,white_65%,transparent)] [--list:var(--color-qtt-sand)]',
  },
  // Г — графит без синевы: почти чёрная, половины голубая и персиковая, текст белый
  d: {
    base: 'bg-[linear-gradient(180deg,color-mix(in_srgb,black_80%,white)_0%,black_100%)]',
    split: 'bg-[linear-gradient(90deg,color-mix(in_srgb,var(--color-brand-500)_30%,transparent)_0%,transparent_50%,color-mix(in_srgb,var(--color-qtt-peach)_28%,transparent)_100%)]',
    splitV: 'bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-brand-500)_30%,transparent)_0%,transparent_50%,color-mix(in_srgb,var(--color-qtt-peach)_28%,transparent)_100%)]',
    fade: 'bg-[linear-gradient(to_top,black_30%,transparent)]',
    vars: '[--ink:white] [--acc:var(--color-brand-400)] [--glass:color-mix(in_srgb,black_55%,transparent)] [--list:color-mix(in_srgb,black_88%,white)]',
  },
} as const;
type PaletteKey = keyof typeof PALETTES;
function usePalette() {
  const [k, setK] = useState<PaletteKey>('a');
  useLayoutEffect(() => {
    const p = new URLSearchParams(location.search).get('palette');
    if (p && p in PALETTES) setK(p as PaletteKey);
  }, []);
  return PALETTES[k];
}

/** Таблица партий — «жидкое стекло», светлое ✳ (23.11.2026, решение владельца
    продукта): полупрозрачный белый с лёгким голубым, размытие фона, светлая
    кромка и мягкая тень; текст тёмно-синий при любой палитре табло. */
const GLASS =
  'bg-[linear-gradient(135deg,color-mix(in_srgb,white_80%,transparent)_0%,color-mix(in_srgb,var(--color-brand-100)_45%,transparent)_100%)] text-brand-900 ring-1 ring-white/80 backdrop-blur-2xl backdrop-saturate-150 shadow-[inset_0_1px_0_white,inset_0_-1px_0_color-mix(in_srgb,var(--color-brand-200)_60%,transparent),0_12px_32px_color-mix(in_srgb,var(--color-brand-900)_14%,transparent)]';

export type Pair = [number, number];
/** Подача ✳ (23.11.2026): чья сейчас (0 — игрок 1, 1 — игрок 2) и как её отдать другому. */
export type Serve = { side: 0 | 1; set: (side: 0 | 1) => void };
/** Отметки игрока у счёта ✳ 27.12.2026: тайм-аут, жёлтая и две жёлто-красные; порядок — ступени наказания. */
export const MARKS = ['timeout', 'yellow', 'yellowred1', 'yellowred2'] as const;
export type Mark = (typeof MARKS)[number];
export type Marks = Record<Mark, boolean>;
export const NO_MARKS: Marks = { timeout: false, yellow: false, yellowred1: false, yellowred2: false };
const MARK_LABEL: Record<Mark, string> = { timeout: 'Тайм-аут', yellow: 'Жёлтая карточка', yellowred1: 'Жёлто-красная карточка', yellowred2: 'Вторая жёлто-красная карточка' };
/** Отметки обоих игроков и как выдать/снять. */
export type Cards = { of: [Marks, Marks]; toggle: (side: 0 | 1, mark: Mark) => void };

/** Подающий: первая подача партии чередуется по партиям, внутри партии подача
    переходит каждые два очка, с 10 : 10 — каждое очко (правила ITTF). */
export function serverOf(firstOfMatch: 0 | 1, gameIndex: number, [a, b]: Pair): 0 | 1 {
  const total = a + b;
  const changes = a >= 10 && b >= 10 ? 10 + (total - 20) : Math.floor(total / 2);
  return ((firstOfMatch + gameIndex + changes) % 2) as 0 | 1;
}

/** Приглушение стороны, которая не подаёт. */
const dimmed = (on: boolean) => (on ? 'opacity-40 saturate-50' : '');
type Side = 'left' | 'right';

/** Снимок фигуры, иначе фото игрока ✳ (01.12.2026, решение владельца продукта: «фото игроков вместо контуров»),
 *  иначе заглушка; справа заглушка не повторяет левую. */
export function figureOf(p: ScoringPlayer, avoid?: string): string {
  if (p.figure) return p.figure;
  if (p.avatar) return p.avatar;
  let src = placeholderOf({ id: p.id, person: { sex: p.sex } });
  for (let k = 1; src === avoid && k < 8; k++) src = placeholderOf({ id: p.id + k, person: { sex: p.sex } });
  return src;
}

// ── формы ────────────────────────────────────────────────────────────────────

function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [box, setBox] = useState<[number, number, number] | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox([el.offsetWidth, el.offsetHeight, el.offsetTop]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box] as const;
}

/** Карточка во всю ширину страницы (с полями вокруг) и вырезом сверху по
    центру: плавные S-изгибы, как у образца. */
function cardPath(w: number, h: number, notch: number, depth: number, r = 28, tabW = 0, tabH = 0): string {
  const k = 22;
  // Вырез не заходит на скругления углов, как бы узок ни был экран.
  notch = Math.min(notch, w - 2 * (r + k));
  const x1 = (w - notch) / 2;
  const x2 = (w + notch) / 2;
  // Снизу — вырез под язычок: те же S-изгибы, что у язычка (`tabPath`), —
  // язычок цвета страницы, и обводка карточки огибает его, а не идёт под ним.
  const f = 26;
  const l = (w - tabW) / 2;
  const rr = (w + tabW) / 2;
  const bottom = tabW
    ? `L${rr} ${h}C${rr - f} ${h} ${rr - f} ${h - tabH} ${rr - 2 * f} ${h - tabH}L${l + 2 * f} ${h - tabH}C${l + f} ${h - tabH} ${l + f} ${h} ${l} ${h}`
    : '';
  return (
    `M0 ${r}Q0 0 ${r} 0L${x1 - k} 0C${x1} 0 ${x1} ${depth} ${x1 + k} ${depth}` +
    `L${x2 - k} ${depth}C${x2} ${depth} ${x2} 0 ${x2 + k} 0L${w - r} 0Q${w} 0 ${w} ${r}` +
    `L${w} ${h - r}Q${w} ${h} ${w - r} ${h}${bottom}L${r} ${h}Q0 ${h} 0 ${h - r}Z`
  );
}

/** Ширина и высота язычка — те же, что в его классах (`w-[min(78%,360px)]`, `h-14`). */
const TAB_H = 56;
const tabWidth = (w: number) => Math.min(w * 0.78, 360);

/** Язычок снизу: основание во всю ширину, плечи расходятся S-изгибами. */
function tabPath(w: number, h: number): string {
  const f = 26;
  return `M0 ${h}C${f} ${h} ${f} 0 ${2 * f} 0L${w - 2 * f} 0C${w - f} 0 ${w - f} ${h} ${w} ${h}Z`;
}

// ── стол и фигуры ────────────────────────────────────────────────────────────

/** Рамка стола внутри карточки: кромка повторяет форму карточки с отступом
    (огибает вырез заголовка и язычок), сетка рвётся вокруг счёта матча
    (`net` — его рамка: ширина, высота, верх). Телефон — стол вдоль: сетка
    поперёк; десктоп — сетка от выреза до язычка. */
function TableFrame({ w, h, notch, depth, net, narrow }: {
  w: number;
  h: number;
  notch: number;
  depth: number;
  net?: [number, number, number] | null;
  narrow: boolean;
}) {
  const m = 14;
  const edge = (
    <path d={cardPath(w - 2 * m, h - 2 * m, notch + m, depth, 28 - m, tabWidth(w) + 2 * m, TAB_H)} transform={`translate(${m} ${m})`} fill="none" className="stroke-current/45" strokeWidth={2.5} />
  );
  if (narrow) {
    const y = net ? net[2] + net[1] / 2 : h / 2;
    const gapX = net ? net[0] / 2 + 16 : 56; // ширина счёта матча
    return (
      <svg aria-hidden className="absolute inset-0 size-full">
        {edge}
        <line x1={m} y1={y} x2={w / 2 - gapX} y2={y} className="stroke-current/40" strokeWidth={2.5} />
        <line x1={w / 2 + gapX} y1={y} x2={w - m} y2={y} className="stroke-current/40" strokeWidth={2.5} />
      </svg>
    );
  }
  const top = depth + m;
  const end = h - TAB_H - m;
  const segs = net ? [[top, net[2] - 12], [net[2] + net[1] + 12, end]].filter(([a, b]) => b > a) : [[top, end]];
  // Средняя линия рвётся вокруг блока счёта, если проходит через него.
  const half = Math.max(w * 0.34, 520) / 2 + 16;
  const crosses = net && h / 2 > net[2] - 12 && h / 2 < net[2] + net[1] + 12;
  const mid = crosses ? [[m, w / 2 - half], [w / 2 + half, w - m]].filter(([a, b]) => b > a) : [[m, w - m]];
  return (
    <svg aria-hidden className="absolute inset-0 size-full">
      {edge}
      {segs.map(([y1, y2]) => (
        <line key={y1} x1={w / 2} y1={y1} x2={w / 2} y2={y2} className="stroke-current/40" strokeWidth={2.5} />
      ))}
      {mid.map(([x1, x2]) => (
        <line key={x1} x1={x1} y1={h / 2} x2={x2} y2={h / 2} className="stroke-current/20" strokeWidth={1} />
      ))}
    </svg>
  );
}

/** Десктоп: фигура игрока в нижнем углу своей стороны, крупно ✳ (23.11.2026,
    решение владельца продукта) — снимок по пояс ✳ 17.12.2026 (просьба владельца продукта; было верхние 60 % — оставалось
    лицо): во всю высоту блока, растворяется только у низа; аватар с фамилией стоит на нём. */
function Figure({ src, side, photo, dim }: { src: string; side: Side; photo: boolean; dim?: boolean }) {
  return (
    <div
      aria-hidden
      className={'pointer-events-none absolute bottom-0 h-[86%] w-[32%] ' + (side === 'left' ? '-left-[2%]' : '-right-[2%]')}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        className={'absolute top-0 left-1/2 h-full w-auto max-w-none -translate-x-1/2 [mask-image:linear-gradient(to_bottom,black_75%,transparent_98%)] ' + (dim ? 'opacity-30 saturate-50' : 'opacity-85 saturate-[0.85]')}
        data-testid={'board-figure-' + side}
        data-photo={photo ? 'yes' : 'no'}
      />
    </div>
  );
}

// ── карточка ─────────────────────────────────────────────────────────────────

/** Имя на табло: у пары — каждый на своей строке, иначе второй обрезался. */
const lines = (p: ScoringPlayer) => shortName(p.name).split(' / ').map((n) => <span key={n} className="block truncate">{n}</span>);

function Avatar({ p, src, small }: { p: ScoringPlayer; src: string; small?: boolean }) {
  // Пара ✳ (30.12.2026) — стопкой: на столе двое.
  if (p.members?.length) return <PeopleStack people={p.members} max={3} size="lg" />;
  return (
    <span className={'block shrink-0 overflow-hidden rounded-full bg-qtt-peach ring-2 ring-white/80 ' + (small ? 'size-10' : 'size-12 md:size-14')}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={p.avatar ?? src}
        alt=""
        className={'size-full object-cover ' + (p.avatar ? '' : 'origin-top scale-[1.2] object-top')}
      />
    </span>
  );
}

/** «+» / «−» у очков: столбиком (десктоп) или в ряд «− +» (телефон). */
function Stepper({ n, name, onStep, horizontal }: { n: 1 | 2; name: string; onStep: (d: 1 | -1) => void; horizontal?: boolean }) {
  // В ряд пилюля — во всю ширину колонки, кнопки делят её пополам.
  const btn =
    'flex items-center justify-center text-current active:bg-current/25 disabled:opacity-30 ' +
    (horizontal ? 'h-12 flex-1' : 'h-20 w-16');
  const plus = (
    <button type="button" className={btn} aria-label={`Плюс очко: ${name}`} data-testid={`point-plus-${n}`} onClick={() => onStep(1)}>
      <Plus size={horizontal ? 20 : 28} strokeWidth={2.5} />
    </button>
  );
  const minus = (
    <button type="button" className={btn} aria-label={`Минус очко: ${name}`} data-testid={`point-minus-${n}`} onClick={() => onStep(-1)}>
      <Minus size={horizontal ? 20 : 28} strokeWidth={2.5} />
    </button>
  );
  return (
    <div className={'flex shrink-0 items-center overflow-hidden rounded-full bg-current/12 ring-1 ring-current/25 backdrop-blur ' + (horizontal ? 'w-full flex-row' : 'flex-col')}>
      {horizontal ? minus : plus}
      <span className={'bg-current/25 ' + (horizontal ? 'my-2 h-6 w-px' : 'mx-3 h-px w-10')} />
      {horizontal ? plus : minus}
    </div>
  );
}

/** Подача — треугольная стрелка у фамилии, остриём к ней: у подающего белая,
    у другого тусклая; нажатие на тусклую отдаёт подачу ему (поправка судьи)
    ✳ (23.11.2026). */
function ServeButton({ n, name, on, onSet, point, big }: { n: 1 | 2; name: string; on: boolean; onSet: () => void; point: 'left' | 'right'; big?: boolean }) {
  return (
    <button
      type="button"
      onClick={onSet}
      aria-label={`Подача: ${name}`}
      aria-pressed={on}
      title="Подача"
      data-testid={`serve-${n}`}
      className={'flex shrink-0 items-center justify-center rounded-full ' + (big ? 'h-12 w-14 hover:bg-current/10' : 'size-10 hover:bg-current/10')}
    >
      <svg viewBox="0 0 24 24" aria-hidden className={'size-5 ' + (on ? 'fill-white drop-shadow-[0_0_6px_color-mix(in_srgb,white_80%,transparent)]' : 'fill-current/35')}>
        <path d={point === 'left' ? 'M4 12 L20 3 L20 21 Z' : 'M20 12 L4 3 L4 21 Z'} strokeLinejoin="round" />
      </svg>
    </button>
  );
}

/** Вид отметки: белая карточка тайм-аута с «Т», жёлтая, жёлто-красная (две карточки внахлёст). Красный и жёлтый — цвета
 *  судейских карточек, а не бренда: шкала `yellow` у нас оранжевая, поэтому `amber`. */
const CARD = 'block h-6 w-4 rounded-[2px] ring-1 ring-black/25';
function MarkIcon({ mark }: { mark: Mark }) {
  if (mark === 'timeout') return <span className={CARD + ' bg-white text-center text-[12px] leading-6 font-bold text-neutral-950'}>Т</span>;
  if (mark === 'yellow') return <span className={CARD + ' bg-amber-400'} />;
  return (
    <span className="flex">
      <span className={CARD + ' -rotate-6 bg-amber-400'} />
      <span className={CARD + ' -ml-2 rotate-6 bg-red-600'} />
    </span>
  );
}

/** Отметки игрока ✳ 27.12.2026 (замечание федерации 22.12.2026): белая карточка тайм-аута, жёлтая и две жёлто-красные.
 *  Не выдана — бледная; нажатие выдаёт или снимает. */
function MarkRow({ n, name, marks, onMark }: { n: 1 | 2; name: string; marks: Marks; onMark: (m: Mark) => void }) {
  return (
    <div role="group" aria-label={`Карточки: ${name}`} className="flex w-fit shrink-0 items-center rounded-full bg-current/8 px-1.5 ring-1 ring-current/15" data-testid={`marks-${n}`}>
      {MARKS.map((mark) => (
        <button
          key={mark}
          type="button"
          onClick={() => onMark(mark)}
          aria-label={`${MARK_LABEL[mark]}: ${name}`}
          aria-pressed={marks[mark]}
          title={MARK_LABEL[mark]}
          data-testid={`${mark}-${n}`}
          className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-current/10"
        >
          <span className={'transition ' + (marks[mark] ? 'scale-115 drop-shadow-[0_2px_4px_color-mix(in_srgb,black_40%,transparent)]' : 'opacity-35')}>
            <MarkIcon mark={mark} />
          </span>
        </button>
      ))}
    </div>
  );
}

/** Очки крупно; можно не только «+» / «−», но и вписать число ✳ (01.12.2026, решение владельца продукта): щелчок по
 *  числу — поле ввода на его месте, Enter или уход фокуса — записать, Esc — отменить; Enter у левого числа сразу
 *  открывает правое. */
function Points({ n, value, lead, size, onSet, editing, onEdit }: {
  n: 1 | 2;
  value: number;
  lead: boolean;
  size: string;
  onSet?: (v: number, next?: boolean) => void;
  editing: boolean;
  onEdit: (on: boolean, next?: boolean) => void;
}) {
  const cls = NUM + ' ' + size + ' ' + (lead ? 'text-current' : 'text-current/75');
  if (!onSet) return <span className={cls} data-testid={`points-${n}`}>{value}</span>;
  if (!editing)
    return (
      <button type="button" onClick={() => onEdit(true)} aria-label={'Вписать очки игрока ' + n} className={cls + ' cursor-text rounded-2xl px-1 hover:bg-current/8'} data-testid={`points-${n}`}>
        {value}
      </button>
    );
  const done = (el: HTMLInputElement, next?: boolean) => {
    const v = Number(el.value);
    if (el.value.trim() !== '' && Number.isInteger(v) && v >= 0 && v <= 99) onSet(v, next);
    onEdit(false, next);
  };
  return (
    <input
      autoFocus
      inputMode="numeric"
      pattern="[0-9]*"
      maxLength={2}
      defaultValue={value}
      onFocus={(e) => e.currentTarget.select()}
      // Только цифры ✳ (01.12.2026): буквы не печатаются, из вставки остаются цифры.
      onBeforeInput={(e) => {
        const data = (e.nativeEvent as InputEvent).data;
        if (data && /\D/.test(data)) e.preventDefault();
      }}
      onInput={(e) => {
        const el = e.currentTarget;
        if (/\D/.test(el.value)) el.value = el.value.replace(/\D/g, '').slice(0, 2);
      }}
      onBlur={(e) => done(e.currentTarget)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          done(e.currentTarget, true);
        }
        if (e.key === 'Escape') onEdit(false);
      }}
      aria-label={'Очки игрока ' + n}
      className={cls + ' w-[1.3em] border-b-2 border-current/40 bg-transparent text-center caret-current outline-none'}
      data-testid={`points-input-${n}`}
    />
  );
}

/** Десктоп: очки и «+» / «−» столбиком (большие кнопки) у края блока счёта. */
function SidePoints({ n, p, value, lead, onStep, side, edit }: {
  n: 1 | 2;
  p: ScoringPlayer;
  value: number;
  lead: boolean;
  onStep?: (d: 1 | -1) => void;
  side: Side;
  edit: EditProps;
}) {
  return (
    <div className={'flex items-center gap-3 ' + (side === 'right' ? 'flex-row-reverse justify-self-end' : 'justify-self-start')}>
      {onStep && <Stepper n={n} name={p.name} onStep={onStep} />}
      <Points n={n} value={value} lead={lead} size="text-[120px]" {...edit} />
    </div>
  );
}

/** Десктоп: аватар и фамилия — в нижнем углу карточки своей стороны ✳ (23.11.2026). */
function PlayerTag({ n, p, src, side, serving, onServe, marks, onMark }: { n: 1 | 2; p: ScoringPlayer; src: string; side: Side; serving?: boolean; onServe?: () => void; marks?: Marks; onMark?: (m: Mark) => void }) {
  return (
    <div className={'flex min-w-0 flex-col gap-3 ' + (side === 'right' ? 'items-end text-right' : 'items-start')}>
    <div className={'flex max-w-full min-w-0 items-center gap-3 ' + (side === 'right' ? 'flex-row-reverse' : '')}>
      <div className={'flex min-w-0 items-center gap-3 ' + (side === 'right' ? 'flex-row-reverse ' : '') + dimmed(serving === false)}>
        <Avatar p={p} src={src} />
        <div className="min-w-0" data-testid={'board-name-' + side}>
          <div className="truncate text-[18px] leading-tight font-bold" title={p.name}>{lines(p)}</div>
          {p.region && <div className="truncate text-[12px] text-current/60">{p.region}</div>}
        </div>
      </div>
      {serving !== undefined && onServe && <ServeButton n={n} name={p.name} on={serving} onSet={onServe} point={side === 'right' ? 'right' : 'left'} />}
    </div>
      {marks && onMark && <MarkRow n={n} name={p.name} marks={marks} onMark={onMark} />}
    </div>
  );
}

/** Язычок карточки — главное действие (или подпись, если действия нет). */
export function StageTab({ children, onPress, disabled, testId, tone = 'accent' }: {
  children: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  testId?: string;
  tone?: 'accent' | 'success' | 'quiet';
}) {
  const [ref, box] = useBox<HTMLDivElement>();
  // Язычок — вырез в карточке (виден фон страницы), как заголовок сверху
  // (решение владельца продукта 23.11.2026); состояние — цветом текста.
  const bg =
    (disabled || tone === 'quiet' ? 'text-neutral-400' : tone === 'success' ? 'text-green-700' : 'text-brand-700');
  return (
    <div
      ref={ref}
      className={'absolute bottom-0 left-1/2 h-14 w-[min(78%,360px)] -translate-x-1/2 ' + bg}
      style={box ? { clipPath: `path('${tabPath(box[0], box[1])}')` } : undefined}
    >
      {onPress ? (
        <button
          type="button"
          className="flex size-full items-center justify-center gap-2 pt-1 text-[16px] font-bold disabled:cursor-not-allowed md:text-[17px]"
          disabled={disabled}
          onClick={onPress}
          data-testid={testId}
        >
          {children}
        </button>
      ) : (
        <div className="flex size-full items-center justify-center gap-2 pt-1 text-[15px] font-semibold" data-testid={testId}>
          {children}
        </div>
      )}
    </div>
  );
}

// ── таблица партий под карточкой (десктоп) ───────────────────────────────────

/** Партии таблицей под карточкой ✳ (23.11.2026, решение владельца продукта;
    раньше — маленькая таблица в углу карточки): строки — игроки, столбцы —
    партии. Столбец — кнопка «Партия N»: открывает партию на табло. */
function GamesTable({ games, rows, live, draft, selected, onSelect, avatars, players }: {
  games: Pair[];
  rows: number;
  /** Номер идущей партии; нет — матч решён. */
  live: number | null;
  draft: Pair;
  selected: number;
  onSelect?: (i: number) => void;
  avatars: [string, string];
  players: [ScoringPlayer, ScoringPlayer];
}) {
  return (
    <div className={'shrink-0 rounded-[28px] px-6 pt-3 pb-2 ' + GLASS} data-testid="score-games">
      <div className="flex items-stretch">
        <div className="flex min-w-0 flex-1 flex-col justify-end pb-1">
          {players.map((p, k) => (
            <div key={p.id} className="flex h-11 min-w-0 items-center gap-3 border-t border-current/10">
              {p.members?.length ? <PeopleStack people={p.members} max={3} size="xs" /> : <span className="block size-9 shrink-0 overflow-hidden rounded-full bg-qtt-peach ring-1 ring-white/60">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.avatar ?? avatars[k]} alt="" className={'size-full object-cover ' + (p.avatar ? '' : 'origin-top scale-[1.2] object-top')} />
              </span>}
              <span className="truncate text-[16px] font-semibold" title={p.name}>{shortName(p.name)}</span>
            </div>
          ))}
        </div>
        {Array.from({ length: rows }, (_, i) => {
          const g = games[i] ?? (i === live ? draft : undefined);
          const played = i < games.length;
          const open = played || i === live;
          const [a, b] = g ?? [];
          const cell = (v: number | undefined, win: boolean) => (
            <span className={NUM + ' flex h-11 items-center justify-center border-t border-current/10 text-[26px] ' + (v === undefined ? 'text-current/25' : i === live ? 'text-[var(--acc)]' : win ? 'text-current' : 'text-current/45')}>
              {v ?? '–'}
            </span>
          );
          return (
            <button
              key={i}
              type="button"
              disabled={!open || !onSelect}
              onClick={() => onSelect?.(i)}
              aria-label={`Партия ${i + 1}`}
              aria-pressed={i === selected}
              className={'flex w-24 flex-col rounded-2xl pb-1 outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ' + (i === selected ? 'bg-current/10 ring-1 ring-current/30' : open ? 'hover:bg-current/5' : '')}
              data-testid={played ? 'score-game' : `game-tab-${i}`}
              data-score={played ? `${a} : ${b}` : undefined}
            >
              <span className={'flex h-7 items-center justify-center gap-1 text-[12px] font-semibold ' + (i === live ? 'text-[var(--acc)]' : 'text-current/55')}>
                Партия {i + 1}
              </span>
              {cell(a, a !== undefined && b !== undefined && a > b && played)}
              {cell(b, a !== undefined && b !== undefined && b > a && played)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Партии списком на телефоне (образец — «Previous Matches» Apple Sports):
    партия — заголовок и две строки игроков со счётом, у выбранной — метка.
    Строка открывает партию на табло. Несыгранных, кроме идущей, нет. */
function GamesList({ games, rows, live, draft, selected, onSelect, avatars, players }: {
  games: Pair[];
  rows: number;
  live: number | null;
  draft: Pair;
  selected: number;
  onSelect?: (i: number) => void;
  avatars: [string, string];
  players: [ScoringPlayer, ScoringPlayer];
}) {
  const open = Array.from({ length: rows }, (_, i) => i).filter((i) => i < games.length || i === live);
  return (
    <div className={'mb-3 shrink-0 rounded-[28px] px-4 pt-4 pb-2 md:hidden ' + GLASS} data-testid="score-games-list">
      <div className="pb-2 text-center text-[15px] font-semibold">Партии</div>
      {open.map((i) => {
        const [a, b] = games[i] ?? draft;
        const played = i < games.length;
        return (
          <button
            key={i}
            type="button"
            disabled={!onSelect}
            onClick={() => onSelect?.(i)}
            aria-label={`Партия ${i + 1}`}
            aria-pressed={i === selected}
            className={'my-1 block w-full rounded-2xl px-3 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ' + (i === selected ? 'bg-current/8 ring-1 ring-current/15' : 'hover:bg-current/5')}
            data-testid="score-game-row"
          >
            <div className={'mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold ' + (i === live ? 'text-[var(--acc)]' : 'text-current/55')}>
              Партия {i + 1}
            </div>
            {players.map((p, k) => {
              const v = k === 0 ? a : b;
              const win = played && (k === 0 ? a > b : b > a);
              return (
                <div key={p.id} className="flex items-center gap-2.5 py-1">
                  {p.members?.length ? <PeopleStack people={p.members} max={3} size="xs" /> : <span className="block size-7 shrink-0 overflow-hidden rounded-full bg-qtt-peach">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.avatar ?? avatars[k]} alt="" className={'size-full object-cover ' + (p.avatar ? '' : 'origin-top scale-[1.2] object-top')} />
                  </span>}
                  <span className={'min-w-0 flex-1 truncate text-[14px] ' + (win ? 'font-semibold text-current' : 'text-current/70')}>{shortName(p.name)}</span>
                  <span className={NUM + ' w-8 text-right text-[22px] ' + (i === live ? 'text-[var(--acc)]' : win ? 'text-current' : 'text-current/45')}>{v}</span>
                </div>
              );
            })}
          </button>
        );
      })}
    </div>
  );
}

// ── половина игрока ──────────────────────────────────────────────────────────

/** Половина игрока на телефоне ✳ (23.11.2026, решения владельца продукта):
    фигура (верхние 60 % снимка, растворяется книзу), на ней внизу аватар с
    фамилией, справа очки крупно; ниже — ряд отметок (тайм-аут и карточки), нижним
    рядом во всю половину — «−» / «+» и подача тем же видом. */
function Half({ n, p, value, lead, onStep, src, photo, side, narrow, serving, onServe, marks, onMark, edit }: {
  n: 1 | 2;
  p: ScoringPlayer;
  value: number;
  lead: boolean;
  onStep?: (d: 1 | -1) => void;
  src: string;
  photo: boolean;
  side: Side;
  narrow: boolean;
  serving?: boolean;
  onServe?: () => void;
  marks?: Marks;
  onMark?: (m: Mark) => void;
  edit: EditProps;
}) {
  const dim = serving === false;
  const mirror = !narrow && side === 'right';
  return (
    <div className={'relative isolate flex min-h-0 min-w-0 flex-1 flex-col ' + (narrow ? 'px-7 pb-4' : 'px-8 pb-6')}>
      {/* Фигура — на всю половину, по центру колонки фигуры: плечо не обрезается краем колонки. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          className={
            'absolute w-auto max-w-none ' + (dim ? 'opacity-30 saturate-50 ' : 'opacity-85 saturate-[0.85] ') +
            (narrow
              ? 'top-2 left-[calc(1rem+29%)] h-[166%] -translate-x-1/2 [mask-image:linear-gradient(to_bottom,black_30%,transparent_54%)]'
              : // По пояс ✳ 17.12.2026 (просьба владельца продукта): снимок в высоту карточки, гаснет только у низа (было h-110 %, гасло с середины — оставалось лицо).
              'top-10 h-[94%] [mask-image:linear-gradient(to_bottom,black_72%,transparent_97%)] ' + (mirror ? 'right-[calc(2rem+30%)] translate-x-1/2' : 'left-[calc(2rem+30%)] -translate-x-1/2'))
          }
          data-testid={'board-figure-' + side}
          data-photo={photo ? 'yes' : 'no'}
        />
      </div>
      <div className="flex min-h-0 flex-1 items-stretch">
        <div className="flex w-[58%] shrink-0 items-end justify-center pb-2">
          <div className={'flex max-w-full min-w-0 items-center gap-2.5 ' + dimmed(dim)}>
            <Avatar p={p} src={src} small={narrow} />
            <div className="min-w-0" data-testid={'board-name-' + side}>
              <div className={'truncate leading-tight font-bold ' + (narrow ? 'text-[15px]' : 'text-[18px]')} title={p.name}>{lines(p)}</div>
              {p.region && <div className="truncate text-[12px] text-current/60">{p.region}</div>}
            </div>
          </div>
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-center">
          <Points n={n} value={value} lead={lead} size={narrow ? 'text-[132px]' : 'text-[200px]'} {...edit} />
        </div>
      </div>
      {marks && onMark && <div className="mb-2 flex justify-center"><MarkRow n={n} name={p.name} marks={marks} onMark={onMark} /></div>}
      {/* Нижний ряд во всю половину: «−» / «+» и рядом — подача тем же видом группы кнопок. */}
      <div className="flex items-center gap-2">
        {onStep && (
          <div className="min-w-0 flex-1">
            <Stepper n={n} name={p.name} onStep={onStep} horizontal />
          </div>
        )}
        {serving !== undefined && onServe && (
          <div className="flex shrink-0 items-center overflow-hidden rounded-full bg-current/12 ring-1 ring-current/25 backdrop-blur">
            <ServeButton n={n} name={p.name} on={serving} onSet={onServe} point="left" big />
          </div>
        )}
      </div>
    </div>
  );
}

type EditProps = { onSet?: (v: number, next?: boolean) => void; editing: boolean; onEdit: (on: boolean, next?: boolean) => void };

// ── сцена ────────────────────────────────────────────────────────────────────

export function ScoreStage({
  player1,
  player2,
  points,
  onStep,
  onSet,
  center,
  title,
  caption,
  games,
  rows,
  live,
  draft,
  selected,
  onSelect,
  tab,
  below,
  serve,
  cards,
}: {
  player1: ScoringPlayer;
  player2: ScoringPlayer;
  /** Крупные числа по краям: очки выбранной партии (или итог матча). */
  points: Pair;
  /** «+» / «−» у чисел; нет — только смотреть. */
  onStep?: (side: 0 | 1, d: 1 | -1) => void;
  /** Вписать очки числом ✳ (01.12.2026); нет — только «+» / «−». */
  /** `more` — следом впишут второе число (Enter у первого): партию ещё не записывать. */
  onSet?: (side: 0 | 1, v: number, more?: boolean) => void;
  center: ReactNode;
  /** Заголовок матча в вырезе карточки (турнир) и строка под ним (стол, группа, круг). */
  title: string;
  caption: string;
  games: Pair[];
  rows: number;
  live: number | null;
  draft: Pair;
  selected: number;
  onSelect?: (i: number) => void;
  /** Язычок с действием внизу карточки. */
  tab: ReactNode;
  /** Мелкая строка над язычком (снять партию, короткий путь, кто подтвердил). */
  below?: ReactNode;
  /** Подача идущей партии; нет — не показывается. */
  serve?: Serve;
  /** Тайм-аут и карточки; нет — кнопок нет (только смотреть). */
  cards?: Cards;
}) {
  const src1 = figureOf(player1);
  const src2 = figureOf(player2, src1);
  const pal = usePalette();
  const narrow = useNarrow();
  const [netRef, netBox] = useBox<HTMLDivElement>();
  const [cardRef, cardBox] = useBox<HTMLDivElement>();
  const [capRef, capBox] = useBox<HTMLDivElement>();
  const [bodyRef, bodyBox] = useBox<HTMLDivElement>();
  const depth = capBox?.[1] ?? 52;
  const notch = (capBox?.[0] ?? 160) + 28;
  const d = cardBox ? cardPath(cardBox[0], cardBox[1], notch, depth, 28, tabWidth(cardBox[0]), TAB_H) : undefined;
  const [a, b] = points;
  const serving = (k: 0 | 1) => (serve ? serve.side === k : undefined);
  const onServe = (k: 0 | 1) => (serve ? () => serve.set(k) : undefined);
  const cardOf = (k: 0 | 1) => (cards ? { marks: cards.of[k], onMark: (m: Mark) => cards.toggle(k, m) } : {});
  // Какое число сейчас вписывают: Enter у первого открывает второе.
  const [editing, setEditing] = useState<0 | 1 | null>(null);
  const edit = (k: 0 | 1): EditProps => ({
    onSet: onSet && ((v, next) => onSet(k, v, !!next && k === 0)),
    editing: editing === k,
    onEdit: (on, next) => setEditing(on ? k : next && k === 0 ? 1 : null),
  });

  return (
    <section className={'flex h-full w-full flex-col gap-3 p-3 md:p-6 ' + pal.vars} data-testid="board-stage">
      {/* Форма режет только слой фона: заголовок стоит в вырезе, а фигуры — внутри карточки. */}
      <div
        ref={cardRef}
        className={'relative isolate flex w-full flex-col text-[var(--ink)] ' + (narrow ? 'h-full min-h-[720px] shrink-0' : 'min-h-[420px] flex-1')}
      >
        <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden" style={d ? { clipPath: `path('${d}')` } : undefined}>
          <div className={'absolute inset-0 ' + pal.base} />
          <div className={'absolute inset-0 ' + (narrow ? pal.splitV : pal.split)} />
          {serve && (
            // Подающая сторона подсвечена ✳ (23.11.2026).
            <div
              className={
                'absolute bg-[radial-gradient(closest-side,color-mix(in_srgb,white_30%,transparent),transparent)] ' +
                (narrow
                  ? 'inset-x-0 h-1/2 ' + (serve.side === 0 ? 'top-0' : 'top-1/2')
                  : 'inset-y-0 w-1/2 ' + (serve.side === 0 ? 'left-0' : 'left-1/2'))
              }
            />
          )}
          {!narrow && (
            <>
              <Figure src={src1} side="left" photo={!!(player1.figure || player1.avatar)} dim={serving(0) === false} />
              <Figure src={src2} side="right" photo={!!(player2.figure || player2.avatar)} dim={serving(1) === false} />
            </>
          )}
          {cardBox && <TableFrame w={cardBox[0]} h={cardBox[1]} notch={notch} depth={depth} net={narrow ? netBox : bodyBox} narrow={narrow} />}
        </div>
        {d && (
          <svg aria-hidden className="pointer-events-none absolute inset-0 -z-10 size-full overflow-visible">
            <path d={d} fill="none" className="stroke-current/20" strokeWidth={1.5} />
          </svg>
        )}
        <div
          ref={capRef}
          className="absolute top-0 left-1/2 flex max-w-[calc(100%-150px)] -translate-x-1/2 flex-col items-center gap-0.5 px-2 pt-2 pb-2.5 text-center text-neutral-900"
          data-testid="board-title"
        >
          <div className="max-w-full truncate text-[13px] leading-tight font-bold md:text-[17px]" title={title}>{title}</div>
          <div className="max-w-full truncate text-[10px] font-semibold tracking-[0.1em] text-neutral-500 uppercase md:text-[11px] md:tracking-[0.14em]">{caption}</div>
        </div>


        {narrow ? (
          // Телефон — стол вдоль ✳ (23.11.2026): игрок 1 сверху, игрок 2 снизу, сетка поперёк со счётом матча.
          <div className="flex min-h-0 flex-1 flex-col pb-[68px]" style={{ paddingTop: depth + 8 }}>
            <Half n={1} p={player1} value={a} lead={a > b} side="left" src={src1} photo={!!(player1.figure || player1.avatar)} narrow serving={serving(0)} onServe={onServe(0)} {...cardOf(0)} onStep={onStep && ((x) => onStep(0, x))} edit={edit(0)} />
            <div className="flex h-14 shrink-0 items-center justify-center">
              <div ref={netRef}>{center}</div>
            </div>
            <Half n={2} p={player2} value={b} lead={b > a} side="right" src={src2} photo={!!(player2.figure || player2.avatar)} narrow serving={serving(1)} onServe={onServe(1)} {...cardOf(1)} onStep={onStep && ((x) => onStep(1, x))} edit={edit(1)} />
          </div>
        ) : (
          <>
            {/* Десктоп: фигуры и аватары — в нижних углах, ряд счёта по центру. */}
            <div ref={bodyRef} className="relative my-auto px-10 py-6">
              <div className="mx-auto grid max-w-[34%] min-w-[520px] grid-cols-[1fr_auto_1fr] items-center gap-4">
                <SidePoints n={1} p={player1} value={a} lead={a > b} side="left" onStep={onStep && ((x) => onStep(0, x))} edit={edit(0)} />
                <div className="flex min-w-[84px] flex-col items-center gap-1.5">{center}</div>
                <SidePoints n={2} p={player2} value={b} lead={b > a} side="right" onStep={onStep && ((x) => onStep(1, x))} edit={edit(1)} />
              </div>
            </div>
            <div className="pointer-events-none absolute inset-x-10 bottom-10 flex items-end justify-between gap-4 [&>*]:pointer-events-auto [&>*]:max-w-[calc(50%-200px)]">
              <PlayerTag n={1} p={player1} src={src1} side="left" serving={serving(0)} onServe={onServe(0)} {...cardOf(0)} />
              <PlayerTag n={2} p={player2} src={src2} side="right" serving={serving(1)} onServe={onServe(1)} {...cardOf(1)} />
            </div>
          </>
        )}
        {below && <div className="pointer-events-none absolute inset-x-0 bottom-[64px] z-10 flex justify-center [&>*]:pointer-events-auto">{below}</div>}
        {tab}
      </div>
      {/* Партии — под карточкой, до них прокручивают ✳ (23.11.2026): телефон — списком, десктоп — таблицей. */}
      {rows > 0 &&
        (narrow ? (
          <GamesList games={games} rows={rows} live={live} draft={draft} selected={selected} onSelect={onSelect} avatars={[src1, src2]} players={[player1, player2]} />
        ) : (
          <GamesTable games={games} rows={rows} live={live} draft={draft} selected={selected} onSelect={onSelect} avatars={[src1, src2]} players={[player1, player2]} />
        ))}
    </section>
  );
}
