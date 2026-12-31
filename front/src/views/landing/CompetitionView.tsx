'use client';

/* Страница соревнования для гостя — `/competitions/<id>` ✳ (30.11.2026; «ТЗ новый сайт» — «Карточка
   соревнования»; SITE.md «Страница соревнования»; данные — `src/server/site/competition.ts`, только
   опубликованное). Разделы без данных не показываются. Документа положения файлом и программы у платформы нет —
   SITE.md «Чего ещё нет».

   ✳ 03.12.2026: у завершённого — «Результаты» (итоговые места, призёры отмечены), у сетки на выбывание — «Сетка»
   (`SiteBracket`, тёмная карточка этапов), «Фото» (альбомы галереи) и «Трансляции» (обложка YouTube, плеер
   `youtube-nocookie.com` — по нажатию), «Добавить в календарь» (.ics). Категория — категория сайта.

   ✳ 20.12.2026 — новый вид сайта: снимок, на нём название, даты и состояние, «В календарь»; вкладки — таблетками
   под снимком, при прокрутке остаются под шапкой сайта. Место, система и прочее — во вкладке «Инфо». Сразу открыто
   расписание, если есть несыгранные матчи, иначе «Результаты», иначе первая вкладка. Вкладка — в адресе (`?tab=`). */

import { Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import type { Discipline } from '@/shared/lib/side';
import { EventSwitch, FORMAT_LABEL, LEVEL_LABEL, SEX_LABEL, type TournamentFormat, type TournamentLevel, type TournamentSex } from '@/entities/tournament';
import { num2 } from '@/entities/rating/lib/format';
import { SITE_CATEGORY_LABEL } from '@/server/site/calendarModel';
import { hallPhoto } from '@/shared/lib/hallPhoto';
import type { Competition, CompetitionAlbum, CompetitionVideo } from '@/server/site/competition';

import { CompetitionSchedule } from './CompetitionSchedule';
import { dateRange, newsDate } from './format';
import { SiteBracket, SitePlacings } from '@/widgets/bracket/SiteBracket';
import { T } from '@/shared/i18n/Site';
import { FILL, INNER } from './court/courtStyles';
import { CARD, FACE, FOCUS } from './landingStyles';
import { BackLink, PageHero } from './PageHero';
import { GLASS, GLASS_OFF, HEADING, PILL, PILL_OFF, PILL_ON, SiteFrame } from './SiteFrame';

/** Состояние — меткой у даты. */
const DISCIPLINE: Record<Discipline, string> = { singles: 'Одиночный', doubles: 'Парный', team: 'Командный' };
const STATE: Record<string, { label: string; tone: string }> = {
  open: { label: 'Предстоит', tone: 'bg-white text-sky-950' },
  in_progress: { label: 'Идёт', tone: 'bg-(--pv-second) text-(--pv-on-second)' },
  finished: { label: 'Завершён', tone: 'bg-white text-sky-950' },
  cancelled: { label: 'Отменён', tone: 'bg-qtt-coral text-sky-950' },
};

const range = (lo: string | null, hi: string | null, unit = '') =>
  lo === null && hi === null ? null : lo !== null && hi !== null ? `${lo}–${hi}${unit}` : lo !== null ? `от ${lo}${unit}` : `до ${hi}${unit}`;

function conditions(c: Competition, where: string): [string, string][] {
  const rows: [string, string | null][] = [
    ['Место', where || null],
    ['Вид соревнования', c.kind],
    ['Система', FORMAT_LABEL[c.format as TournamentFormat] ?? c.format],
    ['В группе', c.format === 'groups' ? String(c.groupSize) : null],
    ['Разряд', DISCIPLINE[c.discipline]],
    [c.discipline === 'team' ? 'Встреча' : 'Матч', `до ${c.gamesToWin} побед`],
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

function Albums({ albums }: { albums: CompetitionAlbum[] }) {
  return (
    <ul className="m-0 grid list-none gap-x-4 gap-y-9 p-0 sm:grid-cols-2 lg:grid-cols-3">
      {albums.map((a) => (
        <li key={a.slug} className="flex">
          <a href={`/gallery/${a.slug}`} className={`${FOCUS} group flex w-full flex-col gap-3.5 rounded-[1.375rem]`} data-testid="competition-album" data-slug={a.slug}>
            <span className="relative block aspect-[4/3] overflow-hidden rounded-[1.375rem] bg-sky-950">
              {/* eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища или со старого сайта */}
              {a.cover && <img src={a.cover} alt="" className={`${FILL} transition-transform duration-500 group-hover:scale-[1.03]`} />}
            </span>
            <span className="flex flex-col gap-1"><span className="text-[0.875rem] text-neutral-700"><T>{newsDate(a.eventOn)}</T></span><span className={`${FACE} text-[1.25rem] leading-[1.2]`}>{a.title}</span></span>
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
    <li className="flex flex-col gap-3.5" data-testid="competition-video" data-youtube={v.youtubeId}>
      <div className="relative aspect-video w-full overflow-hidden rounded-[1.375rem] bg-sky-950">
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
          <button type="button" onClick={() => setPlay(true)} className="group absolute inset-0 size-full cursor-pointer border-0 bg-transparent p-0" aria-label={`Смотреть: ${v.title}`} data-testid="competition-video-play">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={thumb}
              src={broken ? hallPhoto(v.id) : `https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`}
              alt=""
              onLoad={(e) => !broken && e.currentTarget.naturalWidth <= 120 && setBroken(true)}
              onError={() => setBroken(true)}
              className="absolute inset-0 size-full object-cover opacity-90 transition-transform duration-500 group-hover:scale-[1.03] group-hover:opacity-100"
            />
            <span className="absolute top-1/2 left-1/2 flex size-14 -translate-1/2 items-center justify-center rounded-full bg-white text-sky-950">
              <Play className="size-6 fill-current" aria-hidden />
            </span>
            {v.isLive && <span className={`absolute top-3 left-3 rounded-full bg-(--pv-second) px-3.5 py-2 text-[0.875rem] leading-none font-semibold text-(--pv-on-second)`}><T>В эфире</T></span>}
          </button>
        )}
      </div>
      <span className={`${FACE} text-[1.25rem] leading-[1.2]`}>{v.title}</span>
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
        <table key={g.name} className="w-full border-collapse overflow-hidden rounded-[1.375rem] bg-white text-[0.9375rem]" data-testid="competition-group">
          <thead>
            <tr className="text-left">
              <th className="px-4 py-3.5 text-[1.125rem] font-medium tracking-[-0.02em]"><T>Группа {g.name}</T></th>
              <th className="w-10 px-1 py-2.5 text-center font-medium text-neutral-700" title="Победы"><T>В</T></th>
              <th className="w-10 px-1 py-2.5 text-center font-medium text-neutral-700" title="Поражения"><T>П</T></th>
              <th className="w-12 px-2 py-2.5 text-center font-medium text-neutral-700" title="Очки"><T>О</T></th>
            </tr>
          </thead>
          <tbody>
            {g.rows.map((r, i) => (
              <tr key={r.id} className="border-t border-sky-950/12">
                <td className="truncate px-4 py-3">
                  <span className="mr-3 inline-block w-4 text-neutral-600 tabular-nums">{i + 1}</span>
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

/** Участник: имя, регион и год, справа рейтинг; вся строка — ссылка на рейтинговую карточку. */
function Participants({ c }: { c: Competition }) {
  return (
    <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3" data-testid="competition-participants">
      {c.participants.map((p) => p.members.length ? (
        <li key={p.id} className="flex" data-testid="competition-participant">
          <div className={`${CARD} flex w-full items-center gap-4 px-5 py-4`}>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              {p.name.startsWith('«') && <span className="text-[1.0625rem] leading-[1.25] font-medium tracking-[-0.02em]">{p.name}</span>}
              {p.members.map((m) => (
                <a key={m.id} href={`/rating/${m.id}`} className={`${FOCUS} w-fit hover:underline ${p.name.startsWith('«') ? 'text-[0.875rem] text-neutral-700' : 'text-[1.0625rem] leading-[1.25] font-medium tracking-[-0.02em]'}`}>{m.name}</a>
              ))}
            </span>
            {p.rating !== null && <span className="shrink-0 text-[1.25rem] font-medium tracking-[-0.04em] tabular-nums" title="Рейтинг">{num2(p.rating)}</span>}
          </div>
        </li>
      ) : (
        <li key={p.id} className="flex" data-testid="competition-participant">
          <a href={`/rating/${p.id}`} className={`${CARD} ${FOCUS} flex w-full items-center gap-4 px-5 py-4`}>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[1.0625rem] leading-[1.25] font-medium tracking-[-0.02em]">{p.name}</span>
              {(p.region || p.birthYear) && <span className="truncate text-[0.875rem] text-neutral-700">{[p.region, p.birthYear].filter(Boolean).join(' · ')}</span>}
            </span>
            {p.rating !== null && <span className="shrink-0 text-[1.25rem] font-medium tracking-[-0.04em] tabular-nums" title="Рейтинг">{num2(p.rating)}</span>}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function CompetitionView({ c, tab: asked }: { c: Competition; tab?: string }) {
  const status = STATE[c.status] ?? STATE.open;
  const place = [c.city, c.venue].filter(Boolean).join(', ');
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
  return (
    <SiteFrame testId="site-competition">
      <PageHero
        title={c.name}
        long
        photo={hallPhoto(c.id)}
        kicker={<BackLink href="/competitions"><T>Все соревнования</T></BackLink>}
        note={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
            <span data-testid="competition-dates"><T>{dateRange(c.startsOn, c.endsOn)}</T></span>
            <span className={`rounded-full px-3.5 py-2 text-[0.9375rem] leading-none font-semibold ${status.tone}`} data-testid="competition-status" data-status={c.status}><T>{status.label}</T></span>
            <T>{SITE_CATEGORY_LABEL[c.siteCategory]}</T>
          </span>
        }
      >
        {c.startsOn && <a href={`/competitions/${c.id}/calendar.ics`} download className={`${GLASS} ${GLASS_OFF} w-fit`} data-testid="competition-ics"><T>Добавить в календарь</T></a>}
      </PageHero>
      <div className={INNER}>
        {c.cancelReason !== null && <p className="m-0 mt-4 rounded-[1.25rem] bg-qtt-coral px-6 py-4 text-[1.0625rem] font-medium" data-testid="competition-cancelled"><T>Соревнование отменено</T>{c.cancelReason ? `: ${c.cancelReason}` : ''}</p>}
        {/* Разряды турнира ✳ (30.12.2026): у каждого своя страница. */}
        {c.events.length > 1 && (
          <div className="mt-6 md:mt-8" data-testid="competition-events">
            <EventSwitch t={c} size="lg" />
          </div>
        )}
        {/* Одна вкладка («Инфо») — без полосы: одна таблетка выглядит поломкой. */}
        {tabs.length > 1 && (
          <div className="sticky top-14 z-20 -mx-3 bg-(--pv-page)/92 px-3 py-3 backdrop-blur-md xl:top-18 md:-mx-8 md:px-8 md:py-4">
            <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Разделы соревнования">
              {tabs.map((t) => (
                <button key={t} type="button" role="tab" aria-selected={t === tab} onClick={() => open(t)} className={`${PILL} cursor-pointer border-0 ${t === tab ? PILL_ON : PILL_OFF}`} data-testid="competition-tab" data-tab={t}><T>{TAB_LABEL[t]}</T></button>
              ))}
            </div>
          </div>
        )}
        <div className="pt-5 md:pt-7">
          {tab === 'about' && (
            <div className="flex flex-col gap-8">
              {c.description.trim() !== '' && (
                <p className="m-0 max-w-[54rem] text-[1.125rem] leading-[1.6] whitespace-pre-line" data-testid="competition-description">
                  {c.description}
                </p>
              )}
              <section className="flex flex-col gap-4" data-testid="competition-conditions">
                <h2 className={`${HEADING} m-0`}><T>Условия</T></h2>
                <dl className="m-0 grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {facts.map(([k, v]) => (
                    <div key={k} className="flex flex-col gap-1.5 rounded-[1.25rem] bg-white p-4 md:p-5" data-testid="competition-fact" data-field={k}>
                      <dt className="text-[0.9375rem] text-neutral-700"><T sense="число">{k}</T></dt>
                      <dd className="m-0 text-[1.125rem] leading-[1.25] font-medium tracking-[-0.02em] break-words md:text-[1.25rem]"><T>{v}</T></dd>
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
                sides={new Map(c.participants.map((p) => [p.id, p]))}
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
            <ul className="m-0 grid list-none gap-x-4 gap-y-9 p-0 sm:grid-cols-2 lg:grid-cols-3" data-testid="competition-videos">
              {c.videos.map((v) => (
                <Video key={v.id} v={v} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </SiteFrame>
  );
}
