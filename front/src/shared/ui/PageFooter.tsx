'use client';

/* Нижняя полоса действий страницы ✳ (01.12.2026, решение владельца продукта: «кнопки — в нижнюю полосу действий»).
   Оболочка держит элемент-место внизу рабочей области (`PageFooterSlot`), экран кладёт туда свои кнопки порталом
   (`PageFooter`) — так кнопки живут в состоянии экрана. Вне оболочки не рисуются. Слой shared: класть кнопки в
   полосу могут и фичи (виджет оболочки им недоступен). */

import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const PageFooterContext = createContext<HTMLElement | null>(null);

export const PageFooterSlot = PageFooterContext.Provider;

export function PageFooter({ children }: { children: ReactNode }) {
  const slot = useContext(PageFooterContext);
  return slot ? createPortal(children, slot) : null;
}
