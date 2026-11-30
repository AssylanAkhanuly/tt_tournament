'use client';

/* Перетаскивание на доске планов ✳ (22.11.2026, решение владельца продукта:
   «как в календаре — растягивать пункты и создавать протягиванием»).

   Один обработчик указателя на дорожку строки, два жеста:

   - **создание** — нажали на пустой день и протянули по строке: выделение
     идёт за указателем, отпустили — окно создания на выбранные дни (щелчок без
     протягивания — один день, как раньше);
   - **растягивание** — тянут за край пункта (`data-edge="start" | "end"`):
     край идёт по дням, начало не уходит за конец; отпустили — новые даты
     уходят на сервер;
   - **перенос** ✳ (30.11.2026) — тянут сам пункт (`data-move`): он едет по
     дням целиком, длина та же. Жест начинается, только когда указатель ушёл
     дальше `MOVE_SLOP` пикселей: до того это щелчок, и пункт открывает свою
     карточку как раньше. Щелчок, которым кончился перенос, карточку не
     открывает — `pressSuppressed()` для владельца карточки.

   День под указателем считается по доле ширины дорожки — столбцы равные.
   Указатель захватывается дорожкой (`setPointerCapture`): жест не теряется,
   если увести мышь за строку. Права решает сервер — сюда приходят только
   флаги строки (`canCreate`) и пункта (`canMove`). */

import { useRef, useState, type PointerEvent } from 'react';

import type { BoardItem, BoardRow } from '@/entities/national';

const DAY = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const shift = (day: string, n: number) => iso(new Date(Date.parse(day + 'T00:00:00Z') + n * DAY));
const between = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
/** Сколько пикселей указатель проходит, прежде чем щелчок по пункту станет переносом (число наше). */
const MOVE_SLOP = 4;
/** Сколько после переноса щелчок по пункту не открывает карточку, мс (число наше). */
const PRESS_QUIET = 400;

export type BoardDrag =
  | { kind: 'create'; rowId: string; a: string; b: string }
  | { kind: 'resize'; rowId: string; item: BoardItem; edge: 'start' | 'end'; start: string; end: string }
  | { kind: 'move'; rowId: string; item: BoardItem; anchor: string; start: string; end: string };

export function useBoardDrag({
  from,
  days,
  onCreate,
  onDates,
}: {
  from: Date;
  days: number;
  onCreate: (row: BoardRow, start: string, end: string) => void;
  /** Новые даты пункта — после растягивания или переноса. */
  onDates: (item: BoardItem, start: string, end: string) => void;
}) {
  const [drag, setDrag] = useState<BoardDrag | null>(null);
  const live = useRef<BoardDrag | null>(null);
  /** Нажали на пункт, но ещё не сдвинули: может оказаться щелчком. */
  const pending = useRef<{ rowId: string; item: BoardItem; x: number; anchor: string; pointerId: number } | null>(null);
  const movedAt = useRef(0);
  const put = (d: BoardDrag | null) => {
    live.current = d;
    setDrag(d);
  };

  /** День под указателем: доля ширины дорожки, в пределах окна. */
  const dayAt = (track: HTMLElement, x: number) => {
    const r = track.getBoundingClientRect();
    const n = Math.min(days - 1, Math.max(0, Math.floor(((x - r.left) / r.width) * days)));
    return iso(new Date(from.getTime() + n * DAY));
  };

  function trackProps(row: BoardRow, canCreate: boolean) {
    return {
      'data-track': '',
      onPointerDown(e: PointerEvent<HTMLElement>) {
        if (e.button !== 0) return;
        const t = e.target as HTMLElement;
        const handle = t.closest<HTMLElement>('[data-edge]');
        if (handle) {
          const item = row.items.find((i) => i.id === handle.dataset.item);
          if (!item?.canMove) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          put({ kind: 'resize', rowId: row.member.id, item, edge: handle.dataset.edge as 'start' | 'end', start: item.startsOn, end: item.endsOn });
          return;
        }
        if (t.closest('[data-move]')) return; // пункт — в onPointerDownCapture
        if (!canCreate || !t.closest('[data-testid="plan-board-cell"]')) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        const d = dayAt(e.currentTarget, e.clientX);
        put({ kind: 'create', rowId: row.member.id, a: d, b: d });
      },
      /* Нажатие на пункт ловится на погружении: кнопка карточки (`usePress` react-aria) дальше его не
         пускает. Без preventDefault — пока указатель не ушёл, это щелчок, он открывает карточку. */
      onPointerDownCapture(e: PointerEvent<HTMLElement>) {
        if (e.button !== 0) return;
        const body = (e.target as HTMLElement).closest<HTMLElement>('[data-move]');
        const item = body && row.items.find((i) => i.id === body.dataset.item);
        if (item?.canMove) pending.current = { rowId: row.member.id, item, x: e.clientX, anchor: dayAt(e.currentTarget, e.clientX), pointerId: e.pointerId };
      },
      onPointerMove(e: PointerEvent<HTMLElement>) {
        const p = pending.current;
        // Кнопку отпустили, а отпускание до дорожки не дошло (его съел щелчок карточки) — нажатия больше нет.
        if (p && !(e.buttons & 1)) pending.current = null;
        else if (p && p.rowId === row.member.id && Math.abs(e.clientX - p.x) > MOVE_SLOP) {
          pending.current = null;
          e.currentTarget.setPointerCapture(p.pointerId);
          put({ kind: 'move', rowId: p.rowId, item: p.item, anchor: p.anchor, start: p.item.startsOn, end: p.item.endsOn });
        }
        const d = live.current;
        if (!d || d.rowId !== row.member.id) return;
        const day = dayAt(e.currentTarget, e.clientX);
        if (d.kind === 'create') {
          if (day !== d.b) put({ ...d, b: day });
          return;
        }
        if (d.kind === 'move') {
          const n = between(d.anchor, day);
          const next = { start: shift(d.item.startsOn, n), end: shift(d.item.endsOn, n) };
          if (next.start !== d.start) put({ ...d, ...next });
          return;
        }
        // Край не переходит через другой: пункт не короче одного дня.
        const next = d.edge === 'start' ? { start: day < d.end ? day : d.end, end: d.end } : { start: d.start, end: day > d.start ? day : d.start };
        if (next.start !== d.start || next.end !== d.end) put({ ...d, ...next });
      },
      onPointerUp() {
        pending.current = null;
        const d = live.current;
        if (!d || d.rowId !== row.member.id) return;
        put(null);
        if (d.kind === 'move') movedAt.current = Date.now();
        if (d.kind === 'create') {
          const [lo, hi] = d.a <= d.b ? [d.a, d.b] : [d.b, d.a];
          onCreate(row, lo, hi);
        } else if (d.start !== d.item.startsOn || d.end !== d.item.endsOn) {
          onDates(d.item, d.start, d.end);
        }
      },
      onPointerCancel() {
        pending.current = null;
        put(null);
      },
    };
  }

  /** Отпускание после переноса приходится на сам пункт — его «щелчок» карточку не открывает. */
  const pressSuppressed = () => Date.now() - movedAt.current < PRESS_QUIET;

  return { drag, trackProps, pressSuppressed };
}
