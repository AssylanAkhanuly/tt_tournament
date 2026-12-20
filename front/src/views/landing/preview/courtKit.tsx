'use client';

/* Общие детали варианта 1: кружок со стрелкой, кнопки листания, лента во всю ширину, размеры заголовков ✳ 20.12.2026. */

import { useEffect, useRef, type ReactNode, type RefObject } from 'react';

import { IconNext, IconPrev } from './courtIcons';

export const INNER = 'px-3 md:px-8';
export const H2 = 'm-0 font-medium tracking-[-0.045em] text-balance text-sky-950';
export const H2_SIZE = 'text-[30px] leading-[1.06] md:text-[48px]';
export const PILL = 'inline-flex h-8 w-fit items-center rounded-full border px-3 text-[13px] leading-none';
/** Ссылка на раздел справа от заголовка блока. */
export const HEAD_LINK = `${PILL} border-sky-950/25 whitespace-nowrap text-sky-950 transition-colors hover:bg-sky-950 hover:text-white`;
export const FILL = 'absolute inset-0 size-full object-cover';
/** Блок или лента во всю ширину экрана из колонки страницы. */
export const WIDE = 'ml-[calc(50%-50vw)] w-screen';
/** Карточки ленты уходят за оба края окна, а первая в покое стоит по левому краю колонки. */
const EDGE = 'scroll-px-[max(1.25rem,calc(50vw-42.25rem))] px-[max(1.25rem,calc(50vw-42.25rem))] md:scroll-px-[max(2.75rem,calc(50vw-42.25rem))] md:px-[max(2.75rem,calc(50vw-42.25rem))]';
const SCROLL = '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

export function Round({ children, dark = true, size = 'size-9' }: { children: ReactNode; dark?: boolean; size?: string }) {
  return <span className={`flex shrink-0 items-center justify-center rounded-full transition-colors ${size} ${dark ? 'bg-sky-950 text-white' : 'bg-white text-sky-950'}`}>{children}</span>;
}

function Arrows({ onStep, testId }: { onStep: (d: 1 | -1) => void; testId?: string }) {
  const base = 'flex size-11 cursor-pointer items-center justify-center rounded-full border p-0 outline-offset-2 outline-sky-950 transition-colors focus-visible:outline-2';
  return (
    <div className="flex gap-2" data-testid={testId}>
      <button type="button" aria-label="Назад" onClick={() => onStep(-1)} className={`${base} border-sky-950/40 bg-transparent text-sky-950 hover:bg-white`}><IconPrev className="size-5.5" /></button>
      <button type="button" aria-label="Вперёд" onClick={() => onStep(1)} className={`${base} border-sky-950 bg-sky-950 text-white hover:bg-sky-900`}><IconNext className="size-5.5" /></button>
    </div>
  );
}

/** Сдвинуть ленту на шаг: чуть больше половины экрана. */
export const stepRow = (row: RefObject<HTMLDivElement | null>, d: 1 | -1) => row.current?.scrollBy({ left: d * row.current.clientWidth * 0.6, behavior: 'smooth' });

/** Заголовок блока: значок раздела, название, ссылки справа. */
export function Head({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="mb-7 flex items-center justify-between gap-4 md:mb-10">
      <h2 className={`${H2} ${H2_SIZE} flex min-w-0 items-center gap-3 md:gap-5`}>
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-sky-950 text-white md:size-16">{icon}</span>
        {title}
      </h2>
      <span className="flex gap-1.5">{children}</span>
    </div>
  );
}

/** Размер значка в заголовке блока. */
export const HEAD_ICON = 'size-6 md:size-8';

/** Лента карточек со стрелками — сборная и альбомы (просьба владельца продукта: «прокрутка во всю ширину»). `centered` —
 *  открывается на карточке с `data-center` посередине экрана. `rowRef` — листают свои кнопки снаружи (`stepRow`), стрелок под
 *  лентой тогда нет. */
export function Strip({ children, label, testId, centered = false, rowRef }: { children: ReactNode; label: string; testId: string; centered?: boolean; rowRef?: RefObject<HTMLDivElement | null> }) {
  const own = useRef<HTMLDivElement>(null);
  const row = rowRef ?? own;
  useEffect(() => {
    const el = row.current;
    const mid = centered ? el?.querySelector<HTMLElement>('[data-center]') : null;
    if (!el || !mid) return;
    const place = () => {
      el.scrollLeft = mid.offsetLeft + mid.offsetWidth / 2 - el.clientWidth / 2;
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [centered, row]);
  return (
    <>
      <div ref={row} role="group" aria-label={label} className={`${WIDE} ${EDGE} ${SCROLL} relative flex snap-x gap-3 overflow-x-auto py-1.5`} data-testid={testId}>{children}</div>
      {!rowRef && <div className="mt-5 flex justify-end px-3 md:px-8"><Arrows onStep={(d) => stepRow(row, d)} testId={`${testId}-arrows`} /></div>}
    </>
  );
}
