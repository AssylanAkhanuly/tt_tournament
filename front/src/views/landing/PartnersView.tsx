import type { PartnerCard, PartnerGroup } from '@/server/site/partners';
import { T } from '@/shared/i18n/Site';

import { INNER } from './court/courtStyles';
import { EMPTY, FACE, FOCUS } from './landingStyles';
import { PageHero } from './PageHero';
import { PartnerLogo } from './PartnerLogo';
import { HEADING, SiteFrame } from './SiteFrame';

/* «Партнёры» ✳ (03.12.2026, «ТЗ новый сайт» — «Раздел Партнёры»: по категориям, карточка — логотип, название, описание,
   ссылка на официальный сайт; SITE.md). Логотипы цветные, на белой карточке: так их рисуют сами партнёры. Карточка с сайтом
   партнёра — ссылка целиком (в новой вкладке). Карточки и логотипы одного размера во всех категориях ✳ 28.12.2026 (`PartnerLogo`). ✳ 20.12.2026 — новый вид сайта. */

export function PartnersView({ groups }: { groups: PartnerGroup[] }) {
  return (
    <SiteFrame testId="site-partners-page">
      <PageHero title="Партнёры" />
      <div className={`${INNER} flex flex-col gap-12 pt-9 md:gap-16 md:pt-14`}>
        {groups.length ? (
          groups.map((g) => (
            <section key={g.category} aria-labelledby={`partners-${g.category}`} data-testid="partner-group" data-category={g.category}>
              <h2 id={`partners-${g.category}`} className={`${HEADING} m-0 mb-5 md:mb-8`}><T>{g.label}</T></h2>
              <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:gap-4 lg:grid-cols-4">
                {g.partners.map((p) => <PartnerItem key={p.id} p={p} />)}
              </ul>
            </section>
          ))
        ) : (
          <p className={EMPTY} data-testid="partners-empty"><T>Партнёров пока нет</T></p>
        )}
      </div>
    </SiteFrame>
  );
}

function PartnerItem({ p }: { p: PartnerCard }) {
  const body = (
    <>
      {p.logo ? (
        <PartnerLogo src={p.logo} alt="" className="h-16 w-full sm:h-24 xl:h-28" />
      ) : (
        <span className={`flex h-16 items-center justify-center sm:h-24 xl:h-28 ${FACE} text-center text-[1.375rem]`}>{p.name}</span>
      )}
      <span className="flex flex-1 flex-col gap-1.5">
        <span className={`${FACE} text-[1.0625rem] leading-[1.2] break-words md:text-[1.25rem]`} data-testid="partner-name"><T>{p.name}</T></span>
        {p.description && <span className="text-[0.9375rem] leading-[1.45] text-neutral-700">{p.description}</span>}
        {p.url && <span className="mt-auto pt-1 text-[0.875rem] break-all text-neutral-700 decoration-1 underline-offset-4 group-hover:underline">{new URL(p.url).hostname.replace(/^www\./, '')}</span>}
      </span>
    </>
  );
  const cls = 'flex w-full flex-col gap-5 rounded-[1.5rem] bg-white p-5 text-sky-950 md:p-7';
  return (
    <li className="flex" data-testid="partner-card">
      {p.url ? <a href={p.url} target="_blank" rel="noopener noreferrer" className={`${cls} ${FOCUS} group`} data-testid="partner-link">{body}</a> : <div className={cls}>{body}</div>}
    </li>
  );
}
