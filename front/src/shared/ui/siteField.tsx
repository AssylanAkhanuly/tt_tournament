/* Полоса поиска и отбора страниц сайта ✳ 28.12.2026 (просьба владельца продукта: «поиск и кнопки — одинаковые»): белые, высота 48,
   углы 12 — как кнопки шапки; тонкая кромка, без тени. Одна на все страницы: у новостей, документов и команды отбор живёт в адресе
   (`HeroSearch`, `SiteFilterMenu`), у рейтингов — в таблице (`DataTable site`, `TableTools site`). */

import type { FormHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { useSiteText } from '@/shared/i18n/Site';

export const FIELD = 'flex h-12 items-center rounded-[0.75rem] bg-white ring-1 ring-sky-950/10 transition-shadow';
export const FIELD_BUTTON = `${FIELD} shrink-0 cursor-pointer border-0 px-4 font-[inherit] text-[0.9375rem] font-medium whitespace-nowrap outline-offset-2 outline-sky-950 focus-visible:outline-2`;
/** Отбор включён. `!` — белая подложка и кромка `FIELD` стоят в сборке позже и перебивали: выходило белым по белому. */
export const FIELD_ON = 'bg-sky-950! text-white ring-sky-950!';
export const FIELD_OFF = 'text-sky-950 hover:ring-sky-950/30';

/** Поиск: лупа слева, отправка — значком справа. `children` — скрытые поля формы. */
export function SiteSearch({ input, submitTestId, children, ...form }: FormHTMLAttributes<HTMLFormElement> & { input: InputHTMLAttributes<HTMLInputElement> & { 'data-testid'?: string }; submitTestId?: string; children?: ReactNode }) {
  const tr = useSiteText();
  const hint = tr(input.placeholder ?? 'Поиск');
  return (
    <form role="search" className={`${FIELD} w-full min-w-0 flex-1 gap-3 pr-1.5 pl-4 focus-within:ring-sky-950/40 md:max-w-md`} {...form}>
      {children}
      <svg viewBox="0 0 24 24" aria-hidden className="size-5 shrink-0 text-sky-950/45" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
      <input maxLength={200} className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 font-[inherit] text-[0.9375rem] text-ellipsis text-sky-950 outline-none placeholder:text-sky-950/45" {...input} placeholder={hint} aria-label={hint} />
      <button type="submit" aria-label={tr('Найти')} className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[0.5625rem] bg-sky-950 text-white outline-offset-2 outline-sky-950 transition-colors hover:bg-sky-800 focus-visible:outline-2" data-testid={submitTestId}>
        <svg viewBox="0 0 24 24" aria-hidden className="size-4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>
      </button>
    </form>
  );
}
