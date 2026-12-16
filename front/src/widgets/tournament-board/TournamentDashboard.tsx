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

import { Button, Chip, Dropdown, I18nProvider, Input, Label, Modal, NumberField, RangeCalendar, Spinner, Switch, TextArea, TextField } from '@heroui/react';
import { parseDate } from '@internationalized/date';
import { ChevronDown, ChevronRight, MapPin, Pencil, Trophy } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Pagination } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import 'swiper/css';
import 'swiper/css/pagination';

import {
  FORMAT_LABEL,
  GROUP_SIZES,
  LEVEL_LABEL,
  SEX_LABEL,
  STATUS_LABEL,
  placeLabel,
  updateAdmission,
  updateTournament,
  useApplicantKinds,
  useParticipants,
  useSchedule,
  useTemplates,
  useTournament,
  type Admission,
  type Schedule,
  type TournamentFormat,
  type TournamentInfo,
  type TournamentLevel,
  type TournamentSex,
  type TournamentSummary,
} from '@/entities/tournament';
import { PlaceSelect, infoOf } from '@/features/tournament-info';
import { CancelledNote, CancelPostpone } from '@/features/tournament-cancel';
import { PublicationBar } from '@/features/tournament-publication';
import { useNarrow } from '@/shared/kit/app';
import { DateInput } from '@/shared/ui/DateInput';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { Picker } from '@/shared/ui/Picker';
import { PageCorner, usePageTabs } from '@/widgets/app-shell';
import { PlayoffMap } from '@/widgets/bracket/PlayoffMap';
import { RatingPlayerCard, type RatingCardData } from '@/widgets/rating';

import { KzMap } from './KzMap';

const CARD = 'rounded-2xl border border-neutral-200 bg-white';
const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d: Date) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const ruDate = (iso: string | null) => (iso ? new Date(iso + 'T12:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : '—');

// ── показатели ───────────────────────────────────────────────────────────────

function Kpi({ label, value, chip, testId }: { label: string; value: ReactNode; chip?: ReactNode; testId: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 @[640px]:px-5 @[640px]:first:pl-0" data-testid={testId}>
      <span className="text-[13px] text-neutral-500">{label}</span>
      <span className="flex items-center gap-2">
        <span className="text-[26px] leading-none font-semibold whitespace-nowrap tabular-nums">{value}</span>
        {chip}
      </span>
    </div>
  );
}

const pill = (text: string, tone: 'brand' | 'green' | 'neutral' = 'brand') => (
  <span
    className={
      'rounded-full px-2 py-0.5 text-[11px] font-semibold ' +
      (tone === 'green' ? 'bg-qtt-lime/50 text-green-900' : tone === 'neutral' ? 'bg-neutral-100 text-neutral-600' : 'bg-brand-100 text-brand-700')
    }
  >
    {text}
  </span>
);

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
        (has ? 'border-transparent bg-brand-950' : 'border-neutral-200 bg-white')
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
        <Modal.CloseTrigger aria-label="Закрыть" />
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
// Выбрать можно только форматы книги; прежний «Группы и плей-офф» виден у своих турниров, но не выбирается ✳ (07.12.2026).
const FORMATS: TournamentFormat[] = ['single_elimination', 'groups', 'double_elimination'];

/** Число с «−» / «+» по краям — один вид на все числовые параметры. */
function Stepper({ label, value, onChange, min, max, testId }: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  min: number;
  max: number;
  testId: string;
}) {
  return (
    <NumberField aria-label={label} value={value ?? Number.NaN} onChange={(v) => onChange(Number.isNaN(v) ? null : v)} minValue={min} maxValue={max} className="w-32">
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
const SEX_KEYS: { id: string; sex: TournamentSex }[] = [
  { id: 'all', sex: '' },
  { id: 'm', sex: 'm' },
  { id: 'f', sex: 'f' },
];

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

/** Условия участия окном ✳ (07.12.2026, просьба владельца продукта): пол, ценз по рейтингу, кто подаёт заявку,
    предел и квота — условия допуска (после первой заявки неактивны, ADMISSION.md); начало и окончание — даты.
    Своё «Сохранить», черновик панели параметров не трогает. */
function ConditionsDialog({ t, isOpen, onOpenChange, onSaved }: { t: TournamentSummary; isOpen: boolean; onOpenChange: (open: boolean) => void; onSaved: () => void }) {
  const kinds = useApplicantKinds();
  const savedAdm = admissionOf(t);
  const info = infoOf(t);
  const [adm, setAdm] = useState<Admission>(savedAdm);
  const [startsOn, setStartsOn] = useState(info.startsOn);
  const [endsAt, setEndsAt] = useState(info.endsAt ?? info.startsOn);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = t.admissionLocked;
  const setA = <K extends keyof Admission>(k: K, v: Admission[K]) => setAdm((a) => ({ ...a, [k]: v }));
  const admDirty = JSON.stringify(adm) !== JSON.stringify(savedAdm);
  const datesDirty = startsOn !== info.startsOn || endsAt !== (info.endsAt ?? info.startsOn);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (admDirty) await updateAdmission(t.id, adm);
      if (datesDirty) await updateTournament(t.id, { ...info, startsOn, endsAt });
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const row = (label: string, field: ReactNode) => (
    <div className="flex min-h-11 items-center justify-between gap-3 border-b border-neutral-100 py-1.5 text-[14px] last:border-b-0">
      <span className="shrink-0 text-neutral-600">{label}</span>
      <span className="flex min-w-0 justify-end">{field}</span>
    </div>
  );
  return (
    <ModalSheet isOpen={isOpen} onOpenChange={onOpenChange} size="sm" testId="conditions-dialog">
      <Modal.CloseTrigger aria-label="Закрыть" />
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">Условия участия</Modal.Heading>
      </Modal.Header>
      <form onSubmit={(e) => void submit(e)}>
        <Modal.Body className="flex flex-col">
          {row('Пол', (
            <Picker
              label="Пол"
              value={SEX_KEYS.find((k) => k.sex === adm.sex)!.id}
              options={SEX_KEYS.map((k) => ({ id: k.id, label: SEX_LABEL[k.sex] }))}
              onChange={(k) => setA('sex', SEX_KEYS.find((x) => x.id === k)!.sex)}
              isDisabled={locked}
              testId="conditions-sex"
            />
          ))}
          {row('Рейтинг', (
            <div className="flex items-center gap-1.5">
              <RatingInput label="Рейтинг от" value={adm.ratingMin} onChange={(v) => setA('ratingMin', v)} isDisabled={locked} testId="conditions-rating-min" />
              <span className="text-neutral-400">—</span>
              <RatingInput label="Рейтинг до" value={adm.ratingMax} onChange={(v) => setA('ratingMax', v)} isDisabled={locked} testId="conditions-rating-max" />
            </div>
          ))}
          {row('Заявку подают', (
            <Dropdown>
              <Dropdown.Trigger
                aria-label="Заявку подают"
                isDisabled={locked}
                className="flex h-8 max-w-full min-w-0 items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 text-[13px] font-medium disabled:opacity-50"
                data-testid="conditions-applicants"
              >
                <span className="truncate">{adm.applicantKinds.map((k) => kinds.data?.find((x) => x.key === k)?.label ?? k).join(', ') || '—'}</span>
                <ChevronDown size={14} className="shrink-0 text-neutral-500" />
              </Dropdown.Trigger>
              <Dropdown.Popover placement="bottom end">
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
          ))}
          {row('Предел участников', <LimitInput label="Предел участников" value={adm.participantLimit} onChange={(v) => setA('participantLimit', v)} isDisabled={locked} testId="conditions-limit" />)}
          {row('Квота региона', <LimitInput label="Квота региона" value={adm.regionQuota} onChange={(v) => setA('regionQuota', v)} isDisabled={locked} testId="conditions-quota" />)}
          {row('Годовой взнос', <FlagSwitch label="Годовой взнос" value={!!adm.annualFeeRequired} onChange={(v) => setA('annualFeeRequired', v)} isDisabled={locked} testId="conditions-annual-fee" />)}
          {row('Документы к заявке', <FlagSwitch label="Документы к заявке" value={!!adm.documentsRequired} onChange={(v) => setA('documentsRequired', v)} isDisabled={locked} testId="conditions-documents" />)}
          {row('Начало', <DateInput label="Начало" hideLabel value={startsOn} onChange={setStartsOn} testId="conditions-starts" />)}
          {row('Окончание', <DateInput label="Окончание" hideLabel value={endsAt} onChange={setEndsAt} testId="conditions-ends" />)}
          {error && <p className="m-0 mt-2 text-[13px] text-red-600" role="alert" data-testid="conditions-error">{error}</p>}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="tertiary" className="rounded-xl" onPress={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button type="submit" variant="primary" className="rounded-xl" isPending={busy} isDisabled={!admDirty && !datesDirty} data-testid="conditions-save">
            Сохранить
          </Button>
        </Modal.Footer>
      </form>
    </ModalSheet>
  );
}

type ParamsPage = 'tournament' | 'players';
const PARAM_PAGES: { id: ParamsPage; label: string }[] = [
  { id: 'tournament', label: 'Турнир' },
  { id: 'players', label: 'Участники и место' },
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
function Params({ t, onSaved, readOnly = false, extra = [] }: { t: TournamentSummary; onSaved: () => void; readOnly?: boolean; extra?: ParamRow[] }) {
  const templates = useTemplates();
  const kinds = useApplicantKinds();
  const saved = useMemo(() => infoOf(t), [t]);
  const [draft, setDraft] = useState<TournamentInfo>(saved);
  const [base, setBase] = useState(saved);
  // Условия участия — окном ✳ (07.12.2026); `cond` — счётчик открытий: окно начинается с сохранённого.
  const [cond, setCond] = useState(0);
  const [condOpen, setCondOpen] = useState(false);
  const [page, setPage] = useState<ParamsPage>('tournament');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Пришли свежие сведения с сервера — черновик начинается с них (без эффекта).
  if (base !== saved) {
    setBase(saved);
    setDraft(saved);
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const set = <K extends keyof TournamentInfo>(k: K, v: TournamentInfo[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const manual = t.format === 'manual';
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await updateTournament(t.id, { ...draft, name: draft.name.trim(), venue: draft.venue.trim() });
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
  const opener = (v: ReactNode, testId: string) => (
    <button
      type="button"
      onClick={() => {
        setCond((n) => n + 1);
        setCondOpen(true);
      }}
      className="flex min-w-0 items-center gap-1.5 rounded-lg px-1 font-medium hover:text-brand-600"
      data-testid={testId}
    >
      <span className="truncate">{v}</span>
      <Pencil size={13} className="shrink-0 text-neutral-400" />
    </button>
  );
  const editRows: Record<'general' | 'format' | 'players' | 'place', [string, ReactNode][]> = {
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
      ['Рейтинговый', (
        <Switch key="rating" isSelected={draft.isRating} onChange={(v) => set('isRating', v)} aria-label="Рейтинговый">
          <Switch.Content>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
          </Switch.Content>
        </Switch>
      )],
    ],
    format: [
      ['Система', (
        <Picker key="format"
          label="Система"
          value={draft.format}
          options={(manual ? (['manual'] as TournamentFormat[]) : draft.format === 'group_playoff' ? (['group_playoff', ...FORMATS] as TournamentFormat[]) : FORMATS).map((f) => ({ id: f, label: FORMAT_LABEL[f] }))}
          onChange={(k) => {
            set('format', k as TournamentFormat);
            if (k === 'groups' && !(GROUP_SIZES as readonly number[]).includes(draft.groupSize)) set('groupSize', 4);
          }}
          isDisabled={manual}
          testId="params-format"
        />
      )],
      // «Группы» — по 4 или по 6 (протоколы «Ш4», «Ш6»); у прежних «Группы и плей-офф» размер только виден.
      ...(draft.format === 'groups'
        ? ([['Игроков в группе', (
            <Picker key="group"
              label="Игроков в группе"
              value={String(draft.groupSize)}
              options={GROUP_SIZES.map((n) => ({ id: String(n), label: String(n) }))}
              onChange={(k) => set('groupSize', Number(k))}
              testId="params-group-size"
            />
          )]] as [string, ReactNode][])
        : draft.format === 'group_playoff'
          ? ([['Игроков в группе', text(draft.groupSize)]] as [string, ReactNode][])
          : []),
      ['Матч до побед', <Stepper key="games" label="Матч до побед" value={draft.gamesToWin} onChange={(v) => v !== null && set('gamesToWin', v)} min={2} max={7} testId="params-games" />],
      ['Участников', text(t.participants + (t.participantLimit ? ' из ' + t.participantLimit : ''), 'params-participants')],
    ],
    players: [
      ['Возраст от', <Stepper key="age-min" label="Возраст от" value={draft.ageMin} onChange={(v) => set('ageMin', v)} min={5} max={90} testId="params-age-min" />],
      ['Возраст до', <Stepper key="age-max" label="Возраст до" value={draft.ageMax} onChange={(v) => set('ageMax', v)} min={5} max={90} testId="params-age-max" />],
      // Условия участия — значениями; щелчок открывает окно ✳ (07.12.2026, просьба владельца продукта: «окном, а не на месте»).
      ['Пол', opener(SEX_LABEL[t.sex], 'params-sex')],
      ['Рейтинг', opener(t.ratingMin === null && t.ratingMax === null ? 'Без ценза' : (t.ratingMin ?? '—') + ' — ' + (t.ratingMax ?? '—'), 'params-rating')],
      ['Заявку подают', opener(applicants, 'params-applicants')],
      ['Предел участников', opener(limit(t.participantLimit), 'params-limit')],
      ['Квота региона', opener(limit(t.regionQuota), 'params-quota')],
    ],
    place: [
      ['Город', <div key="city" className="w-full"><PlaceSelect region={draft.region} city={draft.city} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} /></div>],
      ['Адрес, зал', (
        <TextField key="venue" aria-label="Адрес, зал" value={draft.venue} onChange={(v) => set('venue', v)} className="w-full">
          <Input className="h-8 w-full rounded-xl text-[13px]" placeholder="Улица, дом, спорткомплекс" data-testid="params-venue" />
        </TextField>
      )],
      ['Начало', opener(ruDate(saved.startsOn), 'params-starts')],
      ['Окончание', opener(ruDate(saved.endsAt ?? saved.startsOn), 'params-ends')],
    ],
  };
  // Только видно (бригада турнира) ✳ (24.11.2026, решение владельца продукта:
  // «только просмотр — никаких полей»): значения текстом, без полей и кнопок.
  const kindName = t.kind?.name ?? 'Без вида';
  const viewRows: typeof editRows = {
    general: [
      ['Название', text(t.name, 'params-name')],
      ['Описание', text(t.description || '—')],
      ['Вид', text(kindName)],
      editRows.general.find(([k]) => k === 'Статус')!,
      ['Уровень', text(LEVEL_LABEL[t.level] ?? t.level)],
      ['Рейтинговый', text(t.isRating ? 'Да' : 'Нет')],
    ],
    format: [
      ['Система', text(FORMAT_LABEL[t.format] ?? t.format)],
      ...(t.format === 'groups' || t.format === 'group_playoff' ? ([['Игроков в группе', text(t.groupSize)]] as [string, ReactNode][]) : []),
      ['Матч до побед', text(t.gamesToWin, 'params-games')],
      ...editRows.format.filter(([k]) => k === 'Участников'),
    ],
    players: [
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
  };
  const rows = readOnly ? viewRows : editRows;
  return (
    <section className={CARD + ' flex h-full min-h-0 flex-col p-4'} data-testid="overview-params">
      {!readOnly && <ConditionsDialog key={cond} t={t} isOpen={condOpen} onOpenChange={setCondOpen} onSaved={onSaved} />}
      {/* Страницы — точками в углу ✳ (24.11.2026, решение владельца продукта):
          выбранная — вытянутой чёрточкой, название страницы — в подсказке и aria-label. */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-[17px] font-semibold">Параметры</h2>
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Страницы параметров">
          {PARAM_PAGES.map((pg) => (
            <button
              key={pg.id}
              type="button"
              role="tab"
              aria-selected={page === pg.id}
              aria-label={pg.label}
              title={pg.label}
              onClick={() => setPage(pg.id)}
              className="grid h-6 place-items-center px-0.5"
              data-testid="params-page"
              data-page={pg.id}
            >
              <span className={'block h-2 rounded-full transition-all ' + (page === pg.id ? 'w-5 bg-brand-600' : 'w-2 bg-neutral-300 hover:bg-neutral-400')} />
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto" role="tabpanel" data-testid="params-fields">
        {(page === 'tournament' ? [...rows.general, ...rows.format] : [...rows.players, ...extra, ...rows.place]).map(([k, v]) => (
          <div key={k} className="flex min-h-11 items-center justify-between gap-3 border-b border-neutral-100 py-1.5 text-[13px] last:border-b-0">
            <span className="shrink-0 text-neutral-500">{k}</span>
            <span className="flex min-w-0 max-w-[64%] flex-1 justify-end">{v}</span>
          </div>
        ))}
      </div>
      {error && (
        <p className="m-0 mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-[12px] text-red-700" role="alert">
          {error}
        </p>
      )}
      {dirty && !readOnly && (
        <div className="mt-3 flex justify-end gap-2" data-testid="params-actions">
          <Button size="sm" variant="secondary" className="rounded-xl" onPress={() => setDraft(saved)} isDisabled={busy} data-testid="params-cancel">
            Отменить
          </Button>
          <Button size="sm" className="rounded-xl" onPress={() => void save()} isPending={busy} data-testid="params-save">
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
        <h1 className="m-0 mt-1.5 line-clamp-2 font-[family-name:var(--font-poster)] text-[30px] leading-[1.02] font-bold uppercase" data-testid="phone-title">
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
        .map((p) => ({ userId: p.userId, name: p.name, value: p.rating, region: p.region, birthYear: p.birthYear, sex: p.sex, photo: p.avatar }))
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
  const params = <Params t={t} onSaved={() => tournament.reload()} readOnly={readOnly} extra={paramsExtra} />;
  const players = top.length > 0 && <TopPlayers players={top} allHref={base + '/players'} swipe={narrow} />;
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
      className={'h-full overflow-y-auto ' + (narrow ? 'bg-white' : 'bg-neutral-50')}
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
      <div className="flex flex-col gap-5 p-6 max-md:p-4">
        {publication}
        {/* Показатели — во всю ширину; ниже карта широко, справа стопкой даты и параметры ✳ (23.11.2026). */}
        <div className="@container">
          <div className="grid grid-cols-2 gap-4 @[640px]:grid-cols-4 @[640px]:gap-0 @[640px]:divide-x @[640px]:divide-neutral-200">
            <Kpi label="Участников" value={t.participants} chip={t.participantLimit ? pill('из ' + t.participantLimit, 'neutral') : undefined} testId="kpi-players" />
            <Kpi label="Сыграно матчей" value={total ? done + ' / ' + total : '—'} chip={total ? pill(Math.round((done / total) * 100) + '%', 'green') : undefined} testId="kpi-done" />
            <Kpi label="Идут сейчас" value={live} chip={live ? pill('live') : undefined} testId="kpi-live" />
            <Kpi label="Столов" value={tables || '—'} chip={s ? pill(s.groups.length + ' групп', 'neutral') : undefined} testId="kpi-tables" />
          </div>
        </div>
        {/* Слева: сетка, под ней карта и даты; справа — параметры. Участники и
            расписание — во всю ширину ✳ (23.11.2026). */}
        <div className="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex min-w-0 flex-col gap-5">
            <BracketPreview s={s} href={base + '/schedule?view=bracket'} />
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
              {mapCard}
              {dates}
            </div>
          </div>
          {params}
        </div>

        {players}
      </div>
      )}

    </div>
  );
}
