'use client';

import { CardFoot } from '@/shared/ui/SiteKit';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';

import type { NewsCard } from '@/server/site/news';
import type { AlbumCard, VideoCard } from '@/server/site/gallery';
import type { LandingLeader, LandingMatch, LandingTeam, LandingTournament } from '@/server/site/landing';
import { SITE_CATEGORY_LABEL } from '@/server/site/calendarModel';
import type { PartnerGroup } from '@/server/site/partners';
import type { SiteSettings } from '@/server/site/settings';
import logoInverse from '@/shared/kit/brand/qtt-logo-inverse.svg';
import { assetUrl } from '@/shared/kit/asset';
import { youtubeThumbUrl } from '@/shared/lib/siteMedia';
import { placeholderFigure } from '@/shared/lib/figure';

import { hallPhoto } from './calendarParts';
import { dateRange, matchTime, newsDate } from './format';
import { BigTitle, Carousel, CONDENSED, COLUMN, Countdown, GoldButton, PanelHead, Tag, TUCK } from './landingKit';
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

export function LandingNews({ news }: { news: NewsCard[] }) {
  if (!news.length) return null;
  return (
    <section className="flex flex-col gap-8 pt-24 md:pt-32" data-testid="landing-news">
      <BigTitle>
        Новости
        <br />
        федерации
      </BigTitle>
      <div className={TUCK}>
      <Carousel testId="landing-news-row">
        {news.map((n) => (
          <Link
            key={n.slug}
            href={`/news/${n.slug}`}
            className="group relative flex h-[440px] w-[78vw] max-w-[300px] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-3xl bg-sky-900 p-4 md:h-[460px]"
            data-testid="landing-news-card"
          >
            {n.cover && <img src={n.cover} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-105" />}
            <span className="absolute inset-0 bg-[linear-gradient(to_top,var(--color-sky-950)_8%,color-mix(in_srgb,var(--color-sky-950)_55%,transparent)_45%,transparent_75%)]" aria-hidden />
            <span className="relative flex flex-col gap-2">
              <Tag tone="red">Новость · {newsDate(n.publishedOn)}</Tag>
              <span className={`${CONDENSED} line-clamp-3 text-xl leading-[1.05] text-white`} data-testid="landing-news-title">{n.title}</span>
              <CardFoot label="Читать" />
            </span>
          </Link>
        ))}
      </Carousel>
      </div>
      <div className="flex justify-center">
        <GoldButton href="/news" testId="news-all">Все новости</GoldButton>
      </div>
    </section>
  );
}

/* ——— Ближайший матч ——— */

/** «Эмблема» встречи — как гербы клубов у образца: снимок игрока или обложка турнира. Без снимка у игрока — аватар,
 *  как везде на сайте (фигура-заглушка его пола, `placeholderFigure`, ✳ 16.12.2026 вместо инициалов — просьба владельца
 *  продукта), у турнира — снимок зала, как в календаре (`hallPhoto`). */
function Face({ name, photo, cup = false, id, sex }: { name: string; photo: string | null; cup?: boolean; id?: string; sex?: string | null }) {
  return (
    <span className="flex size-24 items-center justify-center overflow-hidden rounded-full bg-[linear-gradient(180deg,var(--color-sky-300),var(--color-sky-600))] ring-4 ring-white/15 md:size-28" title={name}>
      {photo ? (
        <img src={photo} alt={name} className="size-full object-cover" />
      ) : cup ? (
        <img src={hallPhoto(id ?? name)} alt="" className="size-full object-cover" />
      ) : (
        <img src={placeholderFigure(id ?? name, sex)} alt={name} className="size-full origin-top scale-[1.2] object-cover object-top" />
      )}
    </span>
  );
}

/** Фамилия игрока — на карточке встречи, как короткие названия клубов у образца. */
const surname = (name: string) => name.split(/\s+/)[0];
const categoryOf = (t: LandingTournament) => SITE_CATEGORY_LABEL[t.siteCategory];

/** Карточка встречи — шапка с турниром и «Скоро», две «эмблемы», названия, отсчёт и кнопки, как у образца. */
function EventCard({ head, sub, faces, lines, at, href, light = false, testId }: {
  head: string; sub: string; faces: { name: string; photo: string | null; cup?: boolean; id?: string; sex?: string | null }[]; lines: string[]; at: string | null; href: string; light?: boolean; testId?: string;
}) {
  return (
    <article className={`flex w-full max-w-[480px] flex-col items-center gap-5 rounded-3xl p-5 text-center text-white md:p-6 ${light ? 'bg-sky-700' : 'bg-sky-800'}`} data-testid={testId}>
      <div className="flex w-full items-start justify-between gap-3 text-left">
        <span className="flex min-w-0 flex-col">
          <span className={`${CONDENSED} truncate text-sm text-yellow-400`}>{head}</span>
          <span className={`${CONDENSED} text-xs text-white/80`}>{sub}</span>
        </span>
        <span className={`${CONDENSED} shrink-0 rounded bg-yellow-400 px-1.5 py-0.5 text-[11px] text-sky-950`}>Скоро</span>
      </div>
      <div className="flex -space-x-5">
        {faces.map((f, i) => <Face key={i} {...f} />)}
      </div>
      <div className={`${CONDENSED} flex flex-col text-[clamp(28px,4vw,40px)] leading-[0.95]`}>
        {lines.map((l, i) => <span key={i} className="line-clamp-2">{l}</span>)}
      </div>
      <Countdown at={at} />
      <GoldButton href={href}>Подробнее</GoldButton>
    </article>
  );
}

export function LandingNextMatch({ match, tournament }: { match: LandingMatch | null; tournament: LandingTournament | null }) {
  if (!match && !tournament) return null;
  return (
    <section className={`${COLUMN} flex flex-col items-center gap-8 pt-24 md:pt-32`} data-testid="landing-next">
      <BigTitle gold>
        Готовы
        <br />к ближайшему матчу?
      </BigTitle>
      <div className={`${TUCK} flex w-full justify-center`}>
      {match ? (
        <EventCard
          head={match.tournamentName}
          sub={[match.at ? matchTime(match.at) : null, match.label].filter(Boolean).join(' · ')}
          faces={[match.player1, match.player2].map((p) => ({ name: p.name, photo: p.photo, id: p.id, sex: p.sex }))}
          lines={[surname(match.player1.name), surname(match.player2.name)]}
          at={match.at}
          href={`/competitions/${match.tournamentId}`}
          light
          testId="landing-next-match"
        />
      ) : (
        <EventCard
          head={categoryOf(tournament!)}
          sub={[dateRange(tournament!.startsOn, tournament!.endsOn), tournament!.city].filter(Boolean).join(' · ')}
          faces={[{ name: tournament!.name, photo: tournament!.cover, cup: true, id: tournament!.id }]}
          lines={[tournament!.name]}
          at={tournament!.startsAt}
          href={`/competitions/${tournament!.id}`}
          light
          testId="landing-next-match"
        />
      )}
      </div>
    </section>
  );
}

/* ——— Другие турниры ——— */

export function LandingUpcoming({ list }: { list: LandingTournament[] }) {
  if (!list.length) return null;
  return (
    <section className={`${COLUMN} flex flex-col items-center gap-8 pt-24 md:pt-32`} data-testid="landing-upcoming">
      <BigTitle gold className="!text-[clamp(36px,5vw,64px)]">Другие турниры</BigTitle>
      <div className={`${TUCK} grid w-full justify-items-center gap-4 md:grid-cols-2 md:justify-items-stretch [&>article]:md:max-w-none`}>
        {list.map((t, i) => (
          <EventCard
            key={t.id}
            head={categoryOf(t)}
            sub={[dateRange(t.startsOn, t.endsOn), t.city].filter(Boolean).join(' · ')}
            faces={[{ name: t.name, photo: t.cover, cup: true, id: t.id }]}
            lines={[t.name]}
            at={t.startsAt}
            href={`/competitions/${t.id}`}
            light={i % 2 === 1}
            testId="landing-upcoming-card"
          />
        ))}
      </div>
      <GoldButton href="/competitions" testId="tournaments-all">Все соревнования</GoldButton>
    </section>
  );
}

/* ——— Сборные ——— */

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
      className={`group relative flex shrink-0 snap-start flex-col justify-end overflow-hidden rounded-3xl bg-[linear-gradient(160deg,var(--color-sky-700),var(--color-sky-900))] p-4 text-white ${big ? 'h-[440px] w-[86vw] max-w-[460px]' : 'h-[440px] w-[62vw] max-w-[260px]'}`}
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
    <Link href={`/rating/${leader.id}`} className="flex min-w-0 flex-col gap-2 rounded-2xl bg-sky-800 p-4 text-white transition hover:bg-sky-700" data-testid="landing-leader">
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
    <section className="mx-auto mt-24 w-full max-w-[1220px] md:mt-32 md:px-8" data-testid="landing-teams">
      <div className="flex flex-col gap-10 rounded-[32px] bg-sky-900/70 py-12 md:py-16">
        <div className="flex flex-col items-center gap-6 px-4">
          <BigTitle>Наши сборные</BigTitle>
          {teams.length > 1 && (
            <div className="flex flex-wrap justify-center gap-1.5" role="tablist" aria-label="Сборные">
              {teams.map((t) => (
                <button key={t.key} type="button" role="tab" aria-selected={t.key === team?.key} onClick={() => setKey(t.key)} className={`${CONDENSED} rounded-md px-2.5 py-1 text-sm transition ${t.key === team?.key ? 'bg-rose-600 text-white' : 'bg-white/10 text-white/80 hover:bg-white/20'}`} data-testid="landing-team-tab">
                  {t.title.replace(/ \(.*\)$/, '')}
                </button>
              ))}
            </div>
          )}
        </div>
        {team && (
          <div className="flex flex-col gap-6 border-t border-white/10 pt-8">
            <div className="px-4 md:px-8"><PanelHead title="Наши игроки" href="/teams" testId="teams-all" /></div>
            <Carousel testId="landing-players" bleed>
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
        <img src={youtubeThumbUrl(id)} alt="" loading="lazy" className={cover} onLoad={(e) => e.currentTarget.naturalWidth <= 120 && setBroken(true)} onError={() => setBroken(true)} />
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
      <span className="absolute inset-0 bg-[linear-gradient(to_top,var(--color-sky-950)_10%,transparent_70%)]" aria-hidden />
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
    <section className="flex flex-col gap-8 pt-24 md:pt-32" data-testid="landing-videos">
      <BigTitle>Видео</BigTitle>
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
      <div className="flex w-full max-w-[640px] flex-col items-center justify-between gap-5 rounded-2xl bg-yellow-400 p-6 text-sky-950 sm:flex-row md:p-8">
        <span className={`${CONDENSED} text-[clamp(28px,4vw,40px)] leading-[0.95]`}>
          Будьте
          <br />в центре событий!
        </span>
        <Link href="/news" className={`${CONDENSED} inline-flex h-11 shrink-0 items-center gap-3 rounded-xl bg-rose-600 px-5 text-sm text-white transition hover:bg-rose-500`}>
          Читать новости <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
      {links.length > 0 && (
        <div className="flex flex-col items-center gap-3">
          <span className={`${CONDENSED} text-sm text-white`}>Мы в соцсетях</span>
          <div className="flex gap-3 text-yellow-400">
            {links.map((k) => (
              <a key={k} href={social[k]} target="_blank" rel="noopener noreferrer" aria-label={SOCIAL_LABEL[k]} className="transition hover:text-white">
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
      <span className={`${CONDENSED} text-center text-sm text-white/85`}>{group.label}</span>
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
            <span className={`${CONDENSED} text-sm text-yellow-400`}>{general.label}</span>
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
    <footer className={`${COLUMN} flex flex-col items-center gap-8 pt-20 pb-32 text-white`} data-testid="landing-footer">
      <div className="flex items-center gap-5">
        <img src={LOGO_INVERSE} alt="QAZ TABLE TENNIS" className="h-16 w-auto md:h-20" />
        <span className={`${CONDENSED} text-[clamp(28px,3.4vw,44px)] leading-[0.9]`}>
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
    </footer>
  );
}
