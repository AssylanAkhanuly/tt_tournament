'use client';

/* «Команды» ✳ (29.12.2026) — свои команды по сезонам: кабинет представителя и тренера (`/team`) и администратора клуба
   (`/club`). Строка ведёт на страницу команды, «Заявить команду» — в сезон, где идёт регистрация. */

import type { ReactNode } from 'react';

import { GENDER_LABEL, type ClubTeam, type MyLeague } from '@/entities/league';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';

import { PaymentChip, TeamStatusChip } from './parts';
import { usePhoneColumns } from '../phoneColumns';

const COLUMNS: DataColumn<ClubTeam>[] = [
  { id: 'name', label: 'Команда', rowHeader: true, sortValue: (t) => t.name, render: (t) => <span className="font-medium">{t.name}</span> },
  { id: 'season', label: 'Сезон', sortValue: (t) => t.seasonName, render: (t) => t.seasonName },
  { id: 'league', label: 'Лига', sortValue: (t) => t.divisionName, render: (t) => t.divisionName + ' · ' + GENDER_LABEL[t.gender].toLowerCase() },
  { id: 'members', label: 'Игроков', align: 'right', sortValue: (t) => t.membersCount, render: (t) => t.membersCount },
  { id: 'payment', label: 'Взнос', sortValue: (t) => t.payment, render: (t) => (t.side === 'owner' ? <PaymentChip status={t.payment} /> : '—') },
  { id: 'status', label: 'Заявка', sortValue: (t) => t.status, render: (t) => <TeamStatusChip status={t.status} /> },
];

export function TeamsBoard({ my, actions, onOpen }: { my: MyLeague; actions?: ReactNode; onOpen: (id: string) => void }) {
  const columns = usePhoneColumns(COLUMNS, ['name', 'status']);
  return (
    <DataTable
      ariaLabel="Команды"
      testId="club-teams"
      rows={my.teams}
      columns={columns}
      getId={(t) => t.id}
      empty="Команд нет"
      search={{ placeholder: 'Команда, сезон, лига', testId: 'club-team-search', text: (t) => [t.name, t.seasonName, t.divisionName].join(' ') }}
      actions={actions}
      onRowAction={(t) => onOpen(t.id)}
      rowProps={(t) => ({ 'data-testid': 'club-team-row', 'data-name': t.name, 'data-status': t.status })}
    />
  );
}
