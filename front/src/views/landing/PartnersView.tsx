import { ArrowUpRight } from 'lucide-react';

import type { PartnerCard, PartnerGroup } from '@/server/site/partners';

import { DISPLAY, SiteBand, SiteFrame } from './SiteFrame';

/* «Партнёры» ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел Партнёры»: по категориям, карточка — логотип, название,
   описание, ссылка на официальный сайт; SITE.md). Логотипы цветные, на белом поле с рамкой: так их рисуют сами
   партнёры, и так они стоят на ttfrk.kz. Карточка с сайтом партнёра — ссылка целиком (в новой вкладке). */

export function PartnersView({ groups }: { groups: PartnerGroup[] }) {
  return (
    <SiteFrame testId="site-partners-page">
      <SiteBand title="Партнёры" />
      <div className="mx-auto flex max-w-7xl flex-col gap-14 px-4 py-12 md:px-8 md:py-16">
        {groups.length ? (
          groups.map((g) => (
            <section key={g.category} aria-labelledby={`partners-${g.category}`} data-testid="partner-group" data-category={g.category}>
              <h2 id={`partners-${g.category}`} className={`${DISPLAY} m-0 border-b border-neutral-200 pb-3 text-2xl font-bold text-brand-600 md:text-3xl`}>
                {g.label}
              </h2>
              <ul className={`m-0 mt-6 grid list-none gap-3 p-0 sm:gap-4 ${g.category === 'general' ? 'sm:grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'}`}>
                {g.partners.map((p) => (
                  <PartnerItem key={p.id} p={p} large={g.category === 'general'} />
                ))}
              </ul>
            </section>
          ))
        ) : (
          <p className="border border-dashed border-neutral-300 px-6 py-10 text-center text-neutral-500" data-testid="partners-empty">
            Партнёров пока нет
          </p>
        )}
      </div>
    </SiteFrame>
  );
}

function PartnerItem({ p, large }: { p: PartnerCard; large?: boolean }) {
  const body = (
    <>
      <div className={`flex items-center justify-center border-b border-neutral-200 bg-white ${large ? 'h-40 p-6 sm:h-48' : 'h-24 p-4 sm:h-36 sm:p-6'}`}>
        {p.logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- логотип из хранилища или со старого сайта
          <img src={p.logo} alt={p.name} loading="lazy" className="max-h-full max-w-full object-contain" />
        ) : (
          <span className={`${DISPLAY} text-center text-xl font-bold text-neutral-400`}>{p.name}</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3 sm:p-5">
        <p className="m-0 text-sm font-semibold leading-snug break-words text-neutral-900 sm:text-base" data-testid="partner-name">
          {p.name}
        </p>
        {p.description && <p className="m-0 text-sm text-neutral-600">{p.description}</p>}
        {p.url && (
          <span className="mt-auto inline-flex min-w-0 items-center gap-1 pt-1 text-sm font-semibold break-all text-brand-500 group-hover:text-brand-600">
            {new URL(p.url).hostname.replace(/^www\./, '')} <ArrowUpRight className="size-3.5" aria-hidden />
          </span>
        )}
      </div>
    </>
  );
  const cls = 'group flex h-full flex-col border border-neutral-200 bg-white transition-colors';
  return (
    <li className="flex" data-testid="partner-card">
      {p.url ? (
        <a href={p.url} target="_blank" rel="noopener noreferrer" className={`${cls} w-full hover:border-brand-400`} data-testid="partner-link">
          {body}
        </a>
      ) : (
        <div className={`${cls} w-full`}>{body}</div>
      )}
    </li>
  );
}
