'use client';

/* Страница турнира в кабинете спортсмена ✳ (30.11.2026, решение владельца продукта: «сделать так» —
   образец Deuce, Tennis Analytics, pinterest.com/pin/35254809579435495). Светлый фон, белые карточки с
   большим скруглением, один акцент — фирменный, плотно: без вложенных рамок и лишних полей (user: «слишком
   много отступов»).

   - Сверху — название, даты и место и вкладки страницы «Обзор · Расписание · Участники» ✳ (30.11.2026,
     решение владельца продукта). «Обзор» — фото зала (`/tournament/hall.webp`) с матовой карточкой у нижнего
     края, как «Live match» у образца, — мой ближайший матч, когда он есть; заявка — полосой внизу экрана
     (`SelfApplicationBar` в `PlayerTournamentView`; user: «убрать» её с фото). Рядом — «Турнир», как
     «Tournament State» образца: показатели строками, у участников и сыгранных матчей — полоса.
   - «Расписание» — по образцу планировщика (pinterest.com/pin/1108378158347957438): дни капсулами, «Все · Мои»,
     «Утро · День · Вечер», матчи карточками на линии времени (без времени — по кругам). Мои матчи подсвечены.
   - «Участники» — состав с рейтингом и местом.

   Данные — опубликованная версия, как у гостя (`/api/site/competitions/<id>/`, `server/site/competition.ts`):
   несыгранные матчи видны, когда главный судья отправил расписание. HeroUI + Tailwind. */

import { Chip, Spinner } from '@heroui/react';
import { CalendarDays, ChevronLeft, Layers, MapPin, Medal, Moon, Sun, Sunrise, Swords, Trophy, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { SideCard } from '@/shared/ui/SideCard';
import { placeholderFigure } from '@/shared/lib/figure';
import { PlayerCard, PlayerFigure } from '@/shared/ui/PlayerCard';
import { MatchCallBanner } from '@/features/match-call';
import { DISCIPLINE_LABEL, DISCIPLINE_SIDES, EventSwitch, tournamentPhoto, FORMAT_LABEL, LEVEL_LABEL, useCompetition, type CompetitionMatch, type TournamentSummary } from '@/entities/tournament';

const CARD = 'rounded-[18px] glass';

const day = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' });
const time = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const range = (from: string | null, to: string | null) => {
  if (!from) return 'Даты уточняются';
  const a = new Date(from), b = to ? new Date(to) : null;
  const f = (d: Date, y: boolean) => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', ...(y ? { year: 'numeric' } : {}) });
  return !b || b.toDateString() === a.toDateString() ? f(a, true) : `${f(a, false)} — ${f(b, true)}`;
};
const initials = (name: string | null) => (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const matchesWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'матч' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'матча' : 'матчей');

function Face({ name, mine, size = 'size-9' }: { name: string | null; mine?: boolean; size?: string }) {
  return (
    <span className={size + ' flex shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ' + (mine ? 'bg-brand-600 text-white' : 'bg-neutral-100 text-neutral-600')}>
      {initials(name)}
    </span>
  );
}

/** Матч на линии времени, как задача у образца: слева время и стол, под ними — линия к следующему; справа —
 *  «Фамилия — Фамилия», круг и стол, значки игроков и состояние (счёт или «Скоро»). */
function MatchRow({ m, me, last }: { m: CompetitionMatch; me: string; last: boolean }) {
  const mine1 = m.player1Id === me, mine2 = m.player2Id === me;
  const mine = mine1 || mine2;
  const surname = (n: string | null) => (n ?? 'Определится').split(' ')[0];
  return (
    <li className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3" data-testid="player-schedule-match" data-mine={mine || undefined} data-finished={m.finished || undefined}>
      <div className="flex flex-col items-center pt-3">
        <span className="text-[15px] leading-none font-semibold tabular-nums text-neutral-900">{m.at ? time(m.at) : '—'}</span>
        {m.table && <span className="mt-1 text-[11px] text-neutral-500">стол {m.table}</span>}
        {!last && <span className="mt-2 w-px flex-1 bg-neutral-200" />}
      </div>
      <div className={'mb-2 flex flex-col gap-2 rounded-[20px] bg-shell-page px-4 py-3 shadow-[0_1px_2px_rgb(16_24_40_/_.06),0_6px_16px_-10px_rgb(16_24_40_/_.15)] ' + (mine ? 'ring-1 ring-brand-300' : '')}>
        <div className="min-w-0">
          <p className={'m-0 truncate text-[15px] font-semibold ' + (mine ? 'text-brand-700' : 'text-neutral-900')}>
            {surname(m.player1)} — {surname(m.player2)}
          </p>
          {(m.label || mine) && <p className="m-0 truncate text-[12.5px] text-neutral-500">{[m.label, mine && 'мой матч'].filter(Boolean).join(' · ')}</p>}
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="flex">
            <Face name={m.player1} mine={mine1} size="size-7" />
            <span className="-ml-2 rounded-full ring-2 ring-white">
              <Face name={m.player2} mine={mine2} size="size-7" />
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
function Schedule({ matches, me }: { matches: CompetitionMatch[]; me: string }) {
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
      <p className={CARD + ' m-0 py-10 text-center text-[13px] text-neutral-500'} data-testid="player-schedule-empty">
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
        <p className={CARD + ' m-0 py-10 text-center text-[13px] text-neutral-500'}>{only === 'mine' ? 'Моих матчей нет' : 'В этот день матчей нет'}</p>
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
                <MatchRow key={m.key} m={m} me={me} last={i === s.items.length - 1} />
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

function Stat({ label, value, share }: { label: string; value: ReactNode; share?: number }) {
  return (
    <div className="flex flex-col gap-1.5 border-b border-neutral-100 py-2 last:border-b-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] text-neutral-500">{label}</span>
        <span className="text-right text-[13.5px] font-semibold text-neutral-900">{value}</span>
      </div>
      {share !== undefined && (
        <span className="h-1.5 overflow-hidden rounded-full bg-neutral-100">
          <span className="block h-full rounded-full bg-brand-600" style={{ width: `${Math.round(Math.min(1, share) * 100)}%` }} />
        </span>
      )}
    </div>
  );
}

type Tab = 'overview' | 'schedule' | 'players';

/** Сведение-плитка ряда под заголовком (как «4 Beds · 5 Baths» образца-шторки). */
function Fact({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1 rounded-[16px] border border-neutral-200 px-1.5 py-2.5 text-center" title={label}>
      <span className="text-neutral-500">{icon}</span>
      <span className="w-full truncate text-[12.5px] text-neutral-800">{value}</span>
    </div>
  );
}

// Сведения плиток — одним коротким словом (user: «слишком много текста»); полные — в подсказке.
const FORMAT_SHORT: Record<string, string> = { single_elimination: 'До одного поражения', groups: 'Группы', group_playoff: 'Группы и плей-офф', pools: 'Подгруппы и финал', double_elimination: 'До двух поражений', manual: 'Вручную' };
const LEVEL_SHORT: Record<string, string> = { top: 'ТОП-12', republic: 'Республика', region: 'Область', amateur: 'Любители' };
const players = (n: number) => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'игрок' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'игрока' : 'игроков');

/* Вид «шторкой» ✳ (30.11.2026, решение владельца продукта: «как шторка» — pinterest.com/pin/281263939223866267):
   фото зала во всю ширину сверху, на нём — белый лист со скруглённым верхом, наезжающий на низ фото; в листе —
   название и место, ряд из четырёх плиток-сведений, мой ближайший матч, затем вкладки страницы. Главное
   действие (заявка) — полосой внизу экрана, как «Confirm Booking» образца. */
/** `onBack` — круглая кнопка «назад» на фото, слева сверху, как у образца-шторки ✳ (30.11.2026). */
export function PlayerTournament({ t, me, onBack }: { t: TournamentSummary; me: string; onBack?: () => void }) {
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
  const [tab, setTab] = useState<Tab>('overview');
  const data = c.data;
  const matches = data?.matches ?? [];
  const next = matches.find((m) => !m.finished && (m.player1Id === me || m.player2Id === me));
  const place = [data?.city || t.city, data?.venue || t.venue].filter(Boolean).join(', ');
  const people = data?.participants ?? [];
  // В паре и команде матчи идут на первого игрока ✳ (30.12.2026).
  const lead = people.find((p) => p.members.some((m) => m.id === me))?.id ?? me;
  const count = data?.participants.length ?? t.participants;
  const ages = data && (data.ageMin || data.ageMax) ? [data.ageMin && 'от ' + data.ageMin, data.ageMax && 'до ' + data.ageMax].filter(Boolean).join(' ') + ' лет' : null;
  const info: [string, string][] = (
    [
      ['Место', place || null],
      ['Регион', data?.region || null],
      ['Даты', range(data?.startsOn ?? null, data?.endsOn ?? null)],
      ['Начало', t.startsAt ? t.startsAt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : null],
      ['Разряд', DISCIPLINE_LABEL[t.discipline]],
      ['Пол', data?.sex === 'm' ? 'Мужчины' : data?.sex === 'f' ? 'Женщины' : data?.sex === 'x' ? 'Смешанный' : null],
      ['Возраст', ages],
      ['Участников', t.participantLimit ? 'до ' + t.participantLimit : null],
      ['Рейтинговый', data ? (data.isRating ? 'Да' : 'Нет') : null],
    ] as [string, string | null][]
  ).filter((row): row is [string, string] => !!row[1]);
  const tabs: [Tab, string, number | null][] = [['overview', 'О турнире', null], ['schedule', 'Расписание', matches.length], ['players', t.discipline === 'singles' ? 'Участники' : DISCIPLINE_SIDES[t.discipline], people.length]];

  return (
    <div ref={root} className="min-h-full " data-testid="player-tournament">
      {/* Фото зала во всю ширину. */}
      <div className="sticky top-0 z-0 h-[clamp(220px,40vh,400px)] overflow-hidden bg-neutral-200" data-testid="player-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={tournamentPhoto(t.id)} alt="" className="h-full w-full object-cover" style={{ transform: 'scale(calc(1 + var(--open, 0) * .12))' }} />
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-neutral-900" style={{ opacity: 'calc(var(--open, 0) * .45)' }} />
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Назад"
            className="absolute top-4 left-4 flex size-10 items-center justify-center rounded-full bg-white/90 text-neutral-800 shadow-md backdrop-blur hover:bg-shell-page max-md:top-3 max-md:left-3"
            data-testid="player-back"
          >
            <ChevronLeft size={20} />
          </button>
        )}
        <div className="absolute top-4 right-4 flex flex-wrap justify-end gap-1.5 max-md:top-3 max-md:right-3">
          {data?.kind && <Chip size="sm" className="bg-white/85 backdrop-blur">{data.kind}</Chip>}
          {data?.isRating && <Chip size="sm" className="bg-white/85 backdrop-blur">Рейтинговый</Chip>}
        </div>

          {/* Вкладки страницы — «пилюлями» над верхним краем листа, поверх фото ✳ (30.11.2026, решение владельца
              продукта); при прокрутке лист с ними уходит вверх и они остаются у верха экрана. */}
          <nav className="absolute inset-x-4 bottom-12 z-10 mx-auto flex max-w-[560px] gap-1.5 overflow-x-auto rounded-full glass p-1 [scrollbar-width:none] max-md:inset-x-3" aria-label="Разделы турнира">
            {tabs.map(([id, label, n]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-current={tab === id || undefined}
                className={
                  'flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-[14px] font-medium whitespace-nowrap transition-colors max-sm:px-2 max-sm:text-[13px] ' +
                  (tab === id ? 'bg-yellow-400 text-sky-950 shadow-sm' : 'text-neutral-600 hover:text-neutral-900')
                }
                data-testid={'player-tab-' + id}
              >
                {label}
                {n !== null && n > 0 && <span className={'text-[11px] max-sm:hidden ' + (tab === id ? 'text-sky-950/70' : 'text-neutral-400')}>{n}</span>}
              </button>
            ))}
          </nav>
      </div>

      {/* Лист, наезжающий на фото. */}
      <div className="relative z-10 -mt-8 bg-shell-page shadow-[0_-10px_30px_-20px_rgb(16_24_40_/_.35)]" style={{ borderRadius: 'calc((1 - var(--open, 0)) * 28px) calc((1 - var(--open, 0)) * 28px) 0 0' }} data-testid="player-sheet">
        <div className="mx-auto flex max-w-[980px] flex-col gap-4 px-6 pt-5 pb-8 max-md:px-4">
          {c.error && <p className="text-[13px] text-red-600">{c.error}</p>}
          {/* В «О турнире» разряд — под названием турнира. */}
          {tab !== 'overview' && <EventSwitch t={t} />}

          {tab === 'overview' && (
            // Общие сведения ✳ (30.11.2026, user: «общие сведения — место, время и т. д.» вместо показателей).
            <div className="flex flex-col gap-4" data-testid="player-tournament-info">
              {/* Название, даты и плитки — в «О турнире» ✳ (30.11.2026, решение владельца продукта). */}
            <header className="flex flex-col gap-1">
              <h1 className="m-0 text-[26px] leading-tight font-semibold tracking-tight max-md:text-[20px]">{t.name}</h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[13px] text-neutral-500">
                {place && (
                  <span className="flex items-center gap-1.5">
                    <MapPin size={14} /> {place}
                  </span>
                )}
                <span className="flex items-center gap-1.5">
                  <CalendarDays size={14} /> {range(data?.startsOn ?? null, data?.endsOn ?? null)}
                </span>
              </div>
            </header>
            <EventSwitch t={t} />

            <div className="grid grid-cols-4 gap-2 max-sm:gap-1.5">
              <Fact icon={<Users size={18} />} value={t.discipline === 'singles' ? players(count) : `${DISCIPLINE_SIDES[t.discipline]}: ${count}`} label="Участники" />
              <Fact icon={<Swords size={18} />} value={`до ${data?.gamesToWin ?? t.gamesToWin} побед`} label="Матч" />
              <Fact icon={<Layers size={18} />} value={FORMAT_SHORT[t.format] ?? '—'} label={FORMAT_LABEL[t.format] ?? 'Система'} />
              <Fact icon={<Medal size={18} />} value={LEVEL_SHORT[t.level] ?? '—'} label={LEVEL_LABEL[t.level] ?? 'Уровень'} />
            </div>

            <MatchCallBanner tournamentId={t.id} />

            {next && (
              <section className="flex items-center gap-3 rounded-[18px] bg-brand-600 px-4 py-3 text-white" data-testid="player-next-match">
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-[12px] text-white/75">Мой матч · {[next.table && 'Стол ' + next.table, next.label].filter(Boolean).join(' · ')}</p>
                  <p className="m-0 truncate text-[15px] font-semibold">
                    {next.player1 ?? 'Определится'} <span className="font-normal text-white/70">vs</span> {next.player2 ?? 'Определится'}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-shell-page px-3 py-1.5 text-[13px] font-semibold text-brand-700">{next.at ? day(next.at) + ', ' + time(next.at) : 'Скоро'}</span>
              </section>
            )}
              <div className={CARD + ' px-4 py-1'}>
                {info.map(([label, value]) => (
                  <Stat key={label} label={label} value={value} />
                ))}
              </div>
              {data?.description && <p className="m-0 text-[14px] leading-relaxed whitespace-pre-line text-neutral-700">{data.description}</p>}
            </div>
          )}

          {tab === 'schedule' && (!data ? <Spinner className="m-auto self-center" /> : <Schedule matches={matches} me={lead} />)}

          {tab === 'players' &&
            (!data ? (
              <Spinner className="m-auto self-center" />
            ) : !people.length ? (
              <p className={CARD + ' m-0 py-10 text-center text-[13px] text-neutral-500'}>Участников пока нет</p>
            ) : (
              // Карточками, как состав у тренера ✳ (30.11.2026, решение владельца продукта; `PlayerCard`, общий с
          // `RosterBoard`): фигура, место контурной цифрой, фамилия и имя, регион, сведения.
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
            ))}
        </div>
      </div>
    </div>
  );
}
