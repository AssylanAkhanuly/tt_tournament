'use client';

/* Вариант 1 ✳ 20.12.2026 — раскладка образца владельца продукта (dribbble.com/shots/27822301, «Tennis Sports Club Landing
   Page»): снимок первого экрана в рамке с «язычком» под знак, строка «снимок — текст — снимок», белая панель, плитки, две крупные карточки, ряд людей, подвал карточкой. Содержание и
   снимки — наши, цвета — брендбука (стр. 9–11) вместо цветов образца: коралловый, бирюзовый, тёмно-синий. */

import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, type ReactNode } from 'react';

import { num2 } from '@/entities/rating/lib/format';
import { placeholderFigure } from '@/shared/lib/figure';

import { dateTile, newsDate } from '../format';
import { SOCIAL_LABEL, socialsOf } from '../social';
import { coverOf, days, IMG, LOGO, PartnerRow, type DesignProps } from './parts';
import { THEMES, themeStyle } from './themes';

/* eslint-disable @next/next/no-img-element -- снимки из public и хранилища */

const INNER = 'px-3 md:px-8';
const H2 = 'm-0 font-medium tracking-[-0.045em] text-balance text-sky-950';
const H2_SIZE = 'text-[30px] leading-[1.06] md:text-[48px]';
const PILL = 'inline-flex h-8 w-fit items-center rounded-full border px-3 text-[13px] leading-none';
const FILL = 'absolute inset-0 size-full object-cover';
const SCROLL = '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden';
/** Лента во всю ширину экрана: карточки уходят за оба края окна, а первая в покое стоит по левому краю колонки. */
const WIDE = 'ml-[calc(50%-50vw)] w-screen';
const EDGE = 'scroll-px-[max(1.25rem,calc(50vw-42.25rem))] px-[max(1.25rem,calc(50vw-42.25rem))] md:scroll-px-[max(2.75rem,calc(50vw-42.25rem))] md:px-[max(2.75rem,calc(50vw-42.25rem))]';

function Round({ children, dark = true, size = 'size-9' }: { children: ReactNode; dark?: boolean; size?: string }) {
  return <span className={`flex shrink-0 items-center justify-center rounded-full ${size} ${dark ? 'bg-sky-950 text-white' : 'bg-white text-sky-950'}`}>{children}</span>;
}

function Button({ href, children, light = false }: { href: string; children: ReactNode; light?: boolean }) {
  return (
    <Link href={href} className={`group inline-flex h-12 w-fit shrink-0 items-center gap-4 rounded-full pr-1.5 pl-5 whitespace-nowrap text-[15px] font-medium transition-colors ${light ? 'bg-white text-sky-950 hover:bg-neutral-100' : 'bg-sky-950 text-white hover:bg-sky-900'}`}>
      {children}
      <Round dark={light}><ArrowUpRight className="size-4 transition-transform group-hover:rotate-45" aria-hidden /></Round>
    </Link>
  );
}

function Arrows({ onStep, testId }: { onStep: (d: 1 | -1) => void; testId?: string }) {
  const base = 'flex size-11 cursor-pointer items-center justify-center rounded-full border p-0 transition-colors';
  return (
    <div className="flex gap-2" data-testid={testId}>
      <button type="button" aria-label="Назад" onClick={() => onStep(-1)} className={`${base} border-sky-950/40 bg-transparent text-sky-950 hover:bg-white`}><ArrowLeft className="size-5" aria-hidden /></button>
      <button type="button" aria-label="Вперёд" onClick={() => onStep(1)} className={`${base} border-sky-950 bg-sky-950 text-white hover:bg-sky-900`}><ArrowRight className="size-5" aria-hidden /></button>
    </div>
  );
}

/** Лента карточек со стрелками — сборная и альбомы ✳ 20.12.2026 (просьба владельца продукта: «прокрутка во всю ширину»). */
function Strip({ children, label, testId }: { children: ReactNode; label: string; testId: string }) {
  const row = useRef<HTMLDivElement>(null);
  return (
    <>
      <div ref={row} role="group" aria-label={label} className={`${WIDE} ${EDGE} ${SCROLL} flex snap-x gap-3 overflow-x-auto py-1.5`} data-testid={testId}>{children}</div>
      <div className="mt-5 flex justify-end px-3 md:px-8"><Arrows onStep={(d) => row.current?.scrollBy({ left: d * row.current.clientWidth * 0.6, behavior: 'smooth' })} testId={`${testId}-arrows`} /></div>
    </>
  );
}

const NAV = [['/federation', 'Федерация'], ['/competitions', 'Соревнования'], ['/teams', 'Сборные'], ['/rating', 'Рейтинг'], ['/gallery', 'Галерея']];
const GLASS = 'h-10 items-center rounded-full border border-white/70 bg-white/10 px-4 text-[14px] backdrop-blur-sm transition-colors hover:bg-white hover:text-sky-950';

type Event = DesignProps['data']['sport']['upcoming'][number];

function Hero({ next }: { next: Event | undefined }) {
  return (
    <section className="relative isolate h-[calc(100svh-1rem)] max-h-[900px] min-h-[600px] overflow-hidden rounded-[22px] text-white md:rounded-[28px]" data-testid="preview-hero">
      <img src={`${IMG}/court.webp`} alt="" fetchPriority="high" className={`${FILL} -z-20 object-[52%_50%] md:object-[70%_100%]`} />
      <span className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,color-mix(in_srgb,var(--color-sky-950)_72%,transparent),transparent_60%)] md:bg-[linear-gradient(to_top_right,color-mix(in_srgb,var(--color-sky-950)_76%,transparent),transparent_36%)]" aria-hidden />
      {/* «Язычок» образца: страница заходит на снимок сверху посередине, в нём знак. */}
      <svg viewBox="0 0 300 78" className="absolute top-0 left-1/2 h-[62px] w-auto -translate-x-1/2 text-(--pv-page) md:h-[78px]" aria-hidden><path fill="currentColor" d="M0 0h300c-26 0-34 12-44 34-12 28-24 44-52 44H96C68 78 56 62 44 34 34 12 26 0 0 0Z" /></svg>
      <Link href="/" aria-label="На главную" className="absolute top-2 left-1/2 -translate-x-1/2 md:top-2.5"><img src={LOGO} alt="QAZ TABLE TENNIS" className="h-9 w-auto md:h-12" /></Link>
      <nav aria-label="Разделы сайта" className="absolute inset-x-4 top-4 flex items-center justify-between md:inset-x-6 md:top-5">
        <div className="hidden gap-1.5 lg:flex">
          {NAV.slice(0, 4).map(([href, label]) => <Link key={href} href={href} className={`inline-flex lg:max-xl:last:hidden ${GLASS}`}>{label}</Link>)}
        </div>
        <div className="ml-auto flex gap-1.5">
          <Link href="/contacts" className={`hidden lg:inline-flex ${GLASS}`}>Контакты</Link>
          <Link href="/login" aria-label="Войти" className="inline-flex h-10 items-center gap-3 rounded-full bg-sky-950 p-1 text-[14px] md:pl-4"><span className="max-md:hidden">Войти</span> <Round dark={false} size="size-8"><ArrowUpRight className="size-4" aria-hidden /></Round></Link>
        </div>
      </nav>
      {/* Заголовок — под ногами игрока, кнопка — рядом, до карточки турнира. */}
      <div className="absolute inset-x-5 bottom-6 flex flex-col items-start gap-6 md:right-72 md:bottom-9 md:left-10 xl:flex-row xl:items-end xl:justify-between">
        <h1 className="m-0 text-[34px] leading-[1.04] font-normal tracking-[-0.05em] text-balance md:text-[32px] md:whitespace-nowrap xl:text-[41px] min-[87.5rem]:text-[50px]">Федерация настольного тенниса <br className="max-md:hidden" />Республики Казахстан</h1>
        <Button href="/federation" light>О федерации</Button>
      </div>
      {next && (
        <Link href={`/competitions/${next.id}`} className="absolute right-6 bottom-6 hidden w-60 flex-col gap-5 rounded-[20px] bg-white p-5 text-sky-950 md:flex" data-testid="preview-next">
          <span className="text-[19px] leading-[1.15] font-medium tracking-[-0.03em]">{next.name}</span>
          <span className="flex items-center justify-between gap-3 rounded-full border border-sky-950 py-1 pr-1 pl-4 text-[14px]">{days(next.startsOn, next.endsOn)}<Round size="size-8"><ArrowUpRight className="size-4" aria-hidden /></Round></span>
        </Link>
      )}
    </section>
  );
}

/** Новости ✳ 20.12.2026 (просьба владельца продукта: «найди образцы, исправь блоки»; образец — biathlonworld.com): слева
 *  заголовки, справа выбранная новость. Заголовок — не на снимке: обложки часто афиши с текстом. */
const HEADLINES = 5;

function News({ news }: { news: DesignProps['data']['news'] }) {
  const [i, setI] = useState(0);
  const story = useRef<HTMLElement>(null);
  if (!news.length) return null;
  const list = news.slice(0, HEADLINES);
  const n = list[i];
  const pick = (k: number) => {
    setI(k);
    // На телефоне список — под новостью: выбранная иначе сменилась бы за краем экрана.
    if (window.innerWidth < 1024) story.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return (
    <section className="mt-14 rounded-[28px] bg-white p-5 md:mt-24 md:p-10" data-testid="preview-news">
      <div className="mb-7 flex items-center justify-between gap-4 md:mb-9">
        <h2 className={`${H2} ${H2_SIZE}`}>Новости</h2>
        <Link href="/news" className={`${PILL} border-sky-950/25 text-sky-950 transition-colors hover:bg-sky-950 hover:text-white`}>Все новости</Link>
      </div>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,.72fr)_minmax(0,1fr)] lg:gap-0">
        <div className="flex flex-col max-lg:order-last lg:border-r lg:border-sky-950/20" data-testid="preview-headlines">
          {list.map((x, k) => (
            <button
              key={x.slug}
              type="button"
              aria-pressed={k === i}
              onClick={() => pick(k)}
              className={`flex flex-1 cursor-pointer flex-col justify-center gap-1.5 border-0 bg-transparent py-4 text-left text-sky-950 transition-colors max-lg:border-t max-lg:border-sky-950/15 lg:px-6 lg:py-3.5 ${k === i ? 'lg:-mr-px lg:rounded-l-[18px] lg:border lg:border-r-white lg:border-sky-950/20 lg:bg-white' : 'lg:hover:bg-sky-950/[.04]'}`}
              data-testid="preview-headline"
            >
              <span className="flex items-center gap-2.5 text-[14px] text-neutral-600">{k === i && <span className="size-2 rounded-full bg-(--pv-accent)" aria-hidden />}{newsDate(x.publishedOn)}</span>
              <span className={`line-clamp-2 text-[17px] leading-[1.3] tracking-[-0.015em] ${k === i ? 'font-semibold' : 'font-medium'}`}>{x.title}</span>
            </button>
          ))}
        </div>
        <article ref={story} key={n.slug} className="flex scroll-mt-6 flex-col transition-opacity duration-300 lg:pl-10 starting:opacity-0" data-testid="preview-story">
          <h3 className="m-0 line-clamp-3 pb-0.5 text-[26px] leading-[1.14] font-medium tracking-[-0.04em] text-pretty md:text-[34px] lg:min-h-[2.28em] lg:text-[28px] xl:line-clamp-2 xl:text-[30px]" data-testid="preview-news-title">{n.title}</h3>
          <Link href={`/news/${n.slug}`} aria-label={n.title} className="group relative isolate mt-5 block aspect-[16/9] overflow-hidden rounded-[20px] bg-sky-950/10">
            <img src={coverOf(n.slug, n.cover)} alt="" className={`${FILL} -z-10 object-[50%_20%] transition-transform duration-500 group-hover:scale-[1.02]`} />
          </Link>
          <div className="mt-5 flex flex-col gap-5 md:flex-row md:items-end md:justify-between md:gap-8">
            <p className="m-0 line-clamp-3 text-[16px] leading-[1.5] text-neutral-700 md:min-h-[4.5em]">{n.lead}</p>
            <Button href={`/news/${n.slug}`}>Читать</Button>
          </div>
        </article>
      </div>
    </section>
  );
}

/** Соревнования ✳ 20.12.2026 (образец — календарь sailgp.com): все ближайшие сразу высокими колонками, открыта одна —
 *  сначала ближайшее. Снимки не нужны: у большинства турниров их нет. На телефоне колонки лежат строками. */
const EVENTS = 7;

function Day({ on }: { on: string | null }) {
  const d = dateTile(on);
  return d && <span className="flex items-baseline gap-1.5 lg:flex-col lg:items-center lg:gap-1"><span className="text-[20px] leading-none font-semibold tabular-nums lg:text-[26px]">{d.day}</span><span className="text-[13px] leading-none">{d.month}</span></span>;
}

function Events({ list, today }: { list: Event[]; today: string }) {
  const [open, setOpen] = useState(0);
  if (!list.length) return null;
  const shown = list.slice(0, EVENTS);
  const live = (t: Event) => t.status === 'in_progress' || (!!t.startsOn && t.startsOn <= today && (t.endsOn ?? t.startsOn) >= today);
  return (
    <section className={`${INNER} pt-14 md:pt-24`} data-testid="preview-events">
      <div className="mb-7 flex items-center justify-between gap-4 md:mb-10">
        <h2 className={`${H2} ${H2_SIZE}`}>Соревнования</h2>
        <Link href="/calendar" className={`${PILL} border-sky-950/25 text-sky-950 transition-colors hover:bg-sky-950 hover:text-white`}>Календарь</Link>
      </div>
      <ul className="m-0 flex list-none flex-col overflow-hidden rounded-[28px] bg-sky-950 p-0 text-white lg:h-[500px] lg:flex-row">
        {shown.map((t, i) => {
          const number = String(i + 1).padStart(2, '0');
          return i === open ? (
            <li key={t.id} className="min-w-0 bg-(--pv-accent) text-(--pv-on) transition-[flex-grow] duration-500 motion-reduce:transition-none lg:grow-[5] lg:basis-0" data-testid="preview-event">
              <div className="flex h-full flex-col gap-8 p-6 transition-opacity delay-150 duration-300 md:p-9 lg:p-7 xl:w-[30rem] xl:p-9 starting:opacity-0">
                <span className="flex items-center gap-3 text-[15px]"><span className="tabular-nums">{number}</span><span className={`${PILL} border-current`}>{live(t) ? 'Идёт' : i === 0 ? 'Ближайшее' : 'Скоро'}</span></span>
                <span className="line-clamp-4 pb-2 text-[32px] leading-[1.05] font-medium tracking-[-0.045em] text-balance md:text-[46px]">{t.name}</span>
                <span className="mt-auto flex flex-col gap-1.5"><span className="text-[22px] leading-tight font-medium tracking-[-0.025em] md:text-[26px]">{days(t.startsOn, t.endsOn)}</span>{(t.city || t.venue) && <span className="text-[16px]">{[t.city, t.venue].filter(Boolean).join(' · ')}</span>}</span>
                <Link href={`/competitions/${t.id}`} className="inline-flex h-12 w-fit items-center gap-4 rounded-full bg-white pr-1.5 pl-5 text-[15px] font-medium text-sky-950 transition-colors hover:bg-neutral-100">О турнире <Round><ArrowUpRight className="size-4" aria-hidden /></Round></Link>
              </div>
            </li>
          ) : (
            <li key={t.id} className="min-w-0 border-white/20 transition-[flex-grow] duration-500 not-first:border-t motion-reduce:transition-none lg:grow lg:basis-0 lg:not-first:border-t-0 lg:not-first:border-l">
              <button type="button" aria-expanded={false} onClick={() => setOpen(i)} className="flex size-full cursor-pointer items-center gap-4 border-0 bg-transparent px-6 py-5 text-left text-white transition-colors hover:bg-white/10 lg:flex-col lg:px-2 lg:py-8" data-testid="preview-event-closed">
                <span className="flex shrink-0 items-center gap-2 text-[15px] tabular-nums lg:flex-col">{number}{live(t) && <span className="size-2 rounded-full bg-(--pv-second)" role="img" aria-label="Идёт" />}</span>
                <span className="line-clamp-2 min-w-0 flex-1 text-[17px] leading-[1.25] font-medium tracking-[-0.02em] lg:max-h-[290px] lg:rotate-180 lg:self-center lg:text-[19px] lg:[writing-mode:vertical-rl]">{t.name}</span>
                <span className="flex shrink-0 items-center gap-2 lg:flex-col lg:gap-2.5"><Day on={t.startsOn} />{t.endsOn && t.endsOn !== t.startsOn && <><span className="h-px w-2.5 bg-white/60" aria-hidden /><Day on={t.endsOn} /></>}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Галерея ✳ 20.12.2026: последние альбомы, а не снимки одного — обложки в своих широких кадрах, люди не обрезаны. */
function Gallery({ data }: DesignProps) {
  const albums = data.media.albums.filter((a) => a.cover);
  if (!albums.length) return null;
  return (
    <section className={`${WIDE} mt-14 bg-white py-12 md:mt-20 md:py-16`} data-testid="preview-gallery">
      <div className="mx-auto max-w-[1440px] px-2 md:px-3">
        <div className={`${INNER} mb-7 flex items-center justify-between gap-4 md:mb-10`}>
          <h2 className={`${H2} ${H2_SIZE}`}>Галерея</h2>
          <Link href="/gallery" className={`${PILL} border-sky-950/25 text-sky-950 transition-colors hover:bg-sky-950 hover:text-white`}>Все альбомы</Link>
        </div>
        <Strip label="Альбомы" testId="preview-albums">
          {albums.map((a) => (
            <Link key={a.slug} href={`/gallery/${a.slug}`} className="group flex w-[80vw] max-w-[460px] shrink-0 snap-start flex-col gap-4" data-testid="preview-album">
              <span className="relative isolate block aspect-[3/2] overflow-hidden rounded-[20px] bg-sky-950/10">
                <img src={a.cover!} alt="" loading="lazy" className={`${FILL} -z-10 object-[50%_35%] transition-transform duration-500 group-hover:scale-[1.03]`} />
                <span className="absolute right-4 bottom-4"><Round dark={false}><ArrowUpRight className="size-4" aria-hidden /></Round></span>
              </span>
              <span className="flex flex-col gap-1.5 pr-4"><span className="text-[14px] text-neutral-700">{newsDate(a.eventOn)} · {a.photos} фото</span><span className="line-clamp-2 text-[18px] leading-[1.25] font-medium tracking-[-0.02em] text-sky-950">{a.title}</span></span>
            </Link>
          ))}
        </Strip>
      </div>
    </section>
  );
}

/** Кольцо образца — рейтинг лидера: доля от 100. */
function Ring({ value }: { value: number }) {
  const c = 2 * Math.PI * 42;
  return (
    <svg viewBox="0 0 100 100" className="w-full max-w-[170px]" aria-hidden>
      <circle cx="50" cy="50" r="42" fill="none" strokeWidth="11" className="stroke-neutral-100" />
      <circle cx="50" cy="50" r="42" fill="none" strokeWidth="11" strokeLinecap="round" strokeDasharray={`${(Math.min(value, 100) / 100) * c} ${c}`} transform="rotate(-90 50 50)" className="stroke-(--pv-pair)" />
      <text x="50" y="56" textAnchor="middle" className="fill-sky-950 text-[17px] font-semibold tracking-tight">{num2(value)}</text>
    </svg>
  );
}

const MARK = 'rounded-full bg-(--pv-mark) px-3 text-(--pv-on-mark)';
const DARK_UP = 'absolute inset-0 -z-10 bg-[linear-gradient(to_top,color-mix(in_srgb,var(--color-sky-950)_78%,transparent),transparent_58%)]';

function Rating({ data }: DesignProps) {
  const { men, women } = data.sport.leaders;
  const best = men[0] ?? women[0];
  if (!best) return null;
  const video = data.media.videos[0];
  return (
    <section className={`${INNER} pt-16 md:pt-28`} data-testid="preview-rating">
      <h2 className={`${H2} ${H2_SIZE} max-w-2xl`}>Национальный рейтинг спортсменов</h2>
      <div className="mt-8 grid gap-3 sm:grid-cols-2 md:mt-10 lg:grid-cols-[minmax(0,2.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,.9fr)]">
        <Link href="/rating" className="group relative isolate block min-h-[330px] overflow-hidden rounded-[24px] text-white sm:col-span-2 lg:col-span-1 lg:row-span-2 lg:min-h-[430px]">
          <img src={`${IMG}/rating.webp`} alt="" className={`${FILL} -z-20 object-[70%_30%] transition-transform duration-500 group-hover:scale-[1.03]`} />
          <span className={DARK_UP} aria-hidden />
          <span className="absolute inset-x-6 bottom-6 flex items-end justify-between gap-4"><span className="text-[34px] leading-none font-medium tracking-[-0.045em] md:text-[44px]">Рейтинг</span><Round dark={false} size="size-14"><ArrowUpRight className="size-6" aria-hidden /></Round></span>
        </Link>
        <Link href={`/rating/${best.id}`} className="flex flex-col items-center justify-between gap-4 rounded-[24px] bg-white p-5" data-testid="preview-best">
          <Ring value={best.value} />
          <span className="self-start text-[18px] leading-[1.15] font-medium tracking-[-0.03em]">1. {best.name}</span>
        </Link>
        <Link href="/rating/referees" className="group relative isolate block min-h-[190px] overflow-hidden rounded-[24px] text-white">
          <img src={`${IMG}/umpire.webp`} alt="" loading="lazy" className={`${FILL} -z-20 transition-transform duration-500 group-hover:scale-[1.03]`} />
          <span className={DARK_UP} aria-hidden />
          <span className="absolute bottom-4 left-5 text-[20px] font-medium tracking-[-0.03em]">Судьи</span>
        </Link>
        {video && (
          <a href={`https://www.youtube.com/watch?v=${video.youtubeId}`} target="_blank" rel="noopener noreferrer" className="flex min-h-[190px] flex-col justify-between rounded-[24px] bg-(--pv-second) p-5 text-(--pv-on-second) sm:max-lg:col-span-2"><span className="text-[20px] leading-[1.1] font-medium tracking-[-0.03em]">Видео</span><span className="self-end"><Round dark={false}><ArrowUpRight className="size-4" aria-hidden /></Round></span></a>
        )}
        <p className="m-0 self-end text-[22px] leading-[1.45] font-medium tracking-[-0.03em] sm:col-span-2 lg:col-span-3 lg:pl-8">
          Единый лист <Link href="/rating" className={MARK}>спортсменов</Link> и <Link href="/rating/referees" className={MARK}>судей</Link> всей страны
        </p>
      </div>
    </section>
  );
}

function Leaders({ data }: DesignProps) {
  const { men, women } = data.sport.leaders;
  const cards = [{ label: 'Мужчины', l: men[0], photo: '' }, { label: 'Женщины', l: women[0], photo: `${IMG}/ball.webp` }].filter((c) => c.l);
  if (!cards.length) return null;
  return (
    <section className={`${INNER} pt-16 md:pt-28`} data-testid="preview-leaders">
      <h2 className={`${H2} ${H2_SIZE} text-center`}>Лидеры<br />рейтинга</h2>
      <div className="mt-8 grid gap-3 md:mt-12 md:grid-cols-2">
        {cards.map(({ label, l, photo }) => (
          <Link key={label} href={`/rating/${l.id}`} className={`group relative isolate flex min-h-[380px] flex-col items-center justify-center gap-5 overflow-hidden rounded-[28px] p-6 text-center md:min-h-[470px] ${photo ? 'text-white' : 'bg-(--pv-accent) text-(--pv-on)'}`} data-testid="preview-leader">
            {photo ? (
              <>
                <img src={photo} alt="" loading="lazy" className={`${FILL} -z-20 transition-transform duration-500 group-hover:scale-[1.03]`} />
                <span className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--color-sky-950)_74%,transparent),color-mix(in_srgb,var(--color-sky-950)_25%,transparent))]" aria-hidden />
              </>
            ) : (
              <svg viewBox="0 0 600 470" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 -z-10 size-full text-white/15" fill="none" stroke="currentColor" strokeWidth="38" strokeLinecap="round" aria-hidden><path d="M-30 420C60 210 190 40 250 90S150 400 250 420 470 180 640 60" /></svg>
            )}
            <span className={`${PILL} border-current`}>{label}</span>
            <span className="text-[34px] leading-[1.06] font-medium tracking-[-0.045em] text-balance md:text-[48px]">{l.name}</span>
            <span className="text-[16px]">{l.region}</span>
            <span className="rounded-full bg-white px-9 py-4 text-[26px] leading-none font-semibold text-sky-950 tabular-nums">{num2(l.value)}</span>
            <span className="absolute right-6 bottom-6"><Round dark={false} size="size-14"><ArrowUpRight className="size-6" aria-hidden /></Round></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

const CARD = 'relative isolate aspect-[.96] w-[62vw] max-w-[270px] shrink-0 snap-start overflow-hidden rounded-[22px]';
const TONES = ['from-sky-600 to-sky-950', 'from-qtt-sky to-sky-600', 'from-sky-800 to-sky-950'];

function Team({ data }: DesignProps) {
  const athletes = data.sport.teams[0]?.athletes ?? [];
  if (!athletes.length) return null;
  const cards: ReactNode[] = athletes.map((a, i) => (
    <Link key={a.id} href={`/rating/${a.id}`} className={`${CARD} group block bg-linear-to-b text-white ${TONES[i % TONES.length]}`} data-testid="preview-player">
      <img src={a.figure || a.photo || placeholderFigure(a.id, a.sex)} alt="" loading="lazy" className="absolute inset-x-0 bottom-0 -z-10 mx-auto h-[94%] w-auto max-w-none object-contain object-bottom transition-transform duration-500 group-hover:scale-[1.04]" />
      <span className="absolute inset-x-2 bottom-2 flex flex-col items-center rounded-[16px] bg-sky-950/45 px-3 py-2.5 text-center backdrop-blur-md"><span className="w-full truncate text-[18px] leading-tight font-medium tracking-[-0.02em]">{a.name.split(/\s+/).slice(0, 2).join(' ')}</span><span className="text-[13px] text-white/85">{a.region}</span></span>
    </Link>
  ));
  cards.splice(2, 0, (
    <Link key="all" href="/teams" className={`${CARD} flex flex-col items-center justify-center gap-7 bg-(--pv-second) p-5 text-center text-(--pv-on-second)`}>
      <span className="text-[22px] leading-[1.15] font-medium tracking-[-0.03em]">Все составы<br />сборных</span>
      <span className="inline-flex h-11 items-center gap-3 rounded-full border border-current px-5 text-[15px]">Смотреть <ArrowUpRight className="size-4" aria-hidden /></span>
    </Link>
  ));
  return (
    <section className="pt-16 md:pt-28" data-testid="preview-team">
      <h2 className={`${H2} ${H2_SIZE} text-center`}>Национальная сборная</h2>
      <div className="mt-8 md:mt-12"><Strip label="Национальная сборная" testId="preview-players">{cards}</Strip></div>
    </section>
  );
}

const FOOT_TITLE = 'mb-2 text-[18px] font-medium text-sky-950';
const ABOUT = [['/federation', 'Руководство'], ['/news', 'Новости'], ['/documents', 'Документы'], ['/partners', 'Партнёры']];

function Footer({ settings }: DesignProps) {
  const links = socialsOf(settings.social);
  const { address, phones, email } = settings.contacts;
  const list = 'flex flex-col gap-2.5 text-[15px] text-neutral-700';
  return (
    <footer className="mt-14 rounded-[28px] bg-white px-5 py-9 md:mt-20 md:px-10 md:py-12" data-testid="preview-footer">
      <div className="grid gap-9 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.7fr)_1fr_1fr_.8fr_minmax(0,1.3fr)]">
        <div className="flex flex-col justify-between gap-12">
          <img src={LOGO} alt="QAZ TABLE TENNIS" className="h-14 w-fit" />
          <p className="m-0 max-w-sm text-[26px] leading-[1.35] font-medium tracking-[-0.04em]"><span className={MARK}>Настольный теннис</span> Республики <span className={MARK}>Казахстан</span></p>
        </div>
        <nav aria-label="Спорт" className={list}><span className={FOOT_TITLE}>Спорт</span>{NAV.slice(1).map(([h, l]) => <Link key={h} href={h} className="hover:text-sky-950">{l}</Link>)}</nav>
        <nav aria-label="Федерация" className={list}><span className={FOOT_TITLE}>Федерация</span>{ABOUT.map(([h, l]) => <Link key={h} href={h} className="hover:text-sky-950">{l}</Link>)}</nav>
        {links.length > 0 && <div className="flex flex-col items-start gap-2"><span className={FOOT_TITLE}>Соцсети</span>{links.map((k) => <a key={k} href={settings.social[k]} target="_blank" rel="noopener noreferrer" className={`${PILL} border-sky-950/50 transition-colors hover:bg-sky-950 hover:text-white`}>{SOCIAL_LABEL[k]}</a>)}</div>}
        <div className={list}>
          <span className={FOOT_TITLE}>Контакты</span>
          {address && <span>{address}</span>}
          {phones.map((p) => <a key={p} href={`tel:${p.replace(/[^+\d]/g, '')}`}>{p}</a>)}
          {email && <a href={`mailto:${email}`}>{email}</a>}
          <Link href="/contacts" className="mt-3 flex h-12 items-center justify-between rounded-full border border-sky-950/50 pr-1.5 pl-5 text-sky-950">Написать <Round><ArrowRight className="size-4" aria-hidden /></Round></Link>
        </div>
      </div>
      <div className="mt-10 flex flex-wrap justify-between gap-3 text-[13px] text-neutral-600"><Link href="/privacy">Политика конфиденциальности</Link><span>© {new Date().getFullYear()} Федерация настольного тенниса Республики Казахстан</span></div>
    </footer>
  );
}

export function CourtDesign({ color, today, ...props }: DesignProps & { color: number; today: string }) {
  const theme = THEMES[color - 1] ?? THEMES[0];
  const open = props.data.sport.upcoming.filter((t) => t.status !== 'cancelled');
  return (
    <div className="site-palette min-h-screen overflow-x-clip bg-(--pv-page) py-2 text-sky-950 md:py-3" style={themeStyle(theme)} data-testid="preview-court">
      {/* Выбор схемы — только у варианта на просмотр. */}
      <nav aria-label="Цвета" className="fixed top-1/2 left-2 z-50 flex -translate-y-1/2 flex-col gap-1 rounded-full bg-white p-1.5 shadow-[0_14px_40px_-12px_color-mix(in_srgb,var(--color-sky-950)_60%,transparent)]" data-testid="preview-colors">
        {THEMES.map((x, i) => (
          <Link key={i} href={`?c=${i + 1}`} scroll={false} replace aria-label={`Цвета ${i + 1}`} aria-current={x === theme ? 'true' : undefined} className="flex size-9 items-center justify-center rounded-full text-[14px] font-semibold aria-[current=true]:bg-sky-950 aria-[current=true]:text-white">{i + 1}</Link>
        ))}
      </nav>
      <div className="mx-auto w-full max-w-[1440px] px-2 md:px-3">
        <Hero next={open[0]} />
        <News news={props.data.news} />
        <Events list={open} today={today} />
        <Gallery {...props} />
        <Rating {...props} />
        <Leaders {...props} />
        <Team {...props} />
        <div className="pt-14 md:pt-20"><PartnerRow partners={props.partners} /></div>
        <Footer {...props} />
      </div>
    </div>
  );
}
