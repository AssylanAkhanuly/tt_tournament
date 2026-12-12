/* Шапка страницы сайта ✳ (12.12.2026, просьба владельца продукта: «как у новостей — на каждой странице»; SITE.md).
   Сетка линий, заголовок по центру и, если у страницы есть поиск, — серая «таблетка» с коралловой кнопкой «Найти».
   Одна на ленту новостей, новость, документы, календарь, руководство, партнёров, контакты, галерею, сборные и поиск;
   до того у части страниц была тёмная полоса `SiteBand`. Своя шапка — только у `/competitions`, страницы соревнования
   (снимок зала) и тёмных «Результатов». */

import { Search } from 'lucide-react';
import type { ReactNode } from 'react';

import { GridBackdrop } from './NewsCards';
import { CONTAINER } from './shot';
import { TITLE } from './SiteFrame';

export function PageHero({ title, kicker, children }: { title: ReactNode; /** Строка над заголовком: «← Новости». */ kicker?: ReactNode; children?: ReactNode }) {
  return (
    <section className="relative isolate overflow-hidden">
      <GridBackdrop />
      <div className={`${CONTAINER} flex flex-col items-center gap-6 pt-12 pb-10 text-center md:gap-8 md:pt-20 md:pb-14`}>
        {kicker && <div className="-mb-2 text-sm font-medium text-neutral-500 md:-mb-4">{kicker}</div>}
        <h1 className={`${TITLE} m-0 max-w-5xl`} data-testid="site-page-title">
          {title}
        </h1>
        {children}
      </div>
    </section>
  );
}

/** Поиск в шапке: обычная форма GET; `keep` — прочие параметры отбора, чтобы поиск их не сбросил. */
export function HeroSearch({ action, q, placeholder, testId, submitTestId, keep = {} }: {
  action: string;
  q: string;
  placeholder: string;
  testId: string;
  submitTestId?: string;
  keep?: Record<string, string | undefined>;
}) {
  return (
    <form action={action} method="get" role="search" className="flex w-full max-w-2xl min-w-0 items-center gap-2 rounded-full bg-neutral-100 p-1.5 pl-5 focus-within:ring-2 focus-within:ring-brand-300">
      {Object.entries(keep).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
      <Search className="size-5 shrink-0 text-qtt-coral" aria-hidden />
      <input
        name="q"
        defaultValue={q}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={200}
        className="h-11 min-w-0 flex-1 border-0 bg-transparent text-base text-ellipsis text-neutral-900 outline-none placeholder:text-neutral-400"
        data-testid={testId}
      />
      <button
        type="submit"
        className="h-11 shrink-0 cursor-pointer rounded-full border-0 bg-qtt-coral px-5 text-sm font-semibold text-white shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-qtt-coral)_22%,transparent)] hover:brightness-95 md:px-7"
        data-testid={submitTestId}
      >
        Найти
      </button>
    </form>
  );
}
