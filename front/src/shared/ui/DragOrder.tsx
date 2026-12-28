'use client';

/* Порядок перетаскиванием ✳ 28.12.2026 (просьба владельца продукта; dnd kit, как в группах расписания). Берут мышью за всю
   карточку или за ручку ⠿, пальцем — после короткого удержания (иначе страница не листалась бы), с клавиатуры — пробел,
   стрелки, пробел, Esc — отмена. Под курсором едет сама карточка (`lifted`), на её
   будущем месте — пустая пунктирная рамка, соседи плавно расступаются, брошенная карточка доезжает до рамки. При «уменьшить
   движение» всё то же без анимации. Что рисовать и куда сохранять,
   решает вызывающий: здесь только порядок id. */

import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  TouchSensor,
  useDndContext,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
} from '@dnd-kit/core';
import { GripVertical } from 'lucide-react';
import { useCallback, useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';

/** Место — ближайшее к курсору; с клавиатуры — ближайшее к самой карточке. */
const still = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const SLIDE = { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' };

const nearest: CollisionDetection = (args) => {
  const at = args.pointerCoordinates;
  if (!at) return closestCenter(args);
  let best: { id: string | number; far: number } | null = null;
  for (const c of args.droppableContainers) {
    const r = args.droppableRects.get(c.id);
    if (!r) continue;
    const far = Math.hypot(r.left + r.width / 2 - at.x, r.top + r.height / 2 - at.y);
    if (!best || far < best.far) best = { id: c.id, far };
  }
  return best ? [{ id: best.id }] : [];
};

function moveTo(ids: string[], id: string, over: string): string[] {
  const list = [...ids];
  const to = list.indexOf(over);
  list.splice(list.indexOf(id), 1);
  list.splice(to, 0, id);
  return list;
}

export function DragOrder({ ids, onOrder, lifted, children }: {
  ids: string[];
  onOrder: (ids: string[]) => void;
  /** Что едет под курсором — копия карточки или строки. */
  lifted: (id: string) => ReactNode;
  /** `active` — кого несут: на его месте рисуется пустая рамка. */
  children: (ids: string[], active: string | null) => ReactNode;
}) {
  const [active, setActive] = useState<string | null>(null);
  const [live, setLive] = useState<string[] | null>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );
  const stop = () => {
    setActive(null);
    setLive(null);
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={nearest}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={(e) => {
        setActive(String(e.active.id));
        setLive(ids);
      }}
      onDragOver={({ active: a, over }) => {
        if (over && over.id !== a.id) setLive((now) => moveTo(now ?? ids, String(a.id), String(over.id)));
      }}
      onDragCancel={stop}
      onDragEnd={({ active: a, over }) => {
        // Быстрый рывок отпускают раньше, чем список успел перестроиться, — тогда место берём из самого броска.
        const list = over && over.id !== a.id ? moveTo(live ?? ids, String(a.id), String(over.id)) : (live ?? ids);
        if (list.some((id, i) => id !== ids[i])) onOrder(list);
        stop();
      }}
    >
      {children(live ?? ids, active)}
      <DragOverlay dropAnimation={still() ? null : SLIDE}>
        {active && (
          <div className="pointer-events-none size-full cursor-grabbing rounded-2xl shadow-[0_24px_48px_-16px_color-mix(in_srgb,var(--color-sky-950)_50%,transparent)]" aria-hidden data-testid="drag-overlay">
            {lifted(active)}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

export type DragBits = {
  hold: (el: HTMLElement | null) => void;
  /** На карточку целиком: мышь и палец. */
  grab: HTMLAttributes<HTMLElement>;
  handle: ReactNode;
  dragging: boolean;
};

/** Один элемент порядка. `hold` (ref) — на карточку или на ручку: ручка в таблице держит всю свою строку. */
export function DragItem({ id, name, children }: { id: string; name: string; children: (d: DragBits) => ReactNode }) {
  const { attributes, listeners, setNodeRef: setDrag, setActivatorNodeRef, isDragging } = useDraggable({ id });
  const { setNodeRef: setDrop } = useDroppable({ id });
  const { active } = useDndContext();
  const [node, setNode] = useState<HTMLElement | null>(null);
  const was = useRef<{ x: number; y: number } | null>(null);
  const hold = useCallback((el: HTMLElement | null) => {
    const box = el?.closest('tr') ?? el;
    setNode(box);
    setDrag(box);
    setDrop(box);
  }, [setDrag, setDrop]);
  // Расступаются: место сменилось — едем с того, где элемент сейчас виден (в том числе посреди прошлого движения).
  // `offset*` движения не замечает, поэтому мерки места верны и на ходу.
  useLayoutEffect(() => {
    const el = node;
    if (!el) return;
    const at = { x: el.offsetLeft, y: el.offsetTop };
    const from = was.current;
    was.current = at;
    if (!from || !active || active.id === id || still() || (from.x === at.x && from.y === at.y)) return;
    const now = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    el.getAnimations().filter((a) => a.id === 'slide').forEach((a) => a.cancel());
    el.animate([{ transform: `translate(${from.x - at.x + now.m41}px, ${from.y - at.y + now.m42}px)` }, { transform: 'none' }], { ...SLIDE, id: 'slide' });
  });
  const on = (listeners ?? {}) as Record<string, (e: unknown) => void>;
  // Строка таблицы и карточка сами отзываются на нажатие — с ручки оно до них не доходит.
  const hush = (e: { stopPropagation: () => void }) => e.stopPropagation();
  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      aria-label={name + ' — переставить'}
      onMouseDown={(e) => {
        on.onMouseDown?.(e);
        hush(e);
      }}
      onTouchStart={(e) => {
        on.onTouchStart?.(e);
        hush(e);
      }}
      onKeyDown={(e) => {
        on.onKeyDown?.(e);
        hush(e);
      }}
      onPointerDown={hush}
      onClick={hush}
      className="inline-flex size-7 shrink-0 cursor-grab items-center justify-center rounded-lg border-0 bg-white p-0 text-neutral-500 outline-none hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-brand-400"
      data-testid="drag-handle"
    >
      <GripVertical size={15} aria-hidden />
    </button>
  );
  return children({
    hold,
    grab: { onMouseDown: on.onMouseDown, onTouchStart: on.onTouchStart } as HTMLAttributes<HTMLElement>,
    handle,
    dragging: isDragging,
  });
}
