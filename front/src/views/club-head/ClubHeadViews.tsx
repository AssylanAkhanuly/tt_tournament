'use client';

/* Кабинет руководителя клуба ✳ (30.11.2026, роль 23; flows/23 Э23.1–Э23.3): `/club-head`, меню — три пункта
   флоу: «Организация», «Команды», «Сотрудники».

   - «Организация» (Э23.1) — счётчики сезона, очередь дел (сезон с открытой регистрацией без заявки клуба),
     команды по лигам с тренерами, карточка клуба;
   - «Команды» (Э23.3) — команды клуба и «Заявить команду» — та же заявка, что у администратора клуба (ручки
     Лиги); строка — состав на чтение (правит администратор клуба);
   - «Сотрудники» (Э23.2) — кто с доступом к клубу, «Выдать доступ», команды тренера, «Снять доступ».
   Клубов у руководителя несколько (вопрос 22.2 открыт) — выбор в «Организации» и «Сотрудниках» (`?club=`).
   Чего нет: регистрации организации, архива и передачи команды (22.1, 22.3), взносов, приглашения по
   ссылке — ACCESS.md «Чего ещё нет». */

import { Spinner } from '@heroui/react';
import { Building2, Users, UserCog } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { fetchMyLeague, GENDER_LABEL, type ClubTeam, type TeamStatus } from '@/entities/league';
import { fetchOrganization, type Organization, type StaffMember } from '@/entities/organization';
import { ROLE_CLUB_HEAD } from '@/entities/session';
import { ApplyTeamDialog } from '@/features/league-application';
import { CoachTeamsDialog, GrantAccessDialog, RevokeAccessButton } from '@/features/club-staff';
import { EmptyBox, useNarrow } from '@/shared/kit/app';
import { useLoad } from '@/shared/lib/useLoad';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { PersonAvatar } from '@/shared/ui/PersonAvatar';
import { Picker } from '@/shared/ui/Picker';
import { Panel, StatTile, StatTiles } from '@/shared/ui/StatTile';
import { RoleShell, type RoleNavItem } from '@/views/workspace';
import { SquadDialog, TeamStatusChip } from '@/widgets/league';

const BASE = '/club-head';

const NAV: RoleNavItem[] = [
  { label: 'Организация', href: BASE, icon: <Building2 size={16} /> },
  { label: 'Команды', href: BASE + '/teams', icon: <Users size={16} /> },
  { label: 'Сотрудники', href: BASE + '/staff', icon: <UserCog size={16} /> },
];

function HeadShell({ active, children }: { active: string; children: ReactNode }) {
  return (
    <RoleShell kind={ROLE_CLUB_HEAD} title="Руководитель клуба" nav={NAV} active={active} home={BASE} bleed>
      {children}
    </RoleShell>
  );
}

/** Организация из адреса (`?club=`) — общая у «Организации» и «Сотрудников»; правка подменяет данные ответом. */
function useOrganization() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const club = params.get('club');
  const loaded = useLoad(() => fetchOrganization(club), club ?? '');
  const [org, setOrg] = useState<Organization | null>(null);
  useEffect(() => setOrg(loaded.data), [loaded.data]);
  return { org, error: loaded.error, reload: loaded.reload, setOrg, pick: (id: string) => router.replace(path + '?club=' + id, { scroll: false }) };
}

function ClubPicker({ org, onPick }: { org: Organization; onPick: (id: string) => void }) {
  if (org.clubs.length < 2) return null;
  return <Picker label="Клуб" value={org.club.id} options={org.clubs.map((c) => ({ id: c.id, label: c.name }))} onChange={onPick} className="w-64 max-w-full" testId="club-pick" />;
}

const day = (iso: string | null) => (iso ? new Date(iso + (iso.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('ru-RU') : '');

// ── Организация (Э23.1) ──────────────────────────────────────────────

export function ClubHeadOverviewView() {
  const { org, error, pick } = useOrganization();
  return (
    <HeadShell active="Организация">
      {error ? (
        <div className="p-6"><EmptyBox title="Организация не загрузилась" text={error} /></div>
      ) : !org ? (
        <Spinner className="m-auto self-center" />
      ) : (
        <div className="h-full overflow-y-auto bg-neutral-100 md:bg-transparent" data-testid="club-head-overview" data-club={org.club.name}>
          <div className="flex flex-col gap-4 p-4">
            <ClubPicker org={org} onPick={pick} />
            <StatTiles>
              <StatTile label="Команд в сезоне" value={org.counts.teams} testId="org-teams" />
              <StatTile label="Допущено в лигу" value={org.counts.accepted} testId="org-accepted" />
              <StatTile label="Спортсменов в составах" value={org.counts.athletes} testId="org-athletes" />
              <StatTile label="Сотрудников с доступом" value={org.counts.staff} testId="org-staff" />
            </StatTiles>
            {org.queue.length > 0 && (
              <Panel title="Очередь дел" testId="org-queue">
                <ul className="m-0 flex list-none flex-col p-0">
                  {org.queue.map((q) => (
                    <li key={q.seasonId} className="border-b border-neutral-100 last:border-b-0">
                      <Link href={BASE + '/teams'} className="flex items-center justify-between gap-3 px-4 py-3 text-[13px] text-neutral-900 no-underline hover:bg-neutral-50" data-testid="org-queue-item">
                        <span>Заявка команды на «{q.seasonName}» не подана</span>
                        {q.until && <span className="shrink-0 text-red-600">до {day(q.until)}</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
              <Panel title="Команды по лигам" testId="org-team-list">
                {org.teams.length ? (
                  <ul className="m-0 flex list-none flex-col p-0">
                    {org.teams.map((t) => (
                      <li key={t.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-neutral-100 px-4 py-3 text-[13px] last:border-b-0" data-testid="org-team" data-name={t.name}>
                        <span className="min-w-0 flex-1 font-medium">{t.name}</span>
                        <span className="text-neutral-500">{t.divisionName} · {GENDER_LABEL[t.gender].toLowerCase()} · {t.seasonName}</span>
                        <span className="w-full text-[12px] text-neutral-500 sm:w-auto" data-testid="org-team-coaches">{t.coaches.length ? t.coaches.join(', ') : 'Тренер не назначен'}</span>
                        <TeamStatusChip status={t.status as TeamStatus} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="m-0 px-4 py-6 text-[13px] text-neutral-500">Команд ещё нет</p>
                )}
              </Panel>
              <Panel title="Организация" testId="org-card">
                <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-4 py-3 text-[13px]">
                  <dt className="text-neutral-500">Название</dt>
                  <dd className="m-0 font-medium">{org.club.name}</dd>
                  {org.club.description && (
                    <>
                      <dt className="text-neutral-500">Описание</dt>
                      <dd className="m-0">{org.club.description}</dd>
                    </>
                  )}
                </dl>
              </Panel>
            </div>
          </div>
        </div>
      )}
    </HeadShell>
  );
}

// ── Команды (Э23.3) ──────────────────────────────────────────────────

const TEAM_COLUMNS: DataColumn<ClubTeam>[] = [
  { id: 'name', label: 'Команда', rowHeader: true, sortValue: (t) => t.name, render: (t) => <span className="font-medium">{t.name}</span> },
  { id: 'season', label: 'Сезон', sortValue: (t) => t.seasonName, render: (t) => t.seasonName },
  { id: 'league', label: 'Лига', sortValue: (t) => t.divisionName, render: (t) => t.divisionName + ' · ' + GENDER_LABEL[t.gender].toLowerCase() },
  { id: 'members', label: 'Игроков', align: 'right', sortValue: (t) => t.membersCount, render: (t) => t.membersCount },
  { id: 'status', label: 'Заявка', sortValue: (t) => t.status, render: (t) => <TeamStatusChip status={t.status} /> },
];
const TEAM_PHONE = [TEAM_COLUMNS[0], TEAM_COLUMNS[4]];

/** Предел состава на сезон — тот же, что у кабинета клуба (`LeagueRules.squad_max`) ✳. */
const SQUAD_MAX = 8;

export function ClubHeadTeamsView() {
  const narrow = useNarrow();
  const my = useLoad(fetchMyLeague, 'my');
  const [open, setOpen] = useState<string | null>(null);
  const team = my.data?.teams.find((t) => t.id === open) ?? null;
  return (
    <HeadShell active="Команды">
      {my.error ? (
        <div className="p-6"><EmptyBox title="Команды не загрузились" text={my.error} /></div>
      ) : !my.data ? (
        <Spinner className="m-auto self-center" />
      ) : (
        <>
          <DataTable
            ariaLabel="Команды клуба"
            testId="club-head-teams"
            rows={my.data.teams}
            columns={narrow ? TEAM_PHONE : TEAM_COLUMNS}
            getId={(t) => t.id}
            empty="Команд ещё нет"
            search={{ placeholder: 'Команда, сезон, лига', testId: 'club-head-team-search', text: (t) => [t.name, t.seasonName, t.divisionName].join(' ') }}
            actions={<ApplyTeamDialog my={my.data} onCreated={(id) => { my.reload(); setOpen(id); }} />}
            onRowAction={(t) => setOpen(t.id)}
            rowProps={(t) => ({ 'data-testid': 'club-head-team', 'data-name': t.name, 'data-status': t.status })}
          />
          <SquadDialog team={team} squadMax={SQUAD_MAX} onClose={() => setOpen(null)} onChanged={my.reload}>
            {team && (
              <div className="flex flex-col gap-2 rounded-xl bg-neutral-50 px-3 py-3 text-[13px]" data-testid="club-head-team-state">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-neutral-600">
                    {team.seasonName} · {team.divisionName}
                  </span>
                  <TeamStatusChip status={team.status} />
                </div>
                {team.decisionComment && (
                  <p className="m-0 text-neutral-700" data-testid="club-head-team-comment">
                    Комментарий федерации: {team.decisionComment}
                  </p>
                )}
              </div>
            )}
          </SquadDialog>
        </>
      )}
    </HeadShell>
  );
}

// ── Сотрудники (Э23.2) ───────────────────────────────────────────────

const staffColumns = (org: Organization, onChange: (org: Organization) => void, reload: () => void, narrow: boolean): DataColumn<StaffMember>[] => {
  const person: DataColumn<StaffMember> = {
    id: 'name',
    label: 'Сотрудник',
    rowHeader: true,
    sortValue: (s) => s.user.name,
    render: (s) => (
      <span className="flex items-center gap-3">
        <PersonAvatar name={s.user.name} src={s.user.avatar} id={s.user.id} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{s.user.name}</span>
          <span className="truncate text-[12px] text-neutral-500">{narrow ? s.label : [s.user.phone, s.user.email].filter(Boolean).join(' · ')}</span>
        </span>
      </span>
    ),
  };
  const actions: DataColumn<StaffMember> = {
    id: 'actions',
    label: '',
    align: 'right',
    render: (s) => (
      <span className="inline-flex items-center gap-1">
        {s.kind === 'club_coach' && <CoachTeamsDialog org={org} member={s} onDone={onChange} />}
        {!s.self && <RevokeAccessButton clubId={org.club.id} member={s} onRevoked={reload} />}
      </span>
    ),
  };
  if (narrow) return [person, actions];
  return [
    person,
    { id: 'role', label: 'Роль', sortValue: (s) => s.label, render: (s) => s.label },
    {
      id: 'teams',
      label: 'Команды',
      render: (s) => (
        <span className="text-neutral-600" data-testid="staff-row-teams">
          {s.kind === 'club_head_coach' ? 'все' : s.teams ? (s.teams.length ? s.teams.map((t) => t.name).join(', ') : 'нет') : '—'}
        </span>
      ),
    },
    {
      id: 'granted',
      label: 'Выдан',
      sortValue: (s) => s.grantedAt,
      render: (s) => <span className="text-neutral-600">{[s.grantedBy, s.grantedAt ? new Date(s.grantedAt).toLocaleDateString('ru-RU') : ''].filter(Boolean).join(', ')}</span>,
    },
    actions,
  ];
};

export function ClubHeadStaffView() {
  const narrow = useNarrow();
  const { org, error, setOrg, reload, pick } = useOrganization();
  return (
    <HeadShell active="Сотрудники">
      {error ? (
        <div className="p-6"><EmptyBox title="Сотрудники не загрузились" text={error} /></div>
      ) : !org ? (
        <Spinner className="m-auto self-center" />
      ) : (
        <DataTable
          ariaLabel="Сотрудники клуба"
          testId="club-staff"
          rows={org.staff}
          columns={staffColumns(org, setOrg, reload, narrow)}
          getId={(s) => s.roleId}
          empty="Доступ ещё никому не выдан"
          search={{ placeholder: 'Фамилия, почта или телефон', testId: 'club-staff-search', text: (s) => [s.user.name, s.user.email, s.user.phone].join(' ') }}
          actions={
            <span className="flex items-center gap-2">
              <ClubPicker org={org} onPick={pick} />
              <GrantAccessDialog org={org} onDone={setOrg} />
            </span>
          }
          rowProps={(s) => ({ 'data-testid': 'staff-row', 'data-name': s.user.name, 'data-kind': s.kind })}
        />
      )}
    </HeadShell>
  );
}
