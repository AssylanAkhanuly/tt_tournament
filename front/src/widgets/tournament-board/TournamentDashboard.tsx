'use client';

/* «Сведения» турнира — обзор ✳ (23.11.2026, решения владельца продукта; образец
   — экран «Route Optimization» Truck&Co). Сверху — показатели турнира. Слева —
   сетка плей-офф неподвижной картинкой с переходом «Открыть сетку», под ней
   карта Казахстана точками (место выбирают щелчком по городу, сохраняется
   сразу) и даты календарём-диапазоном (тоже сразу); справа — параметры
   строками, «Изменить» открывает прежнюю форму сведений в широкой панели — с
   проектом протокола и выгрузкой в PDF. Ниже во всю ширину — пять лучших
   участников по рейтингу карточками рейтинг-листа и «Все спортсмены». Ленты
   расписания здесь нет (снята) — оно в разделе «Расписание». Данные —
   сведения, состав и снимок расписания; считает сервер. */

import { Button, Chip, Dropdown, I18nProvider, Input, Label, Modal, NumberField, RangeCalendar, Spinner, Switch, TextArea, TextField, Tooltip } from '@heroui/react';
import { parseDate } from '@internationalized/date';
import { CalendarClock, ChevronDown, ChevronRight, Copy, Lock, MapPin, Trophy, Users } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Pagination } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import 'swiper/css/pagination';

import {
  bracketFacts,
  bracketOf,
  bracketRows,
  fitBracket,
  CHOOSABLE_FORMATS,
  systemOf,
  FORMAT_LABEL,
  LEVEL_LABEL,
  SEX_LABEL,
  DISCIPLINE_LABEL,
  DISCIPLINE_SIDES,
  maxWins,
  sexesOf,
  winsLabel,
  withFormat,
  STATUS_LABEL,
  placeLabel,
  saveScheduleSettings,
  updateAdmission,
  updateTournament,
  useApplicantKinds,
  useParticipants,
  useSchedule,
  useTemplates,
  useTournament,
  type Admission,
  type Schedule,
  type TournamentInfo,
  type TournamentLevel,
  type TournamentSex,
  type TournamentSummary,
} from '@/entities/tournament';
import { PlaceSelect, infoOf } from '@/features/tournament-info';
import { CopySettingsDialog } from '@/features/tournament-settings';
import { CancelledNote, CancelPostpone } from '@/features/tournament-cancel';
import { PublicationBar } from '@/features/tournament-publication';
import { eventLabel } from '@/shared/lib/events';
import { SideCard } from '@/shared/ui/SideCard';
import { useNarrow } from '@/shared/kit/app';
import { DateInput } from '@/shared/ui/DateInput';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { Picker } from '@/shared/ui/Picker';
import { DIVISION_LABEL, DIVISIONS, type Division } from '@/shared/lib/divisions';
import { PageCorner, usePageTabs } from '@/widgets/app-shell';
import { PlayoffMap } from '@/widgets/bracket/PlayoffMap';
import { RatingPlayerCard, type RatingCardData } from '@/widgets/rating';

import { KzMap } from './KzMap';
import { ScheduleParams } from './ScheduleParams';

const CARD = 'rounded-[24px] bg-white';
const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const ruDate = (iso: string | null) => (iso ? new Date(iso + 'T12:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : '—');

// ── сетка плей-офф: только картинка ─────────────────────────────────────────

/** Сетка плей-офф — неподвижной картинкой ✳ (23.11.2026, решение владельца
    продукта: «не исследуемая, только переход к сетке»): «Открыть сетку» ведёт
    в «Расписание» на вид «Сетка», где её можно двигать и приближать. */
/** Силуэт сетки пунктиром: восемь, четыре, два слота к финалу — зеркально. */
function BracketEmpty() {
  const col = (n: number) => (
    <div className="flex flex-col justify-around gap-2">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="block h-6 w-24 rounded-md border border-dashed border-neutral-300 bg-neutral-50 max-md:w-14" />
      ))}
    </div>
  );
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 px-5 pt-10" data-testid="overview-bracket-empty">
      <div aria-hidden className="flex h-40 items-stretch gap-4 opacity-80 max-md:h-28 max-md:gap-2">
        {col(4)}
        {col(2)}
        <div className="flex flex-col items-center justify-center gap-2">
          <Trophy size={28} className="text-neutral-300" />
          <span className="block h-6 w-24 rounded-md border border-dashed border-neutral-300 bg-neutral-50 max-md:w-14" />
        </div>
        {col(2)}
        {col(4)}
      </div>
      <p className="m-0 text-[14px] font-medium text-neutral-500">Сетки пока нет</p>
    </div>
  );
}

function BracketPreview({ s, href }: { s: Schedule | null; href: string }) {
  const router = useRouter();
  const has = !!s && s.status !== 'none' && (s.playoff.matches.length > 0 || !!s.playoff.sections?.length);
  return (
    // Шапки над картинкой нет ✳ (24.11.2026, решение владельца продукта):
    // подпись и «Открыть сетку» стоят поверх сетки в углах. Сетки ещё нет —
    // пустое состояние: светлая карточка с силуэтом сетки пунктиром.
    <section
      className={
        'relative flex h-[360px] flex-col overflow-hidden rounded-2xl border max-md:h-[260px] ' +
        (has ? 'border-transparent bg-sky-950 pt-14' : 'border-neutral-200 bg-white')
      }
      data-testid="overview-bracket"
      data-empty={!has || undefined}
    >
      {has ? <PlayoffMap playoff={s.playoff} still /> : <BracketEmpty />}
      <h2 className={'pointer-events-none absolute top-4 left-5 m-0 text-[15px] font-semibold ' + (has ? 'text-white/90' : 'text-neutral-900')}>Сетка плей-офф</h2>
      {has && (
        <Button size="sm" variant="secondary" className="absolute top-3 right-3 rounded-full bg-white/90" onPress={() => router.push(href)} data-testid="overview-bracket-open">
          Открыть сетку <ChevronRight size={14} />
        </Button>
      )}
    </section>
  );
}

// ── место: город с карты и адрес ─────────────────────────────────────────────

/** Карточка места поверх карты ✳ (23.11.2026, решение владельца продукта): город
    и адрес текстом, значок рядом открывает окно с адресом — город и область
    (`PlaceSelect`, справочник мест сервера) и адрес с залом; город можно
    выбрать и щелчком по карте. */
function PlaceCard({ t, onSave, readOnly = false }: { t: TournamentSummary; onSave: (place: { region: string; city: string; venue: string }) => Promise<boolean>; readOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState({ region: t.region, city: t.city, venue: t.venue });
  const [busy, setBusy] = useState(false);
  const start = () => {
    setPlace({ region: t.region, city: t.city, venue: t.venue });
    setOpen(true);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await onSave({ ...place, venue: place.venue.trim() });
    setBusy(false);
    if (ok) setOpen(false);
  };
  return (
    <div className="absolute right-4 bottom-4 z-10 flex max-w-[calc(100%-32px)] items-start gap-3 rounded-xl border border-neutral-200 bg-white py-2 pr-2 pl-3 text-[12px] shadow-md" data-testid="overview-place">
      <div className="min-w-0">
        <div className="text-neutral-500">Место проведения</div>
        <div className="truncate font-semibold" data-testid="overview-place-city">{placeLabel(t) || 'Выберите город на карте'}</div>
        {t.venue && <div className="truncate text-neutral-600" data-testid="overview-place-venue">{t.venue}</div>}
      </div>
      {!readOnly && <Button isIconOnly size="sm" variant="secondary" className="shrink-0 rounded-full" aria-label="Адрес" onPress={start} data-testid="overview-place-edit">
        <MapPin size={15} />
      </Button>}
      <ModalSheet isOpen={open} onOpenChange={setOpen} size="sm" testId="place-dialog">
        <Modal.Header>
          <Modal.Heading className="text-lg font-semibold">Место проведения</Modal.Heading>
        </Modal.Header>
        <form onSubmit={(e) => void submit(e)}>
          <Modal.Body className="flex flex-col gap-4">
            <PlaceSelect region={place.region} city={place.city} onChange={(p) => setPlace((x) => ({ ...x, ...p }))} />
            <TextField value={place.venue} onChange={(v) => setPlace((x) => ({ ...x, venue: v }))}>
              <Label>Адрес, зал</Label>
              <Input className="rounded-xl" placeholder="Улица, дом, спорткомплекс" data-testid="place-venue" />
            </TextField>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="tertiary" className="rounded-xl" onPress={() => setOpen(false)}>
              Отмена
            </Button>
            <Button type="submit" variant="primary" className="rounded-xl" isPending={busy} data-testid="place-save">
              Сохранить
            </Button>
          </Modal.Footer>
        </form>
      </ModalSheet>
    </div>
  );
}

// ── даты: календарь-диапазон ─────────────────────────────────────────────────

/** Даты турнира — календарь-диапазон HeroUI ✳ (23.11.2026, решение владельца
    продукта): выбранный диапазон сохраняется сразу, как место на карте. */
function Dates({ t, onPick, error, readOnly = false }: { t: TournamentSummary; onPick: (startsOn: string, endsAt: string) => void; error: string | null; readOnly?: boolean }) {
  const start = t.startsAt ? dayKey(t.startsAt) : null;
  const value = start ? { start: parseDate(start), end: parseDate(t.endsAt ?? start) } : null;
  return (
    // Отдельной строки «Даты» над календарём нет ✳ (24.11.2026): шапка одна —
    // месяц и стрелки календаря; выбранные даты — строкой под сеткой.
    <section className={CARD + ' flex flex-col p-4'} data-testid="overview-dates">
      <I18nProvider locale="ru-RU">
        <RangeCalendar
          isReadOnly={readOnly}
          aria-label="Даты турнира"
          className="w-full"
          value={value}
          defaultFocusedValue={value?.start}
          onChange={(v) => v && onPick(v.start.toString(), v.end.toString())}
        >
          <RangeCalendar.Header>
            <RangeCalendar.Heading />
            <RangeCalendar.NavButton slot="previous" />
            <RangeCalendar.NavButton slot="next" />
          </RangeCalendar.Header>
          <RangeCalendar.Grid className="w-full">
            <RangeCalendar.GridHeader>{(d) => <RangeCalendar.HeaderCell>{d}</RangeCalendar.HeaderCell>}</RangeCalendar.GridHeader>
            <RangeCalendar.GridBody>{(date) => <RangeCalendar.Cell date={date} />}</RangeCalendar.GridBody>
          </RangeCalendar.Grid>
        </RangeCalendar>
      </I18nProvider>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-neutral-100 px-1 pt-3 text-[13px]">
        <span className="text-neutral-500">Даты</span>
        <span className="font-medium" data-testid="overview-dates-label">
          {start ? ruDate(start) + (t.endsAt && t.endsAt !== start ? ' — ' + ruDate(t.endsAt) : '') : 'Не выбраны'}
        </span>
      </div>
      {error && <p className="m-0 mt-2 px-1 text-[12px] text-red-600">{error}</p>}
    </section>
  );
}

// ── параметры справа ─────────────────────────────────────────────────────────

const NO_KIND = 'none';
const LEVELS = Object.keys(LEVEL_LABEL) as TournamentLevel[];
/** Число с «−» / «+» по краям — один вид на все числовые параметры. */
function Stepper({ label, value, onChange, min, max, testId, isDisabled = false }: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  min: number;
  max: number;
  testId: string;
  isDisabled?: boolean;
}) {
  return (
    <NumberField aria-label={label} value={value ?? Number.NaN} onChange={(v) => onChange(Number.isNaN(v) ? null : v)} minValue={min} maxValue={max} isDisabled={isDisabled} className="w-32">
      <NumberField.Group className="h-8 rounded-xl">
        <NumberField.DecrementButton aria-label={'Уменьшить: ' + label} />
        <NumberField.Input className="text-center text-[13px]" placeholder="—" data-testid={testId} />
        <NumberField.IncrementButton aria-label={'Увеличить: ' + label} />
      </NumberField.Group>
    </NumberField>
  );
}

/** Условия допуска турнира — черновиком рядом со сведениями ✳ (07.12.2026). */
const admissionOf = (t: TournamentSummary): Admission => ({
  applicantKinds: t.applicantKinds,
  participantLimit: t.participantLimit,
  regionQuota: t.regionQuota,
  sex: t.sex,
  ratingMin: t.ratingMin,
  ratingMax: t.ratingMax,
  annualFeeRequired: t.annualFeeRequired,
  documentsRequired: t.documentsRequired,
});
/** Флаг допуска переключателем ✳ (09.12.2026: «Годовой взнос», «Документы к заявке»). */
function FlagSwitch({ label, value, onChange, isDisabled, testId }: { label: string; value: boolean; onChange: (v: boolean) => void; isDisabled?: boolean; testId: string }) {
  return (
    <Switch isSelected={value} onChange={onChange} isDisabled={isDisabled} aria-label={label} data-testid={testId}>
      <Switch.Content>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
      </Switch.Content>
    </Switch>
  );
}
/** Пол «Все» в выборе — ключ `all`: пустой ключ выпадающему списку не годится. */

/** Предел и квота: целое больше нуля, пусто — без ограничения. */
function LimitInput({ label, value, onChange, isDisabled, testId }: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  isDisabled: boolean;
  testId: string;
}) {
  return (
    <TextField
      aria-label={label}
      value={value === null ? '' : String(value)}
      onChange={(raw) => {
        const digits = raw.replace(/\D/g, '');
        onChange(digits === '' ? null : Number(digits) > 0 ? Number(digits) : value);
      }}
      isDisabled={isDisabled}
      className="w-40"
    >
      <Input inputMode="numeric" placeholder="Без ограничения" className="h-8 w-full rounded-xl text-right text-[13px]" data-testid={testId} />
    </TextField>
  );
}

/** Ценз по рейтингу: запятая или точка, два знака (п. 6.4); набор держим строкой — «12,» на полпути не ошибка. */
function RatingInput({ label, value, onChange, isDisabled, testId }: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  isDisabled: boolean;
  testId: string;
}) {
  const shown = value === null ? '' : String(value).replace('.', ',');
  const [text, setText] = useState(shown);
  const [last, setLast] = useState(value);
  if (last !== value) {
    setLast(value);
    if (text.replace(',', '.') !== String(value ?? '')) setText(shown);
  }
  return (
    <TextField
      aria-label={label}
      value={text}
      onChange={(raw) => {
        setText(raw);
        const n = raw.replace(',', '.').replace(/[^\d.]/g, '');
        const v = n === '' || n === '.' ? null : Math.round(Number(n) * 100) / 100;
        setLast(v);
        onChange(v !== null && Number.isFinite(v) ? v : null);
      }}
      isDisabled={isDisabled}
      className="w-20"
    >
      <Input inputMode="decimal" placeholder={label === 'Рейтинг от' ? 'от' : 'до'} className="h-8 w-full rounded-xl text-center text-[13px]" data-testid={testId} />
    </TextField>
  );
}

/** Разделы параметров ✳ 17.12.2026 (просьба владельца продукта: «показать лучше»; образец — «Event settings — Untitled
    UI», Jordan Hughes, dribbble.com/shots/26468149): слева списком — значок, название и коротко выбранное (данные, не
    пояснения), справа — поля раздела строками «подпись слева, поле справа». Прежде — две страницы точками в углу. */
type ParamsPage = 'general' | 'players' | 'place' | 'schedule';
const PARAM_PAGES: { id: ParamsPage; label: string; icon: ReactNode }[] = [
  { id: 'general', label: 'Турнир', icon: <Trophy size={18} /> },
  { id: 'players', label: 'Участники', icon: <Users size={18} /> },
  { id: 'place', label: 'Место и даты', icon: <MapPin size={18} /> },
  { id: 'schedule', label: 'Расписание', icon: <CalendarClock size={18} /> },
];

/** Параметры — правка только на месте ✳ (23.11.2026; с 24.11.2026 без
    «Изменить» и боковой формы — решение владельца продукта): все сведения
    турнира двумя страницами внутри карточки — «Турнир · Участники и место»
    (`params-page`). Правки — черновиком на все страницы сразу: «Отменить» и
    «Сохранить» появляются после изменения, уходят на сервер разом, правила
    проверяет он. Условия участия (пол, рейтинг, кто подаёт, предел, квота, начало
    и окончание) — значениями; щелчок по любому открывает окно «Условия участия»
    со своим «Сохранить» ✳ (07.12.2026, просьба владельца продукта; до того —
    только видны, допуск — в «Настройках» «Спортсменов», даты — календарём);
    допуск после первой заявки неактивен. Город — и щелчком по карте. Карточка тянется на высоту
    левой колонки. */
function Params({ t, s, onSaved, readOnly = false, extra = [] }: { t: TournamentSummary; s: Schedule | null; onSaved: () => void; readOnly?: boolean; extra?: ParamRow[] }) {
  const templates = useTemplates();
  const kinds = useApplicantKinds();
  const saved = useMemo(() => infoOf(t), [t]);
  const [draft, setDraft] = useState<TournamentInfo>(saved);
  const [base, setBase] = useState(saved);
  // Условия участия — на месте ✳ 17.12.2026 (просьба владельца продукта: «менять прямо в строке»; окно 07.12.2026 снято):
  // черновик допуска рядом с черновиком сведений, сохраняются одной кнопкой.
  const savedAdm = useMemo(() => admissionOf(t), [t]);
  const [adm, setAdm] = useState<Admission>(savedAdm);
  const [baseAdm, setBaseAdm] = useState(savedAdm);
  const [page, setPage] = useState<ParamsPage>('general');
  const [copying, setCopying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Пришли свежие сведения с сервера — черновик начинается с них (без эффекта).
  if (base !== saved) {
    setBase(saved);
    setDraft(saved);
  }
  if (baseAdm !== savedAdm) {
    setBaseAdm(savedAdm);
    setAdm(savedAdm);
  }
  // Параметры расписания ✳ (30.12.2026, просьба владельца продукта): те же, что в шагах «Расписания»; сформировано — только видны.
  const plan = s && s.mode !== 'manual' && t.format !== 'manual' ? s.settings : null;
  const [timing, setTiming] = useState(plan);
  const [baseTiming, setBaseTiming] = useState(plan);
  if (baseTiming !== plan) {
    setBaseTiming(plan);
    setTiming(plan);
  }
  const formed = t.scheduleDraft || (!!s && s.status !== 'none');
  const timingDirty = JSON.stringify(timing) !== JSON.stringify(plan);
  const infoDirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const admDirty = JSON.stringify(adm) !== JSON.stringify(savedAdm);
  const dirty = infoDirty || admDirty || timingDirty;
  const locked = t.admissionLocked;
  const setA = <K extends keyof Admission>(k: K, v: Admission[K]) => setAdm((a) => ({ ...a, [k]: v }));
  const set = <K extends keyof TournamentInfo>(k: K, v: TournamentInfo[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const manual = t.format === 'manual';
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (infoDirty) await updateTournament(t.id, { ...draft, name: draft.name.trim(), venue: draft.venue.trim() });
      if (admDirty) await updateAdmission(t.id, adm);
      if (timing && plan) await saveScheduleSettings(t.id, timing, plan);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const text = (v: ReactNode, testId?: string) => (
    <span className="truncate text-right font-medium" data-testid={testId}>
      {v}
    </span>
  );
  const limit = (n: number | null) => (n === null ? 'Без ограничения' : String(n));
  const applicants = t.applicantKinds.map((k) => kinds.data?.find((x) => x.key === k)?.label ?? k).join(', ') || '—';
  // Состав ещё набирается — настройки им не ограничиваем ✳ (31.12.2026).
  const squad = t.playerRecruitment.active ? undefined : s?.squad ?? undefined;
  const fixed = manual || t.status !== 'open' || formed || !!s?.draw;
  // Прежние системы карточки не имеют — они строкой.
  const cards = !readOnly && (CHOOSABLE_FORMATS as readonly string[]).includes(systemOf(draft.format));
  const editRows: Record<ParamsPage | 'timing', [string, ReactNode, string?][]> = {
    general: [
      ['Название', (
        <TextField key="name" aria-label="Название" value={draft.name} onChange={(v) => set('name', v)} className="w-full">
          <Input className="h-8 w-full rounded-xl text-[13px]" placeholder="—" data-testid="params-name" />
        </TextField>
      )],
      ['Описание', (
        <TextField key="desc" aria-label="Описание" value={draft.description} onChange={(v) => set('description', v)} className="w-full">
          <TextArea className="w-full rounded-xl text-[13px]" rows={3} placeholder="—" data-testid="params-description" />
        </TextField>
      )],
      [winsLabel(t.discipline), <Stepper key="games" label={winsLabel(t.discipline)} value={draft.gamesToWin} onChange={(v) => v !== null && set('gamesToWin', v)} min={2} max={maxWins(t.discipline)} testId="params-games" />],
      ['Вид', (
        <Picker key="kind"
          label="Вид соревнования"
          value={draft.template || NO_KIND}
          options={[{ id: NO_KIND, label: 'Без вида' }, ...(templates.data ?? []).map((k) => ({ id: k.code, label: k.name }))]}
          onChange={(k) => set('template', k === NO_KIND ? '' : k)}
          isDisabled={t.admissionLocked}
          testId="params-kind"
        />
      )],
      ['Статус', <Chip key="status" size="sm" variant="soft" color={t.status === 'in_progress' ? 'success' : 'default'}>{STATUS_LABEL[t.status]}</Chip>],
      ['Уровень', (
        <Picker key="level"
          label="Уровень"
          value={draft.level}
          options={LEVELS.map((l) => ({ id: l, label: LEVEL_LABEL[l] }))}
          onChange={(k) => set('level', k as TournamentLevel)}
          testId="params-level"
        />
      )],
      ['Команда', (
        <Picker key="division"
          label="Команда"
          value={draft.division}
          options={DIVISIONS.map((d) => ({ id: d, label: DIVISION_LABEL[d] }))}
          onChange={(k) => set('division', k as Division)}
          testId="params-division"
        />
      )],
      // В рейтинг идут только одиночные (Положение п. 14).
      ...(t.discipline !== 'singles' ? [] : [['Рейтинговый', (
        <Switch key="rating" isSelected={draft.isRating} onChange={(v) => set('isRating', v)} aria-label="Рейтинговый">
          <Switch.Content>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
          </Switch.Content>
        </Switch>
      )] as [string, ReactNode]]),
    ],
    players: [
      ['Участников', text(t.participants + (t.participantLimit ? ' из ' + t.participantLimit : ''), 'params-participants')],
      ['Возраст от', <Stepper key="age-min" label="Возраст от" value={draft.ageMin} onChange={(v) => set('ageMin', v)} min={5} max={90} testId="params-age-min" />],
      ['Возраст до', <Stepper key="age-max" label="Возраст до" value={draft.ageMax} onChange={(v) => set('ageMax', v)} min={5} max={90} testId="params-age-max" />],
      ['Пол', (
        <Picker key="sex"
          label="Пол"
          value={adm.sex || 'all'}
          options={sexesOf(t.discipline).map((x) => ({ id: x || 'all', label: SEX_LABEL[x] }))}
          onChange={(k) => setA('sex', (k === 'all' ? '' : k) as TournamentSex)}
          isDisabled={locked}
          testId="params-sex"
        />
      )],
      ['Рейтинг', (
        <div key="rating" className="flex items-center gap-1.5">
          <RatingInput label="Рейтинг от" value={adm.ratingMin} onChange={(v) => setA('ratingMin', v)} isDisabled={locked} testId="params-rating-min" />
          <span className="text-neutral-400">—</span>
          <RatingInput label="Рейтинг до" value={adm.ratingMax} onChange={(v) => setA('ratingMax', v)} isDisabled={locked} testId="params-rating-max" />
        </div>
      )],
      ['Заявку подают', (
        <Dropdown key="applicants">
          <Dropdown.Trigger
            aria-label="Заявку подают"
            isDisabled={locked}
            className="flex h-10 max-w-full min-w-0 items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 text-[13px] font-medium disabled:opacity-50"
            data-testid="params-applicants"
          >
            <span className="truncate">{adm.applicantKinds.map((k) => kinds.data?.find((x) => x.key === k)?.label ?? k).join(', ') || '—'}</span>
            <ChevronDown size={14} className="shrink-0 text-neutral-500" />
          </Dropdown.Trigger>
          <Dropdown.Popover placement="bottom start">
            <Dropdown.Menu
              aria-label="Заявку подают"
              selectionMode="multiple"
              selectedKeys={adm.applicantKinds}
              onSelectionChange={(keys) => setA('applicantKinds', keys === 'all' ? (kinds.data ?? []).map((k) => k.key) : ([...keys] as string[]))}
            >
              {(kinds.data ?? []).map((k) => (
                <Dropdown.Item key={k.key} id={k.key} textValue={k.label}>
                  <Dropdown.ItemIndicator />
                  <Label>{k.label}</Label>
                </Dropdown.Item>
              ))}
            </Dropdown.Menu>
          </Dropdown.Popover>
        </Dropdown>
      )],
      ['Предел участников', <LimitInput key="limit" label="Предел участников" value={adm.participantLimit} onChange={(v) => setA('participantLimit', v)} isDisabled={locked} testId="params-limit" />],
      ['Квота региона', <LimitInput key="quota" label="Квота региона" value={adm.regionQuota} onChange={(v) => setA('regionQuota', v)} isDisabled={locked} testId="params-quota" />],
      ['Годовой взнос', <FlagSwitch key="fee" label="Годовой взнос" value={!!adm.annualFeeRequired} onChange={(v) => setA('annualFeeRequired', v)} isDisabled={locked} testId="params-annual-fee" />],
      ['Документы к заявке', <FlagSwitch key="docs" label="Документы к заявке" value={!!adm.documentsRequired} onChange={(v) => setA('documentsRequired', v)} isDisabled={locked} testId="params-documents" />],
    ],
    place: [
      ['Город', <div key="city" className="w-full"><PlaceSelect region={draft.region} city={draft.city} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} /></div>],
      ['Адрес, зал', (
        <TextField key="venue" aria-label="Адрес, зал" value={draft.venue} onChange={(v) => set('venue', v)} className="w-full">
          <Input className="h-8 w-full rounded-xl text-[13px]" placeholder="Улица, дом, спорткомплекс" data-testid="params-venue" />
        </TextField>
      )],
      ['Начало', <DateInput key="starts" label="Начало" hideLabel value={draft.startsOn} onChange={(v) => set('startsOn', v)} testId="params-starts" />],
      ['Окончание', <DateInput key="ends" label="Окончание" hideLabel value={draft.endsAt ?? draft.startsOn} onChange={(v) => set('endsAt', v)} testId="params-ends" />],
    ],
    // Система, её настройки и параметры расписания — одним разделом ✳ (30.12.2026, просьба владельца продукта).
    schedule: [
      ...bracketRows(draft, (p) => setDraft((d) => ({ ...d, ...p })), { isDisabled: fixed, system: !cards, squad }),
    ],
    timing: timing
      ? [
          ['Столов', <Stepper key="tables" label="Столов" value={timing.tables} onChange={(v) => v !== null && setTiming({ ...timing, tables: v })} min={1} max={999} isDisabled={formed} testId="params-tables" />],
          ['Матч, минут', <Stepper key="minutes" label="Матч, минут" value={timing.matchMinutes} onChange={(v) => v !== null && setTiming({ ...timing, matchMinutes: v })} min={5} max={999} isDisabled={formed} testId="params-minutes" />],
        ]
      : [],
  };
  // Только видно (бригада турнира) ✳ (24.11.2026, решение владельца продукта:
  // «только просмотр — никаких полей»): значения текстом, без полей и кнопок.
  const kindName = t.kind?.name ?? 'Без вида';
  const viewRows: typeof editRows = {
    general: [
      ['Название', text(t.name, 'params-name')],
      ['Описание', text(t.description || '—')],
      [winsLabel(t.discipline), text(t.gamesToWin, 'params-games')],
      ['Вид', text(kindName)],
      editRows.general.find(([k]) => k === 'Статус')!,
      ['Уровень', text(LEVEL_LABEL[t.level] ?? t.level)],
      ['Команда', text(DIVISION_LABEL[t.division])],
      ['Рейтинговый', text(t.isRating ? 'Да' : 'Нет')],
    ],
    players: [
      editRows.players.find(([k]) => k === 'Участников')!,
      ['Возраст от', text(t.ageMin ?? '—')],
      ['Возраст до', text(t.ageMax ?? '—')],
      ['Пол', text(SEX_LABEL[t.sex])],
      ['Рейтинг', text(t.ratingMin === null && t.ratingMax === null ? 'Без ценза' : (t.ratingMin ?? '—') + ' — ' + (t.ratingMax ?? '—'))],
      ['Заявку подают', text(t.applicantKinds.map((k) => kinds.data?.find((x) => x.key === k)?.label ?? k).join(', ') || '—', 'params-applicants')],
      ['Предел участников', text(limit(t.participantLimit))],
      ['Квота региона', text(limit(t.regionQuota))],
    ],
    place: [
      ['Город', text(placeLabel(t) || '—')],
      ['Адрес, зал', text(t.venue || '—')],
      ['Начало', text(ruDate(draft.startsOn))],
      ['Окончание', text(ruDate(draft.endsAt ?? draft.startsOn))],
    ],
    schedule: [
      ['Система', text(FORMAT_LABEL[t.format] ?? t.format)],
      ...bracketFacts(t).map(([k, v]) => [k, text(v)] as [string, ReactNode]),
    ],
    timing: plan
      ? [['Столов', text(plan.tables)], ['Матч, минут', text(plan.matchMinutes)]]
      : [],
  };
  const rows = readOnly ? viewRows : editRows;
  const shown = page === 'players' ? [...rows.players, ...extra] : rows[page];
  return (
    // Пока внизу висят «Отменить» и «Сохранить», под карточкой есть куда прокрутить — последнюю строку они не закрывают ✳ (30.12.2026).
    <section className={'flex min-h-0 flex-col gap-3' + (dirty && !readOnly ? ' md:pb-20' : '')} data-testid="overview-params">
      <div className="grid min-h-0 gap-3 lg:grid-cols-[280px_minmax(0,1fr)]">
        <nav className="flex flex-col gap-1.5 self-start rounded-3xl glass p-3" role="tablist" aria-label="Разделы параметров">
          {PARAM_PAGES.map((pg) => (
            <button
              key={pg.id}
              type="button"
              role="tab"
              aria-selected={page === pg.id}
              onClick={() => setPage(pg.id)}
              className={
                'flex w-full cursor-pointer items-center gap-3 rounded-2xl border px-3 py-3 text-left transition ' +
                (page === pg.id ? 'border-neutral-200 bg-(--elevated)' : 'border-transparent hover:bg-(--elevated)')
              }
              data-testid="params-page"
              data-page={pg.id}
            >
              <span className={'shrink-0 ' + (page === pg.id ? 'text-qtt-teal' : 'text-neutral-700')}>{pg.icon}</span>
              <span className={'text-[14px] font-semibold ' + (page === pg.id ? 'text-sky-950' : 'text-neutral-700')}>{pg.label}</span>
            </button>
          ))}
        </nav>
        <div className="flex min-w-0 flex-col rounded-3xl glass px-6 py-5" role="tabpanel" data-testid="params-fields">
          <div className="flex items-center justify-between gap-3 border-b border-neutral-200 pb-4">
            <span className="flex items-center gap-2">
              <h2 data-plain="" className="m-0 text-[18px] font-semibold text-sky-950">{PARAM_PAGES.find((x) => x.id === page)?.label}</h2>
              {/* Условия участия после первой заявки не меняются (ADMISSION.md) — замок с подсказкой, как у прежнего «Допуска». */}
              {page === 'schedule' && formed && !readOnly && (
                <Tooltip>
                  <Tooltip.Trigger aria-label="Расписание сформировано" className="grid size-7 place-items-center rounded-full text-qtt-teal" data-testid="params-schedule-locked">
                    <Lock size={16} />
                  </Tooltip.Trigger>
                  <Tooltip.Content>Расписание сформировано</Tooltip.Content>
                </Tooltip>
              )}
              {page === 'players' && locked && !readOnly && (
                <Tooltip>
                  <Tooltip.Trigger aria-label="Условия участия закрыты" className="grid size-7 place-items-center rounded-full text-qtt-teal" data-testid="params-locked">
                    <Lock size={16} />
                  </Tooltip.Trigger>
                  <Tooltip.Content>Есть заявки — условия участия не меняются</Tooltip.Content>
                </Tooltip>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-3">
              {/* Копируется сохранённое: пока есть правки, кнопка ждёт ✳ (31.12.2026). */}
              {!readOnly && t.events.length > 1 && (
                <Button size="sm" variant="secondary" isDisabled={dirty} onPress={() => setCopying(true)} data-testid="params-copy">
                  <Copy size={15} /> Скопировать
                </Button>
              )}
            <Chip size="sm" variant="soft" color={t.status === 'in_progress' ? 'success' : 'default'} data-testid="params-status">
              {STATUS_LABEL[t.status]}
            </Chip>
            </span>
          </div>
          {page === 'schedule' && (
            <ScheduleParams
              format={cards ? { value: draft.format, isDisabled: fixed, squad, onPick: (f) => setDraft((d) => ({ ...d, ...fitBracket(bracketOf({ ...d, ...withFormat(d, f) }), squad) })) } : undefined}
              system={rows.schedule}
              timing={rows.timing}
              days={(readOnly ? plan : timing)?.days ?? null}
              onDays={readOnly || formed || !timing ? undefined : (days) => setTiming({ ...timing, days })}
            />
          )}
          {page !== 'schedule' && shown
            .filter(([k]) => k !== 'Статус')
            .map(([k, v]) => (
              <div key={k} className="grid min-h-14 grid-cols-[minmax(140px,1fr)_minmax(0,2fr)] items-center gap-6 border-b border-neutral-200 py-2.5 text-[14px] last:border-b-0">
                <span className="font-medium text-neutral-700">{k}</span>
                <span className="flex min-w-0 items-center [&>.truncate]:text-left">{v}</span>
              </div>
            ))}
          {error && (
            <p className="m-0 mt-3 rounded-lg bg-red-50 px-3 py-1.5 text-[12px] text-red-700" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
      <CopySettingsDialog tournamentId={t.id} isOpen={copying} onOpenChange={setCopying} />
      {/* «Отменить» и «Сохранить» — в самом низу экрана, без подложки, пока есть правки ✳ 17.12.2026 (просьба владельца продукта). */}
      {dirty && !readOnly && (
        <div className="fixed right-6 bottom-5 z-30 flex gap-2 max-md:right-3 max-md:bottom-24" data-testid="params-actions">
          <Button
            variant="secondary"
            onPress={() => {
              setDraft(saved);
              setAdm(savedAdm);
              setTiming(plan);
            }}
            isDisabled={busy}
            data-testid="params-cancel"
          >
            Отменить
          </Button>
          <Button variant="primary" onPress={() => void save()} isPending={busy} data-testid="params-save">
            Сохранить
          </Button>
        </div>
      )}
    </section>
  );
}

// ── лучшие по рейтингу ───────────────────────────────────────────────────────

/** Пять сильнейших участников по текущему рейтингу — карточками рейтинг-листа;
    «Все спортсмены» — раздел «Спортсмены» турнира ✳ (23.11.2026). */
function TopPlayers({ players, allHref, swipe = false }: { players: RatingCardData[]; allHref: string; swipe?: boolean }) {
  const router = useRouter();
  return (
    <section className="flex flex-col gap-3" data-testid="overview-players">
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-[17px] font-semibold">Лучшие по рейтингу</h2>
        <Button size="sm" variant="secondary" className="rounded-full" onPress={() => router.push(allHref)} data-testid="overview-players-all">
          Все спортсмены <ChevronRight size={14} />
        </Button>
      </div>
      {swipe ? (
        // Телефон — каруселью Swiper ✳ (24.11.2026, решение владельца продукта):
        // карточка на ширину экрана, край следующей виден; точки — под лентой.
        <div
          className="-mx-4 [--swiper-pagination-bullet-inactive-color:var(--color-neutral-400)] [--swiper-theme-color:var(--color-brand-600)] [&_.swiper-pagination]:static [&_.swiper-pagination]:mt-3"
          data-testid="overview-players-swiper"
        >
          <Swiper modules={[Pagination]} slidesPerView={1.12} spaceBetween={12} slidesOffsetBefore={16} slidesOffsetAfter={16} pagination={{ clickable: true }}>
            {players.map((p, i) => (
              <SwiperSlide key={p.userId}>
                <RatingPlayerCard r={p} place={i + 1} onOpen={() => router.push('/rating/' + p.userId)} />
              </SwiperSlide>
            ))}
          </Swiper>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {players.map((p, i) => (
            <RatingPlayerCard key={p.userId} r={p} place={i + 1} onOpen={() => router.push('/rating/' + p.userId)} />
          ))}
        </div>
      )}
    </section>
  );
}

// ── телефон: раскладка по образцу «Football reservation» ─────────────────────

const WEEKDAY = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

/** Полоса дней: дни турнира выделены, по краям — по дню до и после. Щелчок — выбор дат. */
function DayStrip({ t, onOpen }: { t: TournamentSummary; onOpen: () => void }) {
  const start = t.startsAt ? dayKey(t.startsAt) : null;
  const end = t.endsAt ?? start;
  const days = useMemo(() => {
    if (!start || !end) return [];
    const from = new Date(start + 'T12:00');
    from.setDate(from.getDate() - 1);
    const to = new Date(end + 'T12:00');
    to.setDate(to.getDate() + 1);
    const out: Date[] = [];
    for (const d = new Date(from); d <= to && out.length < 14; d.setDate(d.getDate() + 1)) out.push(new Date(d));
    while (out.length < 5) out.push(new Date(out[out.length - 1].getTime() + 864e5));
    return out;
  }, [start, end]);
  if (!start) {
    return (
      <Button variant="secondary" className="h-12 w-full rounded-2xl" onPress={onOpen} data-testid="phone-days-pick">
        Выбрать даты
      </Button>
    );
  }
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" data-testid="phone-days">
      {days.map((d) => {
        const k = dayKey(d);
        const on = k >= start && k <= (end ?? start);
        return (
          <button
            key={k}
            type="button"
            onClick={onOpen}
            className={'flex h-[62px] w-[52px] shrink-0 flex-col items-center justify-center rounded-2xl ' + (on ? 'bg-brand-200 text-brand-950' : 'bg-neutral-100 text-neutral-700')}
            data-testid="phone-day"
            data-on={on}
          >
            <span className="text-[20px] leading-none font-semibold tabular-nums">{d.getDate()}</span>
            <span className="mt-1 text-[11px] font-medium uppercase">{WEEKDAY[d.getDay()]}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Шапка телефона ✳ (24.11.2026, решение владельца продукта): картинка — сетка
    плей-офф плакатом (щелчок — «Расписание» на виде «Сетка»; сетки нет — стол
    сверху), поверх — уровень, название и город; внизу вместо чипов — вкладки
    разделов турнира (`phone-tab`), полосы вкладок над экраном нет. При
    прокрутке шапка стоит (`sticky`), а белый лист наезжает на неё; шапка
    по мере этого темнеет и чуть приближается — доля прокрутки `--hero-p`
    ставится на прокручиваемой области. */
function PhoneHero({ t, s, bracketHref }: { t: TournamentSummary; s: Schedule | null; bracketHref: string }) {
  const router = useRouter();
  const { tabs, open } = usePageTabs(true);
  const bracket = !!s && s.status !== 'none' && (s.playoff.matches.length > 0 || !!s.playoff.sections?.length);
  return (
    <div className="sticky top-0 z-0 h-[420px] overflow-hidden bg-brand-950" data-testid="phone-hero">
      <div className="absolute inset-0 origin-top [transform:scale(calc(1+var(--hero-p,0)*0.08))]">
        {bracket ? (
          <button
            type="button"
            aria-label="Открыть сетку"
            onClick={() => router.push(bracketHref)}
            className="absolute inset-x-0 top-0 flex h-[250px] flex-col"
            data-testid="phone-hero-bracket"
          >
            <div className="pointer-events-none flex min-h-0 w-full flex-1 flex-col">
              <PlayoffMap playoff={s.playoff} still />
            </div>
          </button>
        ) : (
          <div aria-hidden className="absolute inset-0 bg-[linear-gradient(160deg,var(--color-brand-500),var(--color-brand-700)_60%,var(--color-brand-900))]">
            <div className="absolute inset-x-6 top-6 bottom-24 border-2 border-white/70" />
            <div className="absolute top-6 bottom-24 left-1/2 w-px -translate-x-1/2 bg-white/50" />
            <div className="absolute inset-x-2 top-[30%] h-1.5 bg-white/85" />
          </div>
        )}
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,var(--color-brand-950)_70%)]" />
      {/* Лист наезжает — шапка темнеет. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-brand-950 [opacity:calc(var(--hero-p,0)*0.7)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-[96px] flex flex-col items-center px-6 text-center text-white">
        <span className="text-[11px] font-semibold tracking-[0.25em] uppercase opacity-85">{LEVEL_LABEL[t.level] ?? t.level}</span>
        <h1 className="m-0 mt-1.5 line-clamp-2 text-[32px] leading-[1.04] font-medium tracking-[-0.045em]" data-testid="phone-title">
          {t.name}
        </h1>
        {t.city && <span className="mt-1.5 text-[12px] font-semibold tracking-[0.2em] uppercase opacity-85">{t.city}</span>}
      </div>
      {tabs.length > 0 && (
        <nav className="absolute inset-x-0 bottom-11 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]" aria-label="Вкладки страницы">
          {tabs.map((tab) => (
            <button
              key={tab.href}
              type="button"
              aria-current={tab.active || undefined}
              disabled={tab.disabled && !tab.active}
              onClick={() => open(tab.href)}
              className={
                'flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold whitespace-nowrap ' +
                (tab.active ? 'bg-brand-200 text-brand-950' : tab.disabled ? 'bg-white/10 text-white/40' : 'bg-white/15 text-white backdrop-blur-sm')
              }
              data-testid="phone-tab"
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

function PhoneTile({ label, value, testId }: { label: string; value: ReactNode; testId: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl bg-neutral-100 px-2 py-3" data-testid={testId}>
      <span className="font-[family-name:var(--font-poster)] text-[22px] leading-none font-bold tabular-nums">{value}</span>
      <span className="mt-1 text-[11px] text-neutral-500">{label}</span>
    </div>
  );
}

/** Обзор на телефоне ✳ (23.11.2026, решение владельца продукта; образец — экран
    бронирования поля «Football reservation» с Pinterest): шапка-сетка с уровнем,
    названием, городом и вкладками разделов, белый лист внахлёст —
    полоса дней турнира (щелчок — выбор дат), ход турнира плитками и тёмная
    кнопка «Открыть сетку»; ниже — место на карте, параметры, лучшие по рейтингу. */
function PhoneOverview({ t, s, kpis, base, map, params, players, dates, publication }: {
  t: TournamentSummary;
  s: Schedule | null;
  kpis: { players: ReactNode; done: ReactNode; live: ReactNode; tables: ReactNode };
  base: string;
  map: ReactNode;
  params: ReactNode;
  players: ReactNode;
  dates: ReactNode;
  publication: ReactNode;
}) {
  const router = useRouter();
  const [datesOpen, setDatesOpen] = useState(false);
  return (
    <>
      <PhoneHero t={t} s={s} bracketHref={base + '/schedule?view=bracket'} />
      <div className="relative z-10 -mt-8 flex flex-col gap-5 rounded-t-[28px] bg-white px-4 pt-5 pb-28" data-testid="phone-sheet">
        {publication}
        <div className="flex flex-col gap-2">
          <span className="text-center text-[12px] text-neutral-500">Дни турнира</span>
          <DayStrip t={t} onOpen={() => setDatesOpen(true)} />
        </div>
        <div className="grid grid-cols-4 gap-2">
          <PhoneTile label="участн." value={kpis.players} testId="kpi-players" />
          <PhoneTile label="сыграно" value={kpis.done} testId="kpi-done" />
          <PhoneTile label="идут" value={kpis.live} testId="kpi-live" />
          <PhoneTile label="столов" value={kpis.tables} testId="kpi-tables" />
        </div>
        <Button className="h-12 w-full rounded-full bg-neutral-950 text-[14px] font-semibold text-white" onPress={() => router.push(base + '/schedule?view=bracket')} data-testid="overview-bracket-open">
          Открыть сетку
        </Button>
        {map}
        {params}
        {players}
      </div>
      <ModalSheet isOpen={datesOpen} onOpenChange={setDatesOpen} size="sm" testId="phone-dates">
        <Modal.Body className="p-0">{dates}</Modal.Body>
      </ModalSheet>
    </>
  );
}

// ── экран ────────────────────────────────────────────────────────────────────

/** `readOnly` ✳ (24.11.2026) — тот же обзор бригаде турнира (главный секретарь,
    заместитель): поля и календарь только видны, место с карты не выбирается —
    сведения правят главный судья, председатель ГСК и администратор. */
/** Строка «Параметров»: подпись и значение (или поле). */
export type ParamRow = [string, ReactNode];

export function TournamentDashboard({ id, readOnly: viewOnly = false, paramsExtra }: { id: string; readOnly?: boolean; paramsExtra?: ParamRow[] }) {
  const narrow = useNarrow();
  const tournament = useTournament(id);
  const participants = useParticipants(id);
  const schedule = useSchedule(id);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [datesError, setDatesError] = useState<string | null>(null);
  const t = tournament.data;
  // Отменённый турнир сведений не правит ✳ 30.11.2026 (сервер их и не примет — `core.ts`).
  const readOnly = viewOnly || t?.status === 'cancelled';
  const s = schedule.data;

  const top = useMemo<RatingCardData[]>(
    () =>
      (participants.data ?? [])
        .map((p) => ({ userId: p.userId, name: p.name, value: p.rating, region: p.region, birthYear: p.birthYear, sex: p.sex, photo: p.avatar, figure: p.figure }))
        .sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || a.name.localeCompare(b.name, 'ru'))
        .slice(0, 5),
    [participants.data],
  );
  const base = usePathname().replace(/\/info$/, '');

  if (tournament.error) return <p className="p-6 text-[13px] text-red-600">{tournament.error}</p>;
  if (!t) return <Spinner className="m-auto self-center" />;

  const total = s?.matches.length ?? 0;
  const done = s?.matches.filter((m) => m.status === 'finished').length ?? 0;
  const live = s?.matches.filter((m) => m.status === 'in_progress').length ?? 0;
  const tables = s ? Math.max(s.settings.tables, ...s.matches.map((m) => m.table ?? 0)) : 0;

  const pickDates = async (startsOn: string, endsAt: string) => {
    setDatesError(null);
    try {
      await updateTournament(t.id, { ...infoOf(t), startsOn, endsAt });
      tournament.reload();
    } catch (e) {
      setDatesError((e as Error).message);
    }
  };
  const pickPlace = async (place: { region: string; city: string; venue?: string }) => {
    setPlaceError(null);
    try {
      await updateTournament(t.id, { ...infoOf(t), ...place });
      tournament.reload();
      return true;
    } catch (e) {
      setPlaceError((e as Error).message);
      return false;
    }
  };

  const mapCard = (
    // `isolate`: слои Leaflet (z-index 400+) остаются внутри карточки и не перекрывают окна страницы.
    <div className={CARD + ' relative isolate min-h-[300px] overflow-hidden bg-brand-50 max-md:min-h-[260px]'}>
      <div className="absolute inset-0 z-0">
        <KzMap region={t.region} city={t.city} onPick={readOnly ? () => {} : (p) => void pickPlace(p)} />
      </div>
      <PlaceCard t={t} onSave={pickPlace} readOnly={readOnly} />
      {placeError && <p className="absolute top-3 left-4 z-10 m-0 rounded-lg bg-red-50 px-3 py-1.5 text-[12px] text-red-700">{placeError}</p>}
    </div>
  );
  const dates = <Dates t={t} onPick={(a, b) => void pickDates(a, b)} error={datesError} readOnly={readOnly} />;
  const params = <Params t={t} s={s ?? null} onSaved={() => { tournament.reload(); schedule.reload(); }} readOnly={readOnly} extra={paramsExtra} />;
  // Пары и команды ✳ (30.12.2026) — своими карточками.
  const sides = t.discipline !== 'singles' && (participants.data ?? []).length > 0 && (
    <section className="flex flex-col gap-3" data-testid="overview-sides">
      <h2 className="m-0 text-[17px] font-semibold">{DISCIPLINE_SIDES[t.discipline]}</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[...participants.data!].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1)).slice(0, 6).map((p) => (
          <SideCard key={p.id} title={p.title} members={p.members} rating={p.rating} testId="overview-side" />
        ))}
      </div>
    </section>
  );
  const players = t.discipline !== 'singles' ? sides : top.length > 0 && <TopPlayers players={top} allHref={base + '/players'} swipe={narrow} />;
  // Над обзором — отметка «Отменён» (публикуют из календаря ✳ 30.11.2026). Отмена и перенос ✳ (30.11.2026,
  // TZ.md §4.3) — «⋯» в правом верхнем углу страницы, у заголовка (решение владельца продукта).
  const publication = (
    <>
      <PublicationBar t={t} before={<CancelledNote t={t} />} />
      <PageCorner>
        <CancelPostpone t={t} onChanged={() => tournament.reload()} />
      </PageCorner>
    </>
  );

  return (
    <div
      className="h-full overflow-y-auto"
      // Доля прокрутки для шапки телефона: лист наезжает, шапка темнеет.
      onScroll={narrow ? (e) => e.currentTarget.style.setProperty('--hero-p', String(Math.min(1, e.currentTarget.scrollTop / 320))) : undefined}
      data-testid="tournament-overview"
    >
      {narrow ? (
        <PhoneOverview
          t={t}
          s={s}
          base={base}
          kpis={{ players: t.participants, done: total ? done + '/' + total : '—', live, tables: tables || '—' }}
          map={mapCard}
          params={params}
          players={players}
          dates={dates}
          publication={publication}
        />
      ) : (
      // Широкий экран — только «Параметры» ✳ 17.12.2026 (решение владельца продукта: «на странице — только параметры»);
      // плитки обзора (снимок, сетка, регионы, лучшие, числа, даты, карта) сняты. Даты и место правятся в «Параметрах».
      <div className="flex flex-col gap-3 p-3">
        {publication}
        {params}
      </div>
      )}

    </div>
  );
}
