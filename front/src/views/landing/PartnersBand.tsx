import type { PartnerGroup } from '@/server/site/partners';

import { SectionHead } from './SectionHead';

/* Партнёры на главной ✳ (03.12.2026, «ТЗ новый сайт» §4 «официальные партнёры»; SITE.md). Данные — опубликованные
   партнёры сайта (`site_partner`) по категориям, их ведёт администратор федерации; до 03.12.2026 здесь стоял
   список эфирной полосы табло (`widgets/scoreboard/sponsors.ts` — у табло он свой и остался). Логотипы цветные —
   полоса светлая, знак на белой плитке. Нет опубликованных — блока нет. */

export function PartnersBand({ groups }: { groups: PartnerGroup[] }) {
  if (!groups.length) return null;
  return (
    <section id="partners" className="scroll-mt-16 bg-neutral-50" data-testid="site-partners">
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-4 py-14 md:px-8 md:py-20">
        <SectionHead title="Партнёры" href="/partners" link="Все партнёры" testId="partners-all" />
        {groups.map((g) => (
          <div key={g.category} className="flex flex-col gap-4" data-testid="partner-band-group" data-category={g.category}>
            <h3 className="m-0 text-xs font-semibold tracking-[0.2em] text-neutral-500 uppercase">{g.label}</h3>
            <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
              {g.partners.map((p) => {
                const logo = p.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- логотип из хранилища или со старого сайта
                  <img src={p.logo} alt={p.name} title={p.name} loading="lazy" className="max-h-full max-w-full object-contain" />
                ) : (
                  <span className="text-center text-sm font-semibold text-neutral-500">{p.name}</span>
                );
                const tile = 'flex h-20 items-center justify-center border border-neutral-200 bg-white p-3 sm:h-24 sm:p-4';
                return (
                  <li key={p.id} data-testid={`partner-${p.id}`} data-name={p.name}>
                    {p.url ? (
                      <a href={p.url} target="_blank" rel="noopener noreferrer" className={`${tile} hover:border-brand-400`}>
                        {logo}
                      </a>
                    ) : (
                      <div className={tile}>{logo}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
