'use client';

/* Страница соревнования для гостя — `/competitions/<id>` ✳ (30.11.2026; «ТЗ новый сайт» — «Карточка
   соревнования»; SITE.md «Страница соревнования»; данные — `src/server/site/competition.ts`, только
   опубликованное). Разделы без данных не показываются. Документа положения файлом и программы у платформы нет —
   SITE.md «Чего ещё нет».

   ✳ 03.12.2026: у завершённого — «Результаты» (итоговые места, призёры отмечены), у сетки на выбывание — «Сетка»
   (`SiteBracket`, тёмная карточка этапов), «Фото» (альбомы галереи) и «Трансляции» (обложка YouTube, плеер
   `youtube-nocookie.com` — по нажатию), «Добавить в календарь» (.ics). Категория — категория сайта.

   ✳ 11.12.2026 (образец владельца продукта — «Football reservation»; до того тем же днём — «Sport Tournament Management
   App» с фактами в шапке): текста меньше. Шапка — снимок зала во всю ширину, по центру три строки: категория и
   состояние словом, название крупно прописными, даты; по углам стеклянные кружки «←» и «Добавить в календарь»;
   вкладки — таблетками поверх низа снимка (выбранная белая; одна вкладка — без полосы). Место, система и прочее —
   во вкладке «Инфо» (условия карточками). Содержимое — на белом листе со скруглённым верхом, наезжающем на снимок.
   Участники — карточками в две колонки (у образца —
   «Participants List»): кружок с инициалами, ФИО, регион и год, рейтинг. «Результаты» — своя вкладка: итоговые места
   таблицей (`SitePlacings`); «Сетка» — только сетка этапов (`SiteBracket`, образец ЧМ-2026).
   Сразу открыто расписание, если есть несыгранные матчи, иначе «Результаты», иначе первая вкладка.

   ✳ 16.12.2026 (рамка сайта по образцу toulousefc.com, как календарь и рейтинг): страница тёмная. Снимок — карточкой со
   скруглением под закреплённой полосой сайта, название — огромной узкой гарнитурой, вкладки — узкими таблетками
   (выбранная золотая), лист — тёмный, условия, участники, таблицы групп — полупрозрачными карточками, акценты золотом. */

import { ArrowLeft, CalendarPlus, Images, Play } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { FORMAT_LABEL, LEVEL_LABEL, SEX_LABEL, tournamentPhoto, type TournamentFormat, type TournamentLevel, type TournamentSex } from '@/entities/tournament';
import { num2 } from '@/entities/rating/lib/format';
import { SITE_CATEGORY_LABEL } from '@/server/site/calendarModel';
import type { Competition, CompetitionAlbum, CompetitionVideo } from '@/server/site/competition';

import { hallPhoto } from './calendarParts';
import { CompetitionSchedule } from './CompetitionSchedule';
import { dateRange, newsDate } from './format';
import { SiteBracket, SitePlacings } from './SiteBracket';
import { CONDENSED } from './landingStyles';
import { SiteFrame } from './SiteFrame';

/** Состояние — словом в верхней строке шапки, рядом с категорией; «Идёт» — зелёным. */
const STATUS: Record<string, { label: string; tone: string }> = {
  open: { label: 'Предстоит', tone: '' },
  in_progress: { label: 'Идёт', tone: 'text-green-300' },
  finished: { label: 'Завершён', tone: '' },
  cancelled: { label: 'Отменён', tone: 'text-red-300' },
};

const range = (lo: string | null, hi: string | null, unit = '') =>
  lo === null && hi === null ? null : lo !== null && hi !== null ? `${lo}–${hi}${unit}` : lo !== null ? `от ${lo}${unit}` : `до ${hi}${unit}`;

function conditions(c: Competition, where: string): [string, string][] {
  const rows: [string, string | null][] = [
    ['Место', where || null],
    ['Вид соревнования', c.kind],
    ['Система', FORMAT_LABEL[c.format as TournamentFormat] ?? c.format],
    ['Игроков в группе', c.format === 'groups' || c.format === 'group_playoff' ? String(c.groupSize) : null],
    ['Матч', `до ${c.gamesToWin} побед`],
    ['Уровень', LEVEL_LABEL[c.level as TournamentLevel] ?? null],
    ['Рейтинговый', c.isRating ? 'да' : 'нет'],
    ['Пол', c.sex ? SEX_LABEL[c.sex as TournamentSex] : null],
    ['Возраст', range(c.ageMin === null ? null : String(c.ageMin), c.ageMax === null ? null : String(c.ageMax), ' лет')],
    ['Рейтинг', range(c.ratingMin === null ? null : num2(c.ratingMin), c.ratingMax === null ? null : num2(c.ratingMax))],
    ['Предел участников', c.participantLimit === null ? null : String(c.participantLimit)],
    ['Квота региона', c.regionQuota === null ? null : String(c.regionQuota)],
    ['Заявку подаёт', c.applicants.length ? c.applicants.join(', ') : null],
    ['Приём заявок', c.status === 'cancelled' || c.status === 'finished' ? null : c.recruitmentOpen ? 'открыт' : 'закрыт'],
  ];
  return rows.filter((r): r is [string, string] => !!r[1]);
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

/** Карточка человека (у образца — «Participants List»): кружок слева, ФИО ссылкой на рейтинговую карточку, строка под
    ней, справа число. Сама карточка — не ссылка: внутри одна ссылка, имя. */
function PersonCard({ id, name, sub, badge, side, tone, testId, place }: {
  id: string;
  name: string;
  sub: string;
  badge: ReactNode;
  side?: ReactNode;
  tone: string;
  testId: string;
  place?: number;
}) {
  return (
    <li className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 ${tone}`} data-testid={testId} data-place={place}>
      {badge}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <a href={`/rating/${id}`} className="leading-snug font-semibold text-white hover:text-yellow-400">
          {name}
        </a>
        {sub && <span className="truncate text-sm text-white/55">{sub}</span>}
      </span>
      {side}
    </li>
  );
}

const CARDS = 'm-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2';

function Albums({ albums }: { albums: CompetitionAlbum[] }) {
  return (
    <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2">
      {albums.map((a) => (
        <li key={a.slug} className="flex">
          <a href={`/gallery/${a.slug}`} className="group relative flex aspect-[4/3] w-full overflow-hidden rounded-2xl bg-sky-900" data-testid="competition-album" data-slug={a.slug}>
            {a.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.cover} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
            ) : (
              <Images className="absolute top-1/2 left-1/2 size-10 -translate-1/2 text-white/30" aria-hidden />
            )}
            <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-[linear-gradient(transparent,color-mix(in_srgb,var(--color-sky-950)_90%,transparent))] p-4 pt-10">
              <span className="font-semibold leading-snug text-white">{a.title}</span>
              <span className="text-xs text-white/70">{newsDate(a.eventOn)}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Видео: сначала обложка YouTube, плеер (без куки, `youtube-nocookie.com`) — по нажатию. Обложки нет (у эфира, который
    ещё не начался, YouTube отдаёт серую заглушку 120 px) — снимок зала, как у видео главной ✳ 16.12.2026. */
function Video({ v }: { v: CompetitionVideo }) {
  const [play, setPlay] = useState(false);
  const [broken, setBroken] = useState(false);
  // Обложка могла загрузиться (или упасть) раньше, чем React повесил обработчики, — проверяем и после монтирования.
  const thumb = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = thumb.current;
    if (img?.complete && img.naturalWidth <= 120) setBroken(true);
  }, []);
  return (
    <li className="flex flex-col gap-2" data-testid="competition-video" data-youtube={v.youtubeId}>
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-sky-900">
        {play ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${v.youtubeId}?autoplay=1`}
            title={v.title}
            allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="absolute inset-0 size-full border-0"
            data-testid="competition-video-player"
          />
        ) : (
          <button type="button" onClick={() => setPlay(true)} className="group absolute inset-0 size-full" aria-label={`Смотреть: ${v.title}`} data-testid="competition-video-play">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={thumb}
              src={broken ? hallPhoto(v.id) : `https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`}
              alt=""
              onLoad={(e) => !broken && e.currentTarget.naturalWidth <= 120 && setBroken(true)}
              onError={() => setBroken(true)}
              className="absolute inset-0 size-full object-cover opacity-90 transition-transform duration-500 group-hover:scale-[1.03] group-hover:opacity-100"
            />
            <span className="absolute top-1/2 left-1/2 flex size-14 -translate-1/2 items-center justify-center rounded-full bg-yellow-400 text-sky-950 shadow-lg">
              <Play className="size-6 fill-current" aria-hidden />
            </span>
            {v.isLive && <span className={`${CONDENSED} absolute top-3 left-3 rounded bg-rose-600 px-2 py-1 text-[11px] leading-none text-white`}>В эфире</span>}
          </button>
        )}
      </div>
      <span className={`${CONDENSED} text-lg leading-tight text-white`}>{v.title}</span>
    </li>
  );
}

type TabId = 'schedule' | 'table' | 'bracket' | 'results' | 'players' | 'about' | 'photos' | 'videos';

const TAB_LABEL: Record<TabId, string> = {
  about: 'Инфо',
  schedule: 'Расписание',
  table: 'Таблица',
  bracket: 'Сетка',
  results: 'Результаты',
  players: 'Участники',
  photos: 'Фото',
  videos: 'Трансляции',
};

function tabsOf(c: Competition): TabId[] {
  const has: Record<TabId, boolean> = {
    schedule: c.matches.length > 0,
    table: c.groups.length > 0,
    bracket: c.bracket.length > 0 || c.sections.length > 0,
    results: c.placings.length > 0,
    players: c.participants.length > 0,
    // «Инфо» есть всегда: в ней и условия, а они есть у любого турнира.
    about: true,
    photos: c.albums.length > 0,
    videos: c.videos.length > 0,
  };
  return (Object.keys(TAB_LABEL) as TabId[]).filter((t) => has[t]);
}

function defaultTab(c: Competition, tabs: TabId[]): TabId | null {
  if (c.matches.some((m) => !m.finished)) return 'schedule';
  if (tabs.includes('results')) return 'results';
  return tabs.find((t) => t !== 'about') ?? 'about';
}

function Groups({ c }: { c: Competition }) {
  return (
    <div className="grid gap-6 md:grid-cols-2" data-testid="competition-groups">
      {c.groups.map((g) => (
        <table key={g.name} className="w-full border-collapse overflow-hidden rounded-2xl text-sm ring-1 ring-white/10" data-testid="competition-group">
          <thead>
            <tr className="bg-white/5 text-left text-white">
              <th className="px-3 py-2.5 font-semibold">Группа {g.name}</th>
              <th className="w-10 px-1 py-2.5 text-center font-medium text-white/55" title="Победы">В</th>
              <th className="w-10 px-1 py-2.5 text-center font-medium text-white/55" title="Поражения">П</th>
              <th className="w-12 px-2 py-2.5 text-center font-medium text-white/55" title="Очки">О</th>
            </tr>
          </thead>
          <tbody className="text-white">
            {g.rows.map((r, i) => (
              <tr key={r.id} className="border-t border-white/10">
                <td className="truncate px-3 py-2.5">
                  <span className="mr-3 inline-block w-4 text-white/40 tabular-nums">{i + 1}</span>
                  {r.name}
                </td>
                <td className="px-1 py-2.5 text-center tabular-nums">{r.wins}</td>
                <td className="px-1 py-2.5 text-center tabular-nums">{r.losses}</td>
                <td className="px-2 py-2.5 text-center font-semibold tabular-nums">{r.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}

function Participants({ c }: { c: Competition }) {
  return (
    <ul className={CARDS} data-testid="competition-participants">
      {c.participants.map((p) => (
        <PersonCard
          key={p.id}
          id={p.id}
          name={p.name}
          sub={[p.region, p.birthYear].filter(Boolean).join(' · ')}
          testId="competition-participant"
          tone="bg-white/5 ring-1 ring-white/10"
          badge={<span className={`${CONDENSED} flex size-11 shrink-0 items-center justify-center rounded-full bg-yellow-400 text-sm text-sky-950`}>{initials(p.name)}</span>}
          side={
            p.rating !== null && (
              <span className="shrink-0 text-right">
                <span className="block text-[11px] text-white/55">рейтинг</span>
                <span className="font-semibold text-yellow-400 tabular-nums">{num2(p.rating)}</span>
              </span>
            )
          }
        />
      ))}
    </ul>
  );
}

/** Белый лист заполняет снимок ✳ (11.12.2026, просьба владельца продукта: «не выдвижная панель — заливка снимка»):
    шапка-снимок стоит (`sticky`), лист прокруткой наезжает на неё, без ручки и тени. `p` — доля наезда (0 — лист под
    снимком, 1 — снимок закрыт), `covered` — закрыт. */
function useFill() {
  const hero = useRef<HTMLElement>(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const h = hero.current?.offsetHeight ?? 1;
      setP(Math.min(1, Math.max(0, window.scrollY / Math.max(1, h - 28))));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return { hero, p, covered: p >= 0.98 };
}

export function CompetitionView({ c, tab: asked }: { c: Competition; tab?: string }) {
  const status = STATUS[c.status] ?? STATUS.open;
  const place = [c.city, c.venue].filter(Boolean).join(', ');
  const category = SITE_CATEGORY_LABEL[c.siteCategory];
  const tabs = tabsOf(c);
  const [tab, setTab] = useState<TabId | null>(() => (tabs.includes(asked as TabId) ? (asked as TabId) : defaultTab(c, tabs)));
  const open = (t: TabId) => {
    setTab(t);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', t);
    window.history.replaceState(null, '', url);
  };
  const liveVideo = c.videos.some((v) => v.isLive);

  const facts = conditions(c, [place, c.region].filter(Boolean).join(' · '));
  const { hero, p, covered } = useFill();
  const tabButton = (t: TabId, light: boolean, testId: string) => {
    const on = t === tab;
    return (
      <button
        key={t}
        type="button"
        role="tab"
        aria-selected={on}
        onClick={() => open(t)}
        className={
          `${CONDENSED} shrink-0 cursor-pointer rounded-full border-0 px-4 py-2 text-sm whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-yellow-400 ` +
          (on ? 'bg-yellow-400 text-sky-950' : light ? 'bg-white/10 text-white/80 hover:bg-white/20' : 'bg-white/15 text-white backdrop-blur-md hover:bg-white/25')
        }
        data-testid={testId}
        data-tab={t}
      >
        {TAB_LABEL[t]}
      </button>
    );
  };
  const glass = 'flex size-11 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/30 backdrop-blur-md hover:bg-white/25';

  return (
    <SiteFrame testId="site-competition" dark>
      {/* Шапка по образцу «Football reservation»: снимок во всю ширину, по центру три строки — категория и состояние,
          название крупно, даты; по углам стеклянные кружки; вкладки — таблетками поверх низа снимка. */}
      {/* Шапка стоит под шапкой сайта (`sticky`), белый лист прокруткой заполняет её; по мере заполнения снимок уезжает
          вверх медленнее листа (на 38 %), приближается (до ×1,4) и темнеет, а надписи и вкладки уезжают быстрее и гаснут (`--p` —
          доля, 0…1) ✳ 11.12.2026, просьба владельца продукта «больше движения снимка». */}
      <header ref={hero} className="sticky top-0 isolate mx-2 overflow-hidden rounded-[28px] text-white md:mx-6 md:rounded-[40px]" style={{ '--p': p } as CSSProperties}>
        {/* eslint-disable-next-line @next/next/no-img-element -- снимок зала, один на турнир */}
        <img src={tournamentPhoto(c.id)} alt="" className="absolute inset-0 -z-20 size-full origin-top object-cover will-change-transform [transform:translateY(calc(var(--p)*-38%))_scale(calc(1+var(--p)*0.4))]" />
        <span className="absolute inset-0 -z-10 bg-sky-950 [opacity:calc(var(--p)*0.6)]" aria-hidden />
        <span
          className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-sky-950)_45%,transparent)_0%,color-mix(in_srgb,var(--color-sky-950)_55%,transparent)_55%,color-mix(in_srgb,var(--color-sky-950)_85%,transparent)_100%)]"
          aria-hidden
        />
        <div className="mx-auto flex min-h-[26rem] max-w-5xl flex-col px-4 pt-20 pb-12 will-change-transform [opacity:calc(1-var(--p)*1.1)] [transform:translateY(calc(var(--p)*-4.5rem))] md:min-h-[32rem] md:px-8 md:pt-28 md:pb-14">
          <div className="flex items-center justify-between">
            <Link href="/competitions" aria-label="Все соревнования" className={glass}>
              <ArrowLeft className="size-5" aria-hidden />
            </Link>
            {c.startsOn && (
              <a href={`/competitions/${c.id}/calendar.ics`} download aria-label="Добавить в календарь" title="Добавить в календарь" className={glass} data-testid="competition-ics">
                <CalendarPlus className="size-5" aria-hidden />
              </a>
            )}
          </div>

          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center">
            <p className={`${CONDENSED} m-0 flex items-center gap-2 text-sm tracking-[0.12em] text-yellow-400`}>
              {category}
              {category && <span className="size-1 rounded-full bg-yellow-400/70" aria-hidden />}
              <span className={status.tone} data-testid="competition-status" data-status={c.status}>
                {status.label}
              </span>
            </p>
            <h1 className={`${CONDENSED} m-0 max-w-5xl text-[clamp(36px,6vw,88px)] leading-[0.92]`} data-testid="site-page-title">
              {c.name}
            </h1>
            <p className={`${CONDENSED} m-0 text-base tracking-[0.12em] text-white/85`} data-testid="competition-dates">
              {dateRange(c.startsOn, c.endsOn)}
            </p>
            {c.cancelReason !== null && (
              <p className="m-0 mt-2 rounded-full bg-red-500/80 px-3 py-1 text-xs font-semibold text-white" data-testid="competition-cancelled">
                Соревнование отменено{c.cancelReason ? `: ${c.cancelReason}` : ''}
              </p>
            )}
          </div>

          {/* Одна вкладка («Инфо») — без полосы: одна таблетка выглядит поломкой. */}
          {tabs.length > 1 && (
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:justify-center md:px-0" role="tablist" aria-label="Разделы соревнования">
              {tabs.map((t) => tabButton(t, false, 'competition-tab'))}
            </div>
          )}
        </div>
      </header>

      <main className="relative z-10 -mt-7 rounded-t-[2rem] bg-sky-950">
        {/* Лист закрыл снимок — вкладки снимка под ним: их копия прилипает к верху листа (нулевой высоты — без сдвига). */}
        {tabs.length > 1 && (
          <div className="sticky top-16 z-20 h-0 md:top-[4.8rem]">
            <div
              className={`border-b border-white/10 bg-sky-950/90 backdrop-blur-md transition-opacity duration-200 ${covered ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
              aria-hidden={!covered}
            >
              <div className="mx-auto flex max-w-5xl gap-2 overflow-x-auto px-4 py-2.5 [scrollbar-width:none] md:justify-center md:px-8" role="tablist" aria-label="Разделы соревнования">
                {tabs.map((t) => tabButton(t, true, 'competition-tab-sticky'))}
              </div>
            </div>
          </div>
        )}
        {/* Сетка и итоги — во всю ширину листа, без обёртки и подложки ✳ 11.12.2026; остальное — колонкой. */}
        <div className={`mx-auto px-4 pt-7 pb-14 md:px-8 md:pt-10 ${tab === 'bracket' || tab === 'results' ? 'max-w-none' : 'max-w-5xl'}`}>
          {tab === 'about' && (
            <div className="flex flex-col gap-8">
              {c.description.trim() !== '' && (
                <p className="m-0 text-[16px] leading-relaxed whitespace-pre-line text-white/90" data-testid="competition-description">
                  {c.description}
                </p>
              )}
              <section className="flex flex-col gap-4" data-testid="competition-conditions">
                <h2 className={`${CONDENSED} m-0 text-3xl text-yellow-400`}>Условия</h2>
                <dl className="m-0 grid grid-cols-2 gap-3 lg:grid-cols-3">
                  {facts.map(([k, v]) => (
                    <div key={k} className="flex flex-col gap-1 rounded-2xl bg-white/5 px-4 py-3 ring-1 ring-white/10" data-testid="competition-fact" data-field={k}>
                      <dt className="text-sm text-white/55">{k}</dt>
                      <dd className="m-0 font-semibold text-white">{v}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            </div>
          )}
          {tab === 'schedule' && (
            <section data-testid="competition-matches">
              <CompetitionSchedule
                matches={c.matches}
                from={c.startsOn}
                to={c.endsOn}
                onWatch={liveVideo ? () => open('videos') : undefined}
                onTable={tabs.includes('table') ? () => open('table') : undefined}
              />
            </section>
          )}
          {tab === 'table' && <Groups c={c} />}
          {tab === 'bracket' && (
            <section data-testid="competition-bracket-section">
              {/* Только сетка: группы — во вкладке «Таблица» ✳ 11.12.2026. */}
              <SiteBracket matches={c.bracket} groups={[]} sections={c.sections} />
            </section>
          )}
          {tab === 'results' && (
            <section data-testid="competition-results">
              <SitePlacings rows={c.placings} />
            </section>
          )}
          {tab === 'players' && <Participants c={c} />}
          {tab === 'photos' && (
            <section data-testid="competition-photos">
              <Albums albums={c.albums} />
            </section>
          )}
          {tab === 'videos' && (
            <ul className="m-0 grid list-none gap-6 p-0 sm:grid-cols-2" data-testid="competition-videos">
              {c.videos.map((v) => (
                <Video key={v.id} v={v} />
              ))}
            </ul>
          )}
        </div>
      </main>
    </SiteFrame>
  );
}
