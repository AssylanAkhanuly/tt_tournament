'use client';

import { CalendarDays, Images, Play } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { SITE_CATEGORY_LABEL } from '@/server/site/calendarModel';
import type { AlbumCard, VideoCard } from '@/server/site/gallery';
import type { LandingLeader, LandingMatch, LandingTournament } from '@/server/site/landing';
import type { NewsCard } from '@/server/site/news';
import { placeholderFigure } from '@/shared/lib/figure';
import { youtubeThumbUrl } from '@/shared/lib/siteMedia';

import { dateRange, matchTime, newsDate } from './format';
import { NewsCardItem } from './NewsCards';
import { BLOCK, BlockHead, CONTAINER, HALLS, Kicker, Pic } from './shot';

/* Блоки главной под первым экраном — по образцу «Shot News» ✳ (10.12.2026, решение владельца продукта; разбор —
   SITE.md «Главная по образцу Shot News»). Порядок образца: «Trandy news» → «В центре внимания», «Latest news» →
   «Соревнования» (✳ 10.12.2026, просьба владельца продукта; до того — «Последние новости»), «Next match» → «Ближайший матч», «Popular Videos» и «NBA Standings» → «Видео» и «Рейтинг»,
   «Weekly highlight» → «Галерея». */

const GRID4 = 'm-0 grid list-none grid-cols-1 gap-x-5 gap-y-10 p-0 sm:grid-cols-2 lg:grid-cols-4';

/** «В центре внимания» (образец — «Trandy news»); карточки — как в ленте `/news` ✳ 11.12.2026. */
export function TrendingNews({ news }: { news: NewsCard[] }) {
  if (!news.length) return null;
  return (
    <section className={BLOCK} data-testid="site-news">
      <div className={CONTAINER}>
        <BlockHead title="В центре внимания" href="/news" link="Все новости" testId="news-all" />
        <ul className={GRID4}>
          {news.map((n) => (
            <NewsCardItem key={n.slug} n={n} />
          ))}
        </ul>
      </div>
    </section>
  );
}

const STATUS: Record<string, string> = { in_progress: 'Идёт', finished: 'Завершён', cancelled: 'Отменён' };
const statusOf = (t: LandingTournament) => STATUS[t.status] ?? 'Предстоит';

/** Строка над названием: даты и город — на месте автора и времени образца; в узкой строке — только даты. */
function TourMeta({ t, small }: { t: LandingTournament; small?: boolean }) {
  return (
    <span className={`flex items-center gap-2 ${small ? 'text-sm' : 'text-[15px]'}`}>
      <CalendarDays className={`${small ? 'size-5' : 'size-6'} shrink-0 text-neutral-900`} aria-hidden />
      <span className="truncate font-medium text-neutral-900">{dateRange(t.startsOn, t.endsOn)}</span>
      {t.city && !small && (
        <>
          <span className="size-1 shrink-0 rounded-full bg-neutral-300" aria-hidden />
          <span className={`truncate text-neutral-400 ${small ? 'text-xs' : 'text-sm'}`}>{t.city}</span>
        </>
      )}
    </span>
  );
}

/** «Соревнования» (на месте «Latest news» образца ✳ 10.12.2026, просьба владельца продукта): ближайший турнир крупно с
 *  описанием справа и три следующих строками; ближайших меньше четырёх — добираются последние завершённые. */
export function Tournaments({ list }: { list: LandingTournament[] }) {
  const [top, ...rest] = list;
  if (!top) return null;
  const cover = (t: LandingTournament, i: number) => t.cover ?? HALLS[i % HALLS.length];
  return (
    <section className={BLOCK} data-testid="landing-tournaments">
      <div className={CONTAINER}>
        <BlockHead title="Соревнования" href="/competitions" link="Все соревнования" testId="tournaments-all" />
        {/* Телефон ✳ (10.12.2026, просьба владельца продукта): все соревнования лентой вбок — большие карточки-снимки,
            текст поверх снимка на затемнении; карточка встаёт к краю (`snap`), следующая выглядывает справа. */}
        <ul className="-mx-5 m-0 flex list-none snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] md:hidden" data-testid="landing-tournaments-slider">
          {list.map((t, i) => (
            <li key={t.id} className="w-[85%] shrink-0 snap-start">
              <Link href={`/competitions/${t.id}`} className="relative isolate flex aspect-[4/5] flex-col justify-end gap-2.5 overflow-hidden rounded-2xl p-5 text-white">
                <Pic src={cover(t, i)} className="absolute inset-0 -z-10 size-full" icon="size-16" />
                <span className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,transparent_30%,color-mix(in_srgb,var(--color-brand-950)_92%,transparent))]" aria-hidden />
                <span className="flex items-center gap-2 text-sm font-medium">
                  <CalendarDays className="size-5 shrink-0" aria-hidden />
                  {dateRange(t.startsOn, t.endsOn)}
                </span>
                <span className={`line-clamp-3 text-2xl leading-tight font-semibold ${t.status === 'cancelled' ? 'line-through' : ''}`}>{t.name}</span>
                <span className="flex items-center gap-2 text-sm">
                  <span className="text-qtt-coral">{SITE_CATEGORY_LABEL[t.siteCategory]}</span>
                  <span className="size-1 shrink-0 rounded-full bg-white/50" aria-hidden />
                  <span className="text-white/75">{statusOf(t)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href={`/competitions/${top.id}`} className="group hidden gap-5 md:grid lg:grid-cols-[minmax(0,650fr)_minmax(0,650fr)]" data-testid="landing-tournament-top">
          <span className="relative block aspect-[650/390] overflow-hidden rounded-xl bg-brand-50">
            <Pic src={cover(top, 0)} className="absolute inset-0 size-full transition-transform duration-500 group-hover:scale-[1.03]" icon="size-16" />
          </span>
          <span className="flex min-w-0 flex-col gap-5 lg:py-1">
            <TourMeta t={top} />
            <span className={`line-clamp-3 text-2xl leading-tight font-semibold tracking-tight text-neutral-600 group-hover:text-brand-600 md:text-3xl ${top.status === 'cancelled' ? 'line-through' : ''}`}>{top.name}</span>
            {(top.description || top.venue) && <span className="line-clamp-5 text-lg leading-relaxed text-neutral-400 md:text-xl">{top.description || [top.venue, top.city].filter(Boolean).join(', ')}</span>}
            <span className="mt-auto"><Kicker label={SITE_CATEGORY_LABEL[top.siteCategory]} note={statusOf(top)} /></span>
          </span>
        </Link>
        {rest.length > 0 && (
          <ul className="m-0 mt-8 hidden list-none gap-5 p-0 md:grid md:grid-cols-3">
            {rest.map((t, i) => (
              <li key={t.id} data-testid="landing-tournament">
                <Link href={`/competitions/${t.id}`} className="group grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 sm:grid-cols-[203fr_220fr] md:gap-5">
                  <span className="relative block aspect-[203/183] overflow-hidden rounded-xl bg-brand-50">
                    <Pic src={cover(t, i + 1)} className="absolute inset-0 size-full transition-transform duration-500 group-hover:scale-[1.04]" icon="size-8" />
                  </span>
                  <span className="flex min-w-0 flex-col gap-3">
                    <TourMeta t={t} small />
                    <span className={`line-clamp-3 text-lg leading-snug text-neutral-900 group-hover:text-brand-600 md:text-xl ${t.status === 'cancelled' ? 'line-through' : ''}`}>{t.name}</span>
                    <span className="mt-auto"><Kicker label={SITE_CATEGORY_LABEL[t.siteCategory]} note={statusOf(t)} small /></span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** Круг игрока: снимок или контур своего пола (образец — эмблемы команд). */
function SideCircle({ id, name, sex, photo }: { id: string; name: string; sex: string; photo: string | null }) {
  return (
    <span className="flex size-24 shrink-0 overflow-hidden rounded-full bg-white ring-4 ring-white md:size-[200px]" role="img" aria-label={name}>
      {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или контур-заглушка */}
      <img src={photo ?? placeholderFigure(id, sex)} alt="" className={`size-full object-cover ${photo ? 'object-top' : 'origin-top scale-[1.15] object-top'}`} />
    </span>
  );
}

const ARENA = 'relative isolate flex min-h-[26rem] flex-col items-center justify-center gap-6 overflow-hidden rounded-2xl bg-brand-950 px-5 py-10 text-white md:aspect-[1320/584] md:min-h-0 md:gap-8';

function ArenaBackdrop() {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- фото зала, статичный файл */}
      <img src="/tournament/hall.webp" alt="" className="absolute inset-0 -z-20 size-full object-cover" />
      <span className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-brand-950)_45%,transparent),color-mix(in_srgb,var(--color-brand-950)_70%,transparent)_60%,var(--color-brand-950))]" />
    </>
  );
}

const placeOf = (city: string, venue: string) => [venue, city].filter(Boolean).join(', ');

/** «Ближайший матч» (образец — «Next match»): два игрока по сторонам, «VS», время и место. Расписания нет — ближайший
 *  турнир в том же блоке. */
export function NextMatch({ match, tournament }: { match: LandingMatch | null; tournament: LandingTournament | null }) {
  if (!match && !tournament) return null;
  const href = `/competitions/${match?.tournamentId ?? tournament!.id}`;
  return (
    <section className={BLOCK} data-testid="next-match">
      <div className={CONTAINER}>
        <BlockHead title={match ? 'Ближайший матч' : 'Ближайший турнир'} href={href} link="Подробнее" testId="next-match-more" />
        {match ? (
          <div className={ARENA}>
            <ArenaBackdrop />
            <div className="grid w-full max-w-5xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 md:gap-4">
              {[match.player1, match.player2].map((p, i) => (
                <div key={p.id} className={`flex min-w-0 flex-col items-center gap-3 text-center md:gap-4 ${i ? 'order-3' : 'order-1'}`} data-testid="next-match-player">
                  <SideCircle {...p} />
                  <span className="max-w-full text-base leading-tight break-words hyphens-auto md:text-[32px]">{p.name}</span>
                  {p.region && <span className="-mt-1 max-w-full text-xs text-white/60 break-words hyphens-auto md:-mt-2 md:text-base">{p.region}</span>}
                </div>
              ))}
              <div className="order-2 flex flex-col items-center gap-5">
                <span className="h-1 w-10 rounded-full bg-white/35 md:w-[170px]" aria-hidden />
                <span className="text-3xl leading-none font-bold md:text-[96px]">VS</span>
                <span className="h-1 w-10 rounded-full bg-white/35 md:w-[170px]" aria-hidden />
              </div>
            </div>
            <span className="rounded-full bg-white/20 px-5 py-2.5 text-base backdrop-blur-sm md:text-xl" data-testid="next-match-when">
              {[match.at ? matchTime(match.at) : null, match.table ? `стол ${match.table}` : null, match.label].filter(Boolean).join('  |  ')}
            </span>
            <span className="text-center text-xl text-qtt-coral md:text-[40px] md:leading-tight">{placeOf(match.city, match.venue) || match.tournamentName}</span>
          </div>
        ) : (
          <div className={ARENA}>
            <ArenaBackdrop />
            <span className="max-w-4xl text-center text-3xl leading-tight font-semibold tracking-tight md:text-5xl">{tournament!.name}</span>
            <span className="rounded-full bg-white/20 px-5 py-2.5 text-base backdrop-blur-sm md:text-xl">{dateRange(tournament!.startsOn, tournament!.endsOn)}</span>
            {placeOf(tournament!.city, tournament!.venue) && <span className="text-center text-xl text-qtt-coral md:text-[40px] md:leading-tight">{placeOf(tournament!.city, tournament!.venue)}</span>}
          </div>
        )}
      </div>
    </section>
  );
}

/** «Видео» и «Рейтинг» рядом (образец — «Popular Videos» и «NBA Standings»). */
export function VideosAndRating({ videos, leaders }: { videos: VideoCard[]; leaders: { men: LandingLeader[]; women: LandingLeader[] } }) {
  const hasRating = leaders.men.length > 0 || leaders.women.length > 0;
  if (!videos.length && !hasRating) return null;
  return (
    <section className={BLOCK}>
      <div className={`${CONTAINER} grid gap-16 lg:grid-cols-[minmax(0,762fr)_minmax(0,538fr)] lg:gap-5`}>
        {videos.length > 0 && <Videos videos={videos} />}
        {hasRating && <Standings leaders={leaders} />}
      </div>
    </section>
  );
}

/** Плитка фото или видео с минимумом текста ✳ (10.12.2026, просьба владельца продукта: «минимум текста, значками»):
 *  картинка во всю плитку, значки сверху (что это и сколько, дата), снизу одна строка названия на шторке. */
/** `phoneGrid` ✳ (10.12.2026, просьба владельца продукта): на телефоне плитка — квадратик сетки, как в «Фото» iPhone:
 *  только снимок, без скругления и полей, число снимков мелко в углу; подписи и плашки — с `md`. */
function MediaTile({ href, external, image, kind, date, title, play, testId, titleTestId, ratio, phoneGrid }: {
  href: string;
  external?: boolean;
  image: string | null;
  kind: ReactNode;
  date: string;
  title: string;
  play?: boolean;
  testId: string;
  titleTestId: string;
  ratio: string;
  phoneGrid?: boolean;
}) {
  const md = (c: string) => (phoneGrid ? `hidden md:${c}` : c);
  const body = (
    <>
      <Pic src={image} className="absolute inset-0 -z-20 size-full transition-transform duration-500 group-hover:scale-[1.04]" />
      <span className={`absolute inset-0 -z-10 bg-[linear-gradient(0deg,color-mix(in_srgb,var(--color-brand-950)_85%,transparent),transparent_45%)] ${phoneGrid ? 'hidden md:block' : ''}`} />
      {phoneGrid && (
        <span className="absolute right-1.5 bottom-1 inline-flex items-center gap-1 text-[11px] font-semibold text-white [text-shadow:0_1px_2px_color-mix(in_srgb,var(--color-brand-950)_80%,transparent)] md:hidden" aria-hidden>
          {kind}
        </span>
      )}
      <span className={`${md('flex')} items-start justify-between gap-2`}>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-qtt-coral px-2.5 py-1 text-xs font-medium text-white">{kind}</span>
        <time dateTime={date} className="rounded-full bg-white/90 px-2.5 py-1 text-xs text-neutral-900 backdrop-blur-sm">{newsDate(date)}</time>
      </span>
      {play && (
        <span className="absolute top-1/2 left-1/2 flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-neutral-900 shadow-sm">
          <Play className="size-5 fill-current" aria-hidden />
        </span>
      )}
      <span className={`${md('block')} mt-auto truncate text-base font-medium md:text-lg`} title={title} data-testid={titleTestId}>{title}</span>
    </>
  );
  const cls = `group relative isolate flex ${ratio} flex-col overflow-hidden bg-brand-950 text-white ${phoneGrid ? 'md:rounded-xl md:p-4' : 'rounded-xl p-4'}`;
  return (
    <li className="min-w-0" data-testid={testId}>
      {external ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>{body}</a>
      ) : (
        <Link href={href} className={cls}>{body}</Link>
      )}
    </li>
  );
}

function Videos({ videos }: { videos: VideoCard[] }) {
  return (
    <div className="min-w-0" data-testid="site-videos">
      <BlockHead title="Видео" href="/gallery" link="Все видео" testId="videos-all" />
      <ul className="m-0 grid list-none gap-5 p-0 sm:grid-cols-2">
        {videos.map((v) => (
          <MediaTile
            key={v.id}
            href={`https://www.youtube.com/watch?v=${v.youtubeId}`}
            external
            image={youtubeThumbUrl(v.youtubeId)}
            kind={v.isLive ? (<><span className="size-1.5 animate-pulse rounded-full bg-white" aria-hidden />Эфир</>) : (<><Play className="size-3 fill-current" aria-hidden />Видео</>)}
            date={v.publishedOn}
            title={v.title}
            play
            ratio="aspect-video"
            testId="video-row"
            titleTestId="video-card-title"
          />
        ))}
      </ul>
    </div>
  );
}

function Standings({ leaders }: { leaders: { men: LandingLeader[]; women: LandingLeader[] } }) {
  const [sex, setSex] = useState<'men' | 'women'>(leaders.men.length ? 'men' : 'women');
  const rows = leaders[sex];
  const tab = (key: 'men' | 'women', label: string) => (
    <button
      type="button"
      onClick={() => setSex(key)}
      aria-pressed={sex === key}
      className={`rounded-full px-3 py-1.5 text-sm ${sex === key ? 'bg-neutral-900 text-white' : 'text-neutral-500 hover:text-neutral-900'}`}
      data-testid={`leaders-${key}`}
    >
      {label}
    </button>
  );
  return (
    <div className="min-w-0" data-testid="site-leaders">
      <BlockHead title="Рейтинг" href="/rating" link="Весь рейтинг" testId="leaders-all">
        <span className="ml-auto flex gap-1">{tab('men', 'Мужчины')}{tab('women', 'Женщины')}</span>
      </BlockHead>
      <table className="w-full table-fixed border-collapse overflow-hidden rounded-xl text-sm md:text-base">
        <thead>
          <tr className="bg-qtt-coral text-left text-white">
            <th className="h-[60px] rounded-tl-xl px-4 font-normal">Спортсмен</th>
            <th className="w-16 px-2 text-center font-normal md:w-20">Г. р.</th>
            <th className="w-20 rounded-tr-xl px-4 text-right font-normal md:w-24">Рейтинг</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id} className="border-b border-neutral-300 odd:bg-neutral-100 even:bg-neutral-200/70" data-testid="leader-row">
              <td className="h-[60px] px-4">
                <Link href={`/rating/${l.id}`} className="flex min-w-0 items-center gap-3 text-neutral-900 hover:text-brand-600">
                  {/* eslint-disable-next-line @next/next/no-img-element -- снимок профиля или контур-заглушка */}
                  <img src={l.photo ?? placeholderFigure(l.id, sex === 'men' ? 'm' : 'f')} alt="" className="size-9 shrink-0 rounded-full bg-white object-cover object-top" />
                  <span className="truncate">{l.name}</span>
                </Link>
              </td>
              <td className="px-2 text-center text-neutral-700 tabular-nums">{l.birthYear ?? '—'}</td>
              <td className="px-4 text-right text-neutral-900 tabular-nums" data-testid="leader-value">{l.value.toFixed(2).replace('.', ',')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** «Галерея» (образец — «Weekly highlight»): четыре последних альбома карточками. */
export function GalleryCards({ albums }: { albums: AlbumCard[] }) {
  if (!albums.length) return null;
  return (
    <section className={`${BLOCK} pb-16 md:pb-[88px]`} data-testid="site-gallery-block">
      <div className={CONTAINER}>
        <BlockHead title="Галерея" href="/gallery" link="Вся галерея" testId="gallery-all" />
        {/* Телефон: сетка квадратиков от края до края, как «Фото» iPhone ✳ 10.12.2026. */}
        <ul className="-mx-5 m-0 grid list-none grid-cols-3 gap-0.5 p-0 md:mx-0 md:grid-cols-2 md:gap-5 lg:grid-cols-4">
          {albums.map((a) => (
            <MediaTile
              key={a.slug}
              href={`/gallery/${a.slug}`}
              image={a.cover}
              kind={<><Images className="size-3.5" aria-hidden />{a.photos}</>}
              date={a.eventOn}
              title={a.title}
              ratio="aspect-square md:aspect-[315/278]"
              phoneGrid
              testId="album-card"
              titleTestId="album-card-title"
            />
          ))}
        </ul>
      </div>
    </section>
  );
}
