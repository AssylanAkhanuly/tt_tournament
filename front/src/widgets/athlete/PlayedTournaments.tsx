'use client';

/* «Турниры» спортсмена ✳ (13.12.2026, просьбы владельца продукта; образец — экран «Matches» с Pinterest, pin
   1018869115670095846). Вкладка нижней панели кабинета спортсмена. Перенос образца на наши данные:

   - «Live Matches» → «Последние турниры»: карточки лентой вбок; фон карточки — снимок турнира (`tournamentPhoto`, тот
     же, что баннер страницы турнира) с тёмной шторкой снизу; в углу — таблетка с датой и точка (знак изменения
     рейтинга: зелёная — вырос, красная — упал); соперники турнира группой аватаров (до трёх кругов внахлёст и «+N»,
     приём AvatarGroup из документации HeroUI — в v3 отдельного компонента нет); «Победы N» и «Поражения N»;
   - «‹ 📅 Today ›» с линиями по сторонам → «Последние матчи» и сезон «‹ 📅 2026 ›» — календарный год;
   - строки матчей без разделителей: два наложенных круга, «A VS B» жирным, дата и турнир серым, счёт справа —
     у нас: свой аватар и аватар соперника, «Я VS Соперник» (фамилия и инициалы), «20 дек, Кубок Алматы», счёт со
     своей стороны «3 - 1».

   Карточка и строка открывают турнир. Данные — те же, что у «Аналитики» (`useAnalytics`, вся история одним запросом:
   турниры с `field`, матчи с соперником); экран их только раскладывает, сезон — год даты. Места в турнире в данных
   нет — не показываем. */

import { Avatar, Spinner } from '@heroui/react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { num2, signed2, useAnalytics, type AnalyticsMatch, type AnalyticsTournament, type TournamentField } from '@/entities/rating';
import { tournamentPhoto, useMyMatches, useTournaments } from '@/entities/tournament';
import { CardFoot, CONDENSED, PHOTO_CARD, PHOTO_SHADE, Tag } from '@/shared/ui/SiteKit';
import { shortName } from '@/shared/lib/name';
import { BrandBand } from '@/shared/ui/BrandBand';
import { BigFace, Countdown, Face, StatTile, type MatchPerson } from '@/shared/ui/MatchKit';

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const dayMonth = (iso: string) => Number(iso.slice(8, 10)) + ' ' + (MONTHS[Number(iso.slice(5, 7)) - 1] ?? '');

type Person = MatchPerson;

/** Соперники турнира группой: до трёх кругов внахлёст, последним — «+N», сколько игроков не показано; при двух и
 *  больше соперниках «+N» есть всегда ✳ (13.12.2026, просьба владельца продукта). */
const FACES = 3;
function FieldAvatars({ field }: { field: TournamentField }) {
  const shown = field.people.slice(0, field.count > 1 ? Math.min(FACES, field.count - 1) : field.count);
  const rest = field.count - shown.length;
  const ring = 'size-9 shrink-0 ring-2 ring-white';
  return (
    <span className="flex shrink-0 -space-x-3" data-testid="played-field" data-count={field.count}>
      {shown.map((p) => (
        <Face key={p.id} p={p} className={ring} />
      ))}
      {rest > 0 && (
        <Avatar size="sm" className={ring} data-testid="played-field-more">
          <Avatar.Fallback className="bg-white/90 text-[11px] font-bold text-brand-800">+{rest}</Avatar.Fallback>
        </Avatar>
      )}
    </span>
  );
}

function RecentCard({ t: tr, href }: { t: AnalyticsTournament; href: string }) {
  const { t } = useTranslation();
  const tt = tr;
  return (
    <Link
      href={href}
      className="relative isolate flex h-48 w-44 shrink-0 snap-start flex-col justify-between overflow-hidden rounded-3xl p-4 text-white shadow-sm"
      data-testid="played-recent"
      data-tournament={tt.id}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- снимок турнира из `public` */}
      <img src={tournamentPhoto(tt.id)} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
      <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-brand-950)_25%,transparent)_0%,color-mix(in_srgb,var(--color-brand-950)_85%,transparent)_100%)]" />
      <span className="flex items-center justify-between">
        <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-brand-900 tabular-nums">{dayMonth(tt.date)}</span>
        <span className={'size-2 rounded-full ring-2 ring-white/70 ' + (tt.delta > 0 ? 'bg-green-500' : tt.delta < 0 ? 'bg-red-500' : 'bg-neutral-400')} aria-hidden />
      </span>
      <span className="flex flex-col gap-2">
        <FieldAvatars field={tt.field} />
        <span className="flex flex-col gap-0.5 text-[13px] font-semibold">
          <span className="line-clamp-1">{tt.name}</span>
          <span className="flex justify-between text-white/85">
            <span>{t('wins_label')}</span>
            <span className="tabular-nums">{tt.wins}</span>
          </span>
          <span className="flex justify-between text-white/85">
            <span>{t('losses_label')}</span>
            <span className="tabular-nums">{tt.losses}</span>
          </span>
        </span>
      </span>
    </Link>
  );
}

function MatchRow({ m, me, href }: { m: AnalyticsMatch; me: Person; href: string | null }) {
  const [mine, theirs] = m.score.split(':');
  const body = (
    <>
      <span className="flex shrink-0 -space-x-2.5">
        <Face p={me} className="size-9 ring-2 ring-shell-page" />
        {m.opponent ? (
          <Face p={m.opponent} className="size-9 ring-2 ring-shell-page" />
        ) : (
          <Avatar size="sm" className="size-9 ring-2 ring-shell-page">
            <Avatar.Fallback>?</Avatar.Fallback>
          </Avatar>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[14px] font-bold">
          {shortName(me.name)} VS {m.opponent ? shortName(m.opponent.name) : '—'}
        </span>
        <span className="truncate text-[12px] text-neutral-500">
          {dayMonth(m.date)}, {m.tournamentName}
        </span>
      </span>
      <span className={'shrink-0 text-[15px] font-bold tabular-nums ' + (m.won ? '' : 'text-neutral-500')} data-testid="played-match-score">
        {mine ?? ''} - {theirs ?? ''}
      </span>
    </>
  );
  const cls = 'flex items-center gap-3 px-5 py-3';
  return href ? (
    <Link href={href} className={cls + ' hover:bg-neutral-50'} data-testid="played-match" data-won={m.won ? 'yes' : 'no'}>
      {body}
    </Link>
  ) : (
    <div className={cls} data-testid="played-match" data-won={m.won ? 'yes' : 'no'}>
      {body}
    </div>
  );
}

const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

/** Ближайшие турниры — все предстоящие, не только сыгранные ✳ 16.12.2026 (просьба владельца продукта): карточками-снимками
 *  главной, лентой вбок. */
function UpcomingStrip({ tournamentHref, className = '' }: { tournamentHref: (id: string) => string; className?: string }) {
  const { t } = useTranslation();
  const all = useTournaments();
  const today = new Date(new Date().toDateString());
  const upcoming = (all.data ?? [])
    .filter((x) => x.status !== 'cancelled' && x.status !== 'finished' && (!x.startsAt || x.startsAt >= today))
    .sort((a, b) => (a.startsAt?.getTime() ?? Infinity) - (b.startsAt?.getTime() ?? Infinity));
  if (!upcoming.length) return null;
  return (
    <section className={`flex flex-col gap-3 ${className}`} data-testid="played-upcoming">
      <h2 className={`${CONDENSED} m-0 px-1 text-[24px] leading-none text-yellow-400`}>{t('upcoming_tournaments')}</h2>
      <div className="flex snap-x gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {upcoming.map((x) => (
          <Link key={x.id} href={tournamentHref(x.id)} className={`${PHOTO_CARD} h-64 w-56 shrink-0 snap-start`} data-testid="played-upcoming-card">
            {/* eslint-disable-next-line @next/next/no-img-element -- снимок турнира из `public` */}
            <img src={tournamentPhoto(x.id)} alt="" className="absolute inset-0 -z-10 size-full object-cover transition duration-500 group-hover:scale-105" />
            <span aria-hidden className={PHOTO_SHADE} />
            <span className="flex flex-col gap-2">
              <Tag tone="red">{x.startsAt ? x.startsAt.getDate() + ' ' + MONTHS_SHORT[x.startsAt.getMonth()] : '—'}</Tag>
              <span className={`${CONDENSED} line-clamp-2 text-lg leading-[1.05] text-white`}>{x.name}</span>
              <span className="truncate text-[12px] text-white/70">{[x.city, t('players_n', { n: x.participants })].filter(Boolean).join(' · ')}</span>
              <CardFoot label={t('tournament')} />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function PlayedTournaments({ me, tournamentHref }: { me: Person; tournamentHref: (id: string) => string }) {
  const { t } = useTranslation();
  const loaded = useAnalytics(me.id, null);
  const a = loaded.data;
  const [picked, setPicked] = useState<number | null>(null);

  if (!a && !loaded.missing)
    return loaded.error ? <p className="m-0 p-6 text-[13px] text-neutral-500">{loaded.error}</p> : <Spinner className="m-auto self-center" />;

  // Нет рейтинговой карточки — то же, что «турниров нет».
  const all = [...(a?.tournaments ?? [])].sort((x, y) => y.date.localeCompare(x.date));
  if (!a || all.length === 0)
    return (
      <p className="m-0 py-16 text-center text-[14px] text-neutral-500" data-testid="played-empty">
        {t('no_tournaments')}
      </p>
    );

  // Сезоны — новые первыми; по умолчанию — последний сыгранный.
  const seasons = a.seasons.length ? a.seasons : [...new Set(all.map((t) => Number(t.date.slice(0, 4))))];
  const season = picked !== null && seasons.includes(picked) ? picked : seasons[0];
  const at = seasons.indexOf(season);
  const matches = a.matches.filter((m) => m.date.startsWith(String(season)));
  const arrow = 'grid size-9 place-items-center rounded-full text-neutral-500 enabled:hover:bg-neutral-100 disabled:opacity-30';

  const seasonSwitch = (
    <div className="flex items-center gap-2 px-3 pt-2 pb-1" data-testid="played-season">
      <button type="button" aria-label="Предыдущий сезон" className={arrow} disabled={at >= seasons.length - 1} onClick={() => setPicked(seasons[at + 1])} data-testid="played-season-prev">
        <ChevronLeft size={18} />
      </button>
      <span aria-hidden className="h-px flex-1 bg-neutral-200" />
      <span className="flex items-center gap-1.5 text-[17px] font-bold tabular-nums" data-testid="played-season-value">
        <CalendarDays size={18} className="text-neutral-500" />
        {season}
      </span>
      <span aria-hidden className="h-px flex-1 bg-neutral-200" />
      <button type="button" aria-label="Следующий сезон" className={arrow} disabled={at <= 0} onClick={() => setPicked(seasons[at - 1])} data-testid="played-season-next">
        <ChevronRight size={18} />
      </button>
    </div>
  );

  return (
    <div className="relative h-full min-h-0 overflow-y-auto pb-28 md:pb-6" data-testid="played">
      {/* Телефон — лентой и списком (образец «Matches»). */}
      <div className="md:hidden">
        {/* Синяя шапка со знаком ✳ (14.12.2026): уходит под ленту последних турниров. */}
        <BrandBand className="h-[170px]" />
        <h2 className="relative m-0 px-5 text-[18px] font-bold max-md:text-white md:pt-5">{t('latest_tournaments')}</h2>
        <div className="relative flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pt-3 pb-3 [scrollbar-width:none]" data-testid="played-strip">
          {all.slice(0, 6).map((t) => (
            <RecentCard key={t.id} t={t} href={tournamentHref(t.id)} />
          ))}
        </div>
        <h2 className="relative m-0 px-5 pt-5 text-[18px] font-bold">{t('latest_matches')}</h2>
        {seasonSwitch}
        <div className="flex flex-col">
          {matches.map((m) => (
            <MatchRow key={m.id} m={m} me={me} href={m.tournamentId ? tournamentHref(m.tournamentId) : null} />
          ))}
        </div>
        <UpcomingStrip tournamentHref={tournamentHref} className="px-4 pt-6" />
      </div>
      {/* Широкий экран — по образцу «Season Calendar» ✳ (14.12.2026). */}
      <DesktopBoard me={me} all={all} matches={matches} seasonSwitch={seasonSwitch} tournamentHref={tournamentHref} />
    </div>
  );
}

/* ── Широкий экран ✳ (14.12.2026, просьба владельца продукта; образец — «Season Calendar» на Dribbble): слева — матчи
   сезона по датам, справа сверху — обратный отсчёт до следующего матча (если он есть по расписанию) и лента последних
   турниров, посередине — выбранный матч крупно (по умолчанию последний), под ним — итоги его турнира плитками
   (у образца — «Match Leaders»). Видеообзоров у образца нет у нас — их и нет. ───────────────────────────────────────── */

function DesktopBoard({ me, all, matches, seasonSwitch, tournamentHref }: {
  me: Person;
  all: AnalyticsTournament[];
  matches: AnalyticsMatch[];
  seasonSwitch: ReactNode;
  tournamentHref: (id: string) => string;
}) {
  const { t } = useTranslation();
  const live = useMyMatches();
  const next = live.data?.current ?? live.data?.next ?? null;
  const [chosen, setChosen] = useState<number | null>(null);
  const featured = matches.find((m) => m.id === chosen) ?? matches[0] ?? null;
  const tour = featured?.tournamentId ? all.find((x) => x.id === featured.tournamentId) : undefined;
  // Матчи сезона по датам, новые первыми — как список матчей слева у образца.
  const byDay = matches.reduce<[string, AnalyticsMatch[]][]>((acc, m) => {
    const last = acc[acc.length - 1];
    if (last && last[0] === m.date.slice(0, 10)) last[1].push(m);
    else acc.push([m.date.slice(0, 10), [m]]);
    return acc;
  }, []);
  const [mine, theirs] = featured ? featured.score.split(':') : ['', ''];
  return (
    <div className="hidden min-h-full grid-cols-[340px_minmax(0,1fr)] items-start gap-3 p-3 md:grid" data-testid="played-desktop">
      {/* Список матчей — своим контейнером над узором ✳ 16.12.2026 («всё — в контейнерах, без общей обёртки»). */}
      <aside className="flex min-h-0 flex-col overflow-hidden rounded-3xl glass">
        <h2 className="m-0 px-5 pt-5 text-[18px] font-bold">{t('latest_matches')}</h2>
        {seasonSwitch}
        <div className="flex flex-col pb-4">
          {byDay.map(([day, list]) => (
            <div key={day}>
              <p className="m-0 px-5 pt-3 pb-1 text-[11px] font-semibold tracking-wider text-shell-faint uppercase">{dayMonth(day)}</p>
              {list.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setChosen(m.id)}
                  aria-pressed={featured?.id === m.id}
                  className={'flex w-full items-center gap-3 px-5 py-2 text-left ' + (featured?.id === m.id ? 'bg-brand-50' : 'hover:bg-shell-side-hover')}
                  data-testid="played-desktop-match"
                >
                  <span className="flex shrink-0 -space-x-2">
                    <Face p={me} className="size-8 ring-2 ring-shell-page" />
                    {m.opponent && <Face p={m.opponent} className="size-8 ring-2 ring-shell-page" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{m.opponent ? shortName(m.opponent.name) : '—'}</span>
                  <span className={'text-[14px] font-bold tabular-nums ' + (m.won ? '' : 'text-neutral-500')}>{m.score.replace(':', ' - ')}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </aside>

      <section className="flex min-w-0 flex-col gap-6 p-3">
        {next?.scheduledAt && (
          <div className="flex items-center justify-between gap-4 rounded-3xl bg-shell-canvas px-6 py-4" data-testid="played-next">
            <span className="flex min-w-0 flex-col">
              <span className="text-[12px] text-neutral-500">{t('next_match')}</span>
              <span className="truncate text-[15px] font-semibold">{next.tournament.name}</span>
            </span>
            <Countdown to={next.scheduledAt} testId="played-countdown" />
          </div>
        )}

        <div>
          <h2 className="m-0 pb-3 text-[18px] font-bold">{t('latest_tournaments')}</h2>
          <div className="grid grid-cols-4 gap-3 [&>*]:w-auto" data-testid="played-desktop-tournaments">
            {all.slice(0, 4).map((x) => (
              <RecentCard key={x.id} t={x} href={tournamentHref(x.id)} />
            ))}
          </div>
        </div>

        {featured && (
          <div className="relative isolate overflow-hidden rounded-3xl text-white" data-testid="played-featured">
            {featured.tournamentId && (
              // eslint-disable-next-line @next/next/no-img-element -- снимок турнира из `public`
              <img src={tournamentPhoto(featured.tournamentId)} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
            )}
            <span aria-hidden className="absolute inset-0 -z-10 bg-[color-mix(in_srgb,var(--color-sky-950)_82%,transparent)]" />
            <div className="flex flex-col items-center gap-1 px-6 pt-5 text-center">
              <span className="rounded-full bg-white/15 px-3 py-0.5 text-[12px]">{dayMonth(featured.date)}</span>
              <span className="text-[14px] text-white/80">{featured.tournamentName}</span>
            </div>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-6 px-8 py-6">
              <BigFace p={me} />
              <span className="flex flex-col items-center">
                <span className="font-[family-name:var(--font-jersey)] font-extrabold tracking-tighter text-[88px] leading-none tabular-nums">
                  {mine} - {theirs}
                </span>
                <span className={'text-[13px] font-semibold ' + (featured.won ? 'text-green-400' : 'text-red-400')}>
                  {featured.won ? t('wins_label') : t('losses_label')} · {signed2(featured.delta)}
                </span>
              </span>
              {featured.opponent ? <BigFace p={featured.opponent} /> : <span />}
            </div>
            {featured.tournamentId && (
              <div className="flex justify-center pb-5">
                <Link href={tournamentHref(featured.tournamentId)} className="rounded-full bg-white/15 px-4 py-1.5 text-[13px] font-semibold hover:bg-white/25">
                  {t('tournament')}
                </Link>
              </div>
            )}
          </div>
        )}

        {tour && (
          <div className="grid grid-cols-4 gap-3" data-testid="played-featured-stats">
            <StatTile label={t('wins_label')} value={tour.wins} />
            <StatTile label={t('losses_label')} value={tour.losses} />
            <StatTile label="±" value={signed2(tour.delta)} tone={tour.delta >= 0 ? 'text-green-600' : 'text-red-600'} />
            <StatTile label={t('rating')} value={num2(tour.after)} />
          </div>
        )}
        <UpcomingStrip tournamentHref={tournamentHref} />
      </section>
    </div>
  );
}
