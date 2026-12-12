import { CircleCheck, UserRound } from 'lucide-react';

import type { LeaderCard } from '@/server/site/leaders';

import { PageHero } from './PageHero';
import { CONTAINER } from './shot';
import { HEADING, SiteFrame, SUBHEADING } from './SiteFrame';

/* «Руководство федерации» ✳ (03.12.2026, «ТЗ новый сайт» — «Руководство Федерации»: фото, имя и фамилия,
   должность, краткая биография; SITE.md). Порядок — администратора.

   ✳ 10.12.2026 (образец владельца продукта — «Meet Our Team» шаблона UpZenith, Pinterest,
   pinterest.com/pin/251146116754090807): белая страница без тёмной полосы. Сверху — заголовок по центру, слово
   «федерации» подчёркнуто голубым QTT; первый в порядке администратора (президент) — крупно: снимок на пастельной
   подложке с белой плашкой должности в углу, справа фамилия крупно, имя и отчество, должность, биография — первый
   абзац текстом, остальные строки списком с галочками (у образца — «Experience»); в карточках сетки — сплошным текстом, без списка ✳ 10.12.2026. Ниже на серой полосе «Члены
   руководства» — сетка карточек в три колонки: пастельная подложка со снимком и плашкой должности, под ней белый
   блок с фамилией, именем и биографией (на телефоне — снимок слева, текст справа, плашка должности внизу снимка — не на лице). Подложки чередуются — голубой, персиковый, сиреневый из брендбука. Соцсетей,
   как у образца, нет: в карточке руководителя их не ведут.

   ✳ 12.12.2026 (просьба владельца продукта — «как остальные страницы»): шапка, ширина и скругления — ленты новостей:
   сетка линий и крупный заголовок без подчёркивания; «Члены руководства» — на тёмной полосе, как «Ранее» в ленте,
   карточка — снимок со скруглёнными углами и текст под ним без подложки. */

const TONES = [
  'bg-brand-50',
  'bg-[color-mix(in_srgb,var(--color-qtt-peach)_22%,var(--color-white))]',
  'bg-[color-mix(in_srgb,var(--color-qtt-lilac)_14%,var(--color-white))]',
];

export function FederationView({ leaders }: { leaders: LeaderCard[] }) {
  const [head, ...rest] = leaders;
  return (
    <SiteFrame testId="site-federation">
      <PageHero title="Руководство федерации" />
      <section className={`${CONTAINER} pb-14 md:pb-20`}>
        {head ? (
          <ul className="m-0 list-none p-0">
            <Featured l={head} />
          </ul>
        ) : (
          <p className="m-0 rounded-2xl border border-dashed border-neutral-300 px-6 py-10 text-center text-neutral-500" data-testid="leaders-empty">
            Сведений о руководстве пока нет
          </p>
        )}
      </section>
      {rest.length > 0 && (
        <section className="bg-brand-950 text-white">
          <div className={`${CONTAINER} py-14 md:py-20`}>
            <h2 className={`${HEADING} m-0`}>Члены руководства</h2>
            <ul className="m-0 mt-8 grid list-none gap-x-6 gap-y-8 p-0 sm:grid-cols-2 md:mt-10 md:gap-y-12 lg:grid-cols-3">
              {rest.map((l, i) => (
                <Member key={l.id} l={l} tone={TONES[i % TONES.length]} />
              ))}
            </ul>
          </div>
        </section>
      )}
    </SiteFrame>
  );
}

function Photo({ l, tone, className }: { l: LeaderCard; tone: string; className: string }) {
  return (
    <div className={`relative overflow-hidden ${tone} ${className}`}>
      {l.photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- фото из хранилища или со старого сайта
        <img src={l.photo} alt={`${l.lastName} ${l.firstName}`.trim()} loading="lazy" className="absolute inset-0 size-full object-cover object-top" data-testid="leader-photo" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-brand-200" aria-hidden>
          <UserRound className="size-16" />
        </span>
      )}
      {l.position && (
        <span className="absolute bottom-2 left-2 max-w-[calc(100%-1rem)] rounded-full bg-white px-2.5 py-1 text-[11px] leading-tight font-medium text-neutral-900 shadow-sm sm:top-3 sm:bottom-auto sm:left-3 sm:max-w-[calc(100%-1.5rem)] sm:truncate sm:px-3 sm:text-xs" data-testid="leader-position">
          {l.position}
        </span>
      )}
    </div>
  );
}

/** Биография: первый абзац — текстом, остальные строки — списком с галочками; `small` (карточки сетки) — сплошным текстом.
 *  Весь текст — в `leader-bio`. */
function Bio({ bio, small }: { bio: string; small?: boolean }) {
  const [lead, ...more] = bio.split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const text = small ? 'text-sm' : 'text-[15px]';
  if (small) {
    // Карточки сетки — ровно четыре строки у всех ✳ 10.12.2026 (просьба владельца продукта): короче — место
    // остаётся, длиннее — многоточие; весь текст — в подсказке.
    return (
      <p className={`m-0 ${text} line-clamp-4 min-h-[6.5em] leading-relaxed text-white/55`} title={bio} data-testid="leader-bio">
        {bio}
      </p>
    );
  }
  if (!more.length) {
    return (
      <p className={`m-0 ${text} leading-relaxed whitespace-pre-line text-neutral-600`} data-testid="leader-bio">
        {bio}
      </p>
    );
  }
  return (
    <div className="flex flex-1 flex-col gap-5" data-testid="leader-bio">
      <p className={`m-0 ${text} leading-relaxed text-neutral-600`}>{lead}</p>
      {/* Список — внизу колонки, вровень с нижним краем снимка ✳ 10.12.2026 (просьба владельца продукта). */}
      <ul className="m-0 flex list-none flex-col gap-3 border-t border-neutral-200 p-0 pt-6 md:mt-auto">
        {more.map((line) => (
          <li key={line} className={`flex items-start gap-2.5 ${text} text-neutral-800`}>
            <CircleCheck className="mt-0.5 size-5 shrink-0 fill-neutral-900 text-white" aria-hidden />
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Featured({ l }: { l: LeaderCard }) {
  return (
    <li className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-14" data-testid="leader-card">
      <Photo l={l} tone={TONES[0]} className="aspect-[290/330] rounded-3xl" />
      <div className="flex min-w-0 flex-col gap-5 md:py-2">
        <h2 className={`${HEADING} m-0 break-words text-neutral-900`} data-testid="leader-name">
          {l.lastName}
          {l.firstName && <span className="mt-1 block text-lg font-medium tracking-normal text-neutral-700 md:text-xl">{l.firstName}</span>}
        </h2>
        {l.bio && <Bio bio={l.bio} />}
      </div>
    </li>
  );
}

function Member({ l, tone }: { l: LeaderCard; tone: string }) {
  return (
    // Телефон: снимок слева, текст справа ✳ 10.12.2026 (просьба владельца продукта); с `sm` — снимок сверху.
    <li className="grid grid-cols-[8rem_minmax(0,1fr)] gap-4 sm:flex sm:flex-col" data-testid="leader-card">
      <Photo l={l} tone={tone} className="min-h-40 rounded-2xl sm:aspect-square sm:min-h-0" />
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className={`${SUBHEADING} m-0 text-white`} data-testid="leader-name">
          {l.lastName}
          {l.firstName && <span className="block text-[15px] font-normal tracking-normal text-white/70">{l.firstName}</span>}
        </h3>
        {l.bio && <Bio bio={l.bio} small />}
      </div>
    </li>
  );
}
