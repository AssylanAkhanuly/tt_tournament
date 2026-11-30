'use client';

/* «Расписание» турнира «группы + плей-офф» ✳ (30.10.2026, решение владельца
   продукта; ТЗ §4.5–4.6). Правила — на сервере (`back/tournaments/schedule.py`).

   Главный судья задаёт параметры (столов, длительность матча, игровые дни —
   дата и часы каждого, `PlayDays`) и
   формирует черновик: группы змейкой, пары по кругам, у каждого матча время,
   стол и судья стола. Черновик он правит — щелчок по матчу открывает карточку
   справа (время, стол, судья), игрока можно перенести в другую группу — и
   отправляет. Отправленное не меняется. Администратор и председатель ГСК видят
   то же без правки (`canEdit` с сервера). Три вида: «Матчи» — таблицей, «День» —
   сеткой дня по столам (`ScheduleDay`), «Группы»; выбирают их подпункты раздела
   в сайдбаре, вкладок на экране нет (решение владельца продукта). HeroUI +
   Tailwind.

   ✳ (30.11.2026) После отправки: матчи плей-офф по итогам групп — строками тех же видов (круг вместо группы);
   щелчок по сыгранному матчу — «Исправить счёт» с основанием тому, кто правит (`canCorrect`); в полосе —
   итоговый протокол (`ProtocolDrawer`). */

import { AlertDialog, Button, Chip, Drawer, NumberField } from '@heroui/react';
import { ArrowLeft, CalendarClock, PenLine, Send, SlidersHorizontal, UserCheck } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import {
  buildSchedule,
  editScheduledMatch,
  finalizeSchedule,
  setManualResults,
  submitSchedule,
  useSchedule,
  type Schedule,
  type ScheduledMatch,
  type ScheduleSettings,
} from '@/entities/tournament';
import { shortName } from '@/shared/lib/name';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { Picker } from '@/shared/ui/Picker';

import { groupTone } from './groupTone';
import { MatchPair } from './MatchPlayer';
import { MatchResult } from './MatchResult';
import { ManualResults } from './ManualResults';
import { PlayDays } from './PlayDays';
import { ScheduleDay } from './ScheduleDay';
import { ScheduleGroups } from './ScheduleGroups';
import { AlertSheet } from '@/shared/ui/ModalSheet';
import { SideContent, SideDialog } from '@/shared/ui/SidePanel';

import { CorrectScoreDialog } from './CorrectScoreDialog';
import { ProtocolDrawer } from './ProtocolDrawer';

const pad = (n: number) => String(n).padStart(2, '0');
const hm = (d: Date) => pad(d.getHours()) + ':' + pad(d.getMinutes());
const dm = (d: Date) => pad(d.getDate()) + '.' + pad(d.getMonth() + 1);

function Pick<T extends string | number>({
  label,
  value,
  options,
  onChange,
  testId,
  width = 'w-32',
}: {
  label: string;
  value: T | null;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
  testId?: string;
  width?: string;
}) {
  // Один выбор на всё приложение: на телефоне — панель снизу (`Picker`).
  return (
    <Picker
      label={label}
      value={value === null ? null : String(value)}
      options={options.map((o) => ({ id: String(o.id), label: o.label }))}
      onChange={(k) => {
        const o = options.find((x) => String(x.id) === k);
        if (o) onChange(o.id);
      }}
      className={width}
      testId={testId}
    />
  );
}

/** Строка настройки: подпись слева, поле справа. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <span className="text-[14px] font-medium">{label}</span>
      {children}
    </div>
  );
}

function Count({ label, value, onChange, min, testId }: { label: string; value: number; onChange: (v: number) => void; min: number; testId: string }) {
  return (
    <NumberField aria-label={label} value={value} onChange={(v) => !Number.isNaN(v) && onChange(v)} minValue={min} className="w-32">
      <NumberField.Group className="rounded-xl">
        <NumberField.DecrementButton />
        <NumberField.Input data-testid={testId} />
        <NumberField.IncrementButton />
      </NumberField.Group>
    </NumberField>
  );
}

/** Параметры расписания: столов и длительность матча, ниже — игровые дни
 *  отдельным разделом (дата и часы каждого дня). */
function SettingsFields({ value, onChange }: { value: ScheduleSettings; onChange: (s: ScheduleSettings) => void }) {
  return (
    <div className="flex flex-col gap-3" data-testid="schedule-settings">
      <div className="divide-y divide-neutral-100">
        <Row label="Столов">
          <Count label="Столов" value={value.tables} min={1} onChange={(tables) => onChange({ ...value, tables })} testId="schedule-tables" />
        </Row>
        <Row label="Матч, минут">
          <Count label="Матч, минут" value={value.matchMinutes} min={5} onChange={(matchMinutes) => onChange({ ...value, matchMinutes })} testId="schedule-minutes" />
        </Row>
      </div>
      <PlayDays value={value.days} onChange={(days) => onChange({ ...value, days })} />
    </div>
  );
}

/** Возможные начала матча: шагом матча в часы каждого игрового дня. */
function slotOptions(s: Schedule) {
  const minutes = (v: string) => {
    const [h, m] = v.split(':').map(Number);
    return h * 60 + m;
  };
  const out: { id: string; label: string; at: Date }[] = [];
  for (const day of s.settings.days) {
    const [y, mo, d] = day.date.split('-').map(Number);
    for (let t = minutes(day.start); t + s.settings.matchMinutes <= minutes(day.end); t += s.settings.matchMinutes) {
      const at = new Date(y, mo - 1, d, Math.floor(t / 60), t % 60);
      out.push({ id: at.toISOString(), label: dm(at) + ' ' + hm(at), at });
    }
  }
  return out;
}

/** Карточка матча справа: время, стол, судья — черновиком с «Сохранить». */
function MatchDrawer({
  schedule,
  match,
  tournamentId,
  onClose,
  onSaved,
}: {
  schedule: Schedule;
  match: ScheduledMatch | null;
  tournamentId: string;
  onClose: () => void;
  onSaved: (s: Schedule) => void;
}) {
  return (
    <Drawer.Backdrop isOpen={match !== null} onOpenChange={(open) => !open && onClose()}>
      <SideContent>
        <SideDialog className="sm:w-[28rem]" data-testid="schedule-match-drawer">
          <Drawer.CloseTrigger aria-label="Закрыть" />
          <Drawer.Header className="border-b border-neutral-200 pb-4">
            <Drawer.Heading className="text-lg font-semibold">Матч</Drawer.Heading>
          </Drawer.Header>
          {match && (
            <MatchForm key={match.id} schedule={schedule} match={match} tournamentId={tournamentId} onSaved={onSaved} onCancel={onClose} />
          )}
        </SideDialog>
      </SideContent>
    </Drawer.Backdrop>
  );
}

function MatchForm({
  schedule,
  match,
  tournamentId,
  onSaved,
  onCancel,
}: {
  schedule: Schedule;
  match: ScheduledMatch;
  tournamentId: string;
  onSaved: (s: Schedule) => void;
  onCancel: () => void;
}) {
  const [at, setAt] = useState(match.scheduledAt?.toISOString() ?? null);
  const [table, setTable] = useState(match.table);
  const [referee, setReferee] = useState(match.referee?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = at !== (match.scheduledAt?.toISOString() ?? null) || table !== match.table || referee !== (match.referee?.id ?? null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      onSaved(
        await editScheduledMatch(tournamentId, match.id, {
          scheduledAt: at ? new Date(at) : undefined,
          table: table ?? undefined,
          refereeId: referee ?? undefined,
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Drawer.Body className="flex flex-col gap-5 pt-5">
        <div data-testid="schedule-match-players">
          <p className="text-[15px] font-semibold">
            <MatchPair a={match.player1} b={match.player2} />
          </p>
          <p className="mt-0.5 text-[13px] text-neutral-500">
            Группа {match.groupName} · круг {match.round}
          </p>
        </div>
        <div className="divide-y divide-neutral-100">
          <Row label="Время">
            <Pick label="Время" value={at} options={slotOptions(schedule)} onChange={setAt} width="w-44" testId="schedule-match-time" />
          </Row>
          <Row label="Стол">
            <Pick
              label="Стол"
              value={table}
              options={Array.from({ length: schedule.settings.tables }, (_, i) => ({ id: i + 1, label: String(i + 1) }))}
              onChange={setTable}
              testId="schedule-match-table"
            />
          </Row>
          <Row label="Судья">
            <Pick
              label="Судья"
              value={referee}
              options={schedule.referees.map((r) => ({ id: r.id, label: r.name }))}
              onChange={setReferee}
              width="w-56"
              testId="schedule-match-referee"
            />
          </Row>
        </div>
        {error && (
          <p className="text-[13px] text-red-600" data-testid="schedule-match-error">
            {error}
          </p>
        )}
      </Drawer.Body>
      <Drawer.Footer className="flex justify-end gap-2">
        <Button variant="tertiary" className="rounded-xl" onPress={onCancel}>
          Отменить
        </Button>
        <Button variant="primary" className="rounded-xl" isDisabled={!changed || busy} onPress={() => void save()} data-testid="schedule-match-save">
          Сохранить
        </Button>
      </Drawer.Footer>
    </>
  );
}

/** Колонки «Матчей»; метка группы — её цветом (`groupTone`). */
const matchColumns = (groups: Schedule['groups']): DataColumn<ScheduledMatch>[] => [
  {
    id: 'time',
    label: 'Время',
    sortValue: (m) => (m.scheduledAt ? +m.scheduledAt : null),
    render: (m) => (m.scheduledAt ? dm(m.scheduledAt) + ' ' + hm(m.scheduledAt) : '—'),
  },
  { id: 'table', label: 'Стол', align: 'right', sortValue: (m) => m.table, render: (m) => m.table ?? '—' },
  {
    id: 'group',
    label: 'Группа',
    sortValue: (m) => m.groupName,
    render: (m) => (
      <span
        className={'inline-flex min-w-7 justify-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-[12px] font-semibold ' + groupTone(groups, m.group).chip}
        data-testid="schedule-match-stage"
      >
        {m.groupName}
      </span>
    ),
  },
  { id: 'round', label: 'Круг', align: 'right', sortValue: (m) => m.round, render: (m) => m.round ?? '—' },
  {
    id: 'pair',
    label: 'Матч',
    rowHeader: true,
    render: (m) => <MatchPair a={m.player1} b={m.player2} />,
  },
  {
    id: 'result',
    label: 'Счёт',
    align: 'right',
    render: (m) => <MatchResult match={m} pending={<span className="text-neutral-400">—</span>} />,
  },
  {
    id: 'referee',
    label: 'Судья стола',
    sortValue: (m) => m.referee?.name ?? null,
    render: (m) => (m.referee ? shortName(m.referee.name) : <span className="text-red-600">не назначен</span>),
  },
];

type View = 'matches' | 'day' | 'groups' | 'bracket';

export function ScheduleSection({
  tournamentId,
  playoff,
}: {
  tournamentId: string;
  /** Вид «Сетка» — карта плей-офф; рисует её виджет сетки, а не фича
   *  (фича не знает о виджетах), поэтому её передаёт страница. */
  playoff?: (s: Schedule) => ReactNode;
}) {
  const loaded = useSchedule(tournamentId);
  // Ответ правки — свежее расписание целиком; держим его поверх загруженного.
  const [fresh, setFresh] = useState<Schedule | null>(null);
  const s = fresh ?? loaded.data;
  // Вид — в адресе (`?view=day|groups`; «Матчи» — без параметра): переживает
  // перезагрузку и ссылку. Выбирают его подпункты «Расписания» в сайдбаре.
  const params = useSearchParams();
  const asked = params.get('view');
  const view: View = asked === 'day' || asked === 'groups' || asked === 'bracket' ? asked : 'matches';
  const [open, setOpen] = useState<number | null>(null);
  const [draft, setDraft] = useState<ScheduleSettings | null>(null);
  // Выбранный способ до сборки расписания: «Автоматически» ведёт к параметрам.
  const [way, setWay] = useState<'auto' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Правка сыгранного матча ✳ (30.11.2026) и счётчик перечитываний — протокол перечитывается вместе с расписанием.
  const [fixing, setFixing] = useState<ScheduledMatch | null>(null);
  const [rev, setRev] = useState(0);
  const refresh = () => {
    setFresh(null);
    loaded.reload();
    setRev((r) => r + 1);
  };
  /** Сыгранный матч (не неявка) — открыть правку; остальные щелчком не открываются. */
  const fixable = (m: ScheduledMatch) => m.status === 'finished' && !m.isWalkover;

  async function run(action: () => Promise<Schedule>) {
    setBusy(true);
    setError(null);
    try {
      setFresh(await action());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (loaded.error) return <p className="p-6 text-[13px] text-red-600">{loaded.error}</p>;
  if (!s) return null;
  const settings = draft ?? s.settings;

  // Результаты вручную ✳ (03.11.2026) — таблица матчей вместо расписания.
  if (s.status === 'none' && s.mode === 'manual') {
    return <ManualResults s={s} tournamentId={tournamentId} onChange={setFresh} />;
  }

  // Расписания ещё нет. Способ не выбран — две большие кнопки ✳ (03.11.2026):
  // «Автоматически» (расписание; собирает главный судья) и «Вручную».
  if (s.status === 'none' && !way && (s.canManual || s.canBuild)) {
    return (
      <div className="flex min-h-0 flex-1 flex-col bg-white" data-testid="schedule" data-status="none">
        {/* По центру области — и по высоте, и по ширине ✳ (03.11.2026). */}
        <div className="m-auto grid w-full max-w-2xl gap-4 p-6 max-md:p-4 sm:grid-cols-2" data-testid="results-way">
          {(
            [
              ['auto', 'Автоматически', <CalendarClock size={28} key="a" />, s.canBuild],
              ['manual', 'Вручную', <PenLine size={28} key="m" />, s.canManual],
            ] as const
          ).map(([id, label, icon, allowed]) => (
            <button
              key={id}
              type="button"
              disabled={!allowed || busy}
              onClick={() => (id === 'auto' ? setWay('auto') : void run(() => setManualResults(tournamentId, true)))}
              data-testid={'results-way-' + id}
              className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl border border-neutral-200 bg-white px-6 py-8 text-[17px] font-semibold text-neutral-800 hover:border-brand-300 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-neutral-200 disabled:hover:bg-white"
            >
              <span className="flex size-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">{icon}</span>
              {label}
            </button>
          ))}
        </div>
        {error && (
          <p className="px-6 text-[13px] text-red-600" data-testid="schedule-error">
            {error}
          </p>
        )}
      </div>
    );
  }

  // Расписания ещё нет: главному судье — параметры и «Сформировать», остальным — пустое состояние.
  if (s.status === 'none') {
    return (
      <div className="flex min-h-0 flex-1 flex-col bg-white" data-testid="schedule" data-status="none">
        {s.canBuild ? (
          <div className="max-w-xl p-6">
            {s.canManual && (
              <Button variant="tertiary" size="sm" className="mb-4 rounded-xl" onPress={() => setWay(null)} data-testid="results-way-back">
                <ArrowLeft size={15} /> Способ
              </Button>
            )}
            <SettingsFields value={settings} onChange={setDraft} />
            {error && (
              <p className="mt-3 text-[13px] text-red-600" data-testid="schedule-error">
                {error}
              </p>
            )}
            <Button
              variant="primary"
              className="mt-4 rounded-xl"
              isDisabled={busy}
              onPress={() => void run(() => buildSchedule(tournamentId, settings))}
              data-testid="schedule-build"
            >
              <CalendarClock size={16} /> Сформировать
            </Button>
          </div>
        ) : (
          <p className="p-6 text-center text-[13px] text-neutral-500" data-testid="schedule-empty">
            Расписания пока нет
          </p>
        )}
      </div>
    );
  }

  const toolbar = (
    <>
      {s.status === 'final' && (
        <Chip size="sm" variant="soft" color="success" data-testid="schedule-status">
          Отправлено
        </Chip>
      )}
      {s.status === 'final' && <ProtocolDrawer tournamentId={tournamentId} rev={rev} onChanged={refresh} />}
      {/* Секретарь передал черновик главному судье ✳ (24.11.2026, flows/07):
          правка черновика отзывает переданное — значок пропадает сам. */}
      {s.status === 'draft' && s.submittedAt && (
        <Chip size="sm" variant="soft" color="accent" data-testid="schedule-submitted">
          У главного судьи
        </Chip>
      )}
      {s.canSubmit && (
        <Button variant="primary" size="sm" className="rounded-xl" isDisabled={busy} onPress={() => void run(() => submitSchedule(tournamentId))} data-testid="schedule-submit">
          <UserCheck size={16} /> Передать главному судье
        </Button>
      )}
      {s.canEdit && (
        <>
          <Drawer>
            <Button variant="outline" size="sm" className="rounded-xl" data-testid="schedule-params">
              <SlidersHorizontal size={16} /> Параметры
            </Button>
            <Drawer.Backdrop>
              <SideContent>
                <SideDialog className="sm:w-[30rem]" data-testid="schedule-params-drawer">
                  {({ close }) => (
                    <>
                      <Drawer.CloseTrigger aria-label="Закрыть" />
                      <Drawer.Header className="border-b border-neutral-200 pb-4">
                        <Drawer.Heading className="text-lg font-semibold">Параметры</Drawer.Heading>
                      </Drawer.Header>
                      <Drawer.Body className="pt-5">
                        <SettingsFields value={settings} onChange={setDraft} />
                        {error && <p className="mt-3 text-[13px] text-red-600">{error}</p>}
                      </Drawer.Body>
                      <Drawer.Footer className="flex justify-end gap-2">
                        <Button variant="tertiary" className="rounded-xl" onPress={() => setDraft(null)} isDisabled={!draft}>
                          Отменить
                        </Button>
                        <Button
                          variant="primary"
                          className="rounded-xl"
                          isDisabled={busy}
                          onPress={() =>
                            void run(() => buildSchedule(tournamentId, settings)).then(() => {
                              setDraft(null);
                              close();
                            })
                          }
                          data-testid="schedule-rebuild"
                        >
                          Сформировать заново
                        </Button>
                      </Drawer.Footer>
                    </>
                  )}
                </SideDialog>
              </SideContent>
            </Drawer.Backdrop>
          </Drawer>
          {s.canFinalize && (
          <AlertDialog>
            <Button variant="primary" size="sm" className="rounded-xl" isDisabled={busy} data-testid="schedule-finalize">
              <Send size={16} /> Отправить
            </Button>
            <AlertSheet className="rounded-xl" testId="schedule-finalize-confirm">
                  <AlertDialog.Header>
                    <AlertDialog.Icon status="warning" />
                    <AlertDialog.Heading>Отправить расписание?</AlertDialog.Heading>
                  </AlertDialog.Header>
                  <AlertDialog.Body>
                    <p className="text-[14px]">После отправки расписание и состав не изменить.</p>
                  </AlertDialog.Body>
                  <AlertDialog.Footer>
                    <Button slot="close" variant="tertiary" className="rounded-xl">
                      Отмена
                    </Button>
                    <Button slot="close" variant="primary" className="rounded-xl" onPress={() => void run(() => finalizeSchedule(tournamentId))}>
                      Отправить
                    </Button>
                  </AlertDialog.Footer>
                </AlertSheet>
          </AlertDialog>
          )}
        </>
      )}
    </>
  );
  // Черновик без права правки — кнопок нет, пустой полосы тоже.
  const toolbarStrip = (s.status === 'final' || s.canEdit) && (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-b border-neutral-200 px-6 py-3">{toolbar}</div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white" data-testid="schedule" data-status={s.status}>
      {error && (
        <p className="px-6 pt-3 text-[13px] text-red-600" data-testid="schedule-error">
          {error}
        </p>
      )}
      {view === 'matches' ? (
        <DataTable
          ariaLabel="Матчи"
          testId="schedule-matches"
          rows={s.matches}
          columns={matchColumns(s.groups)}
          getId={(m) => String(m.id)}
          search={{ placeholder: 'Игрок или судья', text: (m) => m.player1.name + ' ' + m.player2.name + ' ' + (m.referee?.name ?? '') }}
          count={(n) => 'Матчей: ' + n}
          actions={toolbar}
          defaultSort={{ column: 'time', direction: 'ascending' }}
          pageSize={50}
          empty="Матчей нет"
          onRowAction={
            s.canEdit ? (m) => setOpen(m.id) : s.canCorrect ? (m) => fixable(m) && setFixing(m) : undefined
          }
          rowProps={(m) => ({
            'data-testid': 'schedule-match',
            'data-id': String(m.id),
            'data-table': String(m.table ?? ''),
            'data-stage': m.stage,
            'data-status': m.status,
          })}
        />
      ) : view === 'day' ? (
        <ScheduleDay
          schedule={s}
          toolbar={toolbar}
          onOpen={
            s.canEdit
              ? setOpen
              : s.canCorrect
                ? (id) => {
                    const m = s.matches.find((x) => x.id === id);
                    if (m && fixable(m)) setFixing(m);
                  }
                : undefined
          }
        />
      ) : view === 'bracket' ? (
        <>
          {toolbarStrip}
          {playoff?.(s)}
        </>
      ) : (
        <>
          {toolbarStrip}
          <ScheduleGroups schedule={s} tournamentId={tournamentId} onChanged={setFresh} />
        </>
      )}
      <CorrectScoreDialog tournamentId={tournamentId} match={fixing} gamesToWin={s.gamesToWin} onClose={() => setFixing(null)} onDone={refresh} />
      <MatchDrawer
        schedule={s}
        match={s.matches.find((m) => m.id === open) ?? null}
        tournamentId={tournamentId}
        onClose={() => setOpen(null)}
        onSaved={(next) => {
          setFresh(next);
          setOpen(null);
        }}
      />
    </div>
  );
}
