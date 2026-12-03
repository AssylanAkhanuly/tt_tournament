'use client';

/* Страница соревнования для гостя — `/competitions/<id>` ✳ (30.11.2026; «ТЗ новый сайт» — «Карточка
   соревнования»; SITE.md «Страница соревнования»; данные — `src/server/site/competition.ts`, только
   опубликованное). Сверху — тёмная полоса: вид, название, даты и место; у отменённого — отметка и причина.
   Ниже: «Положение» (описание турнира), «Условия» (формат и допуск строками «поле — значение»), «Участники»,
   «Группы», «Матчи» — разделы без данных не показываются. Документа положения файлом и программы у
   платформы нет — SITE.md «Чего ещё нет».

   ✳ 03.12.2026 (SITE.md «Соревнования, календарь, результаты, сборные»): у завершённого — «Результаты»
   (итоговые места, призёры отмечены), у сетки на выбывание — «Сетка» плакатом `BracketPoster`, «Фото» (альбомы
   галереи, привязанные к турниру) и «Трансляции» (видео YouTube: сначала обложка, плеер `youtube-nocookie.com`
   — по нажатию), в полосе — «В календарь .ics». Категория в полосе — категория сайта. */

import { Images, MapPin, Play } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';

import type { Bracket } from '@/entities/bracket/model';
import { FORMAT_LABEL, LEVEL_LABEL, SEX_LABEL, type TournamentFormat, type TournamentLevel, type TournamentSex } from '@/entities/tournament';
import { num2 } from '@/entities/rating/lib/format';
import { SITE_CATEGORY_LABEL } from '@/server/site/calendarModel';
import type { Competition, CompetitionAlbum, CompetitionBracketMatch, CompetitionMatch, CompetitionPlacing, CompetitionVideo } from '@/server/site/competition';
import { BracketPoster } from '@/widgets/bracket/BracketPoster';

import { IcsLink } from './calendarParts';
import { dateRange, matchTime, newsDate } from './format';
import { DISPLAY, NUM, SiteBand, SiteFrame } from './SiteFrame';

/** Состояние на тёмной полосе — плашкой своего цвета: мягкий значок HeroUI на тёмном не читается. */
const STATUS: Record<string, { label: string; tone: string }> = {
  open: { label: 'Предстоит', tone: 'bg-brand-500 text-brand-950' },
  in_progress: { label: 'Идёт', tone: 'bg-green-500 text-white' },
  finished: { label: 'Завершён', tone: 'bg-white/15 text-white' },
  cancelled: { label: 'Отменён', tone: 'bg-red-500 text-white' },
};

const range = (lo: string | null, hi: string | null, unit = '') =>
  lo === null && hi === null ? null : lo !== null && hi !== null ? `${lo}–${hi}${unit}` : lo !== null ? `от ${lo}${unit}` : `до ${hi}${unit}`;

function conditions(c: Competition): [string, string][] {
  const rows: [string, string | null][] = [
    ['Вид соревнования', c.kind],
    ['Система', FORMAT_LABEL[c.format as TournamentFormat] ?? c.format],
    ['Игроков в группе', c.format === 'group_playoff' ? String(c.groupSize) : null],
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

function Section({ title, testId, children }: { title: string; testId: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5" data-testid={testId}>
      <h2 className={`${DISPLAY} m-0 text-2xl font-bold text-brand-600 md:text-3xl`}>{title}</h2>
      {children}
    </section>
  );
}

function Score({ m }: { m: CompetitionMatch }) {
  if (!m.finished) return <span className="text-neutral-400">—</span>;
  return (
    <span className={`${NUM} text-xl`} data-testid="competition-score">
      <span className={m.winner === 1 ? 'text-brand-600' : 'text-neutral-500'}>{m.score1 ?? 0}</span>
      <span className="px-1 text-neutral-300">:</span>
      <span className={m.winner === 2 ? 'text-brand-600' : 'text-neutral-500'}>{m.score2 ?? 0}</span>
    </span>
  );
}

function MatchRow({ m }: { m: CompetitionMatch }) {
  const side = (name: string | null, won: boolean, extra = '') => (
    <span className={'min-w-0 truncate ' + extra + (won ? ' font-semibold text-neutral-900' : ' text-neutral-700')}>{name ?? '—'}</span>
  );
  const meta = [m.label, m.table ? `стол ${m.table}` : null].filter(Boolean).join(' · ');
  return (
    <li
      className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 border-t border-neutral-200 px-1 py-3 md:grid-cols-[10rem_7rem_1fr_4.5rem_1fr] md:items-center"
      data-testid="competition-match"
      data-finished={String(m.finished)}
    >
      <span className="col-span-2 text-xs text-neutral-500 md:col-span-1 md:text-sm">
        {meta}
        {m.at && <span className="md:hidden"> · {matchTime(m.at)}</span>}
      </span>
      <span className="hidden text-sm text-neutral-500 tabular-nums md:block">{m.at ? matchTime(m.at) : ''}</span>
      {side(m.player1, m.winner === 1, 'md:text-right')}
      <span className="row-span-2 self-center text-center md:row-span-1">
        <Score m={m} />
        {m.walkover && <span className="block text-[11px] text-neutral-400">неявка</span>}
      </span>
      {side(m.player2, m.winner === 2)}
    </li>
  );
}

const MEDAL: Record<number, string> = { 1: 'bg-amber-400 text-amber-950', 2: 'bg-neutral-300 text-neutral-800', 3: 'bg-orange-400 text-orange-950' };

function Placings({ rows }: { rows: CompetitionPlacing[] }) {
  return (
    <table className="w-full border-collapse text-sm">
      <thead className="sr-only md:not-sr-only">
        <tr className="text-left text-xs text-neutral-500">
          <th className="w-16 py-2 font-medium">Место</th>
          <th className="py-2 font-medium">Фамилия Имя Отчество</th>
          <th className="hidden py-2 font-medium md:table-cell">Регион</th>
          <th className="w-24 py-2 text-right font-medium">Победы</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id} className="border-t border-neutral-100" data-testid="competition-placing" data-place={p.place}>
            <td className="py-3 pr-3">
              <span className={`${NUM} inline-flex h-7 min-w-7 items-center justify-center px-1 text-lg ${MEDAL[p.place] ?? 'text-neutral-500'}`}>{p.place}</span>
            </td>
            <td className="py-3">
              <a href={`/rating/${p.id}`} className={'text-neutral-900 hover:text-brand-600 ' + (p.place <= 3 ? 'font-semibold' : 'font-medium')}>{p.name}</a>
              <span className="block text-xs text-neutral-500 md:hidden">{p.region}</span>
            </td>
            <td className="hidden py-3 text-neutral-600 md:table-cell">{p.region || '—'}</td>
            <td className="py-3 text-right text-neutral-600 tabular-nums">
              {p.wins}–{p.losses}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Сетка плакатом: модель `Bracket` из матчей сервера; плакат сам масштабируется по ширине блока. */
function PlayoffPoster({ matches }: { matches: CompetitionBracketMatch[] }) {
  const bracket = useMemo<Bracket>(
    () => ({
      format: 'single_elimination',
      matches: matches.map((m) => ({
        id: `${m.round}-${m.slot}`, round: m.round, slot: m.slot, a: m.a, b: m.b, scoreA: m.score1, scoreB: m.score2, winner: m.winner, status: m.status,
      })),
    }),
    [matches],
  );
  return (
    <div className="flex max-h-[80vh] flex-col overflow-hidden" data-testid="competition-bracket">
      <BracketPoster bracket={bracket} fit="width" />
    </div>
  );
}

function Albums({ albums }: { albums: CompetitionAlbum[] }) {
  return (
    <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
      {albums.map((a) => (
        <li key={a.slug} className="flex">
          <a href={`/gallery/${a.slug}`} className="group relative flex aspect-[4/3] w-full overflow-hidden bg-brand-950" data-testid="competition-album" data-slug={a.slug}>
            {a.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.cover} alt="" className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
            ) : (
              <Images className="absolute top-1/2 left-1/2 size-10 -translate-1/2 text-white/30" aria-hidden />
            )}
            <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-[linear-gradient(transparent,color-mix(in_srgb,var(--color-brand-950)_90%,transparent))] p-4 pt-10">
              <span className="font-semibold leading-snug text-white">{a.title}</span>
              <span className="text-xs text-white/70">{newsDate(a.eventOn)}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Видео: сначала обложка YouTube, плеер (без куки, `youtube-nocookie.com`) — по нажатию. */
function Video({ v }: { v: CompetitionVideo }) {
  const [play, setPlay] = useState(false);
  return (
    <li className="flex flex-col gap-2" data-testid="competition-video" data-youtube={v.youtubeId}>
      <div className="relative aspect-video w-full overflow-hidden bg-neutral-900">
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
            <img src={`https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`} alt="" className="absolute inset-0 size-full object-cover opacity-90 group-hover:opacity-100" />
            <span className="absolute top-1/2 left-1/2 flex size-14 -translate-1/2 items-center justify-center rounded-full bg-red-600 text-white shadow-lg">
              <Play className="size-6 fill-current" aria-hidden />
            </span>
            {v.isLive && <span className="absolute top-3 left-3 bg-red-600 px-2 py-0.5 text-[11px] font-bold tracking-widest text-white uppercase">Трансляция</span>}
          </button>
        )}
      </div>
      <span className="text-[15px] font-semibold leading-snug text-neutral-900">{v.title}</span>
    </li>
  );
}

export function CompetitionView({ c }: { c: Competition }) {
  const status = STATUS[c.status] ?? STATUS.open;
  const place = [c.city, c.venue].filter(Boolean).join(', ');
  const category = SITE_CATEGORY_LABEL[c.siteCategory];
  const facts = conditions(c);
  return (
    <SiteFrame testId="site-competition">
      <SiteBand
        kicker={
          <span className="flex flex-wrap items-center gap-2">
            <span className={'px-2 py-0.5 text-[11px] font-bold tracking-widest ' + status.tone} data-testid="competition-status" data-status={c.status}>
              {status.label}
            </span>
            {category && <span>{category}</span>}
          </span>
        }
        title={c.name}
      >
        <p className="m-0 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-white/75">
          <span data-testid="competition-dates">{dateRange(c.startsOn, c.endsOn)}</span>
          {(place || c.region) && (
            <span className="inline-flex items-center gap-1" data-testid="competition-place">
              <MapPin className="size-3.5" aria-hidden />
              {[place, c.region].filter(Boolean).join(' · ')}
            </span>
          )}
        </p>
        {c.startsOn && (
          <span className="flex">
            <IcsLink href={`/competitions/${c.id}/calendar.ics`} testId="competition-ics" inverse>
              Добавить в календарь
            </IcsLink>
          </span>
        )}
        {c.cancelReason !== null && (
          <p className="m-0 max-w-3xl border-l-4 border-red-400 bg-white/5 py-3 pr-4 pl-4 text-sm text-white" data-testid="competition-cancelled">
            Соревнование отменено{c.cancelReason ? `: ${c.cancelReason}` : ''}
          </p>
        )}
      </SiteBand>
      <div className="mx-auto flex max-w-7xl flex-col gap-14 px-4 py-12 md:px-8 md:py-16">
        {c.placings.length > 0 && (
          <Section title="Результаты" testId="competition-results">
            <Placings rows={c.placings} />
          </Section>
        )}

        {c.bracket.length > 0 && (
          <Section title="Сетка" testId="competition-bracket-section">
            <PlayoffPoster matches={c.bracket} />
          </Section>
        )}

        <div className={'grid gap-12 ' + (c.description.trim() ? 'lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]' : '')}>
          {c.description.trim() && (
            <Section title="Положение" testId="competition-description">
              <p className="m-0 text-[16px] leading-relaxed whitespace-pre-line text-neutral-800">{c.description}</p>
            </Section>
          )}
          <Section title="Условия" testId="competition-conditions">
            <dl className="m-0 grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-6 gap-y-2 text-[15px]">
              {facts.map(([k, v]) => (
                <div key={k} className="contents" data-testid="competition-fact" data-field={k}>
                  <dt className="text-neutral-500">{k}</dt>
                  <dd className="m-0 font-medium text-neutral-900">{v}</dd>
                </div>
              ))}
            </dl>
          </Section>
        </div>

        {c.participants.length > 0 && (
          <Section title="Участники" testId="competition-participants">
            <table className="w-full border-collapse text-sm">
              <thead className="sr-only md:not-sr-only">
                <tr className="text-left text-xs text-neutral-500">
                  <th className="w-12 py-2 font-medium">{c.participants.some((p) => p.place !== null) ? 'Место' : '№'}</th>
                  <th className="py-2 font-medium">Фамилия Имя Отчество</th>
                  <th className="hidden w-24 py-2 font-medium md:table-cell">Год рождения</th>
                  <th className="hidden py-2 font-medium md:table-cell">Регион</th>
                  <th className="w-20 py-2 text-right font-medium">Рейтинг</th>
                </tr>
              </thead>
              <tbody>
                {c.participants.map((p, i) => (
                  <tr key={p.id} className="border-t border-neutral-100" data-testid="competition-participant">
                    <td className="py-3 pr-3 text-neutral-400 tabular-nums">{p.place ?? i + 1}</td>
                    <td className="py-3">
                      <a href={`/rating/${p.id}`} className="font-medium text-neutral-900 hover:text-brand-600">{p.name}</a>
                      <span className="block text-xs text-neutral-500 md:hidden">{[p.birthYear, p.region].filter(Boolean).join(' · ')}</span>
                    </td>
                    <td className="hidden py-3 text-neutral-600 tabular-nums md:table-cell">{p.birthYear ?? '—'}</td>
                    <td className="hidden py-3 text-neutral-600 md:table-cell">{p.region || '—'}</td>
                    <td className="py-3 text-right font-semibold text-brand-600 tabular-nums">{p.rating === null ? '—' : num2(p.rating)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        )}

        {c.groups.length > 0 && (
          <Section title="Группы" testId="competition-groups">
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {c.groups.map((g) => (
                <table key={g.name} className="w-full border-collapse text-sm" data-testid="competition-group">
                  <thead>
                    <tr className="bg-brand-600 text-left text-white">
                      <th className="px-3 py-2 font-semibold">Группа {g.name}</th>
                      <th className="w-10 px-1 py-2 text-center font-medium" title="Победы">В</th>
                      <th className="w-10 px-1 py-2 text-center font-medium" title="Поражения">П</th>
                      <th className="w-12 px-2 py-2 text-center font-medium" title="Очки">О</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.rows.map((r) => (
                      <tr key={r.id} className="border-b border-neutral-200">
                        <td className="truncate px-3 py-2">{r.name}</td>
                        <td className="px-1 py-2 text-center tabular-nums">{r.wins}</td>
                        <td className="px-1 py-2 text-center tabular-nums">{r.losses}</td>
                        <td className="px-2 py-2 text-center font-semibold tabular-nums">{r.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </div>
          </Section>
        )}

        {c.matches.length > 0 && (
          <Section title="Матчи" testId="competition-matches">
            <ul className="m-0 list-none border-b border-neutral-200 p-0">
              {c.matches.map((m) => (
                <MatchRow key={m.key} m={m} />
              ))}
            </ul>
          </Section>
        )}

        {c.videos.length > 0 && (
          <Section title="Трансляции" testId="competition-videos">
            <ul className="m-0 grid list-none gap-6 p-0 md:grid-cols-2">
              {c.videos.map((v) => (
                <Video key={v.id} v={v} />
              ))}
            </ul>
          </Section>
        )}

        {c.albums.length > 0 && (
          <Section title="Фото" testId="competition-photos">
            <Albums albums={c.albums} />
          </Section>
        )}
      </div>
    </SiteFrame>
  );
}
