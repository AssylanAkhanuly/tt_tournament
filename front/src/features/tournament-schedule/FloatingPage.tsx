import type { ReactNode } from 'react';

/** Экран, который прокручивается целиком ✳ (31.12.2026, просьба владельца продукта): вкладки сверху и кнопки снизу плавают над содержимым,
 *  поэтому край области ничего не срезает. `page` — экран раздела кабинета: содержимое уходит под плавающую шапку (`--page-top`; у корня
 *  экрана — `data-page-top`) и под нижнюю панель телефона. */
export function FloatingPage({ page = false, footer, children }: { page?: boolean; footer: ReactNode; children: ReactNode }) {
  return (
    <div className={'relative flex min-h-0 flex-1 flex-col' + (page ? ' max-md:-mb-[calc(96px+env(safe-area-inset-bottom))]' : '')}>
      <div
        className={'flex min-h-0 flex-1 flex-col overflow-y-auto pb-20 ' + (page ? 'pt-[var(--page-top,0px)] max-md:pb-[calc(170px+env(safe-area-inset-bottom))]' : '')}
        data-testid="floating-page"
      >
        {children}
      </div>
      <footer
        className={
          'pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 px-6 py-3 *:pointer-events-auto max-md:px-4 [&_.button]:disabled:bg-[color-mix(in_srgb,var(--surface)_60%,var(--bg))] [&_.button]:disabled:text-neutral-500 [&_.button]:disabled:opacity-100 ' +
          (page ? 'max-md:bottom-[calc(96px+env(safe-area-inset-bottom))]' : '')
        }
      >
        {footer}
      </footer>
    </div>
  );
}
