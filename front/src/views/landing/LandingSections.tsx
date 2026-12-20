'use client';

import { CardFoot } from '@/shared/ui/SiteKit';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import type { NewsCard } from '@/server/site/news';
import type { AlbumCard, VideoCard } from '@/server/site/gallery';
import type { LandingLeader, LandingMatch, LandingTeam, LandingTournament } from '@/server/site/landing';
import type { PartnerGroup } from '@/server/site/partners';
import type { SiteSettings } from '@/server/site/settings';
import logoInverse from '@/shared/kit/brand/qtt-logo-inverse.svg';
import { assetUrl } from '@/shared/kit/asset';
import { youtubeThumbUrl } from '@/shared/lib/siteMedia';
import { placeholderFigure } from '@/shared/lib/figure';

import { hallPhoto } from './calendarParts';
import { dateTile, matchTime, newsDate } from './format';
import { SAND_ACCENT } from './landingStyles';
import { BigTitle, BlockHead, Carousel, CONDENSED, COLUMN, GoldButton, PanelHead, StartTag, Tag, TUCK } from './landingKit';
import { SOCIAL_LABEL, SocialIcon, socialsOf } from './social';

/* Блоки главной ниже первого экрана — по образцу toulousefc.com, блок в блок ✳ (16.12.2026, решение владельца
   продукта: «скопировать образец, всю главную»). Порядок образца: новости («Les actus des violets»), ближайший матч
   («Prêt pour le prochain match ?»), другие встречи («Nos autres rendez-vous»), команды с игроками и таблицей
   («Nos équipes»), видео («Créations originales»), большой снимок с призывом («Faire du TéFéCé le grand club
   d'Occitanie» — у нас галерея), жёлтая полоса и соцсети («Plongez au cœur de l'actu»), партнёры по категориям,
   подвал. Магазина, стадиона, лож и фонда у федерации нет — эти блоки образца пропущены. */

const LOGO_INVERSE = assetUrl(logoInverse);

/** Тонкая подпись «Читать →» с золотой чертой над ней — низ карточек образца («J'y vais →»). */

/* ——— Новости ——— */

/** Новости ✳ 20.12.2026 — раскладка блока «Latest news» ijf.org (решение владельца продукта: «попробуй»; замечание
 *  федерации 17.12.2026 — «одну большую и рядом дальше мелкие»), сочетание — бирюзовый с белым (страница сама песочная), акцент оранжевый: слева крупная — снимок и под ним плашка с заголовком,
 *  справа три строки «снимок — заголовок». Прежде — карусель одинаковых карточек. */
const SIDE_NEWS = 3;

function NewsTile({ n, lead = false }: { n: NewsCard; lead?: boolean }) {
  return (
    <Link
      href={`/news/${n.slug}`}
      className={`group grid h-full overflow-hidden rounded-2xl ${lead ? 'grid-rows-[minmax(220px,1fr)_auto] bg-white text-sky-950' : 'grid-cols-[42%_minmax(0,1fr)] bg-qtt-teal text-white'}`}
      data-testid="landing-news-card"
    >
      <span className={`relative overflow-hidden ${lead ? '' : 'min-h-32'}`}>
        <img src={n.cover ?? hallPhoto(n.slug)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover object-[50%_15%] transition duration-500 group-hover:scale-105" />
      </span>
      <span className={`flex min-w-0 flex-col gap-2 ${lead ? 'p-5 md:p-6' : 'p-4'}`}>
        <span className={`font-semibold text-pretty ${lead ? 'line-clamp-3 text-xl leading-tight md:text-2xl' : 'line-clamp-3 text-[15px] leading-snug'}`} data-testid="landing-news-title">{n.title}</span>
        <span className={`mt-auto flex items-center justify-between gap-3 pt-1 text-xs ${lead ? 'text-sky-950/70' : 'text-white/75'}`}>
          {newsDate(n.publishedOn)}
          <ArrowUpRight className={`size-4 shrink-0 ${lead ? 'text-sky-950' : 'text-yellow-400'}`} aria-hidden />
        </span>
      </span>
    </Link>
  );
}

export function LandingNews({ news }: { news: NewsCard[] }) {
  if (!news.length) return null;
  const [lead, ...rest] = news;
  const side = rest.slice(0, SIDE_NEWS);
  return (
    <section className={`${COLUMN} flex flex-col gap-6 pt-20 md:gap-8 md:pt-24`} data-testid="landing-news">
      <BlockHead title="Новости" href="/news" label="Все новости" testId="news-all" />
      <div className={`grid gap-4 ${side.length ? 'lg:grid-cols-2' : ''}`}>
        <NewsTile n={lead} lead />
        {side.length > 0 && (
          <div className="grid auto-rows-fr gap-4">
            {side.map((n) => <NewsTile key={n.slug} n={n} />)}
          </div>
        )}
      </div>
    </section>
  );
}

/* ——— Соревнования ——— */

/** Соревнования ✳ 20.12.2026 — раскладка блока «Calendar» ijf.org: два ближайших турнира высокими снимками с плашкой
 *  (место, название, дни), рядом список следующих — день, место, название. Один блок вместо двух («Готовы к ближайшему
 *  матчу?» и «Другие турниры»); ближайший матч — строкой в плашке своего турнира.
 *  Сочетание — сливовый с оранжевым, акцент песочный. */
const BIG_EVENTS = 2;
const EVENT_ROWS = 4;

/** Фамилия игрока — в строке ближайшего матча. */
const surname = (name: string) => name.split(/\s+/)[0];

function DateTile({ on }: { on: string | null }) {
  const d = dateTile(on);
  if (!d) return null;
  return (
    <span className="flex flex-col items-center leading-none">
      <span className={`${CONDENSED} text-2xl tabular-nums`}>{d.day}</span>
      <span className="mt-1 text-xs opacity-75">{d.month}</span>
    </span>
  );
}

function EventBig({ t, match }: { t: LandingTournament; match: LandingMatch | null }) {
  return (
    <Link href={`/competitions/${t.id}`} className="group relative isolate flex h-[420px] flex-col justify-between overflow-hidden rounded-2xl bg-sky-900 p-2 text-white lg:h-[480px]" data-testid="landing-tournament-card">
      <img src={t.cover ?? hallPhoto(t.id)} alt="" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover transition duration-500 group-hover:scale-105" />
      <StartTag at={t.startsAt} live={t.status === 'in_progress'} />
      <span className="flex flex-col gap-3 rounded-xl bg-qtt-peach p-4 text-sky-950">
        <span className="flex items-center justify-between gap-4">
          <span className="flex min-w-0 flex-col gap-1">
            {t.city && <span className="truncate text-sm text-sky-950/85">{t.city}</span>}
            <span className={`${CONDENSED} line-clamp-3 text-lg leading-[1.05]`}>{t.name}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <DateTile on={t.startsOn} />
            {t.endsOn && t.endsOn !== t.startsOn && (
              <>
                <ArrowRight className="size-3.5 text-sky-950/60" aria-hidden />
                <DateTile on={t.endsOn} />
              </>
            )}
          </span>
        </span>
        {match && (
          <span className="flex flex-col gap-1 border-t border-sky-950/25 pt-3" data-testid="landing-next-match">
            <span className="text-xs text-sky-950/85">{match.live ? 'Идёт матч' : ['Ближайший матч', match.at ? matchTime(match.at) : match.label].filter(Boolean).join(' · ')}</span>
            <span className="text-sm font-semibold">{surname(match.player1.name)} – {surname(match.player2.name)}</span>
          </span>
        )}
      </span>
    </Link>
  );
}

export function LandingEvents({ list, match }: { list: LandingTournament[]; match: LandingMatch | null }) {
  if (!list.length) return null;
  const big = list.slice(0, BIG_EVENTS);
  const rows = list.slice(BIG_EVENTS, BIG_EVENTS + EVENT_ROWS);
  return (
    <section className={`${COLUMN} flex flex-col gap-6 pt-20 md:gap-8 md:pt-24`} data-testid="landing-tournaments">
      <BlockHead title="Соревнования" href="/competitions" label="Все соревнования" testId="tournaments-all" />
      <div className={`${SAND_ACCENT} grid gap-4 ${rows.length ? 'lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]' : ''}`}>
        <div className={`grid gap-4 ${big.length > 1 ? 'sm:grid-cols-2' : ''}`}>
          {big.map((t) => <EventBig key={t.id} t={t} match={match?.tournamentId === t.id ? match : null} />)}
        </div>
        {rows.length > 0 && (
          <ul className={`m-0 grid list-none gap-3 p-0 ${rows.length > 2 ? 'lg:auto-rows-fr' : 'content-start'}`}>
            {rows.map((t) => (
              <li key={t.id} className="min-w-0">
                <Link href={`/competitions/${t.id}`} className="group flex h-full items-center gap-4 rounded-2xl bg-qtt-plum p-3 text-white" data-testid="landing-tournament-row">
                  <span className="flex h-full min-h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-qtt-sand text-sky-950">
                    <DateTile on={t.startsOn} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    {t.city && <span className="truncate text-xs text-white/75">{t.city}</span>}
                    <span className={`${CONDENSED} line-clamp-2 text-[15px] leading-tight`}>{t.name}</span>
                  </span>
                  <ArrowUpRight className="size-4 shrink-0 text-yellow-400" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/* ——— Сборные ——— */

/* Сочетание брендбука — светло-голубой со сливовым, акцент песочный ✳ 20.12.2026. */

/** Слово по строкам: поровну, не больше четырёх букв в строке. */
function chunks(word: string, most = 4): string[] {
  const lines = Math.max(1, Math.ceil(word.length / most));
  const size = Math.ceil(word.length / lines);
  return Array.from({ length: lines }, (_, i) => word.slice(i * size, (i + 1) * size)).filter(Boolean);
}

function PlayerCard({ a, big = false }: { a: LandingTeam['athletes'][number]; big?: boolean }) {
  const pic = a.figure || a.photo;
  const [last, ...rest] = a.name.split(/\s+/);
  return (
    <Link
      href={`/rating/${a.id}`}
      className={`group relative flex shrink-0 snap-start flex-col justify-end overflow-hidden rounded-3xl bg-qtt-plum p-4 text-white ${big ? 'h-[440px] w-[86vw] max-w-[460px]' : 'h-[440px] w-[62vw] max-w-[260px]'}`}
      data-testid="landing-player"
    >
      {/* Фамилия фоном — разбита по строкам на всю карточку ✳ 16.12.2026 (просьба владельца продукта): кусками до четырёх
          букв поровну, крупно и бледно; не обрезается справа, как одна строка. */}
      <span className={`${CONDENSED} pointer-events-none absolute inset-x-0 top-12 flex flex-col items-center gap-3 leading-none text-white/[0.07] ${big ? 'text-[170px]' : 'text-[112px]'}`} aria-hidden>
        {chunks(last).map((c, i) => (
          <span key={i}>{c}</span>
        ))}
      </span>
      {/* Нет снимка — фигура-заглушка его пола, как у аватаров сайта (✳ 16.12.2026, «заполнить все снимки»). */}
      <img
        src={pic ?? placeholderFigure(a.id, a.sex)}
        alt=""
        loading="lazy"
        className={`absolute inset-x-0 bottom-0 mx-auto transition duration-500 group-hover:scale-105 ${a.figure || !pic ? 'h-[82%] w-auto object-contain object-bottom' : 'h-full w-full object-cover'}`}
      />
      <span className="absolute inset-x-0 bottom-0 h-1/2 bg-[linear-gradient(to_top,var(--color-sky-950),transparent)]" aria-hidden />
      <span className="absolute top-4 left-4 flex gap-1.5">
        <Tag>{a.sex === 'f' ? 'Жен' : 'Муж'}</Tag>
      </span>
      <span className="relative flex flex-col">
        <span className="flex items-end justify-between gap-2">
          <span className="flex min-w-0 flex-col">
            <span className={`${CONDENSED} text-sm leading-none text-white/80`}>{rest.join(' ')}</span>
            <span className={`${CONDENSED} truncate text-3xl leading-none`}>{last}</span>
          </span>
          {a.listPlace && <span className={`${CONDENSED} text-3xl leading-none text-yellow-400`}>{a.listPlace}</span>}
        </span>
        {big && (
          <span className="mt-3 flex flex-wrap gap-1.5">
            {[a.region, a.age ? `${a.age} лет` : null, a.rating ? `рейтинг ${a.rating}` : null].filter(Boolean).map((x) => (
              <span key={x} className={`${CONDENSED} rounded-md bg-white/15 px-2 py-1 text-xs`}>{x}</span>
            ))}
          </span>
        )}
        <CardFoot label="Профиль" />
      </span>
    </Link>
  );
}

function LeaderCard({ place, leader, label }: { place: number; leader: LandingLeader; label: string }) {
  return (
    <Link href={`/rating/${leader.id}`} className="flex min-w-0 flex-col gap-2 rounded-2xl bg-sky-950 p-4 text-white transition hover:bg-sky-900" data-testid="landing-leader">
      <span className="flex items-start justify-between gap-3">
        <span className={`${CONDENSED} text-4xl leading-none text-yellow-400`}>
          {place}
          <sup className="text-base">-й</sup>
        </span>
        <span className={`${CONDENSED} text-2xl leading-none text-yellow-400 tabular-nums`}>{leader.value}</span>
      </span>
      <span className={`${CONDENSED} text-xs text-white/70`}>{label}</span>
      <span className={`${CONDENSED} truncate text-xl leading-none`}>{leader.name}</span>
      <CardFoot label="Профиль" />
    </Link>
  );
}

export function LandingTeams({ teams, leaders }: { teams: LandingTeam[]; leaders: { men: LandingLeader[]; women: LandingLeader[] } }) {
  const [key, setKey] = useState(teams[0]?.key ?? '');
  const team = teams.find((t) => t.key === key) ?? teams[0];
  const top = [...leaders.men.slice(0, 2).map((l, i) => ({ l, i, label: 'Рейтинг-лист · мужчины' })), ...leaders.women.slice(0, 2).map((l, i) => ({ l, i, label: 'Рейтинг-лист · женщины' }))];
  return (
    <section className={`${SAND_ACCENT} mx-auto mt-24 w-full max-w-[1220px] md:mt-32 md:px-8`} data-testid="landing-teams">
      <div className="flex flex-col gap-10 rounded-[32px] bg-qtt-sky py-12 md:py-16">
        <div className="flex flex-col items-center gap-6 px-4">
          <BigTitle tone="text-sky-950">Наши сборные</BigTitle>
          {teams.length > 1 && (
            <div className="flex flex-wrap justify-center gap-1.5" role="tablist" aria-label="Сборные">
              {teams.map((t) => (
                <button key={t.key} type="button" role="tab" aria-selected={t.key === team?.key} onClick={() => setKey(t.key)} className={`${CONDENSED} rounded-md px-2.5 py-1 text-sm transition ${t.key === team?.key ? 'bg-rose-600 text-white' : 'bg-sky-950/10 text-sky-950 hover:bg-sky-950/20'}`} data-testid="landing-team-tab">
                  {t.title.replace(/ \(.*\)$/, '')}
                </button>
              ))}
            </div>
          )}
        </div>
        {team && (
          <div className="flex flex-col gap-6 border-t border-sky-950/15 pt-8">
            <div className="px-4 md:px-8"><PanelHead title="Наши игроки" href="/teams" testId="teams-all" /></div>
            <Carousel testId="landing-players" bleed arrows="text-sky-950">
              {team.athletes.map((a, i) => <PlayerCard key={a.id} a={a} big={i === 0} />)}
            </Carousel>
          </div>
        )}
        {top.length > 0 && (
          <div className="flex flex-col gap-6 px-4 md:px-8">
            <PanelHead title="Рейтинг" href="/rating" testId="leaders-all" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="site-leaders">
              {top.map(({ l, i, label }) => <LeaderCard key={l.id} place={i + 1} leader={l} label={label} />)}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/* ——— Видео ——— */

/** Через сколько миллисекунд наведения карточка начинает показывать ролик (значение наше: чтобы не грузить YouTube,
 *  пока курсор просто пролетает над лентой). */
const PREVIEW_DELAY = 350;

/** Карточка ролика ✳ 16.12.2026 (просьба владельца продукта: «живее — как будто там идёт видео»): обложка, жёлтая
 *  кнопка «плей» по центру, у трансляции — мигающая метка «В эфире». При наведении (на широком экране) через
 *  `PREVIEW_DELAY` поверх обложки без звука и без кнопок идёт сам ролик (YouTube без куки,
 *  youtube-nocookie.com) — превью, как у стриминговых сервисов; увёл курсор — плеер выгружается. У ролика без обложки
 *  (несуществующий или закрытый — YouTube отдаёт серую заглушку 120×90) превью нет, вместо обложки — снимок зала. */
function VideoCardItem({ v }: { v: VideoCard }) {
  const [broken, setBroken] = useState(false);
  const [preview, setPreview] = useState(false);
  const timer = useRef<number | null>(null);
  const thumb = useRef<HTMLImageElement>(null);
  // Заглушка могла загрузиться раньше, чем страница ожила, — тогда `onLoad` уже не придёт.
  useEffect(() => {
    const img = thumb.current;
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
  const cover = 'absolute inset-0 size-full object-cover transition duration-700 group-hover:scale-110';
  const id = v.youtubeId;
  return (
    <a
      href={`https://www.youtube.com/watch?v=${id}`}
      target="_blank"
      rel="noopener noreferrer"
      onMouseEnter={start}
      onMouseLeave={stop}
      className="group relative flex h-[460px] w-[78vw] max-w-[340px] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-3xl bg-sky-900 p-4 text-white"
      data-testid="landing-video"
    >
      {broken ? (
        <img src={hallPhoto(v.id)} alt="" loading="lazy" className={cover} />
      ) : (
        <img ref={thumb} src={youtubeThumbUrl(id)} alt="" loading="lazy" className={cover} onLoad={(e) => e.currentTarget.naturalWidth <= 120 && setBroken(true)} onError={() => setBroken(true)} />
      )}
      {preview && (
        // Кадр 16:9 растянут до высоты карточки и обрезан по бокам — как обложка «cover».
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&controls=0&playsinline=1&loop=1&playlist=${id}&rel=0&modestbranding=1&disablekb=1`}
          title={v.title}
          allow="autoplay; encrypted-media; picture-in-picture"
          tabIndex={-1}
          className="pointer-events-none absolute top-0 left-1/2 h-full w-[calc(100%*16/9*460/340)] max-w-none -translate-x-1/2 border-0"
          data-testid="landing-video-preview"
        />
      )}
      <span className="absolute inset-0 bg-[linear-gradient(to_top,var(--color-sky-950)_10%,transparent_65%)]" aria-hidden />
      {/* «Плей» по центру: при показе ролика уходит, чтобы не закрывать кадр. */}
      <span className={`absolute top-1/2 left-1/2 flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-yellow-400 text-sky-950 shadow-[0_0_0_10px_color-mix(in_srgb,var(--color-yellow-400)_25%,transparent)] transition duration-300 group-hover:scale-110 ${preview ? 'scale-75 opacity-0' : ''}`} aria-hidden>
        <svg viewBox="0 0 24 24" className="ml-1 size-7" fill="currentColor"><path d="M7 4.5v15l13-7.5z" /></svg>
      </span>
      {v.isLive && (
        <span className={`${CONDENSED} absolute top-4 left-4 inline-flex items-center gap-1.5 rounded bg-rose-600 px-2 py-1 text-[11px]`}>
          <span className="size-1.5 animate-pulse rounded-full bg-white" aria-hidden />В эфире
        </span>
      )}
      <span className="relative flex flex-col gap-2">
        <Tag>{v.isLive ? 'Прямой эфир' : 'Видео'}</Tag>
        <span className={`${CONDENSED} line-clamp-3 text-2xl leading-[1.02]`}>{v.title}</span>
        <CardFoot label="Смотреть" />
      </span>
    </a>
  );
}

export function LandingVideos({ videos }: { videos: VideoCard[] }) {
  if (!videos.length) return null;
  return (
    <section className="mt-24 flex flex-col gap-8 bg-qtt-violet py-16 md:mt-32 md:py-20" data-testid="landing-videos">
      {/* Сочетание брендбука — фиолетовый с песочным, акцент оранжевый ✳ 20.12.2026; полоса во всю ширину, без рамки. */}
      <BigTitle tone="text-qtt-sand">Видео</BigTitle>
      <div className={TUCK}>
        <Carousel testId="landing-videos-row">
          {videos.map((v) => <VideoCardItem key={v.id} v={v} />)}
        </Carousel>
      </div>
    </section>
  );
}

/* ——— Галерея: мозаика снимков с призывом ——— */

/** Раскладка мозаики на широком экране — сетка 6×3, девять плиток разного размера (крупные по краям, мелкие в середине);
 *  на телефоне — 3×3 поровну. */
const MOSAIC_TILES = [
  'md:col-[1/3] md:row-[1/3]',
  'md:col-[3/5] md:row-[1/2]',
  'md:col-[5/7] md:row-[1/3]',
  'md:col-[3/4] md:row-[2/3]',
  'md:col-[4/5] md:row-[2/3]',
  'md:col-[1/2] md:row-[3/4]',
  'md:col-[2/4] md:row-[3/4]',
  'md:col-[4/5] md:row-[3/4]',
  'md:col-[5/7] md:row-[3/4]',
];

export function LandingGallery({ album, mosaic }: { album: AlbumCard | null; mosaic: string[] }) {
  if (!album || !mosaic.length) return null;
  return (
    <section className="px-2 pt-24 md:px-6 md:pt-32" data-testid="landing-gallery">
      <div className="relative isolate flex min-h-[560px] flex-col items-center justify-center gap-5 overflow-hidden rounded-[32px] px-6 py-20 text-center text-white md:min-h-[720px] md:rounded-[40px]">
        {/* Мозаика снимков последнего альбома ✳ 16.12.2026 (до того — одна обложка во всю ширину). */}
        <div className="absolute inset-0 -z-10 grid grid-cols-3 grid-rows-3 gap-1.5 md:grid-cols-6 md:gap-2" aria-hidden data-testid="landing-gallery-mosaic">
          {MOSAIC_TILES.map((place, i) => (
            <span key={i} className={`relative overflow-hidden bg-sky-900 ${place}`}>
              {mosaic[i % mosaic.length] && <img src={mosaic[i % mosaic.length]} alt="" loading="lazy" className="size-full object-cover transition duration-700 hover:scale-105" />}
            </span>
          ))}
        </div>
        <span className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--color-sky-950)_82%,transparent)_0%,color-mix(in_srgb,var(--color-sky-950)_45%,transparent)_55%,color-mix(in_srgb,var(--color-sky-950)_25%,transparent)_100%)]" aria-hidden />
        <span className={`${CONDENSED} text-sm tracking-wide`}>Галерея</span>
        <h2 className={`${CONDENSED} m-0 line-clamp-3 max-w-4xl text-[clamp(34px,4.6vw,68px)] leading-[0.95]`}>{album.title}</h2>
        <span className="text-sm text-white/85">{newsDate(album.eventOn)} · {album.photos} фото</span>
        <span>
          <GoldButton href={`/gallery/${album.slug}`}>Смотреть альбом</GoldButton>
        </span>
      </div>
    </section>
  );
}

/* ——— Жёлтая полоса и соцсети ——— */

export function LandingFollow({ social }: { social: SiteSettings['social'] }) {
  const links = socialsOf(social);
  return (
    <section className={`${COLUMN} flex flex-col items-center gap-6 pt-24 md:pt-32`} data-testid="landing-follow">
      <div className="flex w-full max-w-[640px] flex-col items-center justify-between gap-5 rounded-2xl bg-sky-400 p-6 text-sky-950 sm:flex-row md:p-8">
        <span className={`${CONDENSED} text-[clamp(28px,4vw,40px)] leading-[0.95]`}>
          Будьте
          <br />в центре событий!
        </span>
        <Link href="/news" className={`${CONDENSED} inline-flex h-11 shrink-0 items-center gap-3 rounded-xl bg-sky-950 px-5 text-sm text-white transition hover:bg-sky-900`}>
          Читать новости <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
      {links.length > 0 && (
        <div className="flex flex-col items-center gap-3">
          <span className={`${CONDENSED} text-sm text-sky-950`}>Мы в соцсетях</span>
          <div className="flex gap-3 text-qtt-teal">
            {links.map((k) => (
              <a key={k} href={social[k]} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_LABEL[k]} className="transition hover:text-sky-950">
                <SocialIcon name={k} className="size-6" />
              </a>
            ))}
          </div>
        </div>
      )}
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
      <span className={`${CONDENSED} text-center text-sm text-neutral-700`}>{group.label}</span>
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
    <section className="mt-24 w-full md:mt-32" data-testid="landing-partners">
      <div className="flex flex-col gap-9">
        {general && (
          <div className="flex flex-col items-center gap-3 px-4">
            <span className={`${CONDENSED} text-sm text-neutral-700`}>{general.label}</span>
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
    // На песочной странице песок переходит в тёмно-синий подвала.
    <footer className="text-white group-has-data-sand/site:mt-16 group-has-data-sand/site:bg-[linear-gradient(to_bottom,transparent,var(--color-sky-950)_11rem)] group-has-data-sand/site:pt-36" data-testid="landing-footer">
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
