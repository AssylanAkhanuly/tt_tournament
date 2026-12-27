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

   Данные — снимок расписания (`useSchedule`), тот же, что у «Матчей» и «Дня»;
   экран перечитывает его раз в 15 секунд, пока открыт — счёт идёт со столов. */

import { Button, Chip, Spinner, ToggleButton, ToggleButtonGroup } from '@heroui/react';
import { LayoutGrid, List, Megaphone, Pencil } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { PageFooter } from '@/shared/ui/PageFooter';
import { useSchedule, type Schedule, type ScheduledMatch, type SchedulePerson } from '@/entities/tournament';
import { placeholderFigure } from '@/shared/lib/figure';
import { shortName } from '@/shared/lib/name';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';

import { CallDialog } from './CallDialog';
import { CorrectScoreDialog } from './CorrectScoreDialog';
import { groupTone } from './groupTone';
import { opensScore } from './opensScore';
import { ProtocolClose } from './ProtocolDrawer';

const NUM = 'font-[family-name:var(--font-jersey)] font-extrabold tracking-tighter tabular-nums leading-none';
const REFRESH_MS = 15_000;
/** Карточек столов на странице ✳ (23.11.2026). */
const PAGE = 20;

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
  return (
    <div className={'flex min-w-0 flex-1 items-center gap-3 px-4 @max-md:gap-1 @max-md:px-2 ' + (align === 'right' ? 'flex-row-reverse' : '')}>
      {/* Игрок — без подложки ✳ (23.11.2026, решение владельца продукта): аватар и фамилия с тенью текста. */}
      <span
        className={
          'flex min-w-0 items-center gap-2 [text-shadow:0_1px_3px_var(--color-brand-950),0_0_8px_var(--color-brand-950)] @max-md:flex-col @max-md:gap-1 ' +
          (align === 'right' ? '@md:flex-row-reverse' : '')
        }
      >
        <Face p={p} />
        <span className="max-w-[76px] min-w-0 truncate text-[12px] font-semibold text-white @max-md:text-[10.5px] @md:max-w-none" title={p.name}>
          {shortName(p.name)}
        </span>
      </span>
      <span className="flex-1" />
      {score !== null && <span className={NUM + ' text-[28px] ' + (lead ? 'text-white' : 'text-white/60')}>{score}</span>}
    </div>
  );
}

/** Столешница. `onOpen` есть — это кнопка «Внести счёт», обведена персиковой рамкой ✳ (27.12.2026, просьба владельца
 *  продукта); нет — просто рисунок. */
const TABLETOP =
  'relative block aspect-[2.2/1] w-full overflow-hidden rounded-lg border-0 p-0 text-left font-[inherit] bg-[linear-gradient(160deg,var(--color-qtt-blue),var(--color-brand-700))] shadow-[0_8px_20px_color-mix(in_srgb,var(--color-brand-900)_22%,transparent)]';
function Tabletop({ label, onOpen, children }: { label: string; onOpen?: () => void; children: React.ReactNode }) {
  if (!onOpen) return <div className={TABLETOP}>{children}</div>;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onOpen}
      className={TABLETOP + ' cursor-pointer ring-3 ring-qtt-peach ring-offset-2 ring-offset-(--bg) transition hover:ring-5 hover:brightness-110 focus-visible:ring-5 focus-visible:outline-none'}
      data-testid="table-score"
    >
      {children}
    </button>
  );
}

function TableCard({ table, m, s, onCall, onScore }: { table: number; m: ScheduledMatch | null; s: Schedule; onCall: (m: ScheduledMatch) => void; onScore: (m: ScheduledMatch) => void }) {
  const isLive = !!m && live(m);
  // Вызов пары ✳ (09.12.2026, flows/06 Э6.6): у несыгранного матча — «Вызвать»; у вызванного кнопка — значком «Вызвать
  // ещё раз». Жёлтых чипа и подписи у вызванной пары нет (решение владельца продукта 09.12.2026).
  const called = !!m && !isLive && !!m.calledAt;
  const shown = isLive ? [m!.score1 ?? 0, m!.score2 ?? 0] : [null, null];
  return (
    <article className="@container flex min-w-0 flex-col gap-1.5" data-testid="table-card" data-table={table} data-state={isLive ? 'live' : m ? 'next' : 'free'}>
      <header className="flex min-w-0 items-center gap-2 overflow-hidden px-1 whitespace-nowrap">
        <span className="shrink-0 text-[13px] font-semibold">Стол {table}</span>
        {m && <span className={'shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ' + groupTone(s.groups, m.group).chip}>{m.groupName}</span>}
        {m?.round ? <span className="min-w-0 truncate text-[12px] text-neutral-500">круг {m.round}</span> : null}
        <span className="ml-auto shrink-0">
          {isLive ? (
            <Chip size="sm" color="success" variant="soft">идёт</Chip>
          ) : m ? (
            <Chip size="sm" variant="soft">в {hhmm(m.scheduledAt)}</Chip>
          ) : (
            <Chip size="sm" variant="soft">свободен</Chip>
          )}
        </span>
      </header>

      {/* Столешница: кромка, средняя линия вдоль, сетка поперёк. */}
      <Tabletop label="Внести счёт" onOpen={m && opensScore(s, m) ? () => onScore(m) : undefined}>
        <div aria-hidden className="absolute inset-2 rounded-sm border-2 border-white/85" />
        <div aria-hidden className="absolute inset-x-2 top-1/2 h-px -translate-y-1/2 bg-white/60" />
        <div aria-hidden className="absolute inset-y-0 left-1/2 w-1.5 -translate-x-1/2 bg-[repeating-linear-gradient(0deg,color-mix(in_srgb,white_85%,transparent)_0_2px,transparent_2px_5px)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-brand-950)_40%,transparent)]" />
        {m ? (
          <div className="absolute inset-0 flex items-center">
            <Side p={m.player1} score={shown[0]} lead={(shown[0] ?? 0) > (shown[1] ?? 0)} align="left" />
            <span className="w-3 shrink-0" />
            <Side p={m.player2} score={shown[1]} lead={(shown[1] ?? 0) > (shown[0] ?? 0)} align="right" />
          </div>
        ) : (
          <p className="absolute inset-0 m-0 flex items-center justify-center text-[13px] text-white/70">Матчей нет</p>
        )}
      </Tabletop>

      {/* Судья — сбоку стола у сетки. */}
      <div className="flex min-h-7 items-center justify-center gap-1.5 text-[12px]" data-testid="table-referee">
        {m?.referee ? (
          <>
            <PersonAvatar name={m.referee.name} src={m.referee.avatar} id={m.referee.id} />
            <span className="truncate text-neutral-700">{shortName(m.referee.name)}</span>
            <span className="text-neutral-400">судья</span>
          </>
        ) : m && !s.noTableReferees ? (
          <span className="text-neutral-400">судья не назначен</span>
        ) : null}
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
      </div>
    </article>
  );
}

// ── панели справа ────────────────────────────────────────────────────────────

function Panel({ title, testId, children }: { title: string; testId: string; children: React.ReactNode }) {
  return (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-3xl glass" data-testid={testId}>
      {/* Высота — как у полосы поиска слева (61 px с чертой): черты под заголовками сходятся в одну линию. */}
      <h2 className="m-0 flex h-[61px] shrink-0 items-center border-b border-neutral-200 px-4 text-[14px] font-semibold">{title}</h2>
      <div className="min-h-0 flex-1 md:overflow-y-auto">{children}</div>
    </section>
  );
}

function Row({ m, right }: { m: ScheduledMatch; right: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 border-b border-neutral-100 px-4 py-2.5 text-[13px]">
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{shortName(m.player1.name)}</div>
        <div className="truncate font-medium">{shortName(m.player2.name)}</div>
      </div>
      {right}
    </li>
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
  { id: 'table', label: 'Стол', sortValue: (r) => r.table, render: (r) => <span className="font-semibold">Стол {r.table}</span> },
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
  const params = useSearchParams();
  const router = useRouter();
  const asTable = params.get('view') === 'table';
  // «Внести счёт» — щелчком по столу ✳ (27.12.2026), «Исправить счёт» ✳ (30.11.2026) — общее окно с «Расписанием», с основанием (`CorrectScoreDialog`).
  const [fixing, setFixing] = useState<ScheduledMatch | null>(null);
  const [calling, setCalling] = useState<ScheduledMatch | null>(null);
  // Вид — в адресе (`?view=table`): переживает перезагрузку и ссылку.
  function setView(v: string) {
    const next = new URLSearchParams(params.toString());
    if (v === 'table') next.set('view', 'table');
    else next.delete('view');
    const qs = next.toString();
    router.replace(qs ? '?' + qs : '?', { scroll: false });
  }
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
    <div className="h-full min-h-0 overflow-y-auto md:grid md:grid-cols-[4fr_1fr] md:overflow-hidden md:bg-transparent" data-testid="tables-board">
      {/* Один заголовок на оба вида ✳ (23.11.2026, решение владельца продукта):
          поиск и справа переключатель «Карточки · Таблица»; страницы — те же. */}
      <div className="flex min-h-0 flex-col pt-[var(--page-top,0px)] max-md:min-h-[60vh] [&_[data-testid=tables-table]]:bg-transparent">
        <DataTable
          ariaLabel="Столы"
          testId="tables-table"
          rows={tables.map((t) => ({ table: t, m: onTable(s.matches, t) }))}
          columns={s.noTableReferees ? TABLE_COLUMNS.filter((c) => c.id !== 'referee') : TABLE_COLUMNS}
          getId={(r) => String(r.table)}
          search={{ placeholder: 'Игрок или судья', text: (r) => (r.m ? [r.m.player1.name, r.m.player2.name, r.m.referee?.name ?? ''].join(' ') : '') }}
          defaultSort={{ column: 'table', direction: 'ascending' }}
          pageSize={asTable ? 25 : PAGE}
          onRowAction={s.canEnter ? (r) => r.m && opensScore(s, r.m) && setFixing(r.m) : undefined}
          rowProps={(r) => ({ 'data-testid': 'tables-row', 'data-table': String(r.table) })}
          actions={
            <ToggleButtonGroup
              size="sm"
              aria-label="Вид"
              selectionMode="single"
              disallowEmptySelection
              selectedKeys={[asTable ? 'table' : 'cards']}
              onSelectionChange={(keys) => {
                const v = [...keys][0];
                if (v) setView(String(v));
              }}
            >
              <ToggleButton id="cards" aria-label="Карточки" data-testid="tables-view-cards">
                <LayoutGrid size={16} />
              </ToggleButton>
              <ToggleButton id="table" aria-label="Таблица" data-testid="tables-view-table">
                <List size={16} />
              </ToggleButton>
            </ToggleButtonGroup>
          }
          cards={
            asTable
              ? undefined
              : (rows) => (
                  <div className="grid min-h-full grid-cols-2 content-start gap-x-4 gap-y-5 p-5 max-md:p-4 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                    {rows.map((r) => (
                      <TableCard key={r.table} table={r.table} m={r.m} s={s} onCall={setCalling} onScore={setFixing} />
                    ))}
                  </div>
                )
          }
        />
      </div>
      <aside className="flex min-h-0 flex-col gap-3 p-3 md:pt-[calc(var(--page-top,0px)+12px)] md:grid md:grid-rows-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="Ближайшие матчи" testId="tables-upcoming">
          {upcoming.length ? (
            <ul className="m-0 list-none p-0">
              {upcoming.map((m) => (
                <Row
                  key={m.id}
                  m={m}
                  right={
                    <span className="shrink-0 text-right text-[12px] text-neutral-500">
                      <span className="block font-semibold text-neutral-800 tabular-nums">{hhmm(m.scheduledAt)}</span>
                      стол {m.table ?? '—'}
                    </span>
                  }
                />
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-center text-[13px] text-neutral-500">Нет</p>
          )}
        </Panel>
        <Panel title="Последние результаты" testId="tables-results">
          {results.length ? (
            <ul className="m-0 list-none border-t border-neutral-200 p-0 [&>li:first-child]:border-t-0">
              {results.map((m) => (
                <Row
                  key={m.id}
                  m={m}
                  right={
                    <span className="flex shrink-0 items-center gap-1" data-testid="tables-result" data-match={m.id}>
                      <span className={NUM + ' text-[22px]'}>{m.isWalkover ? '+:−' : `${m.score1 ?? 0}:${m.score2 ?? 0}`}</span>
                      {s.canCorrect && !m.isWalkover && (
                        <Button
                          isIconOnly
                          size="sm"
                          variant="ghost"
                          aria-label="Исправить счёт"
                          className="rounded-full"
                          onPress={() => setFixing(m)}
                          data-testid="tables-correct"
                        >
                          <Pencil size={14} />
                        </Button>
                      )}
                    </span>
                  }
                />
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-center text-[13px] text-neutral-500">Нет</p>
          )}
        </Panel>
      </aside>
      {/* Последний матч вносят и здесь — здесь же «Отправить» и «Утвердить» протокол ✳ (27.12.2026). */}
      {s.status === 'final' && (
        <PageFooter>
          <ProtocolClose tournamentId={tournamentId} rev={s.matches.filter(finished).length} onChanged={reload} />
        </PageFooter>
      )}
      <CorrectScoreDialog tournamentId={tournamentId} match={fixing} gamesToWin={s.gamesToWin} onClose={() => setFixing(null)} onDone={reload} />
      <CallDialog tournamentId={tournamentId} match={calling} noTableReferees={s.noTableReferees} onClose={() => setCalling(null)} onCalled={reload} />
    </div>
  );
}
