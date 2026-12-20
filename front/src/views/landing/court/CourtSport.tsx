'use client';

/* Спортивные блоки варианта 1 ✳ 20.12.2026 (просьбы владельца продукта: «переделай»): соревнования карточками, рейтинг —
   две пятёрки вокруг снимка, сборная — мужчины слева, женщины справа. */

import Link from 'next/link';
import { useRef, type CSSProperties } from 'react';

import { num2 } from '@/entities/rating/lib/format';
import type { LandingLeader } from '@/server/site/landing';
import { placeholderFigure } from '@/shared/lib/figure';

import { IconNext, IconPrev, IconTeam } from './courtIcons';
import { Head, stepRow, Strip } from './courtKit';
import { H2, H2_SIZE, HEAD_LINK, INNER } from './courtStyles';
import { EventCard } from './EventCard';
import { IMG, type DesignProps } from './parts';

/* eslint-disable @next/next/no-img-element -- снимки из public и хранилища */

type Event = DesignProps['data']['sport']['upcoming'][number];

/* ——— Соревнования ——— */

const EVENTS = 4;
/** Своя обложка есть не у всех турниров — тогда снимки с соревнований федерации по кругу. */
const PHOTOS = [`${IMG}/arena.webp`, '/landing/more/gallery.webp', `${IMG}/rally.webp`, '/landing/more/competitions.webp'];

/** Начался ли уже: у турнира идут матчи или сегодня его день, а время начала прошло. */
const liveOn = (t: Event, today: string) => t.status === 'in_progress' || (!!t.startsOn && t.startsOn <= today && (t.endsOn ?? t.startsOn) >= today);

/** Соревнования ✳ 20.12.2026 (просьба владельца продукта: «переделай»): четыре ближайших карточками (`EventCard`). На
 *  телефоне карточки листаются. */
export function Events({ list, today }: { list: Event[]; today: string }) {
  if (!list.length) return null;
  return (
    <section className={`${INNER} pt-14 md:pt-24`} data-testid="preview-events">
      <Head title="Соревнования"><Link href="/calendar" className={HEAD_LINK}>Календарь</Link></Head>
      <ul className="m-0 -mx-5 flex list-none snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
        {list.slice(0, EVENTS).map((t, i) => (
          <li key={t.id} className="w-[76vw] max-w-[340px] shrink-0 snap-start lg:w-auto lg:max-w-none">
            <EventCard href={`/competitions/${t.id}`} title={t.name} note={t.city || undefined} from={t.startsOn} to={t.endsOn} startsAt={t.startsAt} photo={t.cover ?? PHOTOS[i % PHOTOS.length]} state={liveOn(t, today) ? 'live' : 'upcoming'} testId="preview-event" />
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ——— Рейтинг ——— */

const TOP = 5;
/** На сколько каждая следующая строка короче предыдущей, %. */
const STEP = 6.5;

/** Пятёрка листа ✳ 20.12.2026 (выбор владельца продукта, «R2»): каждый игрок — своя строка, первая крупная и тёмная; строки
 *  стоят у снимка и к пятому месту укорачиваются. Мужчины слева от снимка, женщины справа, рейтинг — у снимка. На телефоне
 *  строки одной ширины, рейтинг справа. */
function Five({ title, list, left = false }: { title: string; list: LandingLeader[]; left?: boolean }) {
  if (!list.length) return null;
  return (
    <ol className="m-0 flex min-w-0 list-none flex-col gap-2.5 p-0" aria-label={title} data-testid="preview-five">
      {list.slice(0, TOP).map((l, i) => {
        const top = i === 0;
        return (
          <li key={l.id} className={`flex lg:w-(--w) ${left ? 'lg:ml-auto' : ''}`} style={{ '--w': `${100 - i * STEP}%` } as CSSProperties}>
            <Link
              href={`/rating/${l.id}`}
              className={`flex min-w-0 flex-1 flex-row-reverse items-center gap-4 px-5 outline-offset-2 outline-(--pv-accent) transition-colors focus-visible:outline-2 xl:gap-5 xl:px-7 ${left ? 'lg:text-right' : 'lg:flex-row'} ${top ? 'h-36 rounded-[28px] bg-sky-950 text-white hover:bg-sky-900 lg:h-42' : 'h-21 rounded-[24px] bg-white text-sky-950 hover:bg-sky-950 hover:text-white lg:h-25'}`}
              data-testid={top ? 'preview-first' : 'preview-place'}
            >
              <span className={`shrink-0 font-medium tabular-nums ${top ? 'text-[46px] leading-none tracking-[-0.06em] xl:text-[62px]' : 'text-[26px] leading-none tracking-[-0.05em] xl:text-[32px]'}`}>{num2(l.value)}</span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                {top && <span className="text-[15px]">{title}</span>}
                <span className={`font-medium text-balance ${top ? 'text-[23px] leading-[1.1] tracking-[-0.04em] xl:text-[26px]' : 'truncate text-[17px] leading-[1.2] tracking-[-0.025em] xl:text-[18px]'}`}>{l.name}</span>
                {l.region && <span className="truncate text-[14px] opacity-75">{l.region}</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

export function Rating({ data }: DesignProps) {
  const { men, women } = data.sport.leaders;
  if (!men.length && !women.length) return null;
  return (
    <section className={`${INNER} pt-16 md:pt-28`} data-testid="preview-rating">
      <Head title="Рейтинг"><Link href="/rating/referees" className={`${HEAD_LINK} max-sm:hidden`}>Судьи</Link><Link href="/rating" className={HEAD_LINK}>Весь рейтинг</Link></Head>
      <div className="grid gap-x-3 gap-y-8 md:grid-cols-2 lg:grid-cols-[1.22fr_1fr_1.22fr]">
        <Five title="Мужчины" list={men} left />
        {/* Медали чемпионата — снимок ни мужской, ни женский. */}
        <span className="relative hidden overflow-hidden rounded-[28px] bg-sky-950 lg:block"><img src={`${IMG}/rating-medals.webp`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" /></span>
        <Five title="Женщины" list={women} />
      </div>
    </section>
  );
}

/* ——— Сборная ——— */

const CARD = 'relative isolate aspect-[.96] w-[62vw] max-w-[270px] shrink-0 snap-center overflow-hidden rounded-[22px]';
type Athlete = DesignProps['data']['sport']['teams'][number]['athletes'][number];

/** Сильнейшие первыми: по месту в рейтинг-листе, вне листа — в конце. */
const byPlace = (a: Athlete, b: Athlete) => (a.listPlace ?? Infinity) - (b.listPlace ?? Infinity) || (b.rating ?? 0) - (a.rating ?? 0);

function Player({ a }: { a: Athlete }) {
  return (
    // Снимок без `loading="lazy"`: у карточки, видной наполовину, он ещё нулевой ширины и стоит за краем ленты — браузер его
    // не загрузил бы, и карточка осталась бы пустой.
    <Link href={`/rating/${a.id}`} className={`${CARD} group block bg-linear-to-b text-white outline-offset-2 outline-(--pv-accent) focus-visible:outline-2 ${a.sex === 'f' ? 'from-qtt-sky to-sky-600' : 'from-sky-600 to-sky-950'}`} data-testid="preview-player" data-sex={a.sex} data-place={a.listPlace ?? ''}>
      <img src={a.figure || a.photo || placeholderFigure(a.id, a.sex)} alt="" fetchPriority="low" className="absolute inset-x-0 bottom-0 -z-10 mx-auto h-[94%] w-auto max-w-none object-contain object-bottom transition-transform duration-500 group-hover:scale-[1.04]" />
      <span className="absolute inset-x-2 bottom-2 flex flex-col items-center rounded-[16px] bg-sky-950/45 px-3 py-2.5 text-center backdrop-blur-md"><span className="w-full truncate text-[18px] leading-tight font-medium tracking-[-0.02em]">{a.name.split(/\s+/).slice(0, 2).join(' ')}</span><span className="text-[13px] text-white/85">{a.region}</span></span>
    </Link>
  );
}

/** Половина сборной: подпись и стрелка; листает ленту в свою сторону. */
function Side({ women = false, onPress }: { women?: boolean; onPress: () => void }) {
  const Arrow = women ? IconNext : IconPrev;
  return (
    <button type="button" onClick={onPress} className={`group flex h-12 w-fit cursor-pointer items-center gap-3 rounded-full border-0 bg-white px-5 text-[16px] font-medium tracking-[-0.02em] text-sky-950 outline-offset-2 outline-(--pv-accent) transition-shadow hover:shadow-[0_12px_30px_-14px_color-mix(in_srgb,var(--color-sky-950)_60%,transparent)] focus-visible:outline-2 md:h-14 md:gap-4 md:px-6 md:text-[18px] ${women ? 'flex-row justify-self-end' : 'flex-row-reverse justify-self-start'}`} data-testid={women ? 'preview-women' : 'preview-men'}>
      {women ? 'Женщины' : 'Мужчины'}
      <Arrow className={`size-5 transition-transform ${women ? 'group-hover:translate-x-1' : 'group-hover:-translate-x-1'}`} />
    </button>
  );
}

/** Сборная ✳ 20.12.2026 (просьба владельца продукта): слева мужчины, справа женщины, у середины — сильнейшие; лента
 *  открывается на середине. */
export function Team({ data }: DesignProps) {
  const row = useRef<HTMLDivElement>(null);
  const athletes = data.sport.teams[0]?.athletes ?? [];
  if (!athletes.length) return null;
  const men = athletes.filter((a) => a.sex !== 'f').sort(byPlace).reverse();
  const women = athletes.filter((a) => a.sex === 'f').sort(byPlace);
  return (
    <section className="pt-16 md:pt-28" data-testid="preview-team">
      <div className={`${INNER} mb-7 grid grid-cols-2 items-center gap-y-5 md:mb-10 md:grid-cols-[1fr_auto_1fr]`}>
        <h2 className={`${H2} ${H2_SIZE} text-center max-md:col-span-2 md:order-2`}>Национальная сборная</h2>
        <span className="grid md:order-1"><Side onPress={() => stepRow(row, -1)} /></span>
        <span className="grid md:order-3"><Side women onPress={() => stepRow(row, 1)} /></span>
      </div>
      <Strip
        label="Национальная сборная"
        testId="preview-players"
        centered
        rowRef={row}
      >
        {men.map((a) => <Player key={a.id} a={a} />)}
        <Link href="/teams" data-center="" className={`${CARD} flex flex-col items-center justify-center gap-5 bg-(--pv-second) p-5 text-center text-(--pv-on-second) outline-offset-2 outline-(--pv-accent) focus-visible:outline-2`}>
          <IconTeam className="size-14" />
          <span className="text-[22px] leading-[1.15] font-medium tracking-[-0.03em]">Все составы<br />сборных</span>
          <span className="inline-flex h-11 items-center gap-3 rounded-full border border-current px-6 text-[15px]">Смотреть</span>
        </Link>
        {women.map((a) => <Player key={a.id} a={a} />)}
      </Strip>
    </section>
  );
}
