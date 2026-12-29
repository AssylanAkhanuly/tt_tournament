'use client';

/* Кнопки страницы Лиги — в строке её вкладок ✳ (30.12.2026, просьба владельца продукта): отбор слева, действия справа. Уже 1024
   места рядом с вкладками нет — обычной строкой там, где стоит компонент. */

import { useSyncExternalStore, type ReactNode } from 'react';

import { PageCorner } from '@/widgets/app-shell';

const onResize = (run: () => void) => {
  window.addEventListener('resize', run);
  return () => window.removeEventListener('resize', run);
};

export function TabsLine({ left, right }: { left?: ReactNode; right?: ReactNode }) {
  const tight = useSyncExternalStore(onResize, () => window.innerWidth < 1024, () => false);
  if (!left && !right) return null;
  if (tight)
    return (
      <div className="flex shrink-0 items-center gap-2">
        {left}
        <span className="ml-auto flex gap-2">{right}</span>
      </div>
    );
  return (
    <>
      <PageCorner side="left"><div className="flex h-11 items-center">{left}</div></PageCorner>
      <PageCorner><div className="-mr-3 flex h-11 items-center gap-2">{right}</div></PageCorner>
    </>
  );
}
