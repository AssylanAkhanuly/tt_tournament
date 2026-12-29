'use client';

/* «Роли» ЕЛНТ ✳ (29.12.2026, LEAGUE.md «Роли Лиги»): кто в Оргкомитете и чем занят. Выдаёт и отзывает администратор ЕЛНТ;
   «Администратору лиги» — лига, по строке на каждую. HeroUI + Tailwind. */

import { Button, Input, Label, TextField } from '@heroui/react';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { fetchLeagueRoles, giveLeagueRole, takeLeagueRole, useLoad, type LeagueRole, type LeagueRoles } from '@/entities/league';
import { useNarrow } from '@/shared/kit/app';
import { DataTable, type DataColumn } from '@/shared/ui/DataTable';
import { FormDialog } from '@/shared/ui/FormDialog';
import { PersonName } from '@/shared/ui/PersonName';
import { Picker } from '@/shared/ui/Picker';
import { TableTools } from '@/shared/ui/TableTools';

import { usePhoneColumns } from '../phoneColumns';

const ALL = 'Все';

function GiveDialog({ options, onClose, onChanged }: { options: LeagueRoles; onClose: () => void; onChanged: () => void }) {
  const [contact, setContact] = useState('');
  const [kind, setKind] = useState('');
  const [division, setDivision] = useState('');
  const scoped = options.kinds.find((k) => k.id === kind)?.scoped ?? false;
  return (
    <FormDialog
      title="Выдать роль"
      submit="Выдать"
      testId="league-role-give"
      ready={!!contact.trim() && !!kind && (!scoped || !!division)}
      onClose={onClose}
      onSubmit={async () => {
        await giveLeagueRole({ contact: contact.trim(), kind, divisionId: scoped ? division : '' });
        onChanged();
      }}
    >
      <TextField value={contact} onChange={setContact} autoFocus>
        <Label>Почта или телефон</Label>
        <Input className="rounded-xl" data-testid="league-role-contact" />
      </TextField>
      <Picker label="Роль" showLabel value={kind || null} options={options.kinds.map((k) => ({ id: k.id, label: k.label }))} onChange={setKind} testId="league-role-kind" />
      {scoped && <Picker label="Лига" showLabel search value={division || null} options={options.divisions} onChange={setDivision} testId="league-role-division" />}
    </FormDialog>
  );
}

export function RolesBoard() {
  const list = useLoad(fetchLeagueRoles, 'league-roles');
  const [role, setRole] = useState(ALL);
  const [giving, setGiving] = useState(false);
  const [taking, setTaking] = useState<LeagueRole | null>(null);
  const narrow = useNarrow();
  const all: DataColumn<LeagueRole>[] = [
    { id: 'name', label: 'Сотрудник', rowHeader: true, sortValue: (r) => r.name, render: (r) => <PersonName name={r.name} id={r.user_id} sub={narrow ? [r.label, r.scope.split(',')[0]].filter(Boolean).join(' · ') : r.email} /> },
    { id: 'role', label: 'Роль', sortValue: (r) => r.label, render: (r) => r.label },
    { id: 'scope', label: 'Лига', sortValue: (r) => r.scope, render: (r) => r.scope || 'Все лиги' },
    {
      id: 'take',
      label: '',
      align: 'right',
      render: (r) => (
        <Button isIconOnly variant="ghost" size="sm" aria-label="Отозвать роль" className="rounded-xl text-red-600" onPress={() => setTaking(r)} data-testid="league-role-take">
          <Trash2 size={16} />
        </Button>
      ),
    },
  ];  // Телефон: роль — второй строкой под именем.
  const columns = usePhoneColumns(all, ['name', 'take']);
  return (
    <>
      <DataTable
        ariaLabel="Роли Лиги"
        testId="league-roles"
        rows={(list.data?.rows ?? []).filter((r) => role === ALL || r.label === role)}
        columns={columns}
        getId={(r) => r.id}
        loading={!list.data && !list.error}
        error={list.error}
        empty="Ролей нет"
        search={{ placeholder: 'Сотрудник', testId: 'league-roles-search', text: (r) => `${r.name} ${r.email ?? ''}` }}
        filters={<TableTools place="filters" groups={[{ label: 'Роль', items: [ALL, ...(list.data?.kinds ?? []).map((k) => k.label)], active: role, onPick: setRole }]} />}
        actions={
          <Button size="sm" variant="primary" className="rounded-xl" isDisabled={!list.data} onPress={() => setGiving(true)} data-testid="league-role-open">
            <Plus size={16} /> Выдать роль
          </Button>
        }
        rowProps={(r) => ({ 'data-testid': 'league-role-row', 'data-name': r.name, 'data-kind': r.kind })}
      />
      {giving && list.data && <GiveDialog options={list.data} onClose={() => setGiving(false)} onChanged={list.reload} />}
      {taking && (
        <FormDialog title={`Отозвать роль у ${taking.name}?`} submit="Отозвать" danger testId="league-role-revoke" onClose={() => setTaking(null)} onSubmit={async () => { await takeLeagueRole(taking.id); list.reload(); }}>
          <p className="m-0 text-[14px]">{[taking.label, taking.scope].filter(Boolean).join(' · ')}</p>
        </FormDialog>
      )}
    </>
  );
}
