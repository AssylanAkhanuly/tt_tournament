'use client';

/* Спортивные блоки варианта 1 ✳ 20.12.2026 (просьбы владельца продукта: «переделай»): соревнования строками, рейтинг —
   две пятёрки вокруг снимка, сборная — мужчины слева, женщины справа. */

import Link from 'next/link';
import { useRef, useState } from 'react';

import { num2 } from '@/entities/rating/lib/format';
import type { LandingLeader } from '@/server/site/landing';
import { placeholderFigure } from '@/shared/lib/figure';

import { dateTile } from '../format';
import { IconLive, IconMen, IconNext, IconOpen, IconPlace, IconPrev, IconRating, IconTeam, IconTrophy, IconWomen } from './courtIcons';
import { H2, H2_SIZE, Head, HEAD_ICON, HEAD_LINK, INNER, Round, stepRow, Strip } from './courtKit';
import { IMG, type DesignProps } from './parts';

/* eslint-disable @next/next/no-img-element -- снимки из public и хранилища */

type Event = DesignProps['data']['sport']['upcoming'][number];

/* ——— Соревнования ——— */

const EVENTS = 6;
/** Свои снимки есть не у всех турниров — тогда снимки залов и игры федерации по кругу. */
const PHOTOS = [`${IMG}/arena.webp`, `${IMG}/rally.webp`, `${IMG}/umpire.webp`];

function When({ t }: { t: Event }) {
  const [a, b] = [dateTile(t.startsOn), dateTile(t.endsOn)];
  if (!a) return <span className="text-[16px]">Дата уточняется</span>;
  const range = b && t.endsOn !== t.startsOn;
  return (
    <span className="flex items-baseline gap-2 whitespace-nowrap">
      <span className="text-[30px] leading-none font-medium tracking-[-0.05em] tabular-nums md:text-[44px]">{a.day}{range && `–${b.day}`}</span>
      <span className="text-[15px] md:text-[17px]">{range && b.month !== a.month ? `${a.month} – ${b.month}` : a.month}</span>
    </span>
  );
}

/** Соревнования большими строками (образец — «Running Event Website», dribbble.com/shots/26857373): строка под мышью
 *  загорается цветом палитры и показывает снимок; в покое горит ближайшая. Вся строка — ссылка на соревнование. */
export function Events({ list, today }: { list: Event[]; today: string }) {
  const [on, setOn] = useState(0);
  if (!list.length) return null;
  const live = (t: Event) => t.status === 'in_progress' || (!!t.startsOn && t.startsOn <= today && (t.endsOn ?? t.startsOn) >= today);
  return (
    <section className={`${INNER} pt-14 md:pt-24`} data-testid="preview-events">
      <Head icon={<IconTrophy className={HEAD_ICON} />} title="Соревнования"><Link href="/calendar" className={HEAD_LINK}>Календарь</Link></Head>
      <ul className="m-0 flex list-none flex-col p-0" onMouseLeave={() => setOn(0)}>
        {list.slice(0, EVENTS).map((t, i) => {
          const lit = i === on;
          return (
            <li key={t.id} className={`border-t last:border-b ${lit || i === on + 1 ? 'border-transparent' : 'border-sky-950/20'} ${lit ? 'last:border-b-transparent' : 'last:border-b-sky-950/20'}`}>
              <Link
                href={`/competitions/${t.id}`}
                onMouseEnter={() => setOn(i)}
                onFocus={() => setOn(i)}
                data-lit={lit}
                className={`grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-2 rounded-[24px] px-5 outline-offset-2 outline-(--pv-accent) transition-[background-color,color,min-height] duration-300 focus-visible:outline-2 motion-reduce:transition-none md:grid-cols-[13rem_minmax(0,1fr)_auto_auto] md:gap-x-8 md:px-7 ${lit ? 'min-h-40 bg-(--pv-accent) py-5 text-(--pv-on) md:min-h-44' : 'min-h-24 py-4 text-sky-950'}`}
                data-testid="preview-event"
              >
                <When t={t} />
                <span className="flex min-w-0 flex-col gap-1.5 max-md:order-last max-md:col-span-2">
                  <span className="line-clamp-2 pb-0.5 text-[22px] leading-[1.14] font-medium tracking-[-0.035em] text-balance md:text-[32px]">{t.name}</span>
                  {t.city && <span className="flex items-center gap-1.5 text-[16px]"><IconPlace />{t.city}</span>}
                </span>
                <span className="flex items-center gap-5 max-md:hidden">
                  {live(t) && <span className="inline-flex items-center gap-1.5 rounded-full bg-(--pv-second) py-1.5 pr-3.5 pl-2.5 text-[14px] leading-none font-semibold text-(--pv-on-second) [--ball:var(--color-sky-950)]"><IconLive className="size-4.5" />Идёт</span>}
                  <span className={`relative hidden h-32 overflow-hidden rounded-[16px] transition-[width,opacity] duration-300 motion-reduce:transition-none lg:block ${lit ? 'w-52 opacity-100' : 'w-0 opacity-0'}`}><img src={t.cover ?? PHOTOS[i % PHOTOS.length]} alt="" loading="lazy" className="absolute top-0 right-0 h-full w-52 max-w-none object-cover" /></span>
                </span>
                <span className="flex items-center gap-2.5">
                  {live(t) && <span className="inline-flex items-center gap-1.5 rounded-full bg-(--pv-second) py-1.5 pr-3 pl-2 text-[13px] leading-none font-semibold text-(--pv-on-second) [--ball:var(--color-sky-950)] md:hidden"><IconLive className="size-4" />Идёт</span>}
                  <Round dark={!lit} size="size-11 md:size-14"><IconOpen className="size-6 md:size-7" /></Round>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ——— Рейтинг ——— */

const TOP = 5;

/** Пятёрка листа: первый — цветной карточкой, остальные строками. Имя — как в листе: фамилия прописными. */
function Five({ title, list }: { title: string; list: LandingLeader[] }) {
  const [first, ...rest] = list.slice(0, TOP);
  if (!first) return null;
  return (
    <div className="flex min-w-0 flex-col rounded-[28px] bg-white p-3 text-sky-950" data-testid="preview-five">
      <Link href={`/rating/${first.id}`} className="group flex flex-col gap-8 rounded-[20px] bg-(--pv-accent) p-5 text-(--pv-on) outline-offset-2 outline-(--pv-accent) focus-visible:outline-2" data-testid="preview-first">
        <span className="flex items-start justify-between gap-3"><span className="text-[17px]">{title}</span><span className="text-[40px] leading-[.85] font-medium tracking-[-0.05em] tabular-nums">{num2(first.value)}</span></span>
        <span className="flex items-end justify-between gap-3"><span className="flex min-w-0 flex-col gap-1"><span className="flex items-center gap-1.5 text-[15px]"><IconTrophy />1 место{first.region && ` · ${first.region}`}</span><span className="text-[26px] leading-[1.08] font-medium tracking-[-0.04em] text-balance">{first.name}</span></span><Round dark={false}><IconOpen /></Round></span>
      </Link>
      <ol start={2} className="m-0 flex flex-1 list-none flex-col p-0 px-2 pt-1">
        {rest.map((l, i) => (
          <li key={l.id} className="flex flex-1 border-sky-950/12 not-first:border-t">
            <Link href={`/rating/${l.id}`} className="flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-4 rounded-[12px] outline-(--pv-accent) transition-colors hover:text-(--pv-hover) focus-visible:outline-2">
              <span className="w-5 shrink-0 text-center text-[17px] font-medium text-neutral-600 tabular-nums">{i + 2}</span>
              <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-[17px] font-medium tracking-[-0.02em]">{l.name}</span>{l.region && <span className="truncate text-[14px] text-neutral-600">{l.region}</span>}</span>
              <span className="shrink-0 text-[19px] font-semibold tracking-[-0.03em] tabular-nums">{num2(l.value)}</span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Rating({ data }: DesignProps) {
  const { men, women } = data.sport.leaders;
  if (!men.length && !women.length) return null;
  return (
    <section className={`${INNER} pt-16 md:pt-28`} data-testid="preview-rating">
      <Head icon={<IconRating className={HEAD_ICON} />} title="Рейтинг"><Link href="/rating/referees" className={`${HEAD_LINK} max-sm:hidden`}>Судьи</Link><Link href="/rating" className={HEAD_LINK}>Весь рейтинг</Link></Head>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,.82fr)_minmax(0,1fr)]">
        <Five title="Мужчины" list={men} />
        <span className="relative hidden overflow-hidden rounded-[28px] bg-sky-950 lg:block"><img src={`${IMG}/rating.webp`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover object-[46%_50%]" /></span>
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
      {a.listPlace && <span className="absolute top-3 right-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-white pr-3.5 pl-2 text-[17px] font-semibold tracking-[-0.03em] text-sky-950 tabular-nums" title="Место в рейтинг-листе"><IconTrophy />{a.listPlace}</span>}
      <span className="absolute inset-x-2 bottom-2 flex flex-col items-center rounded-[16px] bg-sky-950/45 px-3 py-2.5 text-center backdrop-blur-md"><span className="w-full truncate text-[18px] leading-tight font-medium tracking-[-0.02em]">{a.name.split(/\s+/).slice(0, 2).join(' ')}</span><span className="text-[13px] text-white/85">{a.region}</span></span>
    </Link>
  );
}

/** Половина сборной: значок цветом её карточек, подпись и стрелка; листает ленту в свою сторону. */
function Side({ women = false, onPress }: { women?: boolean; onPress: () => void }) {
  const Sign = women ? IconWomen : IconMen;
  const Arrow = women ? IconNext : IconPrev;
  return (
    <button type="button" onClick={onPress} className={`group flex h-13 w-fit cursor-pointer items-center gap-3 rounded-full border-0 bg-white p-1.5 text-[16px] font-medium tracking-[-0.02em] text-sky-950 outline-offset-2 outline-(--pv-accent) transition-shadow hover:shadow-[0_12px_30px_-14px_color-mix(in_srgb,var(--color-sky-950)_60%,transparent)] focus-visible:outline-2 md:h-15 md:gap-4 md:text-[19px] ${women ? 'flex-row justify-self-end' : 'flex-row-reverse justify-self-start'}`} data-testid={women ? 'preview-women' : 'preview-men'}>
      <span className={`flex size-10 items-center justify-center rounded-full md:size-12 bg-sky-950 text-white`}><Sign className="size-6 md:size-7" /></span>
      <span className={women ? 'max-sm:pr-3.5' : 'max-sm:pl-3.5'}>{women ? 'Женщины' : 'Мужчины'}</span>
      <Arrow className={`mx-2 size-6 max-sm:hidden transition-transform md:mx-3 ${women ? 'group-hover:translate-x-1' : 'group-hover:-translate-x-1'}`} />
    </button>
  );
}

/** Сборная ✳ 20.12.2026 (просьба владельца продукта): слева мужчины, справа женщины, у середины — сильнейшие; лента
 *  открывается на середине. Цифра — место в рейтинг-листе. */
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
          <span className="flex size-16 items-center justify-center rounded-full bg-sky-950 text-white"><IconTeam className="size-8" /></span>
          <span className="text-[22px] leading-[1.15] font-medium tracking-[-0.03em]">Все составы<br />сборных</span>
          <span className="inline-flex h-11 items-center gap-3 rounded-full border border-current px-5 text-[15px]">Смотреть <IconOpen /></span>
        </Link>
        {women.map((a) => <Player key={a.id} a={a} />)}
      </Strip>
    </section>
  );
}
