'use client';

/* «Столы» ✳ (23.11.2026, решение владельца продукта): все столы турнира
   карточками — что сейчас на каждом. Экран надвое: слева (80 %) — столы, справа
   — две панели поровну: сверху «Ближайшие матчи» (ещё не начатые, по времени),
   снизу «Последние результаты» (завершённые, последние по времени — первыми).

   Карточка стола нарисована столом для настольного тенниса: синяя
   столешница с белой кромкой, продольной средней линией и сеткой поперёк. На
   половинах — игроки идущего матча (иначе ближайшего на этом столе): аватар,
   фамилия, счёт матча по партиям; сбоку у сетки — судья стола, как он и сидит.
   Стол без матчей — «свободен».

   Вид ✳ (23.11.2026): карточки по 20 на страницу, мелкие — до пяти в ряд, или
   таблица (`?view=table`). Оба вида — общий `DataTable` (у карточек — его вид
   `cards`): один заголовок с поиском и переключателем вида справа, те же страницы.
   Каркас экрана и карточки — `TablesFrame`, общий с туром Лиги ✳ (30.12.2026).

   Данные — снимок расписания (`useSchedule`), тот же, что у «Матчей» и «Дня»;
   экран перечитывает его раз в 15 секунд, пока открыт — счёт идёт со столов. */

import { Button, Chip, Spinner } from '@heroui/react';
import { Megaphone, Pencil } from 'lucide-react';
import { useEffect, useState } from 'react';

import { PageFooter } from '@/shared/ui/PageFooter';
import { useSchedule, type Schedule, type ScheduledMatch, type SchedulePerson } from '@/entities/tournament';
import { placeholderFigure } from '@/shared/lib/figure';
import { shortName } from '@/shared/lib/name';
import type { DataColumn } from '@/shared/ui/DataTable';

import { CallDialog } from './CallDialog';
import { CorrectScoreDialog } from './CorrectScoreDialog';
import { groupTone } from './groupTone';
import { opensScore } from './opensScore';
import { ProtocolClose } from './ProtocolDrawer';
import { NUM } from './TableParts';
import { PanelRow, RowTime, TableCardFrame, TableJudgeName, TableSide, TablesFrame } from './TablesFrame';

const REFRESH_MS = 15_000;

const hhmm = (d: Date | null) => (d ? d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '—');
const byTime = (a: ScheduledMatch, b: ScheduledMatch) => (a.scheduledAt?.getTime() ?? 0) - (b.scheduledAt?.getTime() ?? 0);
const finished = (m: ScheduledMatch) => m.status === 'finished';
const live = (m: ScheduledMatch) => m.status === 'in_progress';

/** Что показать на столе: идущий матч, иначе ближайший несыгранный. */
function onTable(matches: ScheduledMatch[], table: number): ScheduledMatch | null {
  const here = matches.filter((m) => m.table === table).sort(byTime);
  return here.find(live) ?? here.find((m) => !finished(m)) ?? null;
}

// ── карточка стола ───────────────────────────────────────────────────────────

/** Лицо игрока: снимок, иначе лицо заглушки-фигуры на персиковом — как в
    составе сборной и на табло судьи стола. */
function Face({ p }: { p: SchedulePerson }) {
  return (
    <span className="block size-8 shrink-0 overflow-hidden rounded-full bg-qtt-peach ring-2 ring-white/80" data-photo={p.avatar ? 'yes' : 'no'}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={p.avatar ?? placeholderFigure(p.id)}
        alt=""
        className={'size-full object-cover ' + (p.avatar ? '' : 'origin-top scale-[1.2] object-top')}
      />
    </span>
  );
}

function Side({ p, score, lead, align }: { p: SchedulePerson; score: number | null; lead: boolean; align: 'left' | 'right' }) {
  return <TableSide face={<Face p={p} />} name={shortName(p.name)} title={p.name} score={score} lead={lead} align={align} />;
}

function TableCard({ table, m, s, onCall, onScore }: { table: number; m: ScheduledMatch | null; s: Schedule; onCall: (m: ScheduledMatch) => void; onScore: (m: ScheduledMatch) => void }) {
  const isLive = !!m && live(m);
  // Вызов пары ✳ (09.12.2026, flows/06 Э6.6): у несыгранного матча — «Вызвать»; у вызванного кнопка — значком «Вызвать
  // ещё раз». Жёлтых чипа и подписи у вызванной пары нет (решение владельца продукта 09.12.2026).
  const called = !!m && !isLive && !!m.calledAt;
  const shown = isLive ? [m!.score1 ?? 0, m!.score2 ?? 0] : [null, null];
  return (
    <TableCardFrame
      table={table}
      state={isLive ? 'live' : m ? 'next' : 'free'}
      time={hhmm(m?.scheduledAt ?? null)}
      tag={m && <span className={'shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ' + groupTone(s.groups, m.group).chip}>{m.groupName}</span>}
      round={m?.round}
      onOpen={m && opensScore(s, m) ? () => onScore(m) : undefined}
      empty="Матчей нет"
      sides={
        m && [
          <Side key="1" p={m.player1} score={shown[0]} lead={(shown[0] ?? 0) > (shown[1] ?? 0)} align="left" />,
          <Side key="2" p={m.player2} score={shown[1]} lead={(shown[1] ?? 0) > (shown[0] ?? 0)} align="right" />,
        ]
      }
      footer={
        <>
          {m?.referee ? <TableJudgeName judge={m.referee} /> : m && !s.noTableReferees ? <span className="text-neutral-400">судья не назначен</span> : null}
          {s.canCall && m && !isLive && !finished(m) && (
            <Button
              size="sm"
              variant={called ? 'ghost' : 'secondary'}
              isIconOnly={called}
              aria-label={called ? 'Вызвать ещё раз' : 'Вызвать'}
              className={'ml-1 h-7 rounded-lg text-[12px] ' + (called ? 'w-7 min-w-7' : 'px-2')}
              onPress={() => onCall(m)}
              data-testid="table-call"
            >
              <Megaphone size={13} /> {called ? null : 'Вызвать'}
            </Button>
          )}
        </>
      }
    />
  );
}

// ── вид таблицей ─────────────────────────────────────────────────────────────

type TableRow = { table: number; m: ScheduledMatch | null };

const stateOf = (m: ScheduledMatch | null) => (!m ? 'свободен' : live(m) ? 'идёт' : 'в ' + hhmm(m.scheduledAt));

function Person({ p }: { p: SchedulePerson }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="block size-8 shrink-0 overflow-hidden rounded-full bg-qtt-peach">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.avatar ?? placeholderFigure(p.id)} alt="" className={'size-full object-cover ' + (p.avatar ? '' : 'origin-top scale-[1.2] object-top')} />
      </span>
      <span className="truncate" title={p.name}>
        {shortName(p.name)}
      </span>
    </span>
  );
}

const TABLE_COLUMNS: DataColumn<TableRow>[] = [
  { id: 'table', label: 'Стол', rowHeader: true, sortValue: (r) => r.table, render: (r) => <span className="font-semibold">Стол {r.table}</span> },
  {
    id: 'state',
    label: 'Состояние',
    sortValue: (r) => stateOf(r.m),
    render: (r) => (
      <Chip size="sm" variant="soft" color={r.m && live(r.m) ? 'success' : 'default'}>
        {stateOf(r.m)}
      </Chip>
    ),
  },
  { id: 'group', label: 'Группа', sortValue: (r) => r.m?.groupName ?? null, render: (r) => (r.m ? r.m.groupName + (r.m.round ? ' · круг ' + r.m.round : '') : '—') },
  { id: 'p1', label: 'Игрок 1', sortValue: (r) => r.m?.player1.name ?? null, render: (r) => (r.m ? <Person p={r.m.player1} /> : '—') },
  {
    id: 'score',
    label: 'Счёт',
    align: 'right',
    render: (r) => (r.m && live(r.m) ? <span className={NUM + ' text-[20px]'}>{(r.m.score1 ?? 0) + ':' + (r.m.score2 ?? 0)}</span> : '—'),
  },
  { id: 'p2', label: 'Игрок 2', sortValue: (r) => r.m?.player2.name ?? null, render: (r) => (r.m ? <Person p={r.m.player2} /> : '—') },
  { id: 'referee', label: 'Судья стола', sortValue: (r) => r.m?.referee?.name ?? null, render: (r) => (r.m?.referee ? shortName(r.m.referee.name) : '—') },
];

// ── экран ────────────────────────────────────────────────────────────────────

export function TablesBoard({ tournamentId }: { tournamentId: string }) {
  const loaded = useSchedule(tournamentId);
  const { reload } = loaded;
  // «Внести счёт» — щелчком по столу ✳ (27.12.2026), «Исправить счёт» ✳ (30.11.2026) — общее окно с «Расписанием», с основанием (`CorrectScoreDialog`).
  const [fixing, setFixing] = useState<ScheduledMatch | null>(null);
  const [calling, setCalling] = useState<ScheduledMatch | null>(null);
  useEffect(() => {
    const t = setInterval(reload, REFRESH_MS);
    return () => clearInterval(t);
  }, [reload]);

  const s = loaded.data;
  if (loaded.error && !s) return <p className="p-6 text-[13px] text-red-600">{loaded.error}</p>;
  if (!s) return <Spinner className="m-auto self-center" />;
  // По прямому адресу без расписания — подпись посередине области (вкладка «Столы» тогда неактивна ✳ 09.12.2026).
  if (s.status === 'none')
    return (
      <div className="flex h-full min-h-[60vh] w-full items-center justify-center">
        <p className="m-0 text-[14px] text-neutral-500" data-testid="tables-empty">
          Расписания пока нет
        </p>
      </div>
    );

  const used = s.matches.map((m) => m.table ?? 0);
  const count = Math.max(s.settings.tables, ...used);
  const tables = Array.from({ length: count }, (_, i) => i + 1);
  const upcoming = s.matches.filter((m) => m.status === 'pending').sort(byTime).slice(0, 12);
  const results = s.matches.filter(finished).sort(byTime).reverse().slice(0, 12);

  return (
    <TablesFrame
      rows={tables.map((t) => ({ table: t, m: onTable(s.matches, t) }))}
      columns={s.noTableReferees ? TABLE_COLUMNS.filter((c) => c.id !== 'referee') : TABLE_COLUMNS}
      search={{ placeholder: 'Игрок или судья', text: (r) => (r.m ? [r.m.player1.name, r.m.player2.name, r.m.referee?.name ?? ''].join(' ') : '') }}
      onRowAction={s.canEnter ? (r) => r.m && opensScore(s, r.m) && setFixing(r.m) : undefined}
      card={(r) => <TableCard key={r.table} table={r.table} m={r.m} s={s} onCall={setCalling} onScore={setFixing} />}
      upcoming={{
        title: 'Ближайшие матчи',
        items: upcoming.map((m) => <PanelRow key={m.id} a={shortName(m.player1.name)} b={shortName(m.player2.name)} right={<RowTime time={hhmm(m.scheduledAt)} table={m.table} />} />),
      }}
      results={{
        title: 'Последние результаты',
        items: results.map((m) => (
          <PanelRow
            key={m.id}
            a={shortName(m.player1.name)}
            b={shortName(m.player2.name)}
            right={
              <span className="flex shrink-0 items-center gap-1" data-testid="tables-result" data-match={m.id}>
                <span className={NUM + ' text-[22px]'}>{m.isWalkover ? '+:−' : `${m.score1 ?? 0}:${m.score2 ?? 0}`}</span>
                {s.canCorrect && !m.isWalkover && (
                  <Button isIconOnly size="sm" variant="ghost" aria-label="Исправить счёт" className="rounded-full" onPress={() => setFixing(m)} data-testid="tables-correct">
                    <Pencil size={14} />
                  </Button>
                )}
              </span>
            }
          />
        )),
      }}
    >
      {/* Последний матч вносят и здесь — здесь же «Отправить» и «Утвердить» протокол ✳ (27.12.2026). */}
      {s.status === 'final' && (
        <PageFooter>
          <ProtocolClose tournamentId={tournamentId} rev={s.matches.filter(finished).length} onChanged={reload} />
        </PageFooter>
      )}
      <CorrectScoreDialog tournamentId={tournamentId} match={fixing} gamesToWin={s.gamesToWin} onClose={() => setFixing(null)} onDone={reload} />
      <CallDialog tournamentId={tournamentId} match={calling} noTableReferees={s.noTableReferees} onClose={() => setCalling(null)} onCalled={reload} />
    </TablesFrame>
  );
}
