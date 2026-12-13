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
   - «Match Leaders» → «Мой сезон»: матчей, побед, рейтинг и место — с моим фото, «Все» ведёт в «Рейтинг»;
   - ряд видеообзоров → свежие новости с обложкой («Новость · дата»).

   Данные приходят от `PlayerHome` (те же хуки, что у телефона), новости — `fetchNewsFeed`. */

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { fetchNewsFeed, type FeedNews } from '@/entities/news';
import { num2, signed2, type AnalyticsMatch, type PlayerAnalytics, type RatingCard } from '@/entities/rating';
import { shortName } from '@/shared/lib/name';
import { Face, type MatchPerson } from '@/shared/ui/MatchKit';

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const dayMonth = (iso: string) => Number(iso.slice(8, 10)) + ' ' + (MONTHS[Number(iso.slice(5, 7)) - 1] ?? '');

/** Свежие новости с обложкой — для ряда снимков внизу панели. */
function useLatestNews(n: number) {
  const [news, setNews] = useState<FeedNews[]>([]);
  useEffect(() => {
    let live = true;
    fetchNewsFeed(1)
      .then((r) => live && setNews(r.results.filter((x) => x.cover).slice(0, n)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [n]);
  return news;
}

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

/** Игрок крупно — круг вместо герба у образца. */
function Crest({ p }: { p: MatchPerson | null }) {
  return (
    <span className="flex min-w-0 flex-col items-center gap-3">
      {p ? <Face p={p} className="size-32 ring-4 ring-shell-line" /> : <span className="size-32 rounded-full bg-neutral-200" />}
      <span className="max-w-[14rem] truncate text-[15px] font-semibold">{p ? shortName(p.name) : '—'}</span>
    </span>
  );
}

export function HomeDesktop({ me, stats, card, tournamentHref }: {
  me: MatchPerson;
  stats: PlayerAnalytics | null;
  card: RatingCard | null;
  tournamentHref: (id: string) => string;
}) {
  const { t } = useTranslation();
  const news = useLatestNews(5);
  const matches = (stats?.matches ?? []).slice(0, 30);
  const [chosen, setChosen] = useState<number | null>(null);
  const featured: AnalyticsMatch | null = matches.find((m) => m.id === chosen) ?? matches[0] ?? null;
  const totals = stats?.totals;
  const [mine, theirs] = featured ? featured.score.split(':') : ['', ''];
  const leaders: [string, string][] = [
    [`${totals?.matches ?? '—'} ${t('matches').toLowerCase()}`, t('season_progress')],
    [`${totals?.wins ?? '—'} ${t('wins').toLowerCase()}`, totals && totals.matches ? Math.round((totals.wins / totals.matches) * 100) + ' %' : ''],
    [card ? num2(card.profile.value) : '—', card ? t('rating_place', { place: card.place, of: card.of }) : t('rating')],
  ];

  return (
    <div className="hidden min-h-full bg-shell-page md:block" data-testid="home-desktop">

      {/* Без полей ✳ (14.12.2026, просьба владельца продукта): части — от края до края. */}
      <section className="flex min-w-0 flex-col">
        {/* Светлая, без подложки и обёртки ✳ (14.12.2026, просьба владельца продукта): части образца — прямо на странице. */}
        <div className="flex flex-col" data-testid="home-panel">
          {matches.length > 0 && (
            <div className="grid grid-cols-4 divide-x divide-shell-line border-b border-shell-line">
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
            <div data-testid="home-desktop-featured">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-6 px-10 pt-10 pb-4">
                <Crest p={me} />
                <span className="flex flex-col items-center gap-2">
                  <span className="rounded-full bg-qtt-blue px-3 py-0.5 text-[11px] font-semibold text-white">{t('final')}</span>
                  <span className="font-[family-name:var(--font-jersey)] text-[96px] leading-none tabular-nums">
                    {mine} - {theirs}
                  </span>
                  <span className="max-w-[18rem] text-center text-[11.5px] leading-snug text-neutral-500">
                    {featured.tournamentName}
                    <br />
                    {dayMonth(featured.date)} · {t('rating')} {signed2(featured.delta)}
                  </span>
                </span>
                <Crest p={featured.opponent} />
              </div>
              <div className="flex justify-end gap-2 px-6 pb-5">
                {featured.tournamentId && (
                  <Link href={tournamentHref(featured.tournamentId)} className="rounded-full bg-qtt-blue px-4 py-1.5 text-[12px] font-semibold text-white hover:brightness-110" data-testid="home-featured-tournament">
                    {t('tournament')}
                  </Link>
                )}
                <Link href="/player/played" className="rounded-full border border-shell-line px-4 py-1.5 text-[12px] font-semibold hover:bg-shell-side-hover">
                  {t('all_matches')}
                </Link>
              </div>
            </div>
          )}

          <div className="grid grid-cols-[minmax(0,0.8fr)_repeat(3,minmax(0,1fr))] items-center divide-x divide-shell-line border-y border-shell-line py-4" data-testid="home-panel-season">
            <span className="flex flex-col px-5">
              <span className="text-[16px] font-bold">{t('my_season')}</span>
              <Link href="/player/profile/rating" className="text-[12px] text-brand-600 hover:underline dark:text-brand-400">
                {t('view_all')}
              </Link>
            </span>
            {leaders.map(([value, sub]) => (
              <span key={value + sub} className="flex items-center gap-3 px-5">
                <Face p={me} className="size-10 ring-2 ring-shell-line" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[14px] font-semibold">{value}</span>
                  <span className="truncate text-[11px] text-neutral-500">{sub}</span>
                </span>
              </span>
            ))}
          </div>

          {news.length > 0 && (
            <div className="grid grid-cols-5 gap-4 pt-5 pb-6" data-testid="home-panel-news">
              {news.map((n) => (
                <Link key={n.slug} href={`/news/${n.slug}`} className="group flex min-w-0 flex-col gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element -- обложка из хранилища */}
                  <img src={n.cover!} alt="" className="aspect-[16/10] w-full rounded-lg object-cover" />
                  <span className="text-[10.5px] text-neutral-500">
                    {t('news_item')} · {dayMonth(n.publishedOn)}
                  </span>
                  <span className="line-clamp-2 text-[12.5px] leading-snug font-semibold group-hover:underline">{n.title}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
