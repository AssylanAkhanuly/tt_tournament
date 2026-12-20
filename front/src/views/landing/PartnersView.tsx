import type { PartnerCard, PartnerGroup } from '@/server/site/partners';

import { INNER } from './court/courtStyles';
import { EMPTY, FACE, FOCUS } from './landingStyles';
import { PageHero } from './PageHero';
import { HEADING, SiteFrame } from './SiteFrame';

/* «Партнёры» ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел Партнёры»: по категориям, карточка — логотип, название, описание,
   ссылка на официальный сайт; SITE.md). Логотипы цветные, на белой карточке: так их рисуют сами партнёры. Карточка с сайтом
   партнёра — ссылка целиком (в новой вкладке). ✳ 20.12.2026 — новый вид сайта. */

export function PartnersView({ groups }: { groups: PartnerGroup[] }) {
  return (
    <SiteFrame testId="site-partners-page">
      <PageHero title="Партнёры" />
      <div className={`${INNER} flex flex-col gap-12 pt-9 md:gap-16 md:pt-14`}>
        {groups.length ? (
          groups.map((g) => (
            <section key={g.category} aria-labelledby={`partners-${g.category}`} data-testid="partner-group" data-category={g.category}>
              <h2 id={`partners-${g.category}`} className={`${HEADING} m-0 mb-5 md:mb-8`}>{g.label}</h2>
              <ul className={`m-0 grid list-none gap-3 p-0 md:gap-4 ${g.category === 'general' ? 'sm:grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'}`}>
                {g.partners.map((p) => <PartnerItem key={p.id} p={p} large={g.category === 'general'} />)}
              </ul>
            </section>
          ))
        ) : (
          <p className={EMPTY} data-testid="partners-empty">Партнёров пока нет</p>
        )}
      </div>
    </SiteFrame>
  );
}

function PartnerItem({ p, large }: { p: PartnerCard; large?: boolean }) {
  const body = (
    <>
      <span className={`flex items-center justify-center ${large ? 'h-44 sm:h-56' : 'h-24 sm:h-36'}`}>
        {p.logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- логотип из хранилища или со старого сайта
          <img src={p.logo} alt="" loading="lazy" className="max-h-full max-w-full object-contain" />
        ) : (
          <span className={`${FACE} text-center text-[22px]`}>{p.name}</span>
        )}
      </span>
      <span className="flex flex-1 flex-col gap-1.5">
        <span className={`${FACE} text-[17px] leading-[1.2] break-words md:text-[20px]`} data-testid="partner-name">{p.name}</span>
        {p.description && <span className="text-[15px] leading-[1.45] text-neutral-700">{p.description}</span>}
        {p.url && <span className="mt-auto pt-1 text-[14px] break-all text-neutral-700 decoration-1 underline-offset-4 group-hover:underline">{new URL(p.url).hostname.replace(/^www\./, '')}</span>}
      </span>
    </>
  );
  const cls = 'flex w-full flex-col gap-5 rounded-[24px] bg-white p-5 text-sky-950 md:p-7';
  return (
    <li className="flex" data-testid="partner-card">
      {p.url ? <a href={p.url} target="_blank" rel="noopener noreferrer" className={`${cls} ${FOCUS} group`} data-testid="partner-link">{body}</a> : <div className={cls}>{body}</div>}
    </li>
  );
}
