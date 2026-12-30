'use client';

/* Турнир в кабинете старшего тренера региона ✳ (19.11.2026, роль 12 —
   «Заявка на старт»). Разделы турнира в сайдбаре, каждый своей страницей
   (решение владельца продукта: заявленные — отдельным разделом):
   - «Сведения» (`/coach/tournaments/<id>/info`) — сведения турнира с условиями
     допуска;
   - «Заявлены» (`…/entries`) — спортсмены, которых заявил он сам (всего
     состава тренер не видит — сервер его ему и не отдаёт), в строке —
     «Отозвать», пока приём открыт; «Подать заявку» — в полосе над таблицей,
     как «Добавить» в разделах турнира у администратора.
   Раздела «Заявлены» нет, если турнир не принимает заявку от старшего тренера
   региона (`canApplyAs` решает сервер): кто подаёт, видно в сведениях.
   Без обёрток и полей — от края до края (`bleed`). */

import { Chip, Spinner } from '@heroui/react';
import { FileText, Info } from 'lucide-react';

import { num2 } from '@/entities/rating/lib/format';
import { ROLE_REGION_REPRESENTATIVE, ROLE_REGIONAL_HEAD_COACH } from '@/entities/session';
import {
  DISCIPLINE_SIDES,
  recruitmentLabel,
  tournamentHref,
  useApplicationDocuments,
  type ApplicationDocument,
  useMyApplications,
  useEventEntries,
  useTournament,
  type EventEntry,
  type ApplicationAthlete,
  type TournamentSummary,
} from '@/entities/tournament';
import { ApplicationDialog, AthleteFiles, EventEntryDialog, RepresentativeButton } from '@/features/tournament-application';
import type { Discipline } from '@/shared/lib/side';
import { SideAvatar } from '@/shared/ui/SideAvatar';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import type { RoleNavItem } from '@/views/workspace';
import { TournamentOverview, WithEvents } from '@/widgets/tournament-board';

import { CoachShell } from './CoachShell';
import { PersonName } from '@/shared/ui/PersonName';

export type CoachSection = 'info' | 'entries';

// «Заявка» ✳ (09.12.2026, просьба владельца продукта; до того — «Заявлены»).
const SECTION_LABEL: Record<CoachSection, string> = { info: 'Сведения', entries: 'Заявка' };

/** Пара или команда ✳ 30.12.2026: игроки стопкой, у команды под названием — имена. */
const SideName = ({ side: a }: { side: ApplicationAthlete }) => (
  <span className="flex min-w-0 items-center gap-3">
    <SideAvatar person={a} max={5} />
    <span className="min-w-0 leading-tight">
      <span className="block truncate font-medium">{a.name}</span>
      {a.name.startsWith('«') && <span className="block truncate text-[0.75rem] text-neutral-500">{a.members!.map((m) => m.name).join(', ')}</span>}
    </span>
  </span>
);

const COLUMNS: DataColumn<ApplicationAthlete>[] = [
  { id: 'name', label: 'Спортсмен', rowHeader: true, sortValue: (a) => a.name, render: (a) => (a.members?.length ? <SideName side={a} /> : <PersonName name={a.name} src={a.avatar} id={a.id} sex={a.sex} />) },
  { id: 'year', label: 'Год рождения', sortValue: (a) => a.birthYear, render: (a) => a.birthYear ?? '—' },
  { id: 'region', label: 'Регион', sortValue: (a) => a.region, render: (a) => a.region || '—' },
  {
    id: 'rating',
    label: 'Рейтинг',
    align: 'right',
    descFirst: true,
    sortValue: (a) => a.rating,
    render: (a) => (a.rating === null ? '—' : num2(a.rating)),
  },
];

/** «Допуск врача» ✳ (09.12.2026; карта ролей, тренер k7): решение врача соревнований по каждому заявленному — только у
 *  турнира с врачом; причина недопуска — под чипом. */
const MEDICAL: DataColumn<ApplicationAthlete> = {
  id: 'medical',
  label: 'Допуск врача',
  sortValue: (a) => a.medical?.status ?? '',
  render: (a) => {
    const s = a.medical?.status ?? '';
    return (
      <span className="flex flex-col items-start gap-0.5" data-testid="coach-entry-medical" data-status={s || 'pending'}>
        <Chip size="sm" variant="soft" color={s === 'admitted' ? 'success' : s === 'denied' ? 'danger' : 'default'}>
          {s === 'admitted' ? 'Допущен' : s === 'denied' ? 'Не допущен' : 'Ждёт врача'}
        </Chip>
        {s === 'denied' && a.medical?.note && <span className="text-[12px] text-red-600">{a.medical.note}</span>}
      </span>
    );
  },
};

/** Колонки «Заявки» — с «Допуском врача», если у турнира есть врач. «Отозвать» нет ✳ (09.12.2026, решение владельца
 *  продукта: «тренер после заявки не правит, включая отзыв»; сервер тоже не даёт). */
const entryColumns = (discipline: Discipline, medical: boolean, docs: ApplicationDocument[] | null): DataColumn<ApplicationAthlete>[] => [
  // Год, регион и рейтинг — у человека; у пары и команды их нет.
  ...(discipline === 'singles' ? COLUMNS : [{ ...COLUMNS[0], label: DISCIPLINE_SIDES[discipline] }]),
  ...(docs ? [documentsColumn(docs)] : []),
  ...(medical ? [MEDICAL] : []),
];

/** «Документы» ✳ (09.12.2026, решение владельца продукта: «к каждому игроку, а не пачкой») — файлы спортсмена, только
 *  смотреть: после заявки тренер ничего не правит. */
const documentsColumn = (docs: ApplicationDocument[]): DataColumn<ApplicationAthlete> => ({
  id: 'documents',
  label: 'Документы',
  sortable: false,
  render: (a) => <AthleteFiles files={docs.filter((d) => d.athlete.id === a.id || a.members?.some((m) => m.id === d.athlete.id))} testId="coach-entry-documents" />,
});

/** От чьего имени заявляет: старший тренер региона, иначе — представитель; null — ни в один разряд. */
const applyingAs = (t: TournamentSummary | null) => [ROLE_REGIONAL_HEAD_COACH, ROLE_REGION_REPRESENTATIVE].find((k) => t?.eventApplyAs.includes(k)) ?? null;
/** Представителя назначает старший тренер — где заявку от представителя принимают и турнир ещё не начался. */
const appoints = (t: TournamentSummary | null) => !!t && t.status === 'open' && t.eventApplicantKinds.includes(ROLE_REGION_REPRESENTATIVE) && t.eventApplyAs.includes(ROLE_REGIONAL_HEAD_COACH);

/** Разделы турнира вкладками ✳ (09.12.2026; до того — в сайдбаре вместо разделов кабинета): «Заявлены» — только где
 *  тренер подаёт заявку, и неактивна, пока он никого не заявил ✳ (09.12.2026, просьба владельца продукта). Сайдбар
 *  остаётся кабинетом — «Соревнования», «Спортсмены», «Рапорты». */
function sections(id: string, t: TournamentSummary | null, entered: boolean): RoleNavItem[] {
  const nav: RoleNavItem[] = [
    { label: SECTION_LABEL.info, href: tournamentHref('coach', id, 'info'), icon: <Info size={16} /> },
  ];
  if (applyingAs(t))
    nav.push({ label: SECTION_LABEL.entries, href: tournamentHref('coach', id, 'entries'), icon: <FileText size={16} />, disabled: !entered });
  return nav;
}

function Entries({ t, rows, error }: { t: TournamentSummary; rows: ApplicationAthlete[] | null; error: string | null }) {
  // Документы к заявке ✳ (09.12.2026) — колонкой у каждого спортсмена, если турнир их требует или они приложены.
  const docs = useApplicationDocuments(t.id);
  const showDocs = !!docs.data && (docs.data.required || docs.data.documents.length > 0);
  return (
    <section className="flex h-full flex-col" data-testid="coach-entries">
      <DataTable
        ariaLabel="Заявленные спортсмены"
        testId="coach-entries-table"
        rows={rows ?? []}
        columns={entryColumns(t.discipline, !!rows?.some((a) => a.medical?.required), showDocs ? docs.data!.documents : null)}
        getId={(a) => a.id}
        loading={!rows && !error}
        error={error}
        empty="Пока никого"
        rowProps={(a) => ({ 'data-testid': 'coach-entry', 'data-name': a.name })}
      />
    </section>
  );
}

/** Полоса внизу страницы турнира ✳ (09.12.2026, просьба владельца продукта: «заявка — в подвале, а не в таблице»):
 *  срок приёма и «Подать заявку» — на обеих вкладках, пока заявка не подана; после подачи полосы нет. */
function ApplyBar({ t, as, events, canApply, onSubmitted }: { t: TournamentSummary; as: string; events: EventEntry[]; canApply: boolean; onSubmitted: () => void }) {
  // Приём без срока виден по самой кнопке — подписи нет; срок и «Приём закрыт» — подписью (как у полосы судьи).
  const r = t.playerRecruitment;
  // Разрядов несколько — срок у каждого свой, на его карточке в заявке.
  const term = !canApply || t.events.length > 1 || (r.active && !r.until) ? null : recruitmentLabel(r);
  return (
    <div className="flex w-full flex-wrap items-center gap-3" data-testid="coach-apply-bar">
      {term && (
        <span className="text-[14px] text-neutral-600" data-testid="coach-recruitment">
          {term}
        </span>
      )}
      {appoints(t) && <RepresentativeButton tournamentId={t.id} />}
      {canApply && <div className="ml-auto max-md:w-full">
        {t.events.length > 1 ? (
          <EventEntryDialog tournamentId={t.id} as={as} events={events} onSubmitted={onSubmitted} />
        ) : <ApplicationDialog tournamentId={t.id} as={as} discipline={t.discipline} isDisabled={!t.playerRecruitment.active} onSubmitted={onSubmitted} />}
      </div>}
    </div>
  );
}

export function CoachTournamentView({ id, section }: { id: string; section: CoachSection }) {
  const tournament = useTournament(id);
  const t = tournament.data;
  const mine = useMyApplications(id);
  const entered = (mine.data?.length ?? 0) > 0;
  // Несколько разрядов ✳ (30.12.2026): полоса остаётся, пока есть разряд, куда ещё можно заявить.
  const many = (t?.events.length ?? 0) > 1;
  const as = applyingAs(t);
  const events = useEventEntries(id, as ?? '', many && !!as);
  const canApply = many ? !!events.data?.some((e) => !e.entered && !e.closed) : !!t && !!as && t.canApplyAs.includes(as) && !!mine.data && !entered;
  const changed = () => {
    mine.reload();
    events.reload();
    tournament.reload();
  };

  return (
    <CoachShell
      active="Соревнования"
      bleed
      home="/coach"
      sections={sections(id, t, entered)}
      section={SECTION_LABEL[section]}
      // Заявка одна и после подачи не меняется ✳ (09.12.2026) — после подачи полосы нет совсем.
      actions={t && as && (canApply || appoints(t)) ? <ApplyBar t={t} as={as} events={events.data ?? []} canApply={canApply} onSubmitted={changed} /> : undefined}
    >
      {tournament.error ? (
        <p className="p-6 text-[13px] text-red-600" data-testid="tournament-error">
          {tournament.error}
        </p>
      ) : !t ? (
        <Spinner className="m-auto self-center" />
      ) : section === 'entries' && as ? (
        <WithEvents t={t}><Entries t={t} rows={mine.data} error={mine.error} /></WithEvents>
      ) : (
        // С `bleed` рабочая область не прокручивается сама — прокрутка здесь.
        <WithEvents t={t}>
          <div className="h-full overflow-y-auto">
            <TournamentOverview t={t} />
          </div>
        </WithEvents>
      )}
    </CoachShell>
  );
}
