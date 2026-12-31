'use client';

/* «Столы» и «Мой стол» тура Лиги (LEAGUE.md «Счёт со стола»). «Столы» ✳ (30.12.2026, просьба владельца продукта: «как у
   обычного турнира») — тот же экран, что у турнира (`TablesFrame`): карточки или таблица столов с поиском, справа ближайшие
   встречи и последние результаты; на столе вместо игроков — команды и счёт личных встреч. «Мой стол» — крупная карточка
   судьи с «Начать встречу» и сыгранными за этим столом встречами. Щелчок по столу: судье стола — табло, тому, кто вносит
   итог, — окно счёта. Экран перечитывает тур раз в 15 секунд. */

import { Button, Chip } from '@heroui/react';
import { Play } from 'lucide-react';
import { useEffect, useState } from 'react';

import type { LeaguePerson, TeamMatch, TourDetail } from '@/entities/league';
import { NUM, PanelRow, RowTime, TableCardFrame, TableJudgeName, TableSide, TablesFrame, Tabletop } from '@/features/tournament-schedule';
import { shortName } from '@/shared/lib/name';
import type { DataColumn } from '@/shared/ui/DataTable';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';

import { MatchDialog } from './TourPage';

const REFRESH_MS = 15_000;

/** Смотрящий — судья стола: кто он и где табло встречи. */
export type TableJudge = { id: string; scoreHref: (matchId: number) => string; open: (href: string) => void };

const hhmm = (d: Date | null) => (d ? d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '—');
const dayOf = (d: Date | null) => (d ? d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) : '');
const byTime = (a: TeamMatch, b: TeamMatch) => +(a.scheduledAt ?? 0) - +(b.scheduledAt ?? 0) || (a.table ?? 0) - (b.table ?? 0);
/** Что на столе: идущая встреча, иначе ближайшая несыгранная. */
const current = (list: TeamMatch[]) => list.find((m) => m.status === 'live') ?? list.find((m) => m.status === 'pending') ?? null;

const SHADOW = '[text-shadow:0_1px_3px_var(--color-brand-950),0_0_8px_var(--color-brand-950)]';

function Side({ team, player, score, lead, right }: { team: string; player: LeaguePerson | null; score: number | null; lead: boolean; right?: boolean }) {
  return (
    <span className={'flex min-w-0 flex-1 flex-col gap-1.5 px-5 pb-4 text-white max-md:px-4 ' + SHADOW + (right ? ' items-end text-right' : '')}>
      {/* Место под две строки у обеих сторон: счёт стоит на одной высоте. */}
      <span className="flex min-h-10 max-w-full items-end text-[16px] leading-tight font-semibold max-md:text-[14px]" title={team}>
        <span className="line-clamp-2">{team}</span>
      </span>
      {score !== null && (
        <span className={'flex w-full min-w-0 items-center gap-2 ' + (right ? 'flex-row-reverse' : '')}>
          {player && <PersonAvatar name={player.name} src={player.avatar} id={player.id} sex={player.sex} />}
          <span className="min-w-0 flex-1 truncate text-[13px] max-md:text-[12px]">{player && shortName(player.name)}</span>
          <span className={NUM + ' text-[36px] max-md:text-[30px] ' + (lead ? 'text-white' : 'text-white/60')}>{score}</span>
        </span>
      )}
    </span>
  );
}

/** Что открывает щелчок по столу: судье этой встречи — табло, тому, кто вносит итог, — окно счёта. */
const scoreOf = (m: TeamMatch | null, judge: TableJudge | undefined, canScore: boolean, onOpen: (id: number) => void) =>
  m && judge && m.referee?.id === judge.id ? () => judge.open(judge.scoreHref(m.id)) : m && canScore ? () => onOpen(m.id) : undefined;

function MyTableCard({ table, list, judge, canScore, onOpen }: { table: number; list: TeamMatch[]; judge?: TableJudge; canScore: boolean; onOpen: (id: number) => void }) {
  const m = current(list);
  const live = m?.status === 'live';
  const played = list.filter((v) => v.status === 'finished').reverse();
  const mine = !!m && !!judge && m.referee?.id === judge.id;
  const score = scoreOf(m, judge, canScore, onOpen);
  const games = m?.live?.games ?? [];
  const won = games.filter(([a, b]) => a > b).length;
  return (
    <article className="flex min-w-0 flex-col gap-3" data-testid="league-table" data-table={table} data-state={live ? 'live' : m ? 'next' : 'free'}>
      <header className="flex items-center gap-2 px-1">
        <span className="text-[15px] font-semibold">Стол {table}</span>
        {m?.roundNumber ? <span className="text-[13px] text-neutral-600">круг {m.roundNumber}</span> : null}
        <Chip size="sm" color={live ? 'success' : 'default'} variant="soft" className="ml-auto">
          {live ? 'идёт' : m ? dayOf(m.scheduledAt) + ', ' + hhmm(m.scheduledAt) : 'свободен'}
        </Chip>
      </header>
      <Tabletop label="Внести счёт" onOpen={score}>
        {m ? (
          <span className="absolute inset-0 flex items-center">
            <Side team={m.teamA.name} player={m.live?.a ?? null} score={live ? m.rubbersA : null} lead={m.rubbersA > m.rubbersB} />
            <span className="w-3 shrink-0" />
            <Side team={m.teamB.name} player={m.live?.b ?? null} score={live ? m.rubbersB : null} lead={m.rubbersB > m.rubbersA} right />
          </span>
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-[14px] text-white/80">{list.length ? 'Все встречи сыграны' : 'Встреч нет'}</span>
        )}
        {m?.live && (
          <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-white px-3 py-0.5 text-[12px] font-semibold whitespace-nowrap text-neutral-900 tabular-nums" data-testid="league-table-rubber">
            Встреча {m.live.index + 1} · {won} : {games.length - won}
          </span>
        )}
      </Tabletop>
      {m && mine ? (
        <Button className="h-12 self-center rounded-xl px-6" onPress={score} data-testid="league-table-start">
          <Play size={18} /> {live ? 'Продолжить счёт' : 'Начать встречу'}
        </Button>
      ) : (
        m?.referee && <span className="text-center text-[13px] text-neutral-600" data-testid="league-table-referee">Судья {shortName(m.referee.name)}</span>
      )}
      {played.length > 0 && (
        <ul className="glass m-0 list-none divide-y divide-neutral-200 overflow-hidden rounded-2xl p-0" aria-label={'Сыграно за столом ' + table} data-testid="league-table-played">
          {played.map((v) => (
            <li key={v.id}>
              <button type="button" onClick={() => onOpen(v.id)} className="grid w-full cursor-pointer grid-cols-[3rem_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4 py-3 text-left text-[13px] outline-none hover:bg-neutral-50 focus-visible:bg-neutral-100" data-testid="league-table-result" data-match={v.id}>
                <span className="text-neutral-600 tabular-nums">{hhmm(v.scheduledAt)}</span>
                <span className={'truncate text-right ' + (v.winner === 'a' ? 'font-semibold' : 'text-neutral-600')}>{v.teamA.name}</span>
                <span className="text-[16px] font-semibold whitespace-nowrap tabular-nums">{v.rubbersA} : {v.rubbersB}</span>
                <span className={'truncate ' + (v.winner === 'b' ? 'font-semibold' : 'text-neutral-600')}>{v.teamB.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

// ── «Столы» — экран турнира с командами ──────────────────────────────────────

type TableRow = { table: number; m: TeamMatch | null };

const isLive = (m: TeamMatch | null) => m?.status === 'live';
const stateOf = (m: TeamMatch | null) => (!m ? 'свободен' : isLive(m) ? 'идёт' : 'в ' + hhmm(m.scheduledAt));
/** Партии идущей личной встречи со стороны A и B. */
const gamesOf = (m: TeamMatch) => {
  const g = m.live?.games ?? [];
  const won = g.filter(([a, b]) => a > b).length;
  return `${won} : ${g.length - won}`;
};

const COLUMNS: DataColumn<TableRow>[] = [
  { id: 'table', label: 'Стол', rowHeader: true, sortValue: (r) => r.table, render: (r) => <span className="font-semibold">Стол {r.table}</span> },
  {
    id: 'state',
    label: 'Состояние',
    sortValue: (r) => stateOf(r.m),
    render: (r) => (
      <Chip size="sm" variant="soft" color={isLive(r.m) ? 'success' : 'default'}>
        {stateOf(r.m)}
      </Chip>
    ),
  },
  { id: 'round', label: 'Круг', sortValue: (r) => r.m?.roundNumber ?? null, render: (r) => r.m?.roundNumber ?? '—' },
  { id: 'a', label: 'Команда 1', sortValue: (r) => r.m?.teamA.name ?? null, render: (r) => r.m?.teamA.name ?? '—' },
  { id: 'score', label: 'Счёт', align: 'right', render: (r) => (r.m && isLive(r.m) ? <span className={NUM + ' text-[20px]'}>{r.m.rubbersA + ':' + r.m.rubbersB}</span> : '—') },
  { id: 'b', label: 'Команда 2', sortValue: (r) => r.m?.teamB.name ?? null, render: (r) => r.m?.teamB.name ?? '—' },
  { id: 'referee', label: 'Судья стола', sortValue: (r) => r.m?.referee?.name ?? null, render: (r) => (r.m?.referee ? shortName(r.m.referee.name) : '—') },
];

function TableCard({ table, m, alone, onScore }: { table: number; m: TeamMatch | null; /** Тур без судей стола. */ alone: boolean; onScore?: () => void }) {
  const live = isLive(m);
  const side = (team: string, p: LeaguePerson | null, own: number, other: number, align: 'left' | 'right') => (
    <TableSide
      key={align}
      face={live && p ? <span title={p.name}><PersonAvatar name={p.name} src={p.avatar} id={p.id} sex={p.sex} /></span> : undefined}
      name={team}
      title={team}
      wrap
      score={live ? own : null}
      lead={own > other}
      align={align}
    />
  );
  return (
    <TableCardFrame
      table={table}
      state={live ? 'live' : m ? 'next' : 'free'}
      time={hhmm(m?.scheduledAt ?? null)}
      round={m?.roundNumber}
      onOpen={onScore}
      empty="Встреч нет"
      sides={m && [side(m.teamA.name, m.live?.a ?? null, m.rubbersA, m.rubbersB, 'left'), side(m.teamB.name, m.live?.b ?? null, m.rubbersB, m.rubbersA, 'right')]}
      overlay={
        m?.live && (
          <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-white px-2 text-[11px] leading-5 font-semibold whitespace-nowrap text-neutral-900 tabular-nums" title={`Личная встреча ${m.live.index + 1}`} data-testid="league-table-rubber">
            {gamesOf(m)}
          </span>
        )
      }
      footer={m && (m.referee ? <TableJudgeName judge={m.referee} /> : !alone && <span className="text-neutral-400">судья не назначен</span>)}
    />
  );
}

/** `mineOnly` — «Мой стол»: только встречи этого судьи. */
export function TourTables({ tour, judge, mineOnly, onChanged }: { tour: TourDetail; judge?: TableJudge; mineOnly?: boolean; onChanged: () => void }) {
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    const t = setInterval(onChanged, REFRESH_MS);
    return () => clearInterval(t);
  }, [onChanged]);

  const canScore = tour.protocol.canScore;
  const all = tour.matches.filter((m) => m.table !== null && (!mineOnly || m.referee?.id === judge?.id)).sort(byTime);
  if (tour.schedule.status !== 'final' || (mineOnly && !all.length))
    return (
      <div className="flex h-full min-h-[60vh] w-full items-center justify-center">
        <p className="m-0 text-[14px] text-neutral-500" data-testid="tables-empty">
          {mineOnly ? 'Встреч за столом нет' : 'Расписания пока нет'}
        </p>
      </div>
    );

  const used = [...new Set(all.map((m) => m.table!))];
  const at = (t: number) => all.filter((m) => m.table === t);
  const dialog = <MatchDialog matchId={open} canEdit={canScore} onClose={() => setOpen(null)} onSaved={onChanged} />;

  if (mineOnly)
    return (
      <div className="min-h-0 w-full flex-1 overflow-y-auto" data-testid="league-my-table">
        <div className={'grid content-start gap-6 p-6 max-md:p-4 ' + (used.length > 1 ? 'xl:grid-cols-2' : 'mx-auto max-w-xl')}>
          {used.map((t) => (
            <MyTableCard key={t} table={t} list={at(t)} judge={judge} canScore={canScore} onOpen={setOpen} />
          ))}
        </div>
        {dialog}
      </div>
    );

  const tables = Array.from({ length: Math.max(tour.schedule.tables, ...used) }, (_, i) => i + 1);
  const upcoming = all.filter((m) => m.status === 'pending').slice(0, 12);
  const results = all.filter((m) => m.status === 'finished').reverse().slice(0, 12);
  const alone = tour.schedule.noTableReferees;
  const score = (m: TeamMatch | null) => scoreOf(m, judge, canScore, setOpen);
  return (
    <TablesFrame
      rows={tables.map((t): TableRow => ({ table: t, m: current(at(t)) }))}
      columns={alone ? COLUMNS.filter((c) => c.id !== 'referee') : COLUMNS}
      search={{ placeholder: alone ? 'Команда' : 'Команда или судья', text: (r) => (r.m ? [r.m.teamA.name, r.m.teamB.name, r.m.referee?.name ?? ''].join(' ') : '') }}
      onRowAction={canScore || judge ? (r) => score(r.m)?.() : undefined}
      card={(r) => <TableCard key={r.table} table={r.table} m={r.m} alone={alone} onScore={score(r.m)} />}
      upcoming={{
        title: 'Ближайшие встречи',
        items: upcoming.map((m) => <PanelRow key={m.id} a={m.teamA.name} b={m.teamB.name} right={<RowTime time={hhmm(m.scheduledAt)} table={m.table} />} />),
      }}
      results={{
        title: 'Последние результаты',
        items: results.map((m) => (
          <PanelRow
            key={m.id}
            a={m.teamA.name}
            b={m.teamB.name}
            onOpen={() => setOpen(m.id)}
            right={<span className={NUM + ' shrink-0 text-[22px]'}>{m.rubbersA + ':' + m.rubbersB}</span>}
            data-testid="tables-result"
            data-match={m.id}
          />
        )),
      }}
    >
      {dialog}
    </TablesFrame>
  );
}
