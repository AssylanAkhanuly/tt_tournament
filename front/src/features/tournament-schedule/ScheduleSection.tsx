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

import { AlertDialog, Button, Label, Modal, NumberField, Switch, TextArea, TextField, toast } from '@heroui/react';
import { ArrowLeft, ArrowRight, CalendarClock, Check, CheckCircle2, Undo2, PenLine, Send, SlidersHorizontal } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import {
  CHOOSABLE_FORMATS,
  FORMAT_LABEL,
  GROUP_SIZES,
  buildSchedule,
  editScheduledMatch,
  finalizeSchedule,
  setManualResults,
  setTournamentFormat,
  returnSchedule,
  submitSchedule,
  useSchedule,
  useTournament,
  type Schedule,
  type ScheduledMatch,
  type ScheduleSettings,
  type TournamentFormat,
} from '@/entities/tournament';
import { shortName } from '@/shared/lib/name';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { Picker } from '@/shared/ui/Picker';
import { PageFooter } from '@/shared/ui/PageFooter';
import { Stepper } from '@/shared/ui/Stepper';

import { FormatArt } from './formatArt';
import { groupTone } from './groupTone';
import { MatchPair, MatchPlayer } from './MatchPlayer';
import { MatchResult } from './MatchResult';
import { ManualResults } from './ManualResults';
import { opensScore } from './opensScore';
import { PlayDates, PlayHours } from './PlayDays';
import { ScheduleDay } from './ScheduleDay';
import { ScheduleGroups } from './ScheduleGroups';
import { AlertSheet, ModalSheet } from '@/shared/ui/ModalSheet';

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

/** Белая карточка шага мастера. */
const CARD = 'rounded-3xl glass px-6 py-5 max-md:px-4';

/** Строка настройки: подпись слева, поле справа. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-4 py-3">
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

/** Параметры расписания ✳ (01.12.2026): столов, минуты на матч и «Без судей стола» — строками списка ✳ 27.12.2026, ниже
 *  «рельсы» игровых дней и часов (`PlayDays`). */
function SettingsFields({
  value,
  onChange,
  part = 'all',
}: {
  value: ScheduleSettings;
  onChange: (s: ScheduleSettings) => void;
  /** Шаг «Дни» — столы, минуты и даты; шаг «Время» — часы по дням; в панели «Параметры» — всё. */
  part?: 'days' | 'hours' | 'all';
}) {
  const days = (v: ScheduleSettings['days']) => onChange({ ...value, days: v });
  // Шаги мастера лежат на песочном фоне — каждая часть своей белой карточкой; панель «Параметры» белая сама.
  const box = part === 'all' ? '' : CARD;
  if (part === 'hours') {
    return (
      <div className={box}>
        <PlayHours value={value.days} onChange={days} />
      </div>
    );
  }
  return (
    <div className={'flex w-full flex-col ' + (part === 'all' ? 'gap-6' : 'gap-3')} data-testid="schedule-settings">
      <div className={box + ' divide-y divide-neutral-200 *:first:pt-0 *:last:pb-0'}>
        <Row label="Столов">
          <Count label="Столов" value={value.tables} min={1} onChange={(tables) => onChange({ ...value, tables })} testId="schedule-tables" />
        </Row>
        <Row label="Матч, минут">
          <Count label="Матч, минут" value={value.matchMinutes} min={5} onChange={(matchMinutes) => onChange({ ...value, matchMinutes })} testId="schedule-minutes" />
        </Row>
        {/* «Без судей стола» — и здесь ✳ 27.12.2026 (замечание федерации: в «Настройках» судей не нашли). */}
        <Row label="Без судей стола">
          <Switch aria-label="Без судей стола" isSelected={value.noTableReferees} onChange={(noTableReferees) => onChange({ ...value, noTableReferees })} data-testid="schedule-no-referees">
            <Switch.Content>
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch.Content>
          </Switch>
        </Row>
      </div>
      <div className={box}>
        <PlayDates value={value.days} onChange={days} />
      </div>
      {part === 'all' && <PlayHours value={value.days} onChange={days} />}
    </div>
  );
}

/** Кого нет в черновике ✳ 27.12.2026: добавленных после сборки — одной кнопкой внести, ждущих врача — видно числом. */
function LeftOut({ out, busy, onRebuild }: { out: Schedule['leftOut']; busy: boolean; onRebuild: () => void }) {
  const chip = 'rounded-xl bg-amber-50 px-3 py-1.5 text-[13px] text-amber-800 ring-1 ring-amber-200';
  const names = (list: { name: string }[]) => list.map((p) => shortName(p.name)).join(', ');
  return (
    <>
      {out.missing.length > 0 && (
        <>
          <span className={chip} title={names(out.missing)} data-testid="schedule-missing">
            Не в расписании: {out.missing.length}
          </span>
          <Button variant="primary" size="sm" className="rounded-xl" isDisabled={busy} onPress={onRebuild} data-testid="schedule-missing-rebuild">
            Сформировать заново
          </Button>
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
          <Modal.CloseTrigger aria-label="Закрыть" />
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
  const [step, setStep] = useState(0); // 0 — способ, 1 — система, 2 — дни, 3 — время, 4 — проверка
  // Выбранная система — сразу на экране, сохранение идёт следом без блокировки карточек (без мигания) ✳ (07.12.2026).
  const [picked, setPicked] = useState<TournamentFormat | null>(null);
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
  // олимпийская, группы и плей-офф, до двух поражений; ✳ 07.12.2026) → «Дни» (столы и минуты карточками,
  // даты «рельсом» во всю ширину) → «Время» (день щелчком → его часы) → «Проверка» (сводка и «Сформировать»). Кнопки шагов — внизу,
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
    const first = s.canManual ? 0 : 1;
    const at = Math.max(step, first);
    const names = ['Способ', 'Система', 'Дни', 'Время', 'Проверка'].slice(first);
    const format = picked ?? tournament.data?.format;
    const pickFormat = async (f: TournamentFormat) => {
      if (f === format) return;
      const before = format ?? null;
      setPicked(f);
      try {
        // «Группы» — по 4 или по 6 (протоколы «Ш4», «Ш6»): иной размер — сразу 4.
        const size = tournament.data?.groupSize;
        await setTournamentFormat(tournamentId, f, f === 'groups' && !(GROUP_SIZES as readonly number[]).includes(size ?? 0) ? 4 : undefined);
        tournament.reload();
      } catch (e) {
        setPicked(before);
        toast.danger((e as Error).message);
      }
    };
    const perDay = (d: { start: string; end: string }) => {
      const m = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
      return Math.max(0, Math.floor((m(d.end) - m(d.start)) / settings.matchMinutes)) * settings.tables;
    };
    const slots = settings.days.reduce((n, d) => n + perDay(d), 0);
    const dayName = (v: string) => new Date(v + 'T00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', weekday: 'short' });
    return (
      <div className="flex min-h-0 flex-1 flex-col" data-testid="schedule" data-status="none">
        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* Шаг «Система» — во всю ширину и высоту области ✳ (07.12.2026, просьба владельца продукта). */}
          <div className={'mx-auto flex w-full flex-col gap-8 p-6 max-md:gap-6 max-md:p-4 ' + (at === 1 ? 'box-border min-h-full' : 'max-w-5xl')}>
            <div className="mx-auto w-full max-w-md">
              <Stepper steps={names} current={at - first} onPick={(i) => setStep(i + first)} testId="schedule-steps" />
            </div>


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
              <div className="grid w-full flex-1 gap-4 md:grid-cols-3" data-testid="schedule-format" data-format={format ?? ''}>
                {CHOOSABLE_FORMATS.map((id) => {
                  const on = format === id;
                  return (
                    // Карточка — картинка на всю площадь, подпись в левом нижнем углу, без описания ✳ (07.12.2026,
                    // образец владельца продукта).
                    <button
                      key={id}
                      type="button"
                      disabled={!format}
                      aria-pressed={on}
                      onClick={() => void pickFormat(id)}
                      data-testid={'schedule-format-' + id}
                      className={
                        'relative min-h-56 overflow-hidden rounded-3xl text-left transition-colors disabled:cursor-not-allowed ' +
                        (on ? 'bg-white ring-2 ring-qtt-teal' : 'bg-white hover:ring-2 hover:ring-qtt-teal/40 disabled:opacity-50')
                      }
                    >
                      <span className="absolute inset-0 px-8 pt-10 pb-20">
                        <FormatArt format={id} on={on} />
                      </span>
                      {on && (
                        <span className="absolute top-4 right-4 grid size-7 place-items-center rounded-full bg-qtt-teal text-white">
                          <Check size={15} />
                        </span>
                      )}
                      <span className="absolute bottom-5 left-6 text-[17px] font-semibold text-neutral-900">{FORMAT_LABEL[id]}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {at === 2 && <SettingsFields value={settings} onChange={setDraft} part="days" />}
            {at === 3 && <SettingsFields value={settings} onChange={setDraft} part="hours" />}

            {at === 4 && (
              <div className="flex flex-col gap-3" data-testid="schedule-review">
                <div className={CARD + ' divide-y divide-neutral-200 *:first:pt-0 *:last:pb-0'}>
                  {(
                    [
                      ['Система', format ? FORMAT_LABEL[format] ?? format : '—'],
                      ['Столов', String(settings.tables)],
                      ['Матч', settings.matchMinutes + ' мин'],
                      ['Судьи стола', settings.noTableReferees ? 'Нет' : String(s.referees.length)],
                      ['Игровых дней', String(settings.days.length)],
                      ['Слотов на матчи', String(slots)],
                    ] as const
                  ).map(([k, v]) => (
                    <Row key={k} label={k}>
                      <span className="text-[15px] font-semibold text-sky-950 tabular-nums">{v}</span>
                    </Row>
                  ))}
                </div>
                <div className={CARD + ' divide-y divide-neutral-200 *:first:pt-0 *:last:pb-0'}>
                  {settings.days.map((d) => (
                    <div key={d.date} className="flex items-center justify-between gap-4 py-3 text-[14px]">
                      <span className="font-medium first-letter:uppercase">{dayName(d.date)}</span>
                      <span className="text-neutral-500 tabular-nums">
                        {d.start} – {d.end} · {perDay(d)} слотов
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Кнопки шагов — внизу ✳ (01.12.2026). */}
        <footer className="flex items-center justify-between gap-3 px-6 py-3 max-md:px-4">
          {at > first ? (
            <Button variant="tertiary" className="rounded-xl" onPress={() => setStep(at - 1)} data-testid={at === 1 ? 'results-way-back' : 'schedule-back'}>
              <ArrowLeft size={15} /> Назад
            </Button>
          ) : (
            <span />
          )}
          {at < 4 ? (
            <Button
              variant="primary"
              className="rounded-xl"
              isDisabled={busy || (at === 0 && !s.canBuild) || (at === 1 && !format) || (at === 2 && settings.days.length === 0)}
              onPress={() => setStep(at + 1)}
              data-testid="schedule-next"
            >
              Далее <ArrowRight size={15} />
            </Button>
          ) : (
            <Button variant="primary" className="rounded-xl" isDisabled={busy} onPress={() => void run(() => buildSchedule(tournamentId, settings))} data-testid="schedule-build">
              <CalendarClock size={16} /> Сформировать
            </Button>
          )}
        </footer>
      </div>
    );
  }

  const toolbar = (
    <>
      {/* Замечание ГСК к возвращённому — тому, кто собирает ✳ (01.12.2026). */}
      {s.returnNote && (
        <span className="max-w-md truncate rounded-xl bg-amber-50 px-3 py-1.5 text-[13px] text-amber-800 ring-1 ring-amber-200" title={s.returnNote} data-testid="schedule-return-note-view">
          ГСК вернул: {s.returnNote}
        </span>
      )}
      {s.canEdit && <LeftOut out={s.leftOut} busy={busy} onRebuild={() => void run(() => buildSchedule(tournamentId, s.settings))} />}
      {s.canEdit && (
        <>
          <Modal isOpen={settingsOpen} onOpenChange={setSettingsOpen}>
            <Button variant="outline" size="sm" className="rounded-xl" data-testid="schedule-params">
              <SlidersHorizontal size={16} /> Параметры
            </Button>
            <ModalSheet size="lg" testId="schedule-params-drawer">
                      <Modal.CloseTrigger aria-label="Закрыть" />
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
  const toolbarStrip = s.canEdit && (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-b border-neutral-200 px-6 py-3">{toolbar}</div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="schedule" data-status={s.status} data-submitted={s.submittedAt ? 'yes' : undefined}>
      {/* Решения по расписанию — в нижней полосе действий ✳ (01.12.2026, решение владельца продукта): собравшему —
          «На согласование», председателю ГСК — «Вернуть» и «Утвердить». Значка «На согласовании» нет: кому нужно
          действовать, тому жёлтая точка на вкладке «Расписание». */}
      {/* «Закрыть протокол» — в нижней полосе, только когда закрыть можно ✳ (01.12.2026: значков и «Протокола» нет). */}
      {s.status === 'final' && (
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
