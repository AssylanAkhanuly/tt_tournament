import type { LeaderCard } from '@/server/site/leaders';
import { T } from '@/shared/i18n/Site';

import { FILL, INNER } from './court/courtStyles';
import { EMPTY, FACE } from './landingStyles';
import { PageHero } from './PageHero';
import { HEADING, SiteFrame } from './SiteFrame';

/* «Руководство федерации» ✳ (03.12.2026, «ТЗ новый сайт» — «Руководство Федерации»: фото, имя и фамилия, должность,
   краткая биография; SITE.md). Порядок — администратора: первый (президент) — крупной карточкой цвета палитры, остальные —
   сеткой. ✳ 20.12.2026 — новый вид сайта. */

/** Биография: первый абзац — текстом, остальные строки — списком. */
function Bio({ bio }: { bio: string }) {
  const [lead, ...more] = bio.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  return (
    <div className="flex flex-1 flex-col justify-between gap-6" data-testid="leader-bio">
      <p className="m-0 text-[1.0625rem] leading-[1.5] md:text-[1.1875rem]">{lead}</p>
      {more.length > 0 && (
        <ul className="m-0 flex list-none flex-col p-0">
          {more.map((line) => <li key={line} className="border-t border-current/25 py-3 text-[1rem] leading-[1.45]">{line}</li>)}
        </ul>
      )}
    </div>
  );
}

function Photo({ l, className }: { l: LeaderCard; className: string }) {
  return (
    <span className={`relative block shrink-0 overflow-hidden bg-sky-600 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- фото из хранилища или со старого сайта */}
      {l.photo && <img src={l.photo} alt={`${l.lastName} ${l.firstName}`.trim()} loading="lazy" className={`${FILL} object-top`} data-testid="leader-photo" />}
    </span>
  );
}

export function FederationView({ leaders }: { leaders: LeaderCard[] }) {
  const [head, ...rest] = leaders;
  return (
    <SiteFrame testId="site-federation">
      <PageHero title="Руководство" />
      <div className={`${INNER} flex flex-col gap-14 pt-8 md:gap-20 md:pt-12`}>
        {head ? (
          <ul className="m-0 list-none p-0">
            <li className="flex flex-col overflow-hidden rounded-[1.75rem] bg-(--pv-accent) text-(--pv-on) md:flex-row" data-testid="leader-card">
              <Photo l={head} className="aspect-[5/6] md:aspect-auto md:min-h-[36rem] md:w-[42%]" />
              <div className="flex min-w-0 flex-1 flex-col gap-7 p-6 md:p-10 lg:p-12">
                <div className="flex flex-col gap-3">
                  {head.position && <span className="text-[1.0625rem]" data-testid="leader-position"><T>{head.position}</T></span>}
                  <h2 className="m-0 text-[2.375rem] leading-[1.02] font-medium tracking-[-0.05em] break-words md:text-[3.75rem]" data-testid="leader-name">{head.lastName}{head.firstName && <span className="mt-2 block text-[1.5rem] leading-[1.15] tracking-[-0.03em] md:text-[2rem]">{head.firstName}</span>}</h2>
                </div>
                {head.bio && <Bio bio={head.bio} />}
              </div>
            </li>
          </ul>
        ) : (
          <p className={EMPTY} data-testid="leaders-empty"><T>Сведений о руководстве пока нет</T></p>
        )}
        {rest.length > 0 && (
          <section>
            <h2 className={`${HEADING} m-0 mb-6 md:mb-9`}><T>Члены руководства</T></h2>
            <ul className="m-0 grid list-none gap-x-4 gap-y-9 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {rest.map((l) => (
                <li key={l.id} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-4 sm:flex sm:flex-col" data-testid="leader-card">
                  <Photo l={l} className="aspect-[4/5] rounded-[1.375rem]" />
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <h3 className={`${FACE} m-0 text-[1.375rem] leading-[1.15] text-balance break-words`} data-testid="leader-name">{l.lastName} {l.firstName}</h3>
                    {l.position && <span className="text-[1rem] text-neutral-700" data-testid="leader-position"><T>{l.position}</T></span>}
                    {l.bio && <p className="m-0 mt-1 line-clamp-4 text-[0.9375rem] leading-[1.45] text-neutral-700" title={l.bio} data-testid="leader-bio">{l.bio}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </SiteFrame>
  );
}
