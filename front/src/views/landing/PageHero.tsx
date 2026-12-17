/* Шапка страницы сайта ✳ (12.12.2026, просьба владельца продукта: «как у новостей — на каждой странице»; SITE.md).
   Сетка линий, заголовок по центру и, если у страницы есть поиск, — серая «таблетка» с коралловой кнопкой «Найти».
   Одна на ленту новостей, новость, документы, календарь, руководство, партнёров, контакты, галерею, сборные и поиск;
   до того у части страниц была тёмная полоса `SiteBand`. Своя шапка — только у `/competitions`, страницы соревнования
   (снимок зала) и тёмных «Результатов». */

import { Search } from 'lucide-react';
import type { ReactNode } from 'react';

import { CONDENSED } from './landingStyles';
import { GridBackdrop } from './NewsCards';
import { CONTAINER } from './shot';
import { TITLE } from './SiteFrame';

export function PageHero({ title, kicker, children, dark = false }: { title: ReactNode; /** Строка над заголовком: «← Новости». */ kicker?: ReactNode; children?: ReactNode; dark?: boolean }) {
  // ✳ 16.12.2026 тёмные страницы (образец toulousefc.com): огромный узкий заголовок прописными, без сетки линий.
  if (dark)
    return (
      <section className="relative">
        {/* Заголовок мельче и ближе к содержимому ✳ 17.12.2026 (замечание федерации, docs/refs/zamechaniya-sayt-2026-12-17.md). */}
        <div className={`${CONTAINER} flex flex-col items-center gap-4 pt-8 pb-4 text-center md:gap-5 md:pt-10 md:pb-6`}>
          {kicker && <div className="-mb-2 text-sm font-medium text-white/70 md:-mb-4">{kicker}</div>}
          <h1 className={`${CONDENSED} m-0 max-w-5xl text-[clamp(34px,5.5vw,76px)] leading-[0.9] text-white`} data-testid="site-page-title">
            {title}
          </h1>
          {children}
        </div>
      </section>
    );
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
export function HeroSearch({ action, q, placeholder, testId, submitTestId, keep = {}, dark = false }: {
  action: string;
  q: string;
  placeholder: string;
  testId: string;
  submitTestId?: string;
  keep?: Record<string, string | undefined>;
  dark?: boolean;
}) {
  if (dark)
    return (
      <form action={action} method="get" role="search" className="flex w-full max-w-2xl min-w-0 items-center gap-2 rounded-2xl bg-sky-900/80 p-1.5 pl-5 ring-1 ring-white/10 focus-within:ring-yellow-400">
        {Object.entries(keep).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
        <Search className="size-5 shrink-0 text-yellow-400" aria-hidden />
        <input name="q" defaultValue={q} placeholder={placeholder} aria-label={placeholder} maxLength={200} className="h-11 min-w-0 flex-1 border-0 bg-transparent text-base text-ellipsis text-white outline-none placeholder:text-white/50" data-testid={testId} />
        <button type="submit" className={`${CONDENSED} h-11 shrink-0 cursor-pointer rounded-xl border-0 bg-yellow-400 px-5 text-sm text-sky-950 hover:bg-yellow-300 md:px-7`} data-testid={submitTestId}>
          Найти
        </button>
      </form>
    );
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
