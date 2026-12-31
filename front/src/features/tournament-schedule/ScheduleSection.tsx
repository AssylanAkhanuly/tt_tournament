'use client';

/* «Расписание» турнира «группы + плей-офф» ✳ (30.10.2026, решение владельца
   продукта; ТЗ §4.5–4.6). Правила — на сервере (`back/tournaments/schedule.py`).

   Главный судья задаёт параметры (столов, длительность матча, игровые дни —
   дата и часы каждого, `PlayDays`) и
   формирует черновик: группы змейкой, пары по кругам, у каждого матча время,
   стол и судья стола. Черновик он правит — щелчок по матчу открывает окно
   (время, стол, судья), игрока можно перенести в другую группу — и
   отправляет. Отправленное не меняется. Администратор и председатель ГСК видят
   то же без правки (`canEdit` с сервера). Три вида: «Матчи» — таблицей, «День» —
   сеткой дня по столам (`ScheduleDay`), «Группы»; выбирают их подпункты раздела
   в сайдбаре, вкладок на экране нет (решение владельца продукта). HeroUI +
   Tailwind.

   ✳ (30.11.2026) После отправки: матчи плей-офф по итогам групп — строками тех же видов (круг вместо группы);
   щелчок по сыгранному матчу — «Исправить счёт» с основанием тому, кто правит (`canCorrect`); в полосе —
   «Закрыть протокол» (`ProtocolClose`) — в нижней полосе. */

import { AlertDialog, Button, Label, Modal, TextArea, TextField, toast } from '@heroui/react';
import { CalendarClock, CheckCircle2, Undo2, PenLine, RotateCcw, Send, Shuffle, SlidersHorizontal } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import {
  bracketFacts,
  bracketOf,
  drawnPlaces,
  resetSchedule,
  saveScheduleSettings,
  startDraw,
  startFinalDraw,
  seatFinal,
  CHOOSABLE_FORMATS,
  sameBracket,
  withFormat,
  type BracketSettings,
  FORMAT_LABEL,
  FormatArt,
  fitBracket,
  systemLimit,
  systemOf,
  systemPossible,
  buildSchedule,
  editScheduledMatch,
  finalizeSchedule,
  setManualResults,
  setTournamentBracket,
  returnSchedule,
  submitSchedule,
  useSchedule,
  useTournament,
  type Schedule,
  type ScheduledMatch,
  type ScheduleSettings,
} from '@/entities/tournament';
import { shortName } from '@/shared/lib/name';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { Picker } from '@/shared/ui/Picker';
import { PageFooter } from '@/shared/ui/PageFooter';

import { FormatSettings } from './FormatSettings';
import { groupTone } from './groupTone';
import { MatchPair, MatchPlayer } from './MatchPlayer';
import { MatchResult } from './MatchResult';
import { ManualResults } from './ManualResults';
import { opensScore } from './opensScore';
import { PlayPlan } from './PlayPlan';
import { ScheduleDay } from './ScheduleDay';
import { ScheduleGroups } from './ScheduleGroups';
import { CARD, Count, Row, ROWS, SetupReview, SetupSteps, slotsIn } from './SetupParts';
import { canSwap, SwapDialog } from './SwapDialog';
import { AlertSheet, ModalSheet } from '@/shared/ui/ModalSheet';
import { FLOAT_BAR } from '@/shared/ui/useUnderHeader';

import { Confirm, DrawBoard } from './DrawBoard';
import { CorrectScoreDialog } from './CorrectScoreDialog';
import { ProtocolClose } from './ProtocolDrawer';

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

/** Дни, часы, столы и минуты — одним календарём ✳ (31.12.2026, просьба владельца продукта: «как в „Сведениях“»): шаг «Дни» и окно «Параметры». */
function SettingsFields({ value, onChange }: { value: ScheduleSettings; onChange: (s: ScheduleSettings) => void }) {
  return (
    <div className="text-[14px]" data-testid="schedule-settings">
      <PlayPlan
        days={value.days}
        onDays={(days) => onChange({ ...value, days })}
        rows={[
          ['Столов', <Count key="tables" label="Столов" value={value.tables} min={1} onChange={(v) => onChange({ ...value, tables: v })} testId="schedule-tables" />],
          ['Матч, минут', <Count key="minutes" label="Матч, минут" value={value.matchMinutes} min={5} onChange={(v) => onChange({ ...value, matchMinutes: v })} testId="schedule-minutes" />],
        ]}
      />
    </div>
  );
}

/** Кого нет в черновике ✳ 27.12.2026: добавленных после сборки — одной кнопкой внести, ждущих врача — видно числом. */
function LeftOut({ out, busy, onRebuild }: { out: Schedule['leftOut']; busy: boolean; onRebuild?: () => void }) {
  const chip = 'rounded-xl bg-amber-50 px-3 py-1.5 text-[13px] text-amber-800 ring-1 ring-amber-200';
  const names = (list: { name: string }[]) => list.map((p) => shortName(p.name)).join(', ');
  return (
    <>
      {out.missing.length > 0 && (
        <>
          <span className={chip} title={names(out.missing)} data-testid="schedule-missing">
            Не в расписании: {out.missing.length}
          </span>
          {onRebuild && (
            <Button variant="primary" size="sm" className="rounded-xl" isDisabled={busy} onPress={onRebuild} data-testid="schedule-missing-rebuild">
              Сформировать заново
            </Button>
          )}
        </>
      )}
      {out.waiting.length > 0 && (
        <span className={chip} title={names(out.waiting)} data-testid="schedule-waiting">
          Не допущены врачом: {out.waiting.length}
        </span>
      )}
    </>
  );
}

/** Председатель ГСК: «Вернуть» с замечанием и «Утвердить» ✳ (01.12.2026). */
/** `onReturn` нет — расписание собрал сам председатель ГСК: возвращать некому ✳ 21.12.2026. */
function ApproveActions({ busy, onReturn, onApprove }: { busy: boolean; onReturn?: (note: string) => Promise<void>; onApprove: () => void }) {
  const [note, setNote] = useState('');
  return (
    <>
      {onReturn && (
        <AlertDialog>
          <Button variant="outline" className="rounded-xl" isDisabled={busy} data-testid="schedule-return">
            <Undo2 size={16} /> Вернуть
          </Button>
          <AlertSheet className="rounded-xl" testId="schedule-return-dialog">
            <AlertDialog.Header>
              <AlertDialog.Heading>Вернуть расписание</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body>
              <TextField value={note} onChange={setNote} autoFocus>
                <Label>Что исправить</Label>
                <TextArea className="rounded-xl" rows={3} data-testid="schedule-return-note" />
              </TextField>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary" className="rounded-xl">
                Отмена
              </Button>
              <Button
                slot="close"
                variant="primary"
                className="rounded-xl"
                isDisabled={!note.trim()}
                onPress={() => void onReturn(note.trim()).then(() => setNote(''))}
                data-testid="schedule-return-send"
              >
                Вернуть
              </Button>
            </AlertDialog.Footer>
          </AlertSheet>
        </AlertDialog>
      )}
      <AlertDialog>
        <Button variant="primary" className="rounded-xl" isDisabled={busy} data-testid="schedule-approve">
          <CheckCircle2 size={16} /> Утвердить
        </Button>
        <AlertSheet className="rounded-xl" testId="schedule-approve-confirm">
          <AlertDialog.Header>
            <AlertDialog.Icon status="warning" />
            <AlertDialog.Heading>Утвердить расписание?</AlertDialog.Heading>
          </AlertDialog.Header>
          <AlertDialog.Body>
            <p className="text-[14px]">После утверждения расписание и состав не изменить — турнир начнётся.</p>
          </AlertDialog.Body>
          <AlertDialog.Footer>
            <Button slot="close" variant="tertiary" className="rounded-xl">
              Отмена
            </Button>
            <Button slot="close" variant="primary" className="rounded-xl" onPress={onApprove} data-testid="schedule-approve-send">
              Утвердить
            </Button>
          </AlertDialog.Footer>
        </AlertSheet>
      </AlertDialog>
    </>
  );
}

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

/** Карточка матча — окном: время, стол, судья — черновиком с «Сохранить». */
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
    <ModalSheet isOpen={match !== null} onOpenChange={(open) => !open && onClose()} testId="schedule-match-drawer">
          <Modal.Header>
            <Modal.Heading className="text-lg font-semibold">Матч</Modal.Heading>
          </Modal.Header>
          {match && (
            <MatchForm key={match.id} schedule={schedule} match={match} tournamentId={tournamentId} onSaved={onSaved} onCancel={onClose} />
          )}
        </ModalSheet>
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
  const changed = at !== (match.scheduledAt?.toISOString() ?? null) || table !== match.table || referee !== (match.referee?.id ?? null);

  async function save() {
    setBusy(true);
    try {
      onSaved(
        await editScheduledMatch(tournamentId, match.id, {
          scheduledAt: at ? new Date(at) : undefined,
          table: table ?? undefined,
          refereeId: referee ?? undefined,
        }),
      );
    } catch (e) {
      toast.danger((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Modal.Body className="flex flex-col gap-5 pt-5">
        <div data-testid="schedule-match-players">
          {/* Игроки — друг под другом: в строку длинные фамилии обрезались ✳ 27.12.2026. */}
          <div className="flex flex-col gap-2 text-[15px] font-semibold text-sky-950">
            <MatchPlayer person={match.player1} />
            <MatchPlayer person={match.player2} />
          </div>
          <p className="m-0 mt-2 text-[13px] text-neutral-600">
            {match.stage === 'playoff' ? match.groupName : 'Группа ' + match.groupName + ' · круг ' + match.round}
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
          {!schedule.noTableReferees && (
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
          )}
        </div>
      </Modal.Body>
      <Modal.Footer className="flex justify-end gap-2">
        <Button variant="tertiary" className="rounded-xl" onPress={onCancel}>
          Отменить
        </Button>
        <Button variant="primary" className="rounded-xl" isDisabled={!changed || busy} onPress={() => void save()} data-testid="schedule-match-save">
          Сохранить
        </Button>
      </Modal.Footer>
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
  // Система турнира — для шага «Система» ✳ (07.12.2026); в снимке расписания её нет.
  const tournament = useTournament(tournamentId);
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
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [step, setStep] = useState(0); // 0 — способ, 1 — система, 2 — её настройки, 3 — дни и часы, 4 — проверка
  // Жребий вытянут, а дни и столы ещё правят ✳ (30.12.2026).
  const [retiming, setRetiming] = useState(false);
  // Выбранная система — сразу на экране, сохранение идёт следом без блокировки карточек (без мигания) ✳ (07.12.2026).
  const [picked, setPicked] = useState<BracketSettings | null>(null);
  const [busy, setBusy] = useState(false);
  // Правка сыгранного матча ✳ (30.11.2026) и счётчик перечитываний — протокол перечитывается вместе с расписанием.
  const [fixing, setFixing] = useState<ScheduledMatch | null>(null);
  const [rev, setRev] = useState(0);
  const refresh = () => {
    setFresh(null);
    loaded.reload();
    setRev((r) => r + 1);
  };

  async function run(action: () => Promise<Schedule>) {
    setBusy(true);
    try {
      setFresh(await action());
      // Точка «ждёт действия» на вкладке перечитывается.
      window.dispatchEvent(new Event('tt:schedule'));
    } catch (e) {
      // Ошибки — тостом, не строкой под формой ✳ (01.12.2026, решение владельца продукта).
      toast.danger((e as Error).message);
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

  // Расписания ещё нет: главному судье — шаги ✳ (01.12.2026, решение владельца продукта; образец — «Step 1 · 2 · 3»):
  // «Способ» (две большие кнопки, ✳ 03.11.2026; без права на «Вручную» шага нет) → «Система» (три большие кнопки —
  // олимпийская, группы и плей-офф, до двух поражений; ✳ 07.12.2026) → «Настройки» системы (✳ 30.12.2026) → «Дни» (календарь, часы дня, столы и
  // минуты) → «Проверка» (сводка и «Сформировать»). Кнопки шагов — внизу,
  // ошибки — тостом. Остальным — пустое состояние.
  if (s.status === 'none') {
    if (!s.canBuild && !s.canManual) {
      return (
        <div className="flex min-h-0 flex-1 flex-col" data-testid="schedule" data-status="none">
          <p className="p-6 text-center text-[13px] text-neutral-500" data-testid="schedule-empty">
            Расписания пока нет
          </p>
        </div>
      );
    }
    if (s.draw && !retiming) {
      return (
        <DrawBoard
          draw={s.draw}
          tournamentId={tournamentId}
          busy={busy}
          run={run}
          onChange={setFresh}
          onRetime={() => { setStep(3); setRetiming(true); }}
          onBuild={() => void run(() => buildSchedule(tournamentId, settings))}
        />
      );
    }
    const first = s.canManual ? 0 : 1;
    const at = Math.max(step, first);
    const names = ['Способ', 'Система', 'Настройки', 'Дни', 'Проверка'].slice(first);
    const bracket = picked ?? (tournament.data ? bracketOf(tournament.data) : null);
    const format = bracket?.format;
    // Предлагаем только возможное при этом составе ✳ (31.12.2026, просьба владельца продукта).
    const squad = s.squad ?? undefined;
    const pickBracket = async (patch: Partial<BracketSettings>) => {
      if (!bracket) return;
      const next = fitBracket({ ...bracket, ...patch }, squad);
      if (sameBracket(next, bracket)) return;
      setPicked(next);
      try {
        await setTournamentBracket(tournamentId, next);
        tournament.reload();
      } catch (e) {
        setPicked(bracket);
        toast.danger((e as Error).message);
      }
    };
    const slots = settings.days.reduce((n, d) => n + slotsIn(d, settings.matchMinutes, settings.tables), 0);
    return (
      <div className="flex min-h-0 flex-1 flex-col" data-testid="schedule" data-status="none" data-page-top>
        {/* Шаг «Система» — во всю ширину и высоту области ✳ (07.12.2026, просьба владельца продукта). */}
        <SetupSteps
          steps={names}
          current={at - first}
          onStep={(i) => {
            setStep(i + first);
            // Сохранённое раньше, при другом составе, подстраивается под нынешний.
            if (i + first > 1) void pickBracket({});
            // Набранное видно и в «Сведениях» ✳ (30.12.2026); отказ не мешает: «Сформировать» пошлёт всё ещё раз.
            if (draft) void saveScheduleSettings(tournamentId, draft, s.settings).then(
              () => setFresh((f) => ((f ?? s).status === 'none' ? { ...(f ?? s), settings: draft } : f)),
              () => {},
            );
          }}
          fill={at === 1}
          wide={at === 2}
          page
          backTestId={at === 1 ? 'results-way-back' : undefined}
          canNext={!busy && (at !== 0 || s.canBuild) && (at !== 1 || (!!format && systemPossible(format, squad))) && (at !== 3 || settings.days.length > 0)}
          submit={
            bracket && drawnPlaces(bracket).length > 0 && !s.draw ? (
              <Button variant="primary" className="rounded-xl" isDisabled={busy} onPress={() => void run(() => startDraw(tournamentId, settings))} data-testid="schedule-draw">
                <Shuffle size={16} /> Начать жеребьёвку
              </Button>
            ) : (
              <Button variant="primary" className="rounded-xl" isDisabled={busy} onPress={() => void run(() => buildSchedule(tournamentId, settings)).then(() => setRetiming(false))} data-testid="schedule-build">
                <CalendarClock size={16} /> Сформировать
              </Button>
            )
          }
        >
            {at === 0 && (
              <div className="grid w-full gap-4 sm:grid-cols-2" data-testid="results-way">
                {(
                  [
                    ['auto', 'Автоматически', 'Группы, пары, время, столы и судьи — по параметрам', <CalendarClock size={28} key="a" />, s.canBuild],
                    ['manual', 'Вручную', 'Результаты матчей вносятся таблицей', <PenLine size={28} key="m" />, s.canManual],
                  ] as const
                ).map(([id, label, hint, icon, allowed]) => (
                  <button
                    key={id}
                    type="button"
                    disabled={!allowed || busy}
                    onClick={() => (id === 'auto' ? setStep(1) : void run(() => setManualResults(tournamentId, true)))}
                    data-testid={'results-way-' + id}
                    className="flex min-h-44 flex-col items-center justify-center gap-3 rounded-3xl glass px-6 py-8 text-center transition hover:ring-2 hover:ring-qtt-teal disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:ring-0"
                  >
                    <span className="flex size-14 items-center justify-center rounded-full bg-(--surface) text-qtt-teal">{icon}</span>
                    <span className="text-[17px] font-semibold text-neutral-800">{label}</span>
                    <span className="max-w-64 text-[13px] text-neutral-500">{hint}</span>
                  </button>
                ))}
              </div>
            )}

            {/* «Система» — большими кнопками, как «Способ» ✳ (07.12.2026, просьба владельца продукта): выбор сразу
                сохраняется в сведения турнира (тот же формат, что в «Параметрах»). */}
            {at === 1 && (
              <div className="grid w-full flex-1 gap-4 sm:grid-cols-2" data-testid="schedule-format" data-format={format ?? ''}>
                {CHOOSABLE_FORMATS.map((id) => {
                  const limit = systemLimit(id, squad, s.discipline);
                  const on = !!format && systemOf(format) === id && !limit;
                  return (
                    // Карточка — картинка на всю площадь, подпись в левом нижнем углу, без описания ✳ (07.12.2026,
                    // образец владельца продукта).
                    <button
                      key={id}
                      type="button"
                      disabled={!format || !!limit}
                      aria-pressed={on}
                      onClick={() => bracket && !on && void pickBracket(withFormat(bracket, id))}
                      data-testid={'schedule-format-' + id}
                      className={
                        'relative min-h-56 overflow-hidden rounded-3xl text-left transition-colors disabled:cursor-not-allowed ' +
                        (on ? 'bg-white ring-2 ring-qtt-teal' : 'bg-white hover:ring-2 hover:ring-qtt-teal/40 disabled:bg-white/60 disabled:hover:ring-0 disabled:[&_svg]:opacity-40')
                      }
                    >
                      <span className="absolute inset-0 px-8 pt-6 pb-14 [&>svg]:size-full">
                        <FormatArt format={id} on={on} />
                      </span>
                      <span className="absolute inset-x-6 bottom-5 flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="text-[17px] font-semibold text-neutral-900">{FORMAT_LABEL[id]}</span>
                        {/* Почему система недоступна ✳ (31.12.2026): сколько нужно и сколько есть. */}
                        {limit && <span className="text-[0.8125rem] font-medium text-neutral-700" data-testid="schedule-format-limit">{limit}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Настройки выбранной системы — своим шагом ✳ (30.12.2026, просьба владельца продукта); те же, что в «Сведениях». */}
            {at === 2 && bracket && (
              <FormatSettings value={bracket} squad={squad} onChange={(p) => void pickBracket(p)} />
            )}

            {at === 3 && <div className={CARD + ' py-6'}><SettingsFields value={settings} onChange={setDraft} /></div>}

            {at === 4 && (
              <SetupReview
                testId="schedule-review"
                facts={[
                  ['Система', format ? FORMAT_LABEL[format] ?? format : '—'],
                  ...(bracket ? bracketFacts(bracket, squad) : []),
                  ['Столов', String(settings.tables)],
                  ['Матч', settings.matchMinutes + ' мин'],
                  ['Судьи стола', s.noTableReferees ? 'Нет' : String(s.referees.length)],
                  ['Игровых дней', String(settings.days.length)],
                  ['Слотов на матчи', String(slots)],
                ]}
                days={settings.days}
                minutes={settings.matchMinutes}
                tables={settings.tables}
              />
            )}
        </SetupSteps>
      </div>
    );
  }

  // Подгруппы сыграны, финал тянут ✳ (30.12.2026) — тот же экран поверх расписания.
  if (s.status === 'final' && s.draw) {
    return <DrawBoard draw={s.draw} tournamentId={tournamentId} busy={busy} run={run} onChange={setFresh} onBuild={() => void run(() => seatFinal(tournamentId))} />;
  }

  const toolbar = (
    <>
      {/* Замечание ГСК к возвращённому — тому, кто собирает ✳ (01.12.2026). */}
      {s.returnNote && (
        <span className="max-w-md truncate rounded-xl bg-amber-50 px-3 py-1.5 text-[13px] text-amber-800 ring-1 ring-amber-200" title={s.returnNote} data-testid="schedule-return-note-view">
          ГСК вернул: {s.returnNote}
        </span>
      )}
      {canSwap(s) && <SwapDialog schedule={s} tournamentId={tournamentId} onDone={setFresh} />}
      {s.canEdit && (
        <LeftOut out={s.leftOut} busy={busy} onRebuild={s.drawn ? undefined : () => void run(() => buildSchedule(tournamentId, s.settings))} />
      )}
      {/* Группы вытянуты жребием ✳ (30.12.2026): новый состав — новая жеребьёвка, молча её не заменить «змейкой». */}
      {/* Систему и её настройки у сформированного не сменить ✳ (30.12.2026) — только начать заново. */}
      {s.canEdit && (
        <Confirm title={s.drawn ? 'Провести жеребьёвку заново?' : 'Начать расписание заново?'} text={s.drawn ? 'Жребий и черновик расписания удалятся.' : 'Черновик расписания удалится.'} action="Начать заново" testId="schedule-redraw" onConfirm={() => { setStep(s.drawn ? 4 : 1); void run(() => resetSchedule(tournamentId)); }}>
          <Button variant="outline" size="sm" className="rounded-xl" isDisabled={busy} aria-label={s.drawn ? 'Жеребьёвка заново' : 'Начать заново'} data-testid="schedule-redraw">
            {s.drawn ? <Shuffle size={16} /> : <RotateCcw size={16} />} <span className="max-md:hidden">{s.drawn ? 'Жеребьёвка заново' : 'Начать заново'}</span>
          </Button>
        </Confirm>
      )}
      {s.canEdit && (
        <>
          <Modal isOpen={settingsOpen} onOpenChange={setSettingsOpen}>
            <Button variant="outline" size="sm" className="rounded-xl" aria-label="Параметры" data-testid="schedule-params">
              <SlidersHorizontal size={16} /> <span className="max-md:hidden">Параметры</span>
            </Button>
            <ModalSheet size="lg" className="rounded-xl sm:max-w-[min(52rem,calc(100vw-2rem))]" testId="schedule-params-drawer">
                      <Modal.Header>
                        <Modal.Heading className="text-lg font-semibold">Параметры</Modal.Heading>
                      </Modal.Header>
                      <Modal.Body className="pt-5">
                        <SettingsFields value={settings} onChange={setDraft} />
                      </Modal.Body>
                      <Modal.Footer className="flex justify-end gap-2">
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
                              setSettingsOpen(false);
                            })
                          }
                          data-testid="schedule-rebuild"
                        >
                          Сформировать заново
                        </Button>
                      </Modal.Footer>
            </ModalSheet>
          </Modal>
        </>
      )}
    </>
  );
  // Черновик без права правки — кнопок нет, пустой полосы тоже.
  const toolbarStrip = (s.canEdit || canSwap(s)) && (
    <div data-float className={'flex shrink-0 flex-wrap items-center justify-end gap-3 px-6 py-3 ' + FLOAT_BAR}>{toolbar}</div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="schedule" data-status={s.status} data-submitted={s.submittedAt ? 'yes' : undefined}>
      {/* Решения по расписанию — в нижней полосе действий ✳ (01.12.2026, решение владельца продукта): собравшему —
          «На согласование», председателю ГСК — «Вернуть» и «Утвердить». Значка «На согласовании» нет: кому нужно
          действовать, тому жёлтая точка на вкладке «Расписание». */}
      {/* «Закрыть протокол» — в нижней полосе, только когда закрыть можно ✳ (01.12.2026: значков и «Протокола» нет). */}
      {s.finalDue && (
        <PageFooter>
          <Button variant="primary" className="rounded-xl" isDisabled={busy} onPress={() => void run(() => startFinalDraw(tournamentId))} data-testid="schedule-draw-final">
            <Shuffle size={16} /> Жеребьёвка финала
          </Button>
        </PageFooter>
      )}
      {s.status === 'final' && !s.finalDue && (
        <PageFooter>
          <ProtocolClose tournamentId={tournamentId} rev={rev} onChanged={refresh} />
        </PageFooter>
      )}
      {(s.canSubmit || s.canApprove) && (
        <PageFooter>
          {s.canSubmit && (
            <Button variant="primary" className="rounded-xl" isDisabled={busy} onPress={() => void run(() => submitSchedule(tournamentId))} data-testid="schedule-submit">
              <Send size={16} /> На согласование
            </Button>
          )}
          {s.canApprove && (
            <ApproveActions
              busy={busy}
              onReturn={s.submittedAt ? (note) => run(() => returnSchedule(tournamentId, note)) : undefined}
              onApprove={() => void run(() => finalizeSchedule(tournamentId))}
            />
          )}
        </PageFooter>
      )}
      {view === 'matches' ? (
        <DataTable
          ariaLabel="Матчи"
          testId="schedule-matches"
          rows={s.matches}
          columns={matchColumns(s.groups).filter((c) => !s.noTableReferees || c.id !== 'referee')}
          getId={(m) => String(m.id)}
          search={{ placeholder: 'Игрок или судья', text: (m) => m.player1.name + ' ' + m.player2.name + ' ' + (m.referee?.name ?? '') }}
          count={(n) => 'Матчей: ' + n}
          actions={toolbar}
          defaultSort={{ column: 'time', direction: 'ascending' }}
          pageSize={50}
          empty="Матчей нет"
          onRowAction={
            s.canEdit ? (m) => setOpen(m.id) : s.canCorrect || s.canEnter || s.canRun ? (m) => opensScore(s, m) && setFixing(m) : undefined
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
              : s.canCorrect || s.canEnter || s.canRun
                ? (id) => {
                    const m = s.matches.find((x) => x.id === id);
                    if (m && opensScore(s, m)) setFixing(m);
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
