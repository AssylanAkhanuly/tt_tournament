'use client';

/* Страница турнира ✳ (28.10.2026, решение владельца продукта): внутри турнира
   сайдбар показывает не разделы кабинета, а разделы турнира — «Спортсмены» и
   «Судьи» (каждый — своя страница), над ними «← Все турниры», название и дата.
   Оболочку (кабинет администратора или председателя ГСК) даёт экран; отсюда —
   разделы, шапка сайдбара и содержимое раздела. Таблицы — общий `DataTable`
   (поиск, сортировка, страницы); заголовка раздела над таблицей нет — раздел
   уже подсвечен в сайдбаре. «Добавить» справа в полосе над таблицей —
   спортсмен или судья из существующих учёток (`features/tournament-roster`).
   У «Судей» две вкладки ✳ (29.10.2026): «Состав» (до 07.12.2026 — «Коллегия») — назначенные, «Заявки» —
   заявки судей на судейство с решением и приёмом заявок
   (`features/referee-recruitment`); вкладка — в адресе (`?tab=applications`).
   HeroUI + Tailwind. */

import { Chip } from '@heroui/react';
import { CalendarDays, FileCheck2, CalendarClock, Gavel, Grid3x3, Inbox, Info, LayoutGrid, List, Network, Table2, Users } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';

import {
  DISCIPLINE_SIDES,
  REFEREE_POSITIONS,
  useParticipants,
  useReferees,
  useAuthority,
  useRefereeApplications,
  useTournament,
  type ApplicationStatus,
  type RefereeApplication,
  type RefereePosition,
  type TournamentParticipant,
  type TournamentReferee,
} from '@/entities/tournament';
import { DocumentsReview } from '@/features/tournament-application';
import { ApplicationDrawer } from '@/features/referee-recruitment';
import { AccessCell } from '@/features/tournament-authority';
import { ProtocolView, ScheduleSection, TablesBoard } from '@/features/tournament-schedule';
import { PlayoffMap } from '@/widgets/bracket/PlayoffMap';
import { AddSidesDialog, AddToRosterDialog, PlayerDrawer, RefereeDrawer } from '@/features/tournament-roster';
import { RecruitmentSettings, SettingsButton } from '@/features/tournament-settings';
import type { Discipline } from '@/shared/lib/side';
import { SideCard } from '@/shared/ui/SideCard';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';
import { ViewToggle } from '@/shared/ui/ViewToggle';
import { PageCorner } from '@/widgets/app-shell';
import { RatingPlayerCard } from '@/widgets/rating';
import { MyTable } from '@/widgets/referee-home';

import { TournamentDashboard, type ParamRow } from './TournamentDashboard';

export type TournamentSectionId = 'info' | 'players' | 'referees' | 'schedule' | 'tables' | 'my-table' | 'protocol';

const SECTIONS: { id: TournamentSectionId; label: string; icon: ReactNode }[] = [
  // «Сведения» ✳ (29.10.2026) — первым: общее о турнире и формат.
  { id: 'info', label: 'Сведения', icon: <Info size={16} /> },
  // «Мой стол» ✳ (27.12.2026): матчи, на которые посажен смотрящий; вторая, чтобы на телефоне была на виду; вкладка есть только у судьи стола этого турнира.
  { id: 'my-table', label: 'Мой стол', icon: <Table2 size={16} /> },
  { id: 'players', label: 'Спортсмены', icon: <Users size={16} /> },
  { id: 'referees', label: 'Судьи', icon: <Gavel size={16} /> },
  // «Расписание» ✳ (30.10.2026): строит главный судья, остальные видят.
  { id: 'schedule', label: 'Расписание', icon: <CalendarClock size={16} /> },
  // «Столы» ✳ (23.11.2026): все столы карточками — что сейчас на каждом.
  { id: 'tables', label: 'Столы', icon: <LayoutGrid size={16} /> },
  // «Протокол» ✳ (01.12.2026, flows/05 Э5.10): закрытый главным судьёй — отправленный в ГСК — протокол;
  // вкладка есть у председателя ГСК и администратора, когда протокол закрыт.
  // Подпись — «Результаты» ✳ (01.12.2026, решение владельца продукта).
  { id: 'protocol', label: 'Результаты', icon: <FileCheck2 size={16} /> },
];

/** Вид раздела — подпункт в сайдбаре ✳ (30.10.2026, решение владельца продукта:
 *  вместо вкладок на экране). Живёт в адресе: «Судьи» — `?tab=applications`,
 *  «Расписание» — `?view=day|groups`; первый подпункт — без параметра. */
/** Подпункт раздела — той же формы, что подпункт сайдбара (`AppShell`). */
type NavSubItem = { label: string; href: string; active?: boolean; badge?: number; icon?: ReactNode; disabled?: boolean };

export type SectionView = {
  tab: 'roster' | 'applications';
  view: 'matches' | 'day' | 'groups' | 'bracket' | 'table';
  pending: number;
  /** Расписания ещё нет — его виды переключать незачем, они неактивны ✳ (07.12.2026). */
  scheduleEmpty?: boolean;
  /** Вид, которого у формата нет, неактивен ✳ (07.12.2026): у «Групп» нет сетки, у сеток по листу — групп. */
  noGroups?: boolean;
  noBracket?: boolean;
  /** Расписание ждёт действия смотрящего. */
  scheduleDot?: boolean;
  /** Протокол закрыт и прислан в ГСК — вкладка «Протокол» видна; `protocolDot` — свежий (идёт правка). */
  protocol?: boolean;
  /** Смотрящий — судья стола этого турнира; `myTableDot` — его матч идёт или пара уже вызвана. */
  myTable?: boolean;
  myTableDot?: boolean;
  protocolDot?: boolean;
  /** Разряд ✳ 30.12.2026: вкладка состава — «Спортсмены», «Пары» или «Команды». */
  discipline?: Discipline;
};

/** Разделы турнира для сайдбара: подпись, адрес, значок и подпункты. Каждый
 *  раздел — своя страница ✳ (28.10.2026, решение владельца продукта):
 *  `…/<id>/players`, `…/<id>/referees`, а не параметр адреса. */
export function tournamentNav(pageHref: string, only?: TournamentSectionId[], at?: SectionView, readOnly = false, observe = false) {
  const sub = (section: TournamentSectionId): NavSubItem[] | undefined => {
    const base = pageHref + '/' + section;
    // Только смотреть (бригада турнира) — заявок судей нет, «Состав» один; наблюдателю ✳ (30.11.2026,
    // роли 3–4) заявки видны — на чтение.
    if (section === 'referees' && readOnly && !observe) return undefined;
    if (section === 'referees')
      return [
        { label: 'Состав', href: base, active: at?.tab !== 'applications', icon: <Users size={18} /> },
        { label: 'Заявки', href: base + '?tab=applications', active: at?.tab === 'applications', badge: at?.pending, icon: <Inbox size={18} /> },
      ];
    if (section === 'schedule')
      return [
        { label: 'Матчи', href: base, active: !at || at.view === 'matches', disabled: !!at?.scheduleEmpty, icon: <List size={18} /> },
        { label: 'День', href: base + '?view=day', active: at?.view === 'day', disabled: !!at?.scheduleEmpty, icon: <CalendarDays size={18} /> },
        { label: 'Группы', href: base + '?view=groups', active: at?.view === 'groups', disabled: !!at?.scheduleEmpty || !!at?.noGroups, icon: <Grid3x3 size={18} /> },
        // Карта плей-офф по итогам групп ✳ (30.10.2026).
        { label: 'Сетка', href: base + '?view=bracket', active: at?.view === 'bracket', disabled: !!at?.scheduleEmpty || !!at?.noBracket, icon: <Network size={18} className="rotate-90" /> },
      ];
    // «Столы» — без подпунктов: вид переключается в заголовке экрана ✳ (23.11.2026).
    return undefined;
  };
  return SECTIONS.filter((s) => (!only || only.includes(s.id)) && (s.id !== 'protocol' || !!at?.protocol) && (s.id !== 'my-table' || !!at?.myTable)).map((s) => ({
    label: s.id === 'players' ? DISCIPLINE_SIDES[at?.discipline ?? 'singles'] : s.label,
    href: pageHref + '/' + s.id,
    icon: s.icon,
    children: sub(s.id),
    // Жёлтая точка — расписание ждёт действия смотрящего ✳ (01.12.2026): утвердить (ГСК) или исправить возвращённое.
    dot: (s.id === 'schedule' && !!at?.scheduleDot) || (s.id === 'protocol' && !!at?.protocolDot) || (s.id === 'my-table' && !!at?.myTableDot),
    // «Столы» без расписания неактивны ✳ (09.12.2026, просьба владельца продукта): показывать там нечего.
    disabled: s.id === 'tables' && !!at?.scheduleEmpty,
  }));
}

export const sectionLabel = (id: TournamentSectionId, discipline: Discipline = 'singles') => (id === 'players' ? DISCIPLINE_SIDES[discipline] : SECTIONS.find((s) => s.id === id)!.label);

const signed = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2).replace('.', ',');
const plain = (v: number) => v.toFixed(2).replace('.', ',');

const PLAYER_COLUMNS: DataColumn<TournamentParticipant>[] = [
  {
    id: 'name',
    label: 'Спортсмен',
    rowHeader: true,
    sortValue: (p) => p.name,
    // Фото — в строке рядом с именем ✳ (29.10.2026): нет снимка — силуэт-заглушка.
    render: (p) => (
      <span className="flex items-center gap-3">
        <PersonAvatar name={p.name} src={p.avatar} id={p.userId} sex={p.sex} />
        {p.name}
        {p.absent && (
          <Chip size="sm" variant="soft" color="warning">
            неявка
          </Chip>
        )}
      </span>
    ),
  },
  {
    id: 'before',
    label: 'Рейтинг до',
    align: 'right',
    descFirst: true,
    sortValue: (p) => p.ratingBefore,
    render: (p) => (p.ratingBefore === null ? '—' : plain(p.ratingBefore)),
  },
  {
    id: 'change',
    label: 'Изменение',
    align: 'right',
    descFirst: true,
    sortValue: (p) => p.ratingChange,
    render: (p) => (
      <span
        className={
          p.ratingChange && p.ratingChange > 0
            ? 'text-green-700'
            : p.ratingChange && p.ratingChange < 0
              ? 'text-red-600'
              : ''
        }
      >
        {p.ratingChange === null ? '—' : signed(p.ratingChange)}
      </span>
    ),
  },
];

const POSITION_ORDER: string[] = REFEREE_POSITIONS.map((p) => p.id);
const POSITION_LABEL = Object.fromEntries(REFEREE_POSITIONS.map((p) => [p.id, p.label])) as Record<string, string>;

const REFEREE_COLUMNS: DataColumn<TournamentReferee>[] = [
  {
    id: 'name',
    label: 'Судья',
    rowHeader: true,
    sortValue: (r) => r.name,
    // Аватар рядом с именем ✳ (24.11.2026), как у спортсменов.
    render: (r) => (
      <span className="flex items-center gap-3">
        <PersonAvatar name={r.name} src={r.avatar} id={r.id} />
        {r.name}
      </span>
    ),
  },
  {
    id: 'position',
    label: 'Должность',
    // По старшинству должности, а не по алфавиту.
    sortValue: (r) => POSITION_ORDER.indexOf(r.position),
    render: (r) => POSITION_LABEL[r.position] ?? r.position,
  },
  {
    id: 'email',
    label: 'Эл. почта',
    sortValue: (r) => r.email,
    render: (r) => <span className="text-neutral-600">{r.email ?? '—'}</span>,
  },
];

/** «Спортсмены»: состав турнира. Как у «Судей»: справа в полосе «Настройки»
 *  (приём заявок игроков) и «Добавить», щелчок по строке — карточка справа. */
/** «Спортсмены» — карточками по умолчанию ✳ (23.11.2026, решение владельца
    продукта): карточки рейтинг-листа (`RatingPlayerCard`) по убыванию текущего
    рейтинга, номер — место в составе по рейтингу; таблица — `?view=table`.
    Переключатель — справа в полосе над списком, как у «Столов». */
function Players({ id, recruitment, readOnly = false }: { id: string; recruitment: boolean; readOnly?: boolean }) {
  const participants = useParticipants(id);
  const tournament = useTournament(id);
  const params = useSearchParams();
  const router = useRouter();
  // Пары и команды ✳ (30.12.2026) — только карточками.
  const discipline = tournament.data?.discipline ?? 'singles';
  const inSides = discipline !== 'singles';
  const asTable = !inSides && params.get('view') === 'table';
  const setView = (v: string) => {
    const next = new URLSearchParams(params.toString());
    if (v === 'table') next.set('view', 'table');
    else next.delete('view');
    const qs = next.toString();
    router.replace(qs ? '?' + qs : '?', { scroll: false });
  };
  const all = participants.data;
  // В карточках — по убыванию рейтинга; место считается по всему составу, а не по странице.
  const rows = useMemo(
    () => (asTable ? (all ?? []) : [...(all ?? [])].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || a.name.localeCompare(b.name, 'ru'))),
    [all, asTable],
  );
  const place = useMemo(() => new Map(rows.map((p, i) => [p.id, i + 1])), [rows]);
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <DataTable
        ariaLabel="Спортсмены"
        testId="participants"
        rows={rows}
        loading={(!participants.data || !tournament.data) && !participants.error}
        error={participants.error}
        columns={PLAYER_COLUMNS}
        getId={(p) => String(p.id)}
        search={{ placeholder: 'Фамилия или имя', text: (p) => [p.name, ...p.members.map((m) => m.name)].join(' '), testId: 'participants-search' }}
        pageSize={asTable ? undefined : 24}
        cards={
          asTable
            ? undefined
            : (shown) => (
                <div className="grid grid-cols-1 gap-4 p-5 max-md:p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" data-testid="participant-cards">
                  {shown.map((p) => inSides ? (
                    <SideCard key={p.id} title={p.title} members={p.members} rating={p.rating} onPress={readOnly ? undefined : () => setOpen(p.id)} testId="participant-side" />
                  ) : (
                    <RatingPlayerCard
                      key={p.id}
                      r={{ userId: p.userId, name: p.name, value: p.rating, region: p.region, birthYear: p.birthYear, sex: p.sex, photo: p.avatar, figure: p.figure }}
                      place={place.get(p.id) ?? 0}
                      onOpen={() => (readOnly ? router.push('/rating/' + p.userId) : setOpen(p.id))}
                      testId="participant-card"
                    />
                  ))}
                </div>
              )
        }
        actions={
          <>
            {!inSides && <ViewToggle cards={!asTable} onChange={(c) => setView(c ? 'cards' : 'table')} testIds={{ cards: 'participants-view-cards', table: 'participants-view-table' }} />}
            {/* «Настройки» приёма — в правом верхнем углу страницы ✳ (07.12.2026, просьба владельца продукта; до того —
                в полосе над списком). Правит их федерация (администратор, председатель ГСК) — сервер. */}
            {readOnly || !recruitment ? null : <PageCorner>{tournament.data ? (
              <RecruitmentSettings
                tournamentId={id}
                of="players"
                discipline={discipline}
                recruitment={tournament.data.playerRecruitment}
                admission={{
                  applicantKinds: tournament.data.applicantKinds,
                  participantLimit: tournament.data.participantLimit,
                  regionQuota: tournament.data.regionQuota,
                  sex: tournament.data.sex,
                  ratingMin: tournament.data.ratingMin,
                  ratingMax: tournament.data.ratingMax,
                }}
                admissionLocked={tournament.data.admissionLocked}
                onChanged={tournament.reload}
              />
            ) : (
              <SettingsButton isDisabled />
            )}</PageCorner>}
            {/* Документы к заявкам ✳ (09.12.2026): смотреть — и тем, у кого состав только на чтение (главный судья). */}
            <DocumentsReview tournamentId={id} />
            {!readOnly && (inSides ? <AddSidesDialog tournamentId={id} discipline={discipline} onAdded={participants.reload} /> : <AddToRosterDialog tournamentId={id} role="player" onAdded={participants.reload} />)}
          </>
        }
        empty={discipline === 'doubles' ? 'Пар нет' : discipline === 'team' ? 'Команд нет' : 'Участников нет'}
        // Только смотреть — строка ведёт в рейтинговую карточку, а не в правку.
        onRowAction={(p) => (readOnly ? router.push('/rating/' + p.userId) : setOpen(p.id))}
        rowProps={() => ({ 'data-testid': 'participant-row' })}
      />
      <PlayerDrawer
        tournamentId={id}
        player={rows.find((p) => p.id === open) ?? null}
        onClose={() => setOpen(null)}
        onRemoved={participants.reload}
      />
    </>
  );
}

type RefereeTab = SectionView['tab'];

/** «Судьи» бригаде турнира и главному судье ✳ (24.11.2026): коллегия только на
    чтение — без заявок, «Настроек», «Добавить» и карточки с правкой должности;
    колонка «Доступ к правке» — у кого полномочия главного судьи, и главному
    судье — переключатель у секретаря и заместителя (`AccessCell`). */
function RefereesReadOnly({ id }: { id: string }) {
  const referees = useReferees(id);
  const authority = useAuthority(id);
  const columns: DataColumn<TournamentReferee>[] = [
    ...REFEREE_COLUMNS,
    {
      id: 'access',
      label: 'Доступ к правке',
      render: (r) => <AccessCell tournamentId={id} authority={authority.data ?? null} person={r} onChange={authority.reload} />,
    },
  ];
  return (
    <DataTable
      ariaLabel="Судьи"
      testId="referees"
      rows={referees.data ?? []}
      loading={!referees.data && !referees.error}
      error={referees.error}
      columns={columns}
      getId={(r) => r.id}
      search={{ placeholder: 'Фамилия, имя или почта', text: (r) => r.name + ' ' + (r.email ?? ''), testId: 'referees-search' }}
      defaultSort={{ column: 'position', direction: 'ascending' }}
      empty="Судей нет"
      rowProps={(r) => ({ 'data-testid': 'referee-row', 'data-position': r.position })}
    />
  );
}

function Referees({ id }: { id: string }) {
  const params = useSearchParams();
  const tab: RefereeTab = params.get('tab') === 'applications' ? 'applications' : 'roster';
  const referees = useReferees(id);
  const tournament = useTournament(id);
  // Заявки — здесь, а не во вкладке: их число нужно значку и на «Коллегии».
  const applications = useRefereeApplications(id);
  const rows = referees.data ?? [];
  // Чья карточка открыта: щелчок по строке открывает её справа.
  const [open, setOpen] = useState<string | null>(null);
  const taken = rows.map((r) => ({ position: r.position, name: r.name, id: r.id }));
  // Полоса над таблицей одна на «Коллегию» и «Заявки» (их выбирают подпункты
  // сайдбара): «Настройки», «Добавить» — на тех же местах. «Настройки» видны
  // сразу, до загрузки турнира, — иначе полоса прыгает при открытии страницы.
  const toolbar = (
    <>
      {/* «Настройки» приёма заявок судей — в правом верхнем углу страницы ✳ (07.12.2026). */}
      <PageCorner>
        {tournament.data ? (
          <RecruitmentSettings
            tournamentId={id}
            of="referees"
            recruitment={tournament.data.refereeRecruitment}
            brigade={tournament.data.brigadeRecruitment}
            noTableReferees={tournament.data.noTableReferees}
            onChanged={tournament.reload}
          />
        ) : (
          <SettingsButton isDisabled />
        )}
      </PageCorner>
      <AddToRosterDialog tournamentId={id} role="referee" taken={taken} onAdded={referees.reload} />
    </>
  );
  if (tab === 'applications') {
    return (
      <Applications id={id} applications={applications} taken={taken} toolbar={toolbar} onAssigned={referees.reload} />
    );
  }
  return (
    <>
      <DataTable
        ariaLabel="Судьи"
        testId="referees"
        rows={rows}
        loading={!referees.data && !referees.error}
        error={referees.error}
        columns={REFEREE_COLUMNS}
        getId={(r) => r.id}
        search={{
          placeholder: 'Фамилия, имя или почта',
          text: (r) => r.name + ' ' + (r.email ?? ''),
          testId: 'referees-search',
        }}
        count={(n) => 'Судей: ' + n}
        actions={toolbar}
        defaultSort={{ column: 'position', direction: 'ascending' }}
        empty="Судей нет"
        onRowAction={(r) => setOpen(r.id)}
        rowProps={(r) => ({ 'data-testid': 'referee-row', 'data-position': r.position })}
      />
      <RefereeDrawer
        tournamentId={id}
        userId={open}
        taken={taken}
        onClose={() => setOpen(null)}
        onChanged={referees.reload}
      />
    </>
  );
}

const APPLICATION_STATUS: Record<ApplicationStatus, { label: string; color: 'warning' | 'success' | 'danger' }> = {
  pending: { label: 'Ждёт решения', color: 'warning' },
  accepted: { label: 'Назначен', color: 'success' },
  rejected: { label: 'Отклонена', color: 'danger' },
};

/** Заявки судей на турнир: кто, на какие должности, когда подана и решение.
 *  Щелчок по строке — карточка заявки справа с «Назначить» и «Отклонить»; без `onAssigned` ✳ (30.11.2026,
 *  наблюдатели) — только смотреть: ни полосы, ни карточки. */
function Applications({
  id,
  applications,
  taken,
  toolbar,
  onAssigned,
}: {
  id: string;
  applications: ReturnType<typeof useRefereeApplications>;
  taken: { position: RefereePosition; name: string; id: string }[];
  /** Полоса над таблицей — общая с «Коллегией». */
  toolbar?: ReactNode;
  onAssigned?: () => void;
}) {
  // Чья заявка открыта: щелчок по строке открывает карточку справа.
  const [open, setOpen] = useState<string | null>(null);
  const rows = applications.data ?? [];
  const columns: DataColumn<RefereeApplication>[] = [
    { id: 'name', label: 'Судья', rowHeader: true, sortValue: (a) => a.name, render: (a) => a.name },
    {
      id: 'positions',
      label: 'Должности',
      render: (a) => (
        <span className="text-neutral-600">{a.positions.map((p) => POSITION_LABEL[p] ?? p).join(', ')}</span>
      ),
    },
    {
      id: 'created',
      label: 'Подана',
      descFirst: true,
      sortValue: (a) => a.createdAt.getTime(),
      render: (a) => a.createdAt.toLocaleDateString('ru-RU'),
    },
    {
      id: 'status',
      label: 'Решение',
      sortValue: (a) => a.status,
      render: (a) => (
        <Chip size="sm" variant="soft" color={APPLICATION_STATUS[a.status].color}>
          {APPLICATION_STATUS[a.status].label}
          {a.status === 'accepted' && a.position ? ': ' + POSITION_LABEL[a.position] : ''}
        </Chip>
      ),
    },
  ];
  return (
    <>
      <DataTable
        ariaLabel="Заявки судей"
        testId="applications"
        rows={rows}
        loading={!applications.data && !applications.error}
        error={applications.error}
        columns={columns}
        getId={(a) => a.id}
        search={{ placeholder: 'Фамилия, имя или почта', text: (a) => a.name + ' ' + (a.email ?? '') }}
        count={(n) => 'Заявок: ' + n}
        actions={toolbar}
        defaultSort={{ column: 'created', direction: 'ascending' }}
        empty="Заявок нет"
        onRowAction={onAssigned ? (a) => setOpen(a.id) : undefined}
        rowProps={(a) => ({ 'data-testid': 'application-row', 'data-status': a.status })}
      />
      {onAssigned && <ApplicationDrawer
        tournamentId={id}
        application={rows.find((a) => a.id === open) ?? null}
        taken={taken}
        onClose={() => setOpen(null)}
        onDecided={() => {
          // Решили — карточка закрывается, решение видно в строке.
          setOpen(null);
          applications.reload();
          onAssigned();
        }}
      />}
    </>
  );
}

/** «Судьи» наблюдателя ✳ (30.11.2026, роли 3–4, flows/03-04 Э3.2: «заявившиеся и назначенные»): коллегия и
 *  заявки — только смотреть. */
function RefereesObserved({ id }: { id: string }) {
  const params = useSearchParams();
  const applications = useRefereeApplications(id);
  if (params.get('tab') !== 'applications') return <RefereesReadOnly id={id} />;
  return <Applications id={id} applications={applications} taken={[]} />;
}

/** «Сведения»: общее о турнире и формат — правка черновиком. */
/** «Сведения» — обзор турнира ✳ (23.11.2026): показатели, карта места, параметры,
    участники, расписание; форма — в панели по «Изменить». */
function InfoSection({ id, paramsExtra }: { id: string; paramsExtra?: ParamRow[] }) {
  return <TournamentDashboard id={id} paramsExtra={paramsExtra} />;
}

/** Содержимое раздела турнира — на всю рабочую область (`bleed`). */
export function TournamentSection({
  id,
  section,
  recruitment = true,
  readOnly = false,
  refereesReadOnly = false,
  playersReadOnly = false,
  observe = false,
  paramsExtra,
}: {
  id: string;
  section: TournamentSectionId;
  /** Свои строки «Параметров» на «Сведениях» (возрастные категории у председателя ГСК ✳ 01.12.2026). */
  paramsExtra?: ParamRow[];
  /** Только смотреть состав (бригада турнира ✳ 24.11.2026). */
  readOnly?: boolean;
  /** Наблюдатель (роли 3–4) ✳ 30.11.2026: вместе с `readOnly` — ещё и заявки судей на чтение. */
  observe?: boolean;
  /** «Судьи» только смотреть, с «Доступом к правке» — главный судья ✳ 24.11.2026. */
  refereesReadOnly?: boolean;
  /** «Спортсмены» только смотреть — главный судья ✳ (09.12.2026; карта ролей Э6.2 «Заявки участников — только чтение:
   *  условия проверяет система»): ни «Добавить», ни «Убрать». */
  playersReadOnly?: boolean;
  /** «Настройки» приёма заявок у «Спортсменов»: у главного судьи их нет —
   *  приём ведёт председатель ГСК. */
  recruitment?: boolean;
}) {
  if (section === 'info') return <InfoSection id={id} paramsExtra={paramsExtra} />;
  if (section === 'tables') return <TablesSection id={id} />;
  if (section === 'my-table') return <MyTable tournamentId={id} />;
  if (section === 'protocol') return <ProtocolView tournamentId={id} />;
  if (section === 'schedule') return <ScheduleSection tournamentId={id} playoff={(s) => <PlayoffMap playoff={s.playoff} />} />;
  if (section === 'referees') {
    if (observe) return <RefereesObserved id={id} />;
    return readOnly || refereesReadOnly ? <RefereesReadOnly id={id} /> : <Referees id={id} />;
  }
  return <Players id={id} recruitment={recruitment} readOnly={readOnly || playersReadOnly} />;
}

/** «Столы» — ход турнира. Полосы полномочий («Только просмотр», «Вернуть полномочия», «Журнал») нет ✳ (01.12.2026,
    решение владельца продукта): полномочия передают и возвращают переключателем «Доступ к правке» во вкладке «Судьи». */
function TablesSection({ id }: { id: string }) {
  return (
    <div className="flex h-full min-h-0 flex-col" data-page-top>
      <div className="min-h-0 flex-1">
        <TablesBoard tournamentId={id} />
      </div>
    </div>
  );
}
