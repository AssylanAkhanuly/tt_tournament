'use client';

/* «Главная» спортсмена на широком экране ✳ (14.12.2026, просьба владельца продукта: «точно как в образце»; образец —
   «Season Calendar» на Dribbble). Телефон — прежний (`PlayerHome`), этот вид только от `md`.

   Ни левого списка матчей, ни обратного отсчёта нет ✳ (14.12.2026, просьбы владельца продукта): матчи — в верхнем
   ряду панели, щелчок — выбранный. Главное — тёмная панель образца, она тёмная при любой
   теме:
   - верхний ряд из четырёх колонок → четыре последних матча: дата и турнир с таблеткой «Итог», оба игрока со
     счётом, две строки сведений (у образца TV / Radio → турнир и изменение рейтинга), внизу — «Турнир»;
   - крупный матч на снимке → выбранный матч: игроки кругами вместо гербов, «Итог», счёт, турнир и дата; справа
     внизу — «Турнир» (залитая) и «Все матчи» (контурная);
   - «Match Leaders» → «Мой сезон»: матчей, побед, рейтинг и (отдельно) место — значками, «Все» ведёт в «Рейтинг»;
   - ряд видеообзоров → ближайшие турниры карточками на снимке, лентой вбок с полями.

   Данные приходят от `PlayerHome` (те же хуки, что у телефона). */

import { Medal, Swords, TrendingUp, Trophy } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { num2, signed2, type AnalyticsMatch, type PlayerAnalytics, type RatingCard } from '@/entities/rating';
import { tournamentPhoto, type TournamentSummary } from '@/entities/tournament';
import { placeholderFigure } from '@/shared/lib/figure';
import { shortName } from '@/shared/lib/name';
import { Face, type MatchPerson } from '@/shared/ui/MatchKit';

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const dayMonth = (iso: string) => Number(iso.slice(8, 10)) + ' ' + (MONTHS[Number(iso.slice(5, 7)) - 1] ?? '');

/** Колонка верхнего ряда панели — матч, как у образца: шапка с таблеткой, две строки игроков, сведения, действие. */
function MatchColumn({ m, me, href, active, onPick }: { m: AnalyticsMatch; me: MatchPerson; href: string | null; active: boolean; onPick: () => void }) {
  const { t } = useTranslation();
  const [a, b] = m.score.split(':');
  const row = (p: MatchPerson | null, score: string | undefined, win: boolean) => (
    <span className="flex items-center gap-2">
      {p ? <Face p={p} className="size-5" /> : <span className="size-5 rounded-full bg-neutral-200" />}
      <span className={'min-w-0 flex-1 truncate text-[12.5px] ' + (win ? 'font-semibold' : 'text-neutral-500')}>{p ? shortName(p.name) : '—'}</span>
      <span className={'text-[13px] tabular-nums ' + (win ? 'font-bold' : 'text-neutral-500')}>{score}</span>
    </span>
  );
  return (
    <div className={'flex min-w-0 flex-col ' + (active ? 'bg-brand-50' : '')} data-testid="home-panel-match">
      <button type="button" onClick={onPick} className="flex flex-col gap-2.5 px-5 pt-4 pb-3 text-left" aria-pressed={active}>
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-[12px] font-semibold">{dayMonth(m.date)}</span>
          <span className="shrink-0 rounded-full bg-qtt-blue px-2.5 py-0.5 text-[10.5px] font-semibold text-white">{t('final')}</span>
        </span>
        {row(me, a, m.won)}
        {row(m.opponent, b, !m.won)}
        <span className="mt-1 flex flex-col gap-0.5 text-[11px] text-neutral-500">
          <span className="truncate">
            <span className="text-neutral-700">{t('tournament')}:</span> {m.tournamentName}
          </span>
          <span>
            <span className="text-neutral-700">{t('rating')}:</span> {signed2(m.delta)}
          </span>
        </span>
      </button>
      <span className="mt-auto border-t border-shell-line py-2 text-center text-[11.5px] text-brand-600 dark:text-brand-400">
        {href ? (
          <Link href={href} className="hover:underline">
            {t('tournament')}
          </Link>
        ) : (
          '—'
        )}
      </span>
    </div>
  );
}

/** Сторона игрока в карточке матча: снимок «по пояс» фоном, а круг с фото и имя — внизу по центру снимка ✳ (14.12.2026,
 *  просьбы владельца продукта). Нет снимка — белый контур своего пола. */
function PlayerSide({ p, figure, side }: { p: MatchPerson; figure: string | null; side: 'left' | 'right' }) {
  return (
    <div className={'pointer-events-none absolute inset-y-0 w-[30%] ' + (side === 'left' ? 'left-[6%]' : 'right-[6%]')} data-testid={'home-featured-side-' + side}>
      {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или контур из `public` */}
      <img
        src={figure ?? placeholderFigure(p.id, p.sex)}
        alt=""
        aria-hidden
        className={'absolute bottom-0 left-1/2 h-[96%] w-auto max-w-none -translate-x-1/2 object-contain object-bottom ' + (figure ? 'opacity-60' : 'opacity-25 brightness-0 invert')}
      />
      <span className="absolute bottom-6 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
        <Face p={p} className="size-24 ring-4 ring-white/90" />
        <span className="max-w-[14rem] truncate text-[15px] font-semibold text-white drop-shadow">{shortName(p.name)}</span>
      </span>
    </div>
  );
}

export function HomeDesktop({ me, stats, card, upcoming, tournamentHref }: {
  me: MatchPerson;
  stats: PlayerAnalytics | null;
  card: RatingCard | null;
  /** Ближайшие турниры — лента внизу. */
  upcoming: TournamentSummary[];
  tournamentHref: (id: string) => string;
}) {
  const { t } = useTranslation();
  const matches = (stats?.matches ?? []).slice(0, 30);
  const [chosen, setChosen] = useState<number | null>(null);
  const featured: AnalyticsMatch | null = matches.find((m) => m.id === chosen) ?? matches[0] ?? null;
  const totals = stats?.totals;
  const myFigure = card?.profile.figure ?? null;
  const [mine, theirs] = featured ? featured.score.split(':') : ['', ''];
  const leaders: [ReactNode, string, string][] = [
    [<Swords key="m" />, `${totals?.matches ?? '—'} ${t('matches').toLowerCase()}`, t('season_progress')],
    [<Trophy key="w" />, `${totals?.wins ?? '—'} ${t('wins').toLowerCase()}`, totals && totals.matches ? Math.round((totals.wins / totals.matches) * 100) + ' %' : ''],
    [<TrendingUp key="r" />, card ? num2(card.profile.value) : '—', t('rating')],
    // Место — отдельной карточкой ✳ (14.12.2026, просьба владельца продукта).
    [<Medal key="p" />, card ? t('place_n', { place: card.place }) : '—', card ? t('of_n', { of: card.of }) : ''],
  ];

  return (
    <div className="hidden h-full min-h-full flex-col md:flex" data-testid="home-desktop">

      {/* Без полей ✳ (14.12.2026, просьба владельца продукта): части — от края до края. */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Части — каждая в своём контейнере с фоном, с просветами узора между ними ✳ 16.12.2026 (просьба владельца
            продукта: «всё — в контейнерах с фоном»; было: без подложки, от края до края, 14.12.2026). */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 p-3" data-testid="home-panel">
          {matches.length > 0 && (
            <div className="grid shrink-0 grid-cols-4 divide-x divide-shell-line overflow-hidden rounded-3xl border border-white/10 bg-[color-mix(in_srgb,var(--color-sky-900)_70%,transparent)]">
              {matches.slice(0, 4).map((m) => (
                <MatchColumn
                  key={m.id}
                  m={m}
                  me={me}
                  href={m.tournamentId ? tournamentHref(m.tournamentId) : null}
                  active={featured?.id === m.id}
                  onPick={() => setChosen(m.id)}
                />
              ))}
            </div>
          )}

          {featured && (
            // Снимок турнира фоном, во всю ширину и без скругления ✳ (14.12.2026, просьба владельца продукта).
            // Растягивается на весь остаток экрана ✳ (14.12.2026, просьба владельца продукта).
            <div className="relative isolate flex min-h-[380px] flex-1 flex-col justify-between overflow-hidden rounded-3xl border border-white/10 text-white" data-testid="home-desktop-featured">
              {featured.tournamentId && (
                // eslint-disable-next-line @next/next/no-img-element -- снимок турнира из `public`
                <img src={tournamentPhoto(featured.tournamentId)} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
              )}
              <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-brand-950)_68%,transparent),color-mix(in_srgb,var(--color-brand-950)_86%,transparent))]" />
              {/* Снимок «по пояс» каждого игрока — фоном за его кругом ✳ (14.12.2026, просьба владельца продукта); нет снимка —
                  белый контур своего пола. */}
              <PlayerSide p={me} figure={myFigure} side="left" />
              {featured.opponent && <PlayerSide p={featured.opponent} figure={featured.opponent.figure ?? null} side="right" />}
              <div className="relative grid flex-1 grid-cols-[1fr_auto_1fr] items-center gap-6 px-10 py-10">
                <span />
                <span className="flex flex-col items-center gap-2">
                  <span className="rounded-full bg-qtt-blue px-3 py-0.5 text-[11px] font-semibold text-white">{t('final')}</span>
                  <span className="font-[family-name:var(--font-jersey)] text-[96px] leading-none tabular-nums">
                    {mine} - {theirs}
                  </span>
                  <span className="max-w-[18rem] text-center text-[11.5px] leading-snug text-white/70">
                    {featured.tournamentName}
                    <br />
                    {dayMonth(featured.date)} · {t('rating')} {signed2(featured.delta)}
                  </span>
                </span>
                <span />
              </div>
              {/* Кнопки — в правом верхнем углу: внизу стоят круги игроков. */}
              <div className="absolute top-5 right-6 flex gap-2">
                {featured.tournamentId && (
                  <Link href={tournamentHref(featured.tournamentId)} className="rounded-full bg-qtt-blue px-4 py-1.5 text-[12px] font-semibold text-white hover:brightness-110" data-testid="home-featured-tournament">
                    {t('tournament')}
                  </Link>
                )}
                <Link href="/player/played" className="rounded-full border border-white/40 px-4 py-1.5 text-[12px] font-semibold hover:bg-white/10">
                  {t('all_matches')}
                </Link>
              </div>
            </div>
          )}

          <div className="grid shrink-0 grid-cols-[minmax(0,0.8fr)_repeat(4,minmax(0,1fr))] items-center divide-x divide-shell-line py-4 overflow-hidden rounded-3xl border border-white/10 bg-[color-mix(in_srgb,var(--color-sky-900)_70%,transparent)]" data-testid="home-panel-season">
            <span className="flex flex-col px-5">
              <span className="text-[16px] font-bold">{t('my_season')}</span>
              <Link href="/player/profile/rating" className="text-[12px] text-brand-600 hover:underline dark:text-brand-400">
                {t('view_all')}
              </Link>
            </span>
            {leaders.map(([icon, value, sub]) => (
              <span key={value + sub} className="flex items-center gap-3 px-5">
                {/* Значок, а не фото ✳ (14.12.2026, просьба владельца продукта). */}
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600 dark:text-brand-400 [&_svg]:size-5">{icon}</span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[14px] font-semibold">{value}</span>
                  <span className="truncate text-[11px] text-neutral-500">{sub}</span>
                </span>
              </span>
            ))}
          </div>

          {/* Ближайшие турниры карточками на снимке, лентой вбок с полями ✳ (14.12.2026, просьба владельца продукта). */}
          {upcoming.length > 0 && (
            <div className="flex shrink-0 snap-x scroll-px-4 gap-4 overflow-x-auto p-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-3xl border border-white/10 bg-[color-mix(in_srgb,var(--color-sky-900)_70%,transparent)]" data-testid="home-panel-tournaments">
              {upcoming.map((x) => (
                <Link
                  key={x.id}
                  href={tournamentHref(x.id)}
                  className="relative isolate flex h-48 w-64 shrink-0 snap-start flex-col justify-end overflow-hidden rounded-2xl p-4 text-white"
                  data-testid="home-panel-tournament"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- снимок турнира из `public` */}
                  <img src={tournamentPhoto(x.id)} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
                  <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-brand-950/85 via-brand-950/25 to-transparent" />
                  <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-brand-900 tabular-nums">{x.startsAt ? x.startsAt.getDate() + ' ' + MONTHS[x.startsAt.getMonth()] : '—'}</span>
                  <span className="line-clamp-2 text-[15px] leading-tight font-semibold">{x.name}</span>
                  <span className="truncate text-[12px] text-white/75">{[x.city, t('players_n', { n: x.participants })].filter(Boolean).join(' · ')}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
