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
   - «Расписание» — как «Match Schedule»: «Предстоящие · Сыгранные», день — заголовком-плашкой с числом
     матчей, под ним матчи отдельными карточками: время, стол и состояние | игрок | vs или счёт | игрок | круг.
     Мои матчи подсвечены.
   - «Участники» — состав с рейтингом и местом.

   Данные — опубликованная версия, как у гостя (`/api/site/competitions/<id>/`, `server/site/competition.ts`):
   несыгранные матчи видны, когда главный судья отправил расписание. HeroUI + Tailwind. */

import { Chip, Spinner } from '@heroui/react';
import { CalendarDays, ChevronLeft, Layers, MapPin, Medal, Swords, Users } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';

import { FORMAT_LABEL, LEVEL_LABEL, useCompetition, type CompetitionMatch, type TournamentSummary } from '@/entities/tournament';

const CARD = 'rounded-[18px] bg-neutral-50';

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

/** Игрок матча: значок и фамилия с именем под ним (две строки — длинные ФИО не ломают ряд). */
function Player({ name, mine }: { name: string | null; mine: boolean }) {
  const [last, ...rest] = (name ?? 'Определится').split(' ');
  return (
    <span className="flex min-w-0 flex-col items-center gap-1 text-center">
      <Face name={name} mine={mine} />
      <span className={'w-full truncate text-[12px] leading-tight ' + (mine ? 'font-semibold text-neutral-900' : 'text-neutral-700')}>
        {last}
        {rest.length > 0 && <span className="block truncate text-[11px] text-neutral-500">{rest.join(' ')}</span>}
      </span>
    </span>
  );
}

function MatchRow({ m, me }: { m: CompetitionMatch; me: string }) {
  const mine1 = m.player1Id === me, mine2 = m.player2Id === me;
  const mine = mine1 || mine2;
  return (
    <li
      className={
        CARD +
        ' grid grid-cols-[4.25rem_minmax(0,1fr)_3rem_minmax(0,1fr)_5.5rem] items-center gap-2 px-3 py-2.5 max-md:grid-cols-[3.75rem_minmax(0,1fr)_2.5rem_minmax(0,1fr)] max-md:gap-1.5 max-md:px-2.5' +
        (mine ? ' ring-1 ring-brand-300' : '')
      }
      data-testid="player-schedule-match"
      data-mine={mine || undefined}
    >
      <span className="flex flex-col items-start gap-0.5">
        <span className="text-[14px] font-semibold tabular-nums text-neutral-900">{m.at ? time(m.at) : '—'}</span>
        {m.table && <span className="text-[11px] text-neutral-500">Стол {m.table}</span>}
        <span className={'rounded-full px-1.5 text-[10px] leading-4 font-medium ' + (m.finished ? 'bg-neutral-100 text-neutral-600' : 'bg-brand-600 text-white')}>
          {m.finished ? (m.walkover ? 'Неявка' : 'Сыгран') : 'Скоро'}
        </span>
      </span>
      <Player name={m.player1} mine={mine1} />
      <span className="text-center">
        {m.finished ? (
          <span className="text-[16px] font-semibold tabular-nums text-neutral-900">
            <span className={m.winner === 1 ? '' : 'text-neutral-400'}>{m.score1 ?? '–'}</span>
            <span className="text-neutral-300">:</span>
            <span className={m.winner === 2 ? '' : 'text-neutral-400'}>{m.score2 ?? '–'}</span>
          </span>
        ) : (
          <span className="text-[12px] font-medium text-neutral-400">vs</span>
        )}
      </span>
      <Player name={m.player2} mine={mine2} />
      {m.label && <span className="text-right text-[11px] leading-tight text-neutral-500 max-md:hidden">{m.label}</span>}
    </li>
  );
}

function Schedule({ matches, me }: { matches: CompetitionMatch[]; me: string }) {
  const upcoming = matches.filter((m) => !m.finished);
  const played = matches.filter((m) => m.finished);
  const [tab, setTab] = useState<'upcoming' | 'played'>(upcoming.length || !played.length ? 'upcoming' : 'played');
  const list = useMemo(() => (tab === 'upcoming' ? upcoming : [...played].reverse()), [tab, upcoming, played]);
  const days = useMemo(() => {
    const out: { key: string; title: string; items: CompetitionMatch[] }[] = [];
    for (const m of list) {
      const key = m.at ? m.at.slice(0, 10) : 'none';
      let d = out.find((x) => x.key === key);
      if (!d) out.push((d = { key, title: m.at ? day(m.at) : 'Время уточняется', items: [] }));
      d.items.push(m);
    }
    return out;
  }, [list]);
  const seg: [typeof tab, string, number][] = [['upcoming', 'Предстоящие', upcoming.length], ['played', 'Сыгранные', played.length]];
  return (
    <section className="flex flex-col gap-3" data-testid="player-schedule">
      {/* «Upcoming · Completed» образца — переключатель видов. */}
      <div className="flex gap-1 self-start rounded-full bg-neutral-100 p-1" role="group" aria-label="Матчи">
        {seg.map(([id, label, n]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-pressed={tab === id}
            className={'flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium ' + (tab === id ? 'bg-brand-600 text-white' : 'text-neutral-600 hover:text-neutral-900')}
            data-testid={'player-schedule-tab-' + id}
          >
            {label}
            <span className={'text-[11px] ' + (tab === id ? 'text-white/80' : 'text-neutral-400')}>{n}</span>
          </button>
        ))}
      </div>
      {!list.length ? (
        <p className={CARD + ' m-0 py-10 text-center text-[13px] text-neutral-500'} data-testid="player-schedule-empty">
          {tab === 'upcoming' ? 'Расписания пока нет' : 'Сыгранных матчей нет'}
        </p>
      ) : (
        days.map((d) => (
          <div key={d.key} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between px-1 pt-1">
              <span className="text-[14px] font-semibold text-neutral-800 first-letter:uppercase">{d.title}</span>
              <span className="text-[12px] text-neutral-500">
                {d.items.length} {matchesWord(d.items.length)}
              </span>
            </div>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {d.items.map((m) => (
                <MatchRow key={m.key} m={m} me={me} />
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
const FORMAT_SHORT: Record<string, string> = { single_elimination: 'Плей-офф', group_playoff: 'Группы', manual: 'Вручную' };
const LEVEL_SHORT: Record<string, string> = { top: 'ТОП-12', republic: 'Республика', region: 'Область', amateur: 'Любители' };
const players = (n: number) => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'игрок' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'игрока' : 'игроков');

/* Вид «шторкой» ✳ (30.11.2026, решение владельца продукта: «как шторка» — pinterest.com/pin/281263939223866267):
   фото зала во всю ширину сверху, на нём — белый лист со скруглённым верхом, наезжающий на низ фото; в листе —
   название и место, ряд из четырёх плиток-сведений, мой ближайший матч, затем вкладки страницы. Главное
   действие (заявка) — полосой внизу экрана, как «Confirm Booking» образца. */
/** `onBack` — круглая кнопка «назад» на фото, слева сверху, как у образца-шторки ✳ (30.11.2026). */
export function PlayerTournament({ t, me, onBack }: { t: TournamentSummary; me: string; onBack?: () => void }) {
  const c = useCompetition(t.id);
  const [tab, setTab] = useState<Tab>('overview');
  const data = c.data;
  const matches = data?.matches ?? [];
  const done = matches.filter((m) => m.finished).length;
  const next = matches.find((m) => !m.finished && (m.player1Id === me || m.player2Id === me));
  const place = [data?.city || t.city, data?.venue || t.venue].filter(Boolean).join(', ');
  const people = data?.participants ?? [];
  const count = data?.participants.length ?? t.participants;
  const tabs: [Tab, string, number | null][] = [['overview', 'О турнире', null], ['schedule', 'Расписание', matches.length], ['players', 'Участники', people.length]];

  return (
    <div className="min-h-full bg-white" data-testid="player-tournament">
      {/* Фото зала во всю ширину. */}
      <div className="relative h-[clamp(220px,40vh,400px)] overflow-hidden bg-neutral-200" data-testid="player-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/tournament/hall.webp" alt="" className="h-full w-full object-cover" />
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Назад"
            className="absolute top-4 left-4 flex size-10 items-center justify-center rounded-full bg-white/90 text-neutral-800 shadow-md backdrop-blur hover:bg-white max-md:top-3 max-md:left-3"
            data-testid="player-back"
          >
            <ChevronLeft size={20} />
          </button>
        )}
        <div className="absolute top-4 right-4 flex flex-wrap justify-end gap-1.5 max-md:top-3 max-md:right-3">
          {data?.kind && <Chip size="sm" className="bg-white/85 backdrop-blur">{data.kind}</Chip>}
          {data?.isRating && <Chip size="sm" className="bg-white/85 backdrop-blur">Рейтинговый</Chip>}
        </div>
      </div>

      {/* Лист, наезжающий на фото. */}
      <div className="relative z-10 -mt-8 rounded-t-[28px] bg-white shadow-[0_-10px_30px_-20px_rgb(16_24_40_/_.35)]" data-testid="player-sheet">
        <div className="mx-auto flex max-w-[980px] flex-col gap-4 px-6 pt-5 pb-8 max-md:px-4">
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

          <div className="grid grid-cols-4 gap-2 max-sm:gap-1.5">
            <Fact icon={<Users size={18} />} value={players(count)} label="Участники" />
            <Fact icon={<Swords size={18} />} value={`до ${data?.gamesToWin ?? t.gamesToWin} побед`} label="Матч" />
            <Fact icon={<Layers size={18} />} value={FORMAT_SHORT[t.format] ?? '—'} label={FORMAT_LABEL[t.format] ?? 'Система'} />
            <Fact icon={<Medal size={18} />} value={LEVEL_SHORT[t.level] ?? '—'} label={LEVEL_LABEL[t.level] ?? 'Уровень'} />
          </div>

          {next && (
            <section className="flex items-center gap-3 rounded-[18px] bg-brand-600 px-4 py-3 text-white" data-testid="player-next-match">
              <div className="min-w-0 flex-1">
                <p className="m-0 text-[12px] text-white/75">Мой матч · {[next.table && 'Стол ' + next.table, next.label].filter(Boolean).join(' · ')}</p>
                <p className="m-0 truncate text-[15px] font-semibold">
                  {next.player1 ?? 'Определится'} <span className="font-normal text-white/70">vs</span> {next.player2 ?? 'Определится'}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold text-brand-700">{next.at ? day(next.at) + ', ' + time(next.at) : 'Скоро'}</span>
            </section>
          )}

          <nav className="flex gap-5 overflow-x-auto border-b border-neutral-200" aria-label="Разделы турнира">
            {tabs.map(([id, label, n]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-current={tab === id || undefined}
                className={'-mb-px flex h-10 shrink-0 items-center gap-1.5 border-b-2 text-[14.5px] font-medium ' + (tab === id ? 'border-brand-600 text-neutral-900' : 'border-transparent text-neutral-500 hover:text-neutral-800')}
                data-testid={'player-tab-' + id}
              >
                {label}
                {n !== null && n > 0 && <span className="rounded-full bg-neutral-100 px-1.5 text-[11px] leading-4 text-neutral-600">{n}</span>}
              </button>
            ))}
          </nav>

          {c.error && <p className="text-[13px] text-red-600">{c.error}</p>}

          {tab === 'overview' && (
            <div className="flex flex-col gap-4" data-testid="player-tournament-state">
              {data?.description && <p className="m-0 text-[14px] leading-relaxed whitespace-pre-line text-neutral-700">{data.description}</p>}
              <div className={CARD + ' px-4 py-2'}>
                <Stat label="Участники" value={count + (t.participantLimit ? ' из ' + t.participantLimit : '')} share={t.participantLimit ? count / t.participantLimit : undefined} />
                <Stat label="Сыграно матчей" value={matches.length ? `${done} из ${matches.length}` : '—'} share={matches.length ? done / matches.length : undefined} />
                {data?.applicants.length ? <Stat label="Заявку подаёт" value={data.applicants.join(', ')} /> : null}
              </div>
            </div>
          )}

          {tab === 'schedule' && (!data ? <Spinner className="m-auto" /> : <Schedule matches={matches} me={me} />)}

          {tab === 'players' &&
            (!data ? (
              <Spinner className="m-auto" />
            ) : !people.length ? (
              <p className={CARD + ' m-0 py-10 text-center text-[13px] text-neutral-500'}>Участников пока нет</p>
            ) : (
              <ul className="m-0 grid list-none gap-1.5 p-0 md:grid-cols-2" data-testid="player-participants">
                {people.map((p) => (
                  <li key={p.id} className={CARD + ' flex items-center gap-3 px-3 py-2' + (p.id === me ? ' ring-1 ring-brand-300' : '')}>
                    <Face name={p.name} mine={p.id === me} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium text-neutral-900">{p.name}</span>
                      <span className="block truncate text-[12px] text-neutral-500">{[p.region, p.birthYear].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="text-right text-[13px] font-semibold tabular-nums text-neutral-800">{p.place ? p.place + ' место' : p.rating ?? '—'}</span>
                  </li>
                ))}
              </ul>
            ))}
        </div>
      </div>
    </div>
  );
}
