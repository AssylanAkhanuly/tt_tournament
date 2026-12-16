'use client';

/* Полоса отбора под поиском шапки ✳ (12.12.2026, просьба владельца продукта; SITE.md «Шапка страницы») — месяцы
   календаря, папки документов. Стоит по центру и растёт от середины до полной ширины страницы; не поместилась —
   прокручивается, край тает с той стороны, куда ещё есть что листать, там же — стрелка (на телефоне листают пальцем).
   `first` — пункт, который не прокручивается («Предстоящие»). Внутри — ссылки с отбором: страницу рисует сервер.
   Пункт с `data-near` при открытии оказывается в видимой части. */

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

/** Стрелка поверх полосы ✳ 16.12.2026 — тёмная (страницы с полосой — календарь и документы — тёмные): непрозрачная,
    чтобы пункты под ней не просвечивали. */
const ARROW = 'absolute top-1/2 hidden size-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0 bg-sky-900 p-0 text-white ring-1 ring-white/15 hover:bg-sky-800 md:flex';

export function CenterStrip({ label, first, current, testId, children }: {
  label: string;
  first?: ReactNode;
  /** Выбранное значение: сменилось — полоса встаёт к нему. */
  current: string;
  testId: string;
  children: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => setMore({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
    const on = el.querySelector<HTMLElement>('[data-near]');
    if (on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
    const size = new ResizeObserver(measure);
    size.observe(el);
    el.addEventListener('scroll', measure, { passive: true });
    return () => {
      size.disconnect();
      el.removeEventListener('scroll', measure);
    };
  }, [current]);

  const go = (by: number) => track.current?.scrollBy({ left: by * track.current.clientWidth * 0.7, behavior: 'smooth' });
  return (
    <nav aria-label={label} className="flex w-full items-center justify-center gap-2" data-testid={testId}>
      {first}
      <div className="relative min-w-0">
        <div
          ref={track}
          style={{ '--l': more.left ? '5rem' : '0px', '--r': more.right ? '5rem' : '0px' } as CSSProperties}
          className="flex gap-2 overflow-x-auto [mask-image:linear-gradient(to_right,transparent,black_var(--l),black_calc(100%-var(--r)),transparent)] [scrollbar-width:none]"
        >
          {children}
        </div>
        {more.left && (
          <button type="button" onClick={() => go(-1)} aria-label="Раньше" className={`left-0 ${ARROW}`}>
            <ChevronLeft className="size-4" aria-hidden />
          </button>
        )}
        {more.right && (
          <button type="button" onClick={() => go(1)} aria-label="Дальше" className={`right-0 ${ARROW}`}>
            <ChevronRight className="size-4" aria-hidden />
          </button>
        )}
      </div>
    </nav>
  );
}
