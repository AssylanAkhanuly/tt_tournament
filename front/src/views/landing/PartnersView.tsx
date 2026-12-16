import { ArrowUpRight } from 'lucide-react';

import type { PartnerCard, PartnerGroup } from '@/server/site/partners';

import { CONDENSED } from './landingStyles';
import { PageHero } from './PageHero';
import { DISPLAY, SiteFrame } from './SiteFrame';

/* «Партнёры» ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел Партнёры»: по категориям, карточка — логотип, название,
   описание, ссылка на официальный сайт; SITE.md). Логотипы цветные, на белом поле с рамкой: так их рисуют сами
   партнёры, и так они стоят на ttfrk.kz. Карточка с сайтом партнёра — ссылка целиком (в новой вкладке).

   ✳ 16.12.2026 (рамка и вид — по образцу toulousefc.com, как календарь): тёмная страница, огромный узкий заголовок,
   категории — узкой гарнитурой золотом; логотип по-прежнему на белом поле (цветные логотипы на синем теряются),
   под ним — тёмная часть карточки со скруглением образца, ссылка на сайт — золотом. */

export function PartnersView({ groups }: { groups: PartnerGroup[] }) {
  return (
    <SiteFrame testId="site-partners-page" dark>
      <PageHero title="Партнёры" dark />
      <div className="mx-auto flex max-w-7xl flex-col gap-14 px-4 pb-14 md:px-8 md:pb-20">
        {groups.length ? (
          groups.map((g) => (
            <section key={g.category} aria-labelledby={`partners-${g.category}`} data-testid="partner-group" data-category={g.category}>
              <h2 id={`partners-${g.category}`} className={`${CONDENSED} m-0 border-b border-white/10 pb-3 text-3xl text-yellow-400 md:text-4xl`}>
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
          <p className="rounded-3xl border border-dashed border-white/20 px-6 py-10 text-center text-white/60" data-testid="partners-empty">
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
      <div className={`flex items-center justify-center bg-white ${large ? 'h-40 p-6 sm:h-48' : 'h-24 p-4 sm:h-36 sm:p-6'}`}>
        {p.logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- логотип из хранилища или со старого сайта
          <img src={p.logo} alt={p.name} loading="lazy" className="max-h-full max-w-full object-contain" />
        ) : (
          <span className={`${DISPLAY} text-center text-xl font-bold text-neutral-400`}>{p.name}</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3 sm:p-5">
        <p className={`${CONDENSED} m-0 text-lg leading-tight break-words text-white sm:text-xl`} data-testid="partner-name">
          {p.name}
        </p>
        {p.description && <p className="m-0 text-sm text-white/65">{p.description}</p>}
        {p.url && (
          <span className="mt-auto inline-flex min-w-0 items-center gap-1 pt-1 text-sm font-semibold break-all text-yellow-400 group-hover:text-yellow-300">
            {new URL(p.url).hostname.replace(/^www\./, '')} <ArrowUpRight className="size-3.5" aria-hidden />
          </span>
        )}
      </div>
    </>
  );
  const cls = 'group flex h-full flex-col overflow-hidden rounded-3xl bg-[linear-gradient(160deg,var(--color-sky-700),var(--color-sky-900))] ring-1 ring-white/10 transition-shadow';
  return (
    <li className="flex" data-testid="partner-card">
      {p.url ? (
        <a href={p.url} target="_blank" rel="noopener noreferrer" className={`${cls} w-full hover:ring-yellow-400/70`} data-testid="partner-link">
          {body}
        </a>
      ) : (
        <div className={`${cls} w-full`}>{body}</div>
      )}
    </li>
  );
}
