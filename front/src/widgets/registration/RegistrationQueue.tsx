'use client';

/* Регистрации спортсменов ✳ (20.12.2026; роль 26, Э26.1): сначала те, что ждут проверки, дольше всех ждущие — первыми
   (порядок — с сервера). Строка — карточка с документом. */

import { Chip } from '@heroui/react';
import { useState } from 'react';

import { REGISTRATION_TONE, useRegistrations, type Registration } from '@/entities/access';
import { useNarrow } from '@/shared/kit/app';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { PersonName } from '@/shared/ui/PersonName';
import { Picker } from '@/shared/ui/Picker';

import { RegistrationCard } from './RegistrationCard';
import { dmy } from './RegistrationFacts';

const FILTERS = [
  { id: 'pending', label: 'На проверке' },
  { id: 'changes', label: 'Нужны исправления' },
  { id: 'confirmed', label: 'Подтверждены' },
  { id: 'all', label: 'Все' },
];

export function RegistrationQueue() {
  const narrow = useNarrow();
  const list = useRegistrations();
  const [status, setStatus] = useState('pending');
  const [open, setOpen] = useState<Registration | null>(null);
  const rows = (list.data ?? []).filter((r) => status === 'all' || r.status === status);

  const columns: DataColumn<Registration>[] = [
    {
      id: 'name',
      label: 'Спортсмен',
      rowHeader: true,
      sortValue: (r) => r.name,
      render: (r) => <PersonName name={r.name} src={r.avatar} id={r.id} sex={r.sex} sub={narrow ? `${dmy(r.birthDate)} · ${r.region}` : undefined} />,
    },
    ...(narrow
      ? []
      : ([
          { id: 'birth', label: 'Дата рождения', sortValue: (r: Registration) => r.birthDate, render: (r: Registration) => dmy(r.birthDate) },
          { id: 'region', label: 'Регион', sortValue: (r: Registration) => r.region, render: (r: Registration) => r.region },
          { id: 'submitted', label: 'Подана', sortValue: (r: Registration) => r.submittedAt, render: (r: Registration) => dmy(r.submittedAt) },
        ] as DataColumn<Registration>[])),
    {
      id: 'status',
      label: 'Состояние',
      render: (r) => (
        <Chip size="sm" variant="soft" color={REGISTRATION_TONE[r.status]}>
          {r.statusLabel}
        </Chip>
      ),
    },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <DataTable
        ariaLabel="Регистрации спортсменов"
        testId="registrations"
        rows={rows}
        columns={columns}
        fixed={narrow}
        getId={(r) => r.id}
        loading={!list.data && !list.error}
        error={list.error ? 'Список не загрузился: ' + list.error : null}
        empty="Регистраций нет"
        search={{ placeholder: 'ФИО, почта или телефон', text: (r) => `${r.name} ${r.email ?? ''} ${r.phone ?? ''}`, testId: 'registrations-search' }}
        filters={<Picker label="Состояние" value={status} options={FILTERS} onChange={setStatus} className="w-48" testId="registrations-status" />}
        onRowAction={setOpen}
        rowProps={(r) => ({ 'data-testid': 'registration-row', 'data-name': r.name, 'data-status': r.status })}
      />
      {open && (
        <RegistrationCard
          key={open.id + open.submittedAt}
          r={open}
          onClose={() => setOpen(null)}
          onDecided={() => {
            setOpen(null);
            list.reload();
          }}
        />
      )}
    </div>
  );
}
