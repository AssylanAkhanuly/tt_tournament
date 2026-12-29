'use client';

/* Доступ к команде ✳ (29.12.2026, LEAGUE.md «Представитель и тренер»): представитель один, он зовёт тренеров — у тренера состав,
   туры, без подачи заявки и чека. Команду передают другой учётке заявкой, решает администратор ЕЛНТ.
   HeroUI + Tailwind. */

import { Button, Input, Label, TextField } from '@heroui/react';
import { ArrowLeftRight, Plus, UserMinus } from 'lucide-react';
import { useState } from 'react';

import { addCoach, askTransfer, removeCoach, type TeamCard } from '@/entities/league';
import { FormDialog } from '@/shared/ui/FormDialog';
import { Panel } from '@/shared/ui/StatTile';

import { Empty, Fact, Fault, useAct } from './parts';

export function TeamAccess({ team, onChanged }: { team: TeamCard; onChanged: () => void }) {
  const [open, setOpen] = useState<'coach' | 'transfer' | null>(null);
  const [contact, setContact] = useState('');
  const { act, error } = useAct(onChanged);
  const show = (what: 'coach' | 'transfer') => {
    setContact('');
    setOpen(what);
  };
  return (
    <>
      <Panel
        title="Представитель"
        testId="team-owner"
        actions={
          team.can.transfer && !team.transfer ? (
            <Button size="sm" variant="outline" className="rounded-xl" onPress={() => show('transfer')} data-testid="transfer-open">
              <ArrowLeftRight size={16} /> Передать команду
            </Button>
          ) : undefined
        }
      >
        {team.owner ? (
          <>
            <Fact label="ФИО">{team.owner.name}</Fact>
            {team.owner.phone && <Fact label="Телефон">{team.owner.phone}</Fact>}
            {team.owner.email && <Fact label="Почта">{team.owner.email}</Fact>}
          </>
        ) : (
          <Empty>{team.clubName || 'Не назначен'}</Empty>
        )}
        {team.transfer && <Fact label="Передача на рассмотрении" testId="transfer-pending">{team.transfer.to}</Fact>}
      </Panel>
      <Panel
        title="Тренеры с доступом"
        testId="team-coaches"
        actions={
          team.can.coaches ? (
            <Button size="sm" variant="outline" className="rounded-xl" onPress={() => show('coach')} data-testid="coach-open">
              <Plus size={16} /> Добавить
            </Button>
          ) : undefined
        }
      >
        {team.coaches.length === 0 ? (
          <Empty>Никого нет</Empty>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {team.coaches.map((c) => (
              <li key={c.id} className="flex items-center gap-3 border-b border-neutral-200 px-4 py-2 text-[14px] font-medium last:border-b-0" data-testid="coach-row">
                <span className="min-w-0 flex-1 truncate">{c.name}</span>
                {team.can.coaches && (
                  <Button isIconOnly variant="ghost" size="sm" aria-label="Отозвать доступ" className="rounded-xl text-red-600" onPress={() => void act(() => removeCoach(team.id, c.id))} data-testid="coach-remove">
                    <UserMinus size={16} />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {error && <div className="px-4 pb-3"><Fault text={error} /></div>}
      </Panel>
      {open && (
        <FormDialog
          title={open === 'coach' ? 'Доступ тренеру' : 'Передать команду'}
          submit={open === 'coach' ? 'Дать доступ' : 'Отправить на рассмотрение'}
          testId={open === 'coach' ? 'coach-dialog' : 'transfer-dialog'}
          ready={!!contact.trim()}
          onClose={() => setOpen(null)}
          onSubmit={async () => {
            await (open === 'coach' ? addCoach : askTransfer)(team.id, contact.trim());
            onChanged();
          }}
        >
          <TextField value={contact} onChange={setContact} autoFocus>
            <Label>Почта или телефон</Label>
            <Input className="rounded-xl" data-testid="contact-input" />
          </TextField>
        </FormDialog>
      )}
    </>
  );
}
