import { UserRound } from 'lucide-react';

import type { LeaderCard } from '@/server/site/leaders';

import { DISPLAY, SiteBand, SiteFrame } from './SiteFrame';

/* «Руководство федерации» ✳ (03.12.2026, «ТЗ новый сайт» — «Руководство Федерации»: фото, имя и фамилия,
   должность, краткая биография; раскладка — как у ttfrk.kz: карточки в ряд, фамилия отдельной строкой; SITE.md).
   Порядок — администратора. На телефоне карточка становится строкой: фото слева, текст справа, иначе четыре
   портрета на всю ширину занимали бы четыре экрана. */

export function FederationView({ leaders }: { leaders: LeaderCard[] }) {
  return (
    <SiteFrame testId="site-federation">
      <SiteBand title="Руководство федерации" />
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-8 md:py-16">
        {leaders.length ? (
          <ul className="m-0 grid list-none gap-x-6 gap-y-8 p-0 sm:grid-cols-2 lg:grid-cols-4">
            {leaders.map((l) => (
              <LeaderItem key={l.id} l={l} />
            ))}
          </ul>
        ) : (
          <p className="border border-dashed border-neutral-300 px-6 py-10 text-center text-neutral-500" data-testid="leaders-empty">
            Сведений о руководстве пока нет
          </p>
        )}
      </div>
    </SiteFrame>
  );
}

function LeaderItem({ l }: { l: LeaderCard }) {
  return (
    <li className="grid grid-cols-[7rem_1fr] gap-4 sm:flex sm:flex-col sm:gap-0" data-testid="leader-card">
      <div className="aspect-[4/5] overflow-hidden bg-brand-50">
        {l.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- фото из хранилища или со старого сайта
          <img src={l.photo} alt={`${l.lastName} ${l.firstName}`.trim()} loading="lazy" className="size-full object-cover object-top" data-testid="leader-photo" />
        ) : (
          <span className="flex size-full items-center justify-center text-brand-200" aria-hidden>
            <UserRound className="size-16" />
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-1 sm:border-b-4 sm:border-brand-500 sm:bg-neutral-50 sm:p-5">
        <h2 className={`${DISPLAY} m-0 text-xl leading-tight font-bold break-words text-brand-600 md:text-2xl`} data-testid="leader-name">
          {l.lastName}
          {l.firstName && <span className="block font-[family-name:var(--font-inter)] text-base font-semibold tracking-normal text-neutral-900 normal-case">{l.firstName}</span>}
        </h2>
        {l.position && (
          <p className="m-0 text-sm font-semibold tracking-wide text-brand-500 uppercase" data-testid="leader-position">
            {l.position}
          </p>
        )}
        {l.bio && (
          <p className="m-0 mt-2 text-sm leading-relaxed whitespace-pre-line text-neutral-600" data-testid="leader-bio">
            {l.bio}
          </p>
        )}
      </div>
    </li>
  );
}
