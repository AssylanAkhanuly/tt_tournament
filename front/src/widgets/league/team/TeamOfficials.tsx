'use client';

/* Официальные лица заявки ✳ (29.12.2026; Положение ЕЛНТ п. 3.3.4): до четырёх, с должностью. Должность — строка заявки, доступа
   в систему она не даёт: доступ тренеру выдаёт представитель (`TeamAccess`). HeroUI + Tailwind. */

import { Button, Input, Label, TextField } from '@heroui/react';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { addOfficial, fetchLeagueAccess, removeOfficial, useLoad, type TeamCard } from '@/entities/league';
import { FormDialog } from '@/shared/ui/FormDialog';
import { Picker } from '@/shared/ui/Picker';
import { Panel } from '@/shared/ui/StatTile';

import { Empty, Fault, useAct } from './parts';

function OfficialDialog({ team, onClose, onChanged }: { team: TeamCard; onClose: () => void; onChanged: () => void }) {
  const access = useLoad(fetchLeagueAccess, 'league-access');
  const [name, setName] = useState('');
  const [position, setPosition] = useState('');
  const [phone, setPhone] = useState('');
  return (
    <FormDialog
      title="Официальное лицо"
      submit="Добавить"
      testId="official-new"
      ready={!!name.trim() && !!position}
      onClose={onClose}
      onSubmit={async () => {
        await addOfficial(team.id, { name: name.trim(), position, phone: phone.trim() });
        onChanged();
      }}
    >
      <TextField isRequired value={name} onChange={setName} autoFocus>
        <Label>Фамилия и имя</Label>
        <Input className="rounded-xl" data-testid="official-name" />
      </TextField>
      <Picker label="Должность" showLabel value={position || null} options={access.data?.positions ?? []} onChange={setPosition} testId="official-position" />
      <TextField value={phone} onChange={setPhone}>
        <Label>Телефон</Label>
        <Input inputMode="tel" className="rounded-xl" data-testid="official-phone" />
      </TextField>
    </FormDialog>
  );
}

export function TeamOfficials({ team, onChanged }: { team: TeamCard; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const { act, error } = useAct(onChanged);
  return (
    <Panel
      testId="team-officials"
      title={`Официальные лица · ${team.officials.length} из ${team.limits.officialsMax}`}
      actions={
        team.canEdit && team.officials.length < team.limits.officialsMax ? (
          <Button size="sm" variant="outline" className="rounded-xl" onPress={() => setOpen(true)} data-testid="official-open">
            <Plus size={16} /> Добавить
          </Button>
        ) : undefined
      }
    >
      {team.officials.length === 0 ? (
        <Empty>Никого нет</Empty>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {team.officials.map((o) => (
            <li key={o.id} className="flex items-center gap-3 border-b border-neutral-200 px-4 py-2 last:border-b-0" data-testid="official-row">
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[14px] font-medium">{o.name}</span>
                <span className="block truncate text-[12px] text-neutral-500">{[o.positionLabel, o.phone].filter(Boolean).join(' · ')}</span>
              </span>
              {team.can.squadRemove && (
                <Button isIconOnly variant="ghost" size="sm" aria-label="Удалить" className="rounded-xl text-red-600" onPress={() => void act(() => removeOfficial(team.id, o.id))} data-testid="official-remove">
                  <Trash2 size={16} />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <div className="px-4 pb-3"><Fault text={error} /></div>}
      {open && <OfficialDialog team={team} onClose={() => setOpen(false)} onChanged={onChanged} />}
    </Panel>
  );
}
