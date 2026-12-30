'use client';

/* Прокрутка до самого верха страницы ✳ (31.12.2026, просьба владельца продукта: «вкладки и кнопки плавают, прокрутка общая»). Область, которая
   начиналась под полосой поиска, срезала карточки её краем. Здесь она поднимается под полосу и вкладки (отрицательный отступ) и на столько же
   отступает внутри — содержимое стоит на месте, а при прокрутке уходит под плавающие кнопки, а не в срез.

   Плавающее помечают `data-float`; всё остальное, что стоит над областью, её останавливает. Область страницы в оболочке —
   `data-scroll-root`. Внутри другой прокрутки ничего не делает. */

import { useLayoutEffect, useRef } from 'react';

/** Классы плавающей полосы: сама щелчков не ловит, её кнопки — ловят. */
export const FLOAT_BAR = 'pointer-events-none relative z-10 [&>*]:pointer-events-auto';

export function useUnderHeader<T extends HTMLElement>(off = false) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const root = el?.closest<HTMLElement>('[data-scroll-root]');
    if (!el || !root || off) return;
    let lift = 0;
    const floats: Element[] = [];
    const measure = () => {
      const top = el.getBoundingClientRect().top + lift;
      let limit = root.getBoundingClientRect().top;
      for (let node: HTMLElement = el; node !== root; node = node.parentElement!) {
        if (node !== el && /auto|scroll/.test(getComputedStyle(node).overflowY)) { limit = top; break; }
        for (let s = node.previousElementSibling as HTMLElement | null; s; s = s.previousElementSibling as HTMLElement | null) {
          const box = s.getBoundingClientRect();
          if (!box.height || box.bottom > top + 1) continue;
          if (s.hasAttribute('data-float')) { if (!floats.includes(s)) { floats.push(s); seen.observe(s); } }
          else limit = Math.max(limit, box.bottom);
        }
      }
      const next = Math.max(0, Math.round(top - limit));
      if (next === lift) return;
      lift = next;
      Object.assign(el.style, { marginTop: `-${lift}px`, paddingTop: `${lift}px`, scrollPaddingTop: `${lift}px` });
    };
    const seen = new ResizeObserver(measure);
    seen.observe(root);
    seen.observe(el);
    measure();
    return () => { seen.disconnect(); Object.assign(el.style, { marginTop: '', paddingTop: '', scrollPaddingTop: '' }); };
  }, [off]);
  return ref;
}
