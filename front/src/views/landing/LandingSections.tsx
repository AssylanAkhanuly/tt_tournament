'use client';

import { Play } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import type { NewsCard } from '@/server/site/news';
import type { AlbumCard, VideoCard } from '@/server/site/gallery';
import type { LandingLeader, LandingMatch, LandingTournament } from '@/server/site/landing';
import type { PartnerGroup } from '@/server/site/partners';
import type { SiteSettings } from '@/server/site/settings';
import logoInverse from '@/shared/kit/brand/qtt-logo-inverse.svg';
import { assetUrl } from '@/shared/kit/asset';
import { num2 } from '@/entities/rating/lib/format';
import { youtubeThumbUrl } from '@/shared/lib/siteMedia';

import { hallPhoto } from './calendarParts';
import { dayRange, matchTime, newsDate } from './format';
import { BlockHead, LiveTag } from './landingKit';
import { COLUMN, CONDENSED, CONTOURS, WIDE } from './landingStyles';
import { SOCIAL_LABEL, SocialIcon, socialsOf } from './social';

/* Блоки главной ниже первого экрана ✳ 20.12.2026 (решение владельца продукта — узор 8 из двадцати, «линии высот»). Своих
   подложек у блоков нет: песок и узор — общие на всю страницу, иначе блоки выглядят нарезанными. Списки — строками через
   тонкую черту, снимки — настоящие, в своих цветах; текста поверх снимков нет (обложки новостей — часто афиши, заголовок
   на них не читается). */

const LOGO_INVERSE = assetUrl(logoInverse);

const SECTION = `${WIDE} pt-20 md:pt-28`;
const PHOTO = 'relative block overflow-hidden rounded-2xl bg-sky-950/10';
const FILL = 'absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-[1.03]';
const RULE = 'border-t border-sky-950/20';

/* ——— Соревнования ——— */

const EVENTS = 5;
/** Фамилия игрока — в строке ближайшего матча. */
const surname = (name: string) => name.split(/\s+/)[0];

function EventRow({ t, match }: { t: LandingTournament; match: LandingMatch | null }) {
  return (
    <Link href={`/competitions/${t.id}`} className={`group flex items-center gap-4 py-5 text-sky-950 md:gap-6 md:py-6 ${RULE}`} data-testid="landing-tournament-row">
      <span className="flex min-w-0 flex-1 flex-col gap-1 md:flex-row md:items-center md:gap-6">
        <span className="shrink-0 text-[15px] font-medium text-neutral-700 md:w-44 md:text-base">{dayRange(t.startsOn, t.endsOn)}</span>
        <span className="flex min-w-0 flex-col gap-1">
          <span className="text-lg leading-[1.2] font-bold tracking-[-0.02em] text-pretty transition-colors group-hover:text-qtt-teal md:text-[22px]">{t.name}</span>
          {match && (
            <span className="text-sm text-neutral-700" data-testid="landing-next-match">
              {match.live ? 'Идёт матч' : match.at ? matchTime(match.at) : match.label} · {surname(match.player1.name)} – {surname(match.player2.name)}
            </span>
          )}
        </span>
      </span>
      {t.status === 'in_progress' && <LiveTag>Идёт</LiveTag>}
      {t.city && <span className="w-24 shrink-0 text-right text-[15px] text-neutral-700 max-md:hidden">{t.city}</span>}
    </Link>
  );
}

export function LandingEvents({ list, match }: { list: LandingTournament[]; match: LandingMatch | null }) {
  if (!list.length) return null;
  return (
    <section className={`${SECTION} grid items-stretch gap-10 lg:grid-cols-[minmax(0,1.14fr)_minmax(0,1fr)] lg:gap-20`} data-testid="landing-tournaments">
      <div>
        <BlockHead title="Соревнования" href="/competitions" label="Календарь" testId="tournaments-all" />
        {list.slice(0, EVENTS).map((t) => <EventRow key={t.id} t={t} match={match?.tournamentId === t.id ? match : null} />)}
      </div>
      <span className={`${PHOTO} max-lg:hidden`}>
        <img src="/landing/home/rally.webp" alt="" loading="lazy" className="absolute inset-0 size-full object-cover object-[62%_50%]" />
      </span>
    </section>
  );
}

/* ——— Новости ——— */

/** Одна крупная и три рядом — замечание федерации 17.12.2026 («одну большую и рядом дальше мелкие»). */
const SIDE_NEWS = 3;

function NewsTile({ n, lead = false }: { n: NewsCard; lead?: boolean }) {
  return (
    <Link
      href={`/news/${n.slug}`}
      className={`group text-sky-950 ${lead ? 'flex flex-col gap-5' : 'grid grid-cols-[40%_minmax(0,1fr)] items-center gap-4 md:gap-6'}`}
      data-testid="landing-news-card"
    >
      <span className={`${PHOTO} ${lead ? 'aspect-[16/10]' : 'aspect-[3/2]'}`}>
        <img src={n.cover ?? hallPhoto(n.slug)} alt="" loading="lazy" className={`${FILL} object-[50%_15%]`} />
      </span>
      <span className="flex min-w-0 flex-col gap-1.5">
        <span className="text-sm font-medium text-neutral-700">{newsDate(n.publishedOn)}</span>
        <span className={`font-bold tracking-[-0.02em] text-pretty transition-colors group-hover:text-qtt-teal ${lead ? 'line-clamp-3 text-xl leading-[1.18] md:text-[28px]' : 'line-clamp-4 text-base leading-[1.25] md:text-lg'}`} data-testid="landing-news-title">{n.title}</span>
      </span>
    </Link>
  );
}

export function LandingNews({ news }: { news: NewsCard[] }) {
  if (!news.length) return null;
  const [lead, ...rest] = news;
  const side = rest.slice(0, SIDE_NEWS);
  return (
    <section className={SECTION} data-testid="landing-news">
      <BlockHead title="Новости" href="/news" label="Все новости" testId="news-all" />
      <div className={`grid gap-10 ${side.length ? 'lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]' : ''}`}>
        <NewsTile n={lead} lead />
        {side.length > 0 && <div className="flex flex-col gap-6 lg:justify-between">{side.map((n) => <NewsTile key={n.slug} n={n} />)}</div>}
      </div>
    </section>
  );
}

/* ——— Сборные ——— */

/** Снимки команд — из альбомов федерации; что на них именно сборные, федерация ещё не подтвердила (SITE.md). */
const TEAMS = [
  { photo: '/landing/home/women.webp', label: 'Женская сборная' },
  { photo: '/landing/home/men.webp', label: 'Мужская сборная' },
];

export function LandingTeams() {
  return (
    <section className={SECTION} data-testid="landing-teams">
      <BlockHead title="Наши сборные" href="/teams" label="Составы" testId="teams-all" />
      <div className="grid gap-8 md:grid-cols-2 md:gap-6">
        {TEAMS.map((t) => (
          <Link key={t.label} href="/teams" className="group flex flex-col gap-4 text-sky-950" data-testid="landing-team">
            <span className={`${PHOTO} aspect-[3/2]`}><img src={t.photo} alt="" loading="lazy" className={FILL} /></span>
            <span className="text-xl font-bold tracking-[-0.02em] transition-colors group-hover:text-qtt-teal md:text-[26px]">{t.label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ——— Рейтинг ——— */

const LEADERS = 5;

function Leaders({ title, list }: { title: string; list: LandingLeader[] }) {
  if (!list.length) return null;
  return (
    <div className="min-w-0">
      <h3 className="m-0 pb-3 text-base font-semibold text-qtt-teal">{title}</h3>
      {list.slice(0, LEADERS).map((l, i) => (
        <Link key={l.id} href={`/rating/${l.id}`} className={`group flex items-center gap-4 py-3.5 text-sky-950 ${RULE}`} data-testid="landing-leader">
          <span className="w-5 shrink-0 text-center font-semibold tabular-nums">{i + 1}</span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-lg font-bold tracking-[-0.015em] transition-colors group-hover:text-qtt-teal">{l.name}</span>
            {l.region && <span className="truncate text-sm text-neutral-700">{l.region}</span>}
          </span>
          <span className="shrink-0 text-lg font-extrabold tabular-nums">{num2(l.value)}</span>
        </Link>
      ))}
    </div>
  );
}

export function LandingRating({ leaders }: { leaders: { men: LandingLeader[]; women: LandingLeader[] } }) {
  if (!leaders.men.length && !leaders.women.length) return null;
  return (
    <section className={`${SECTION} grid items-stretch gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16`} data-testid="landing-rating">
      <span className={`${PHOTO} max-lg:hidden`}>
        <img src="/landing/home/pair.webp" alt="" loading="lazy" className="absolute inset-0 size-full object-cover object-[12%_50%]" />
      </span>
      <div>
        <BlockHead title="Рейтинг" href="/rating" label="Весь рейтинг" testId="leaders-all" />
        <div className="grid gap-8 sm:grid-cols-2" data-testid="site-leaders">
          <Leaders title="Мужчины" list={leaders.men} />
          <Leaders title="Женщины" list={leaders.women} />
        </div>
      </div>
    </section>
  );
}

/* ——— Видео ——— */

const VIDEOS = 3;
/** Через сколько миллисекунд наведения карточка начинает показывать ролик (значение наше: чтобы не грузить YouTube,
 *  пока курсор просто пролетает над лентой). */
const PREVIEW_DELAY = 350;

/** Карточка ролика: обложка с кнопкой «плей», у трансляции — метка «В эфире». При наведении (на широком экране) через
 *  `PREVIEW_DELAY` поверх обложки без звука идёт сам ролик (youtube-nocookie.com) ✳ 16.12.2026 (просьба владельца
 *  продукта: «живее — как будто там идёт видео»); увёл курсор — плеер выгружается. У ролика без обложки (несуществующий
 *  или закрытый — YouTube отдаёт серую заглушку 120×90) превью нет, вместо обложки — снимок зала. */
function VideoCardItem({ v }: { v: VideoCard }) {
  const [broken, setBroken] = useState(false);
  const [preview, setPreview] = useState(false);
  const timer = useRef<number | null>(null);
  const cover = useRef<HTMLImageElement>(null);
  // Заглушка могла загрузиться раньше, чем страница ожила, — тогда `onLoad` уже не придёт.
  useEffect(() => {
    const img = cover.current;
    if (img?.complete && img.naturalWidth <= 120) window.setTimeout(() => setBroken(true), 0);
  }, []);
  const start = () => {
    if (broken || !window.matchMedia('(hover: hover)').matches) return;
    timer.current = window.setTimeout(() => setPreview(true), PREVIEW_DELAY);
  };
  const stop = () => {
    if (timer.current) window.clearTimeout(timer.current);
    setPreview(false);
  };
  const id = v.youtubeId;
  return (
    <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer" onMouseEnter={start} onMouseLeave={stop} className="group flex flex-col gap-4 text-sky-950" data-testid="landing-video">
      <span className={`${PHOTO} aspect-video`}>
        {broken
          ? <img src="/landing/home/arena.webp" alt="" loading="lazy" className={FILL} />
          : <img ref={cover} src={youtubeThumbUrl(id)} alt="" loading="lazy" className={FILL} onLoad={(e) => e.currentTarget.naturalWidth <= 120 && setBroken(true)} onError={() => setBroken(true)} />}
        {preview && (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&controls=0&playsinline=1&loop=1&playlist=${id}&rel=0&modestbranding=1&disablekb=1`}
            title={v.title}
            allow="autoplay; encrypted-media; picture-in-picture"
            tabIndex={-1}
            className="pointer-events-none absolute inset-0 size-full border-0"
            data-testid="landing-video-preview"
          />
        )}
        <span className={`absolute bottom-4 left-4 flex size-14 items-center justify-center rounded-full bg-qtt-peach text-sky-950 transition duration-300 ${preview ? 'opacity-0' : ''}`} aria-hidden>
          <Play className="ml-0.5 size-6 fill-current" />
        </span>
      </span>
      <span className="flex items-start justify-between gap-3">
        <span className="line-clamp-2 text-lg leading-[1.25] font-bold tracking-[-0.02em] transition-colors group-hover:text-qtt-teal">{v.title}</span>
        {v.isLive && <LiveTag>В эфире</LiveTag>}
      </span>
    </a>
  );
}

export function LandingVideos({ videos }: { videos: VideoCard[] }) {
  if (!videos.length) return null;
  return (
    <section className={SECTION} data-testid="landing-videos">
      <BlockHead title="Видео" />
      <div className="grid gap-8 sm:grid-cols-2 md:gap-6 lg:grid-cols-3">{videos.slice(0, VIDEOS).map((v) => <VideoCardItem key={v.id} v={v} />)}</div>
    </section>
  );
}

/* ——— Галерея ——— */

/** Крупный снимок и четыре рядом — из последнего альбома. */
const TILES = ['col-span-2 row-span-2', '', '', '', ''];

export function LandingGallery({ album, mosaic }: { album: AlbumCard | null; mosaic: string[] }) {
  if (!album || !mosaic.length) return null;
  return (
    <section className={SECTION} data-testid="landing-gallery">
      <BlockHead title="Галерея" href="/gallery" label="Все альбомы" testId="gallery-all" />
      <Link href={`/gallery/${album.slug}`} className="group flex flex-col gap-5 text-sky-950">
        <span className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4" data-testid="landing-gallery-mosaic">
          {mosaic.slice(0, mosaic.length < TILES.length ? 1 : TILES.length).map((src, i) => (
            <span key={src} className={`${PHOTO} aspect-[3/2] ${TILES[i]}`}><img src={src} alt="" loading="lazy" className={`${FILL} object-[50%_25%]`} /></span>
          ))}
        </span>
        <span className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-neutral-700">{newsDate(album.eventOn)} · {album.photos} фото</span>
          <span className="text-xl leading-[1.18] font-bold tracking-[-0.02em] text-pretty transition-colors group-hover:text-qtt-teal md:text-[26px]">{album.title}</span>
        </span>
      </Link>
    </section>
  );
}

/* ——— Партнёры ——— */

/* Партнёры бегущими строками ✳ (16.12.2026, просьба владельца продукта: «как раньше» — прежний `PartnersRun`,
   11.12.2026): генеральный партнёр — крупными плитками по центру, остальные категории — подпись и строка плиток, бегущая
   без конца (две копии списка, `animate-marquee`), ряды идут навстречу друг другу, края тают, под курсором строка
   стоит, при «уменьшить движение» — стоит всегда. Плитка — ссылка на сайт партнёра; у второй копии ссылки вне фокуса. */

function PartnerTile({ p, big = false, hidden = false }: { p: PartnerGroup['partners'][number]; big?: boolean; hidden?: boolean }) {
  const box = `flex shrink-0 items-center justify-center rounded-2xl bg-white transition hover:scale-105 ${big ? 'h-24 w-56 px-7 md:h-28 md:w-64' : 'h-16 w-36 px-4 md:h-20 md:w-44'}`;
  const inner = p.logo ? <img src={p.logo} alt={p.name} loading="lazy" className="max-h-[62%] w-auto max-w-full object-contain" /> : <span className="text-center text-xs font-semibold text-sky-950">{p.name}</span>;
  return p.url ? (
    <a href={p.url} target="_blank" rel="noopener noreferrer" className={box} title={p.name} tabIndex={hidden ? -1 : undefined} data-testid="landing-partner">
      {inner}
    </a>
  ) : (
    <span className={box} title={p.name} data-testid="landing-partner">{inner}</span>
  );
}

function PartnerRun({ group, k }: { group: PartnerGroup; k: number }) {
  // Список повторён, пока плиток не станет хотя бы десять, — иначе на широком экране строка кончалась бы раньше края.
  const fill = Array.from({ length: Math.max(1, Math.ceil(10 / group.partners.length)) }, () => group.partners).flat();
  return (
    <div className="flex flex-col gap-3" data-testid="landing-partners-row" data-category={group.category}>
      <span className="text-center text-sm font-semibold text-neutral-700">{group.label}</span>
      <div className={`marquee group flex overflow-hidden [--gap:0.75rem] [gap:var(--gap)] [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)] ${k % 2 ? '[--duration:56s]' : '[--duration:48s]'}`}>
        {[0, 1].map((copy) => (
          <ul key={copy} aria-hidden={copy > 0 || undefined} className={`m-0 flex shrink-0 animate-marquee list-none p-0 [gap:var(--gap)] group-hover:[animation-play-state:paused] motion-reduce:animate-none ${k % 2 ? '[animation-direction:reverse]' : ''}`}>
            {fill.map((p, i) => (
              <li key={`${p.id}-${i}`} className="flex">
                <PartnerTile p={p} hidden={copy > 0} />
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

export function LandingPartners({ groups }: { groups: PartnerGroup[] }) {
  if (!groups.length) return null;
  const general = groups.find((g) => g.category === 'general');
  const rows = groups.filter((g) => g.category !== 'general');
  return (
    // Без панели-обёртки, ряды во всю ширину страницы ✳ 16.12.2026 (просьба владельца продукта).
    <section className="mt-20 w-full md:mt-28" data-testid="landing-partners">
      <div className="flex flex-col gap-9">
        {general && (
          <div className="flex flex-col items-center gap-3 px-4">
            <span className="text-sm font-semibold text-neutral-700">{general.label}</span>
            <div className="flex flex-wrap justify-center gap-3">
              {general.partners.map((p) => <PartnerTile key={p.id} p={p} big />)}
            </div>
          </div>
        )}
        {rows.map((g, k) => <PartnerRun key={g.category} group={g} k={k} />)}
      </div>
    </section>
  );
}

/* ——— Подвал ——— */

const FOOTER_LINKS = [
  { href: '/contacts', label: 'Контакты' },
  { href: '/federation', label: 'Федерация' },
  { href: '/documents', label: 'Документы' },
  { href: '/partners', label: 'Партнёры' },
  { href: '/calendar', label: 'Календарь' },
  { href: '/rating', label: 'Рейтинг' },
];

export function LandingFooter({ social }: { social?: SiteSettings['social'] }) {
  const links = social ? socialsOf(social) : [];
  return (
    <footer className="relative isolate text-white group-has-data-sand/site:mt-16 group-has-data-sand/site:bg-[linear-gradient(to_bottom,transparent,var(--color-sky-950)_11rem)] group-has-data-sand/site:pt-36" data-testid="landing-footer">
      {/* На песочной странице узор идёт и по тёмно-синему — тот же, только тише. */}
      <span className={`absolute inset-0 -z-10 hidden opacity-15 [mask-image:linear-gradient(to_bottom,transparent_8rem,black_14rem)] group-has-data-sand/site:block ${CONTOURS}`} aria-hidden />
      <div className={`${COLUMN} flex flex-col items-center gap-8 pt-20 pb-32`}>
      <div className="flex items-center gap-5">
        <img src={LOGO_INVERSE} alt="QAZ TABLE TENNIS" className="h-16 w-auto md:h-20" />
        <span className={`${CONDENSED} text-[clamp(21px,3.4vw,44px)] leading-[0.9]`}>
          Настольный
          <br />
          теннис РК
        </span>
      </div>
      {links.length > 0 && (
        <div className="flex gap-4 text-yellow-400">
          {links.map((k) => (
            <a key={k} href={social![k]} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_LABEL[k]} className="transition hover:text-white">
              <SocialIcon name={k} className="size-6" />
            </a>
          ))}
        </div>
      )}
      <div className="flex w-full flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 md:flex-row">
        <nav aria-label="Подвал" className={`${CONDENSED} flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm`}>
          {FOOTER_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="transition hover:text-yellow-400">
              {l.label}
            </Link>
          ))}
        </nav>
        <span className="text-xs text-white/60">© {new Date().getFullYear()} Федерация настольного тенниса Республики Казахстан</span>
      </div>
      </div>
    </footer>
  );
}
