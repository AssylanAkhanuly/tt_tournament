import { ArrowUpRight, ChevronRight } from 'lucide-react';
import Link from 'next/link';

import type { SearchGroup, SearchHit } from '@/server/site/search';

/** Как `PER_GROUP` сервера: группа упёрлась в предел — «10+». Сам модуль поиска серверный, сюда не импортируется. */
const PER_GROUP = 10;

import { HeroSearch, PageHero } from './PageHero';
import { HEADING, SiteFrame } from './SiteFrame';

/* Поиск по сайту ✳ (03.12.2026, «ТЗ новый сайт» §7; SITE.md): строка поиска в полосе заголовка (форма `?q=`),
   ниже — найденное группами (новости, документы, соревнования, спортсмены, руководство, партнёры), строка ведёт
   на свою страницу. Документ — сразу файл, в новой вкладке. */

export function SearchView({ q, groups, tooShort }: { q: string; groups: SearchGroup[]; tooShort: boolean }) {
  const total = groups.reduce((n, g) => n + g.hits.length, 0);
  return (
    <SiteFrame testId="site-search">
      <PageHero title="Поиск">
        <HeroSearch action="/search" q={q} placeholder="Новости, документы, соревнования, спортсмены" testId="search-input" submitTestId="search-submit" />
      </PageHero>
      <div className="mx-auto max-w-7xl px-4 pb-14 md:px-8 md:pb-20">
        {tooShort ? (
          <p className="m-0 text-neutral-500" data-testid="search-short">Запрос — от двух знаков</p>
        ) : q && !total ? (
          <p className="border border-dashed border-neutral-300 px-6 py-10 text-center text-neutral-500" data-testid="search-empty">
            По запросу «{q}» ничего не найдено
          </p>
        ) : (
          <div className="grid gap-12 lg:grid-cols-2">
            {groups.map((g) => (
              <section key={g.key} aria-labelledby={`search-${g.key}`} data-testid="search-group" data-group={g.key}>
                <h2 id={`search-${g.key}`} className={`${HEADING} m-0 flex items-baseline gap-3 border-b border-neutral-200 pb-3`}>
                  {g.label} <span className="text-neutral-400">{g.hits.length === PER_GROUP ? `${PER_GROUP}+` : g.hits.length}</span>
                </h2>
                <ul className="m-0 list-none p-0">
                  {g.hits.map((h) => (
                    <Hit key={h.id + h.href} h={h} external={g.key === 'documents'} />
                  ))}
                </ul>
                {g.more && (
                  <Link href={g.more} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-500 uppercase hover:text-brand-600" data-testid="search-more">
                    Все результаты <ChevronRight className="size-4" aria-hidden />
                  </Link>
                )}
              </section>
            ))}
          </div>
        )}
      </div>
    </SiteFrame>
  );
}

function Hit({ h, external }: { h: SearchHit; external: boolean }) {
  const body = (
    <>
      {h.image !== undefined && (
        <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden border border-neutral-200 bg-white">
          {h.image && (
            // eslint-disable-next-line @next/next/no-img-element -- картинка из хранилища или со старого сайта
            <img src={h.image} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
          )}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-semibold break-words text-neutral-900 group-hover:text-brand-600" data-testid="search-hit-title">
          {h.title}
        </span>
        {h.meta && <span className="text-sm text-neutral-500">{h.meta}</span>}
      </span>
      {external && <ArrowUpRight className="size-4 shrink-0 text-neutral-400" aria-hidden />}
    </>
  );
  const cls = 'group flex items-center gap-4 border-b border-neutral-200 py-3 hover:bg-neutral-50';
  return (
    <li data-testid="search-hit">
      {external ? (
        <a href={h.href} target="_blank" rel="noopener noreferrer" className={cls}>
          {body}
        </a>
      ) : (
        <Link href={h.href} className={cls}>
          {body}
        </Link>
      )}
    </li>
  );
}
