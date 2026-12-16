'use client';

/* «Главная» спортсмена на широком экране ✳ 16.12.2026 (просьба владельца продукта: «поменять страницу целиком») — языком
   главной сайта (`shared/ui/SiteKit`), частями-контейнерами на узоре оболочки:
   - слева крупно — карточка спортсмена как «Наши игроки» главной: студийная фигура, фамилия фоном по строкам, имя узкой
     прописными, рейтинг и место золотыми цифрами, «Профиль →» золотой кнопкой и «Все матчи»;
   - справа — ближайший турнир карточкой-снимком (красная плашка даты, «Турнир →») и последний матч: «Итог», счёт, соперник;
   - ниже — четыре показателя сезона крупными золотыми цифрами;
   - «Последние матчи» — карточками лентой вбок (дата, «Итог», оба игрока со счётом, турнир и изменение рейтинга, «Турнир →»);
   - «Ближайшие турниры» — карточками-снимками лентой вбок.
   Прежний вид (образец «Season Calendar», 14.12.2026) снят. Данные — от `PlayerHome` (те же хуки, что у телефона). */

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { CardFoot, CONDENSED, GOLD_BUTTON, PHOTO_CARD, PHOTO_SHADE, Tag } from '@/shared/ui/SiteKit';
import { useTranslation } from 'react-i18next';

import { num2, signed2, type AnalyticsMatch, type PlayerAnalytics, type RatingCard } from '@/entities/rating';
import { tournamentPhoto, type TournamentSummary } from '@/entities/tournament';
import { placeholderFigure } from '@/shared/lib/figure';
import { shortName } from '@/shared/lib/name';
import { Face, type MatchPerson } from '@/shared/ui/MatchKit';

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const dayMonth = (iso: string) => Number(iso.slice(8, 10)) + ' ' + (MONTHS[Number(iso.slice(5, 7)) - 1] ?? '');

/** Колонка верхнего ряда панели — матч, как у образца: шапка с таблеткой, две строки игроков, сведения, действие. */
const BOX = 'rounded-3xl glass';

/** Слово по строкам: поровну, не больше четырёх букв в строке (как фон карточек игроков главной). */
function chunks(word: string, most = 4): string[] {
  const lines = Math.max(1, Math.ceil(word.length / most));
  const size = Math.ceil(word.length / lines);
  return Array.from({ length: lines }, (_, i) => word.slice(i * size, (i + 1) * size)).filter(Boolean);
}

/** Заголовок части — золотой узкой прописными, «Все» справа, как у главной. */
function Head({ title, href, label }: { title: string; href?: string; label?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 px-1">
      <h2 className={`${CONDENSED} m-0 text-[28px] leading-none text-yellow-400`}>{title}</h2>
      {href && label && (
        <Link href={href} className={`${CONDENSED} rounded-md border border-white/30 px-3 py-1.5 text-xs tracking-wide text-white/80 transition hover:border-yellow-400 hover:text-yellow-400`}>
          {label}
        </Link>
      )}
    </div>
  );
}

/** Карточка матча — дата, «Итог», оба игрока со счётом, турнир и рейтинг, «Турнир →». */
function MatchCard({ m, me, href }: { m: AnalyticsMatch; me: MatchPerson; href: string | null }) {
  const { t } = useTranslation();
  const [a, b] = m.score.split(':');
  const row = (p: MatchPerson | null, score: string | undefined, win: boolean) => (
    <span className="flex items-center gap-2.5">
      {p ? <Face p={p} className="size-8" /> : <span className="size-8 rounded-full bg-white/10" />}
      <span className={`${CONDENSED} min-w-0 flex-1 truncate text-[17px] ${win ? 'text-white' : 'text-white/55'}`}>{p ? shortName(p.name) : '—'}</span>
      <span className={`${CONDENSED} text-[26px] leading-none tabular-nums ${win ? 'text-yellow-400' : 'text-white/45'}`}>{score}</span>
    </span>
  );
  return (
    <div className={`flex w-72 shrink-0 snap-start flex-col gap-3 p-5 ${BOX}`} data-testid="home-panel-match">
      <span className="flex items-center justify-between">
        <span className={`${CONDENSED} text-[15px] text-white/80`}>{dayMonth(m.date)}</span>
        <Tag tone={m.won ? 'gold' : 'red'}>{t('final')}</Tag>
      </span>
      {row(me, a, m.won)}
      {row(m.opponent, b, !m.won)}
      <span className="flex flex-col gap-0.5 text-[12px] text-white/60">
        <span className="truncate">{m.tournamentName}</span>
        <span className={m.delta >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
          {t('rating')} {signed2(m.delta)}
        </span>
      </span>
      {href && (
        <Link href={href} className="mt-auto">
          <CardFoot label={t('tournament')} />
        </Link>
      )}
    </div>
  );
}

export function HomeDesktop({ me, stats, card, upcoming, tournamentHref }: {
  me: MatchPerson;
  stats: PlayerAnalytics | null;
  card: RatingCard | null;
  /** Ближайшие турниры — карточкой справа и лентой внизу. */
  upcoming: TournamentSummary[];
  tournamentHref: (id: string) => string;
}) {
  const { t } = useTranslation();
  const matches = (stats?.matches ?? []).slice(0, 12);
  const last = matches[0] ?? null;
  const next = upcoming[0] ?? null;
  const totals = stats?.totals;
  const figure = card?.profile.figure ?? null;
  const [surname = '', ...rest] = me.name.split(/\s+/);
  const winShare = totals && totals.matches ? Math.round((totals.wins / totals.matches) * 100) : null;
  const kpis: [string, string, string][] = [
    [String(totals?.matches ?? '—'), t('matches'), t('season_progress')],
    [winShare !== null ? winShare + '%' : '—', t('wins_label'), totals ? `${totals.wins} / ${totals.matches}` : ''],
    [card ? num2(card.profile.value) : '—', t('rating'), ''],
    [card ? '№' + card.place : '—', t('place_n', { place: '' }).trim() || t('rating'), card ? t('of_n', { of: card.of }) : ''],
  ];
  const [mine, theirs] = last ? last.score.split(':') : ['', ''];
  return (
    <div className="hidden min-h-full flex-col gap-3 p-3 md:flex" data-testid="home-desktop">
      <div className="grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-3" data-testid="home-panel">
        {/* Карточка спортсмена — как «Наши игроки» главной, крупно. */}
        <section className="relative isolate flex min-h-[420px] flex-col justify-end overflow-hidden rounded-3xl bg-[linear-gradient(160deg,var(--color-sky-600),var(--color-sky-900))] p-8" data-testid="home-hero">
          <span aria-hidden className={`${CONDENSED} pointer-events-none absolute top-6 right-0 -z-10 flex w-[62%] flex-col items-center gap-3 text-[150px] leading-none text-white/[0.07]`}>
            {chunks(surname.toUpperCase()).map((c, i) => (
              <span key={i}>{c}</span>
            ))}
          </span>
          {/* eslint-disable-next-line @next/next/no-img-element -- снимок из хранилища или контур из `public` */}
          <img src={figure ?? placeholderFigure(me.id, me.sex)} alt="" aria-hidden className={`absolute right-[6%] bottom-0 -z-10 h-[96%] w-auto max-w-[55%] object-contain object-bottom ${figure ? '' : 'opacity-30 brightness-0 invert'}`} />
          <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,color-mix(in_srgb,var(--color-sky-950)_70%,transparent)_0%,transparent_60%)]" />
          <span className="flex max-w-[48%] flex-col gap-4">
            <Tag>{t('my_season')}</Tag>
            <span className="flex flex-col">
              <span className={`${CONDENSED} text-[18px] leading-none text-white/80`}>{rest.join(' ')}</span>
              <span className={`${CONDENSED} text-[64px] leading-[0.9] text-white`}>{surname}</span>
            </span>
            <span className="flex gap-8">
              <span className="flex flex-col">
                <span className={`${CONDENSED} text-[56px] leading-none text-yellow-400 tabular-nums`}>{card ? num2(card.profile.value) : '—'}</span>
                <span className={`${CONDENSED} text-[13px] text-white/70`}>{t('rating')}</span>
              </span>
              {card && (
                <span className="flex flex-col">
                  <span className={`${CONDENSED} text-[56px] leading-none text-yellow-400 tabular-nums`}>№{card.place}</span>
                  <span className={`${CONDENSED} text-[13px] text-white/70`}>{t('of_n', { of: card.of })}</span>
                </span>
              )}
            </span>
            <span className="flex gap-3">
              <Link href="/player" className={GOLD_BUTTON} data-testid="home-profile">
                {t('tab_profile')} <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link href="/player/played" className={`${CONDENSED} inline-flex h-11 items-center rounded-xl border border-white/30 px-5 text-sm text-white transition hover:border-yellow-400 hover:text-yellow-400`}>
                {t('all_matches')}
              </Link>
            </span>
          </span>
        </section>

        <div className="flex min-w-0 flex-col gap-3">
          {next && (
            <Link href={tournamentHref(next.id)} className={`${PHOTO_CARD} min-h-[200px] flex-1`} data-testid="home-next">
              {/* eslint-disable-next-line @next/next/no-img-element -- снимок турнира из `public` */}
              <img src={tournamentPhoto(next.id)} alt="" className="absolute inset-0 -z-10 size-full object-cover transition duration-500 group-hover:scale-105" />
              <span aria-hidden className={PHOTO_SHADE} />
              <span className="flex flex-col gap-2">
                <Tag tone="red">{next.startsAt ? next.startsAt.getDate() + ' ' + MONTHS[next.startsAt.getMonth()] : '—'}</Tag>
                <span className={`${CONDENSED} line-clamp-2 text-2xl leading-[1.05] text-white`}>{next.name}</span>
                <span className="truncate text-[12px] text-white/70">{[next.city, t('players_n', { n: next.participants })].filter(Boolean).join(' · ')}</span>
                <CardFoot label={t('tournament')} />
              </span>
            </Link>
          )}
          {last && (
            <section className={`flex flex-col gap-3 p-5 ${BOX}`} data-testid="home-desktop-featured">
              <span className="flex items-center justify-between">
                <span className={`${CONDENSED} text-[15px] text-white/80`}>{dayMonth(last.date)}</span>
                <Tag tone={last.won ? 'gold' : 'red'}>{t('final')}</Tag>
              </span>
              <span className="flex items-center justify-between gap-3">
                <Face p={me} className="size-14 ring-2 ring-white/70" />
                <span className={`${CONDENSED} text-[52px] leading-none tabular-nums`}>
                  <span className={last.won ? 'text-yellow-400' : 'text-white'}>{mine}</span>
                  <span className="text-white/40"> : </span>
                  <span className={last.won ? 'text-white' : 'text-yellow-400'}>{theirs}</span>
                </span>
                {last.opponent ? <Face p={last.opponent} className="size-14 ring-2 ring-white/70" /> : <span className="size-14" />}
              </span>
              <span className={`${CONDENSED} flex justify-between text-[14px] text-white/80`}>
                <span className="truncate">{shortName(me.name)}</span>
                <span className="truncate">{last.opponent ? shortName(last.opponent.name) : '—'}</span>
              </span>
              <span className="truncate text-[12px] text-white/60">
                {last.tournamentName} · {t('rating')} {signed2(last.delta)}
              </span>
            </section>
          )}
        </div>
      </div>

      {/* Показатели сезона — крупными золотыми цифрами. */}
      <div className="grid grid-cols-4 gap-3" data-testid="home-panel-season">
        {kpis.map(([value, label, sub]) => (
          <div key={label} className={`flex flex-col gap-1 p-5 ${BOX}`}>
            <span className={`${CONDENSED} text-[13px] text-white/70`}>{label}</span>
            <span className={`${CONDENSED} text-[48px] leading-none text-yellow-400 tabular-nums`}>{value}</span>
            {sub && <span className="text-[12px] text-white/55">{sub}</span>}
          </div>
        ))}
      </div>

      {matches.length > 1 && (
        <section className="flex flex-col gap-3">
          <Head title={t('latest_matches')} href="/player/played" label={t('view_all')} />
          <div className="flex snap-x gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {matches.slice(1).map((m) => (
              <MatchCard key={m.id} m={m} me={me} href={m.tournamentId ? tournamentHref(m.tournamentId) : null} />
            ))}
          </div>
        </section>
      )}

      {upcoming.length > 1 && (
        <section className="flex flex-col gap-3">
          <Head title={t('upcoming_tournaments')} />
          <div className="flex snap-x gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-testid="home-panel-tournaments">
            {upcoming.slice(1).map((x) => (
              <Link key={x.id} href={tournamentHref(x.id)} className={`${PHOTO_CARD} h-72 w-60 shrink-0 snap-start`} data-testid="home-panel-tournament">
                {/* eslint-disable-next-line @next/next/no-img-element -- снимок турнира из `public` */}
                <img src={tournamentPhoto(x.id)} alt="" className="absolute inset-0 -z-10 size-full object-cover transition duration-500 group-hover:scale-105" />
                <span aria-hidden className={PHOTO_SHADE} />
                <span className="flex flex-col gap-2">
                  <Tag tone="red">{x.startsAt ? x.startsAt.getDate() + ' ' + MONTHS[x.startsAt.getMonth()] : '—'}</Tag>
                  <span className={`${CONDENSED} line-clamp-2 text-xl leading-[1.05] text-white`}>{x.name}</span>
                  <span className="truncate text-[12px] text-white/70">{[x.city, t('players_n', { n: x.participants })].filter(Boolean).join(' · ')}</span>
                  <CardFoot label={t('tournament')} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
