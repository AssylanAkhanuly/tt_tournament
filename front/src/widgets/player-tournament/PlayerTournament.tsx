'use client';

/* Турнир в кабинете спортсмена ✳ (30.11.2026, образец — Deuce; ✳ 31.12.2026, просьба владельца продукта: «вместо вкладок —
   меню, как в профиле; расписание, результаты, сетка, информация — отдельными страницами»).

   - `PlayerTournament` — фото, название с датой и местом, вызов на стол и меню разделов строками, как в профиле
     (`AccountLinks`); заявка — полосой внизу (`SelfApplicationBar` в `PlayerTournamentView`).
   - `PlayerTournamentPart` — один раздел своей страницей: `/player/tournaments/<id>/<раздел>` (`TOURNAMENT_PARTS`).
     «Расписание» — дни капсулами, «Все · Мои», «Утро · День · Вечер», матчи на линии времени. «Результаты» — итоговые
     места, а пока их нет — сыгранные матчи.

   Данные — опубликованная версия, как у гостя (`/api/site/competitions/<id>/`, `server/site/competition.ts`):
   несыгранные матчи видны, когда главный судья отправил расписание. HeroUI + Tailwind. */

import { Chip, Spinner } from '@heroui/react';
import { CalendarDays, ChevronLeft, Info, Moon, Network, Sun, Sunrise, Trophy, Users } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { PersonAvatar } from '@/shared/ui/PersonAvatar';
import { SideCard } from '@/shared/ui/SideCard';
import { placeholderFigure } from '@/shared/lib/figure';
import { PlayerCard, PlayerFigure } from '@/shared/ui/PlayerCard';
import { MatchCallBanner } from '@/features/match-call';
import { AccountLinks } from '@/widgets/app-shell';
import { SiteBracket } from '@/widgets/bracket/SiteBracket';
import { poolChoices, poolsOf } from '@/entities/bracket/sections';
import { DISCIPLINE_LABEL, DISCIPLINE_SIDES, EventSwitch, tournamentPhoto, FORMAT_LABEL, LEVEL_LABEL, useCompetition, type Competition, type CompetitionMatch, type TournamentSummary } from '@/entities/tournament';

/* На телефоне обёрток нет — строки прямо на странице, между ними черта ✳ 31.12.2026 (просьба владельца продукта). */
const CARD = 'md:rounded-3xl md:bg-(--glass-fill) md:px-4 md:py-1 md:shadow-[var(--glass-shadow)]';
const LINE = 'border-sky-950/12';

const day = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' });
const time = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const range = (from: string | null, to: string | null) => {
  if (!from) return 'Даты уточняются';
  const a = new Date(from), b = to ? new Date(to) : null;
  const f = (d: Date, y: boolean) => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', ...(y ? { year: 'numeric' } : {}) });
  return !b || b.toDateString() === a.toDateString() ? f(a, true) : `${f(a, false)} — ${f(b, true)}`;
};
const matchesWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'матч' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'матча' : 'матчей');

type SexOf = (id: string | null) => string | undefined;

/** Матч на линии времени, как задача у образца: слева время и стол, под ними — линия к следующему; справа —
 *  «Фамилия — Фамилия», круг и стол, значки игроков и состояние (счёт или «Скоро»). */
function MatchRow({ m, me, last, sexOf }: { m: CompetitionMatch; me: string; last: boolean; sexOf: SexOf }) {
  const mine1 = m.player1Id === me, mine2 = m.player2Id === me;
  const mine = mine1 || mine2;
  const surname = (n: string | null) => (n ?? 'Определится').split(' ')[0];
  return (
    <li className={'grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3 max-md:border-b max-md:last:border-b-0 ' + LINE} data-testid="player-schedule-match" data-mine={mine || undefined} data-finished={m.finished || undefined}>
      <div className="flex flex-col items-center pt-3">
        <span className="text-[15px] leading-none font-semibold tabular-nums text-neutral-900">{m.at ? time(m.at) : '—'}</span>
        {m.table && <span className="mt-1 text-[11px] text-neutral-500">стол {m.table}</span>}
        {!last && <span className="mt-2 w-px flex-1 bg-neutral-200 max-md:hidden" />}
      </div>
      <div className={'flex flex-col gap-2 py-3 md:mb-2 md:rounded-[20px] md:bg-shell-page md:px-4 md:shadow-[0_1px_2px_rgb(16_24_40_/_.06),0_6px_16px_-10px_rgb(16_24_40_/_.15)] ' + (mine ? 'md:ring-1 md:ring-brand-300' : '')}>
        <div className="min-w-0">
          <p className={'m-0 truncate text-[15px] font-semibold ' + (mine ? 'text-brand-700' : 'text-neutral-900')}>
            {surname(m.player1)} — {surname(m.player2)}
          </p>
          {(m.label || mine) && <p className="m-0 truncate text-[12.5px] text-neutral-500">{[m.label, mine && 'мой матч'].filter(Boolean).join(' · ')}</p>}
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="flex">
            <PersonAvatar name={m.player1 ?? ''} id={m.player1Id ?? undefined} sex={sexOf(m.player1Id)} />
            <span className="-ml-2 rounded-full ring-2 ring-white">
              <PersonAvatar name={m.player2 ?? ''} id={m.player2Id ?? undefined} sex={sexOf(m.player2Id)} />
            </span>
          </span>
          {m.finished ? (
            <span className="flex items-center gap-1.5 rounded-full bg-neutral-100 px-3 py-1 text-[12.5px] font-semibold tabular-nums text-neutral-800">
              {m.walkover ? 'Неявка' : `${m.score1 ?? '–'} : ${m.score2 ?? '–'}`}
            </span>
          ) : (
            <span className="rounded-full bg-brand-600 px-3 py-1 text-[12.5px] font-medium text-white">Скоро</span>
          )}
        </div>
      </div>
    </li>
  );
}

const PART: [string, ReactNode, (h: number) => boolean][] = [
  ['Утро', <Sunrise key="s" size={15} />, (h) => h < 12],
  ['День', <Sun key="d" size={15} />, (h) => h >= 12 && h < 17],
  ['Вечер', <Moon key="m" size={15} />, (h) => h >= 17],
];

/** Расписание по образцу планировщика ✳ (30.11.2026, решение владельца продукта; pinterest.com/pin/
 *  1108378158347957438): дни турнира — капсулами (день недели и число, выбранный — тёмный), отбор «Все · Мои»,
 *  внутри дня — «Утро · День · Вечер», матчи — карточками на линии времени. У матчей без времени (протокол, сетка без
 *  расписания) капсул нет — разделы по кругам. */
function Schedule({ matches, me, sexOf }: { matches: CompetitionMatch[]; me: string; sexOf: SexOf }) {
  const [only, setOnly] = useState<'all' | 'mine'>('all');
  const days = useMemo(() => [...new Set(matches.filter((m) => m.at).map((m) => m.at!.slice(0, 10)))].sort(), [matches]);
  const today = new Date().toISOString().slice(0, 10);
  const [picked, setPicked] = useState<string | null>(null);
  const dayKey = picked ?? (days.includes(today) ? today : days[0] ?? null);
  const list = matches.filter((m) => (only === 'all' || m.player1Id === me || m.player2Id === me) && (!dayKey || !m.at || m.at.slice(0, 10) === dayKey));
  const timed = list.filter((m) => m.at);
  const sections: { key: string; title: string; icon: ReactNode; items: CompetitionMatch[] }[] = [];
  for (const [title, icon, test] of PART) {
    const items = timed.filter((m) => test(new Date(m.at!).getHours()));
    if (items.length) sections.push({ key: title, title, icon, items });
  }
  for (const m of list.filter((x) => !x.at)) {
    const title = m.label || 'Матчи';
    let s = sections.find((x) => x.key === 'r' + title);
    if (!s) sections.push((s = { key: 'r' + title, title, icon: <Trophy size={15} />, items: [] }));
    s.items.push(m);
  }
  const mineCount = matches.filter((m) => m.player1Id === me || m.player2Id === me).length;

  if (!matches.length) {
    return (
      <p className="m-0 py-10 text-center text-[14px] text-neutral-500" data-testid="player-schedule-empty">
        Расписания пока нет
      </p>
    );
  }
  return (
    <section className="flex flex-col gap-4" data-testid="player-schedule">
      {days.length > 0 && (
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Дни турнира">
          {days.map((d) => {
            const date = new Date(d + 'T00:00:00');
            const on = d === dayKey;
            return (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setPicked(d)}
                className={'flex h-[88px] w-14 shrink-0 flex-col items-center justify-center gap-2 rounded-full ' + (on ? 'bg-neutral-900 text-white' : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200')}
                data-testid="player-schedule-day"
              >
                <span className="text-[11.5px] first-letter:uppercase">{date.toLocaleDateString('ru-RU', { weekday: 'short' })}</span>
                <span className="text-[18px] leading-none font-semibold tabular-nums">{date.getDate()}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="flex gap-2" role="group" aria-label="Чьи матчи">
        {(
          [
            ['all', 'Все', matches.length],
            ['mine', 'Мои', mineCount],
          ] as const
        ).map(([id, label, n]) => (
          <button
            key={id}
            type="button"
            onClick={() => setOnly(id)}
            aria-pressed={only === id}
            className={'flex h-9 items-center gap-1.5 rounded-full border px-4 text-[13.5px] font-medium ' + (only === id ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-200 bg-shell-page text-neutral-700 hover:border-neutral-300')}
            data-testid={'player-schedule-only-' + id}
          >
            {label}
            <span className={'text-[11px] ' + (only === id ? 'text-white/70' : 'text-neutral-400')}>{n}</span>
          </button>
        ))}
      </div>
      {!sections.length ? (
        <p className="m-0 py-10 text-center text-[14px] text-neutral-500">{only === 'mine' ? 'Моих матчей нет' : 'В этот день матчей нет'}</p>
      ) : (
        sections.map((s) => (
          <div key={s.key} className="flex flex-col gap-2" data-testid="player-schedule-group">
            <div className="flex items-center justify-between px-0.5">
              <span className="flex items-center gap-2 text-[14px] font-semibold text-neutral-800">
                <span className="text-neutral-500">{s.icon}</span>
                {s.title}
              </span>
              <span className="text-[12px] text-neutral-500">
                {dayKey === today && s.key.length < 7 ? 'Сегодня · ' : ''}
                {s.items.length} {matchesWord(s.items.length)}
              </span>
            </div>
            <ul className="m-0 flex list-none flex-col p-0">
              {s.items.map((m, i) => (
                <MatchRow key={m.key} m={m} me={me} last={i === s.items.length - 1} sexOf={sexOf} />
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className={'flex items-baseline justify-between gap-4 border-b py-3.5 last:border-b-0 ' + LINE} data-testid="player-fact">
      <dt className="shrink-0 text-[14px] text-neutral-500">{label}</dt>
      <dd className="m-0 text-right text-[14.5px] font-medium text-neutral-900">{value}</dd>
    </div>
  );
}

/** Таблицы групп ✳ 31.12.2026: своя строка выделена цветом. */
function GroupTables({ groups, me }: { groups: Competition['groups']; me: string }) {
  return (
    <div className="grid gap-3 md:grid-cols-2" data-testid="player-groups">
      {groups.map((g) => (
        <div key={g.name} className={CARD + ' self-start'} data-testid="player-group">
          <table className="w-full table-fixed border-collapse text-[14.5px]">
            <thead>
              <tr className="text-[13px] text-neutral-500">
                <th className="py-2 text-left text-[16px] font-semibold text-neutral-900">Группа {g.name}</th>
                <th className="w-9 py-2 text-center font-medium" title="Победы">В</th>
                <th className="w-9 py-2 text-center font-medium" title="Поражения">П</th>
                <th className="w-9 py-2 text-center font-medium" title="Очки">О</th>
              </tr>
            </thead>
            <tbody>
              {g.rows.map((r, i) => (
                <tr key={r.id} className={'border-t ' + LINE + ' ' + (r.id === me ? 'font-semibold text-brand-700' : 'text-neutral-900')} data-mine={r.id === me || undefined}>
                  <td className="truncate py-3">
                    <span className="mr-2 inline-block w-5 text-neutral-500 tabular-nums">{i + 1}</span>
                    {r.name}
                  </td>
                  <td className="py-3 text-center tabular-nums">{r.wins}</td>
                  <td className="py-3 text-center tabular-nums">{r.losses}</td>
                  <td className="py-3 text-center font-semibold tabular-nums">{r.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

export const TOURNAMENT_PARTS = ['info', 'schedule', 'results', 'bracket', 'players'] as const;
export type TournamentPart = (typeof TOURNAMENT_PARTS)[number];

export const partLabel = (t: TournamentSummary, part: TournamentPart) =>
  ({
    info: 'Информация',
    schedule: 'Расписание',
    results: 'Результаты',
    bracket: t.format === 'groups' ? 'Группы' : 'Сетка',
    players: t.discipline === 'singles' ? 'Участники' : DISCIPLINE_SIDES[t.discipline],
  })[part];
const PART_ICON: Record<TournamentPart, ReactNode> = { info: <Info />, schedule: <CalendarDays />, results: <Trophy />, bracket: <Network />, players: <Users /> };

/** Страница турнира: фото, на нём — лист с названием и меню разделов. `onBack` — круглая «назад» на фото. */
export function PlayerTournament({ t, href, onBack }: { t: TournamentSummary; href: string; onBack?: () => void }) {
  const c = useCompetition(t.id);
  const root = useRef<HTMLDivElement>(null);
  // Лист «раскрывается» при прокрутке ✳ (30.11.2026, решение владельца продукта): доля пути листа к верху —
  // `--open` на странице; фото под ним приближается и темнеет, скругление листа уходит.
  useEffect(() => {
    const el = root.current, scroller = el?.parentElement;
    const hero = el?.querySelector<HTMLElement>('[data-testid="player-hero"]');
    if (!el || !scroller || !hero) return;
    let raf = 0;
    const paint = () => {
      raf = 0;
      el.style.setProperty('--open', String(Math.min(1, Math.max(0, scroller.scrollTop / Math.max(1, hero.offsetHeight - 32)))));
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(paint); };
    paint();
    scroller.addEventListener('scroll', ask, { passive: true });
    return () => { cancelAnimationFrame(raf); scroller.removeEventListener('scroll', ask); };
  }, []);
  const data = c.data;
  // «Подгруппы и финал» ✳ 31.12.2026 (просьба владельца продукта): «Сетка» не ведёт на страницу, а сдвигает меню к списку
  // «Финал · Подгруппа 1 · …». Открытый список — в адресе (`?menu=bracket`): «назад» со страницы сетки возвращает к нему.
  const pools = data && poolsOf(data.sections).length ? poolChoices(data.sections) : [];
  const sub = useSearchParams().get('menu') === 'bracket' && pools.length > 0;
  const open = (on: boolean) => window.history.replaceState(null, '', on ? href + '?menu=bracket' : href);
  const place = [data?.city || t.city, data?.venue || t.venue].filter(Boolean).join(', ');

  return (
    <div ref={root} className="min-h-full" data-testid="player-tournament">
      {/* Фото зала во всю ширину. */}
      <div className="sticky top-0 z-0 h-[clamp(220px,40vh,400px)] overflow-hidden bg-neutral-200" data-testid="player-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={tournamentPhoto(t.id)} alt="" className="h-full w-full object-cover" style={{ transform: 'scale(calc(1 + var(--open, 0) * .12))' }} />
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-neutral-900" style={{ opacity: 'calc(var(--open, 0) * .45)' }} />
        {/* Название, даты и место — на снимке, над листом ✳ 31.12.2026 (просьба владельца продукта); шторка снизу — чтобы белое читалось. */}
        <header className="absolute inset-x-0 bottom-0 bg-linear-to-t from-sky-950/90 via-sky-950/60 to-transparent pt-20 pb-12" data-testid="tournament-about">
          <div className="mx-auto max-w-[640px] px-4">
            <h1 className="m-0 text-[30px] leading-tight font-semibold tracking-tight text-white max-md:text-[22px]">{t.name}</h1>
            <p className="m-0 mt-1 min-h-5 text-[14px] text-white/85">{[data && range(data.startsOn, data.endsOn), place].filter(Boolean).join(' · ')}</p>
          </div>
        </header>
        {onBack && (
          <button
            type="button"
            onClick={sub ? () => open(false) : onBack}
            aria-label="Назад"
            className="absolute top-4 left-4 flex size-10 items-center justify-center rounded-full bg-white/90 text-neutral-800 shadow-md backdrop-blur hover:bg-shell-page max-md:top-3 max-md:left-3"
            data-testid="player-back"
          >
            <ChevronLeft size={20} />
          </button>
        )}
        <div className="absolute top-4 right-4 flex flex-wrap justify-end gap-1.5 max-md:top-3 max-md:right-3">
          {data?.kind && <Chip size="sm" className="bg-white/85 backdrop-blur">{data.kind}</Chip>}
        </div>
      </div>

      {/* Лист, наезжающий на фото. */}
      <div className="relative z-10 -mt-8 bg-shell-page" style={{ borderRadius: 'calc((1 - var(--open, 0)) * 28px) calc((1 - var(--open, 0)) * 28px) 0 0' }} data-testid="player-sheet">
        <div className="mx-auto flex max-w-[640px] flex-col gap-4 pt-5 pb-8">
          <div className="flex flex-col gap-3 px-4 empty:hidden">
            <EventSwitch t={t} />
            {c.error && <p className="m-0 text-[13px] text-red-600">{c.error}</p>}
            <MatchCallBanner tournamentId={t.id} />
          </div>
          <div className="overflow-x-clip">
            <div className={'flex w-[200%] items-start transition-transform duration-300 ease-out motion-reduce:transition-none ' + (sub ? '-translate-x-1/2' : '')}>
              <div className="w-1/2" inert={sub} data-testid="tournament-menu">
                <AccountLinks
                  items={TOURNAMENT_PARTS.map((part) => ({
                    label: partLabel(t, part), href: `${href}/${part}`, icon: PART_ICON[part],
                    onPress: part === 'bracket' && pools.length ? () => open(true) : undefined,
                  }))}
                />
              </div>
              <div className="w-1/2" inert={!sub} data-testid="tournament-pools">
                <AccountLinks items={pools.map((p) => ({ label: p.label, href: `${href}/bracket?pool=${p.id}`, icon: p.id === 'final' ? <Trophy /> : <Network /> }))} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const Empty = ({ children }: { children: string }) => (
  <p className="m-0 py-10 text-center text-[14px] text-neutral-500" data-testid="player-part-empty">
    {children}
  </p>
);

/** Раздел турнира своей страницей. */
export function PlayerTournamentPart({ t, me, part, pool }: { t: TournamentSummary; me: string; part: TournamentPart; pool?: string }) {
  const c = useCompetition(t.id);
  return (
    <div className="mx-auto flex max-w-[980px] flex-col gap-4 px-4 pt-2 pb-8 md:px-6" data-testid="player-tournament-part" data-part={part}>
      <EventSwitch t={t} />
      {c.error ? <p className="m-0 text-[13px] text-red-600">{c.error}</p> : !c.data ? <Spinner className="m-auto self-center" /> : <PartBody t={t} data={c.data} me={me} part={part} pool={pool} />}
    </div>
  );
}

function PartBody({ t, data, me, part, pool }: { t: TournamentSummary; data: Competition; me: string; part: TournamentPart; pool?: string }) {
  const people = data.participants;
  // В паре и команде матчи идут на первого игрока ✳ (30.12.2026).
  const lead = people.find((p) => p.members.some((m) => m.id === me))?.id ?? me;
  const sexOf: SexOf = (id) => people.find((p) => p.id === id)?.sex;
  if (part === 'info') return <InfoList t={t} data={data} />;
  if (part === 'schedule')
    return (
      <>
        <MatchCallBanner tournamentId={t.id} />
        <Schedule matches={data.matches} me={lead} sexOf={sexOf} />
      </>
    );
  if (part === 'results') {
    if (data.placings.length) return <Placings rows={data.placings} me={lead} />;
    const played = data.matches.filter((m) => m.finished);
    return played.length ? <Schedule matches={played} me={lead} sexOf={sexOf} /> : <Empty>Результатов пока нет</Empty>;
  }
  if (part === 'bracket') {
    const drawn = data.bracket.length > 0 || data.sections.length > 0;
    if (!data.groups.length && !drawn) return <Empty>{t.format === 'groups' ? 'Групп пока нет' : 'Сетки пока нет'}</Empty>;
    return (
      <div className="flex flex-col gap-8" data-testid="player-bracket">
        {data.groups.length > 0 && <GroupTables groups={data.groups} me={lead} />}
        {drawn && <SiteBracket matches={data.bracket} groups={[]} sections={data.sections} pool={pool} />}
      </div>
    );
  }
  if (!people.length) return <Empty>Участников пока нет</Empty>;
  // Карточками, как состав у тренера ✳ (30.11.2026, решение владельца продукта; `PlayerCard`, общий с `RosterBoard`).
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="player-participants">
      {people.map((p) => {
        if (p.members.length) return <SideCard key={p.id} title={p.name.startsWith('«') ? p.name : ''} members={p.members} rating={p.rating} on={p.id === lead} testId="player-participant" />;
        const [surname, ...rest] = p.name.split(/\s+/);
        return (
          <PlayerCard
            key={p.id}
            figure={<PlayerFigure src={placeholderFigure(p.id, p.sex)} />}
            place={p.place}
            surname={surname}
            rest={rest.join(' ')}
            region={p.region}
            facts={[
              { label: 'Рейтинг', value: p.rating ?? '—' },
              { label: 'Год рождения', value: p.birthYear ?? '—' },
            ]}
            selected={p.id === me}
            onPress={() => {}}
            testId="player-participant"
            data={{ name: p.name }}
          />
        );
      })}
    </div>
  );
}

function InfoList({ t, data }: { t: TournamentSummary; data: Competition }) {
  const place = [data?.city || t.city, data?.venue || t.venue].filter(Boolean).join(', ');
  const count = data.participants.length;
  const ages = data && (data.ageMin || data.ageMax) ? [data.ageMin && 'от ' + data.ageMin, data.ageMax && 'до ' + data.ageMax].filter(Boolean).join(' ') + ' лет' : null;
  const info: [string, string][] = (
    [
      ['Место', place || null],
      ['Регион', data?.region && data.region !== data.city ? data.region : null],
      ['Даты', range(data?.startsOn ?? null, data?.endsOn ?? null)],
      ['Начало', t.startsAt ? t.startsAt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : null],
      ['Разряд', DISCIPLINE_LABEL[t.discipline]],
      ['Пол', data?.sex === 'm' ? 'Мужчины' : data?.sex === 'f' ? 'Женщины' : data?.sex === 'x' ? 'Смешанный' : null],
      ['Возраст', ages],
      ['Система', FORMAT_LABEL[t.format] ?? null],
      ['Матч', `до ${data?.gamesToWin ?? t.gamesToWin} побед`],
      [t.discipline === 'singles' ? 'Участники' : DISCIPLINE_SIDES[t.discipline], t.participantLimit ? `${count} из ${t.participantLimit}` : String(count)],
      ['Уровень', LEVEL_LABEL[t.level] ?? null],
      ['Рейтинговый', data ? (data.isRating ? 'Да' : 'Нет') : null],
    ] as [string, string | null][]
  ).filter((row): row is [string, string] => !!row[1]);
  return (
    <>
      <dl className={CARD + ' m-0'}>
        {info.map(([label, value]) => (
          <Row key={label} label={label} value={value} />
        ))}
      </dl>
      {data.description && <p className="m-0 px-1 text-[14px] leading-relaxed whitespace-pre-line text-neutral-700">{data.description}</p>}
    </>
  );
}

/** Итоговые места: место, игрок с регионом, победы и поражения; своя строка — цветом. */
function Placings({ rows, me }: { rows: Competition['placings']; me: string }) {
  const wl = rows.some((r) => r.wins || r.losses);
  return (
    <ol className={CARD + ' m-0 list-none p-0'} data-testid="player-placings">
      {rows.map((r) => (
        <li key={r.place + r.id} className={'flex items-center gap-3 border-t py-3 first:border-t-0 ' + LINE + ' ' + (r.id === me ? 'text-brand-700' : 'text-neutral-900')} data-testid="player-placing" data-place={r.place} data-mine={r.id === me || undefined}>
          <span className="w-7 shrink-0 text-[17px] font-semibold tabular-nums">{r.place}</span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className={'truncate text-[15px] ' + (r.id === me ? 'font-semibold' : 'font-medium')}>{r.name}</span>
            {r.region && <span className="truncate text-[12.5px] text-neutral-500">{r.region}</span>}
          </span>
          {wl && <span className="shrink-0 text-[14px] text-neutral-600 tabular-nums" title="Победы и поражения">{r.wins}–{r.losses}</span>}
        </li>
      ))}
    </ol>
  );
}
