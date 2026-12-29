'use client';

/* Игроки заявки ✳ (29.12.2026, LEAGUE.md «Заявка команды»): список с проверкой новых и «Добавить» — сперва поиск по
   реестру, а кого в нём нет, того заводят здесь же, и его проверяет менеджер реестра. Можно ли менять состав, решает
   сервер (`canEdit`). HeroUI + Tailwind. */

import { Button, Input, Label, ListBox, Modal, SearchField, Spinner, TextField } from '@heroui/react';
import { Plus, UserMinus, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';

import { useSignupRegions } from '@/entities/access';
import { addMember, addNewPlayer, birthOf, fetchCandidates, removeMember, type LeaguePerson, type TeamCard } from '@/entities/league';
import { DateInput } from '@/shared/ui/DateInput';
import { FormDialog } from '@/shared/ui/FormDialog';
import { ModalSheet } from '@/shared/ui/ModalSheet';
import { PersonName } from '@/shared/ui/PersonName';
import { Picker } from '@/shared/ui/Picker';
import { Panel } from '@/shared/ui/StatTile';

import { CheckChip, Empty, Fault, SquadChip, useAct } from './parts';

function NewPlayerDialog({ team, name: initial, onClose, onChanged }: { team: TeamCard; name: string; onClose: () => void; onChanged: () => void }) {
  const regions = useSignupRegions('player');
  const [name, setName] = useState(initial);
  const [birthDate, setBirthDate] = useState<string | null>(null);
  const [region, setRegion] = useState('');
  const [rank, setRank] = useState('');
  return (
    <FormDialog
      title="Новый игрок"
      submit="Добавить"
      testId="player-new"
      ready={name.trim().includes(' ') && !!birthDate && !!region}
      onSubmit={async () => {
        await addNewPlayer(team.id, { name: name.trim(), birthDate: birthDate!, region, rank: rank.trim() });
        onChanged();
      }}
      onClose={onClose}
    >
      <TextField isRequired value={name} onChange={setName}>
        <Label>Фамилия, имя, отчество</Label>
        <Input className="rounded-xl" data-testid="player-new-name" />
      </TextField>
      <DateInput label="Дата рождения" value={birthDate} onChange={setBirthDate} testId="player-new-birth" />
      <Picker label="Регион или страна" showLabel search value={region || null} options={(regions.data ?? []).map((r) => ({ id: r, label: r }))} onChange={setRegion} testId="player-new-region" />
      <TextField value={rank} onChange={setRank}>
        <Label>Разряд</Label>
        <Input className="rounded-xl" data-testid="player-new-rank" />
      </TextField>
    </FormDialog>
  );
}

function AddPlayerDialog({ team, onClose, onNew, onChanged }: { team: TeamCard; onClose: () => void; onNew: (name: string) => void; onChanged: () => void }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<LeaguePerson[] | null>(null);
  const { act, error } = useAct(onChanged);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      fetchCandidates(team.id, q)
        .then((list) => live && setFound(list))
        .catch(() => live && setFound([]));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [team.id, team.members.length, q]);
  return (
    <ModalSheet isOpen onOpenChange={(open) => !open && onClose()} size="md" tall testId="squad-add">
      <Modal.Header>
        <Modal.Heading className="text-lg font-semibold">
          Добавить игрока · {team.members.length}/{team.limits.squadMax}
        </Modal.Heading>
      </Modal.Header>
      <Modal.Body className="flex flex-col gap-3">
        <SearchField aria-label="Поиск игроков" value={q} onChange={setQ} autoFocus>
          <SearchField.Group className="rounded-xl">
            <SearchField.SearchIcon />
            <SearchField.Input placeholder="Фамилия или имя" data-testid="squad-search" />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        <Fault text={error} />
        <div className="h-72 overflow-y-auto">
          {!found ? (
            <Spinner className="mx-auto my-4 block" />
          ) : (
            <ListBox
              aria-label="Игроки"
              renderEmptyState={() => <p className="py-4 text-center text-[13px] text-neutral-500">Никого не найдено</p>}
              onAction={(id) => void act(() => addMember(team.id, String(id)))}
            >
              {found.map((p) => (
                <ListBox.Item key={p.id} id={p.id} textValue={p.name} className="rounded-xl" data-testid="squad-candidate" data-name={p.name}>
                  <span className="flex w-full items-center gap-2">
                    <UserPlus size={15} className="text-brand-600" />
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    <span className="text-[12px] text-neutral-500">{p.region}</span>
                  </span>
                </ListBox.Item>
              ))}
            </ListBox>
          )}
        </div>
      </Modal.Body>
      <Modal.Footer className="flex justify-between gap-2">
        <Button variant="outline" className="rounded-xl" onPress={() => onNew(q)} data-testid="player-new-open">
          Новый игрок
        </Button>
        <Button variant="primary" className="rounded-xl" onPress={onClose} data-testid="squad-add-done">
          Готово
        </Button>
      </Modal.Footer>
    </ModalSheet>
  );
}

export function TeamPlayers({ team, onChanged }: { team: TeamCard; onChanged: () => void }) {
  const [adding, setAdding] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const { act, error } = useAct(onChanged);
  return (
    <Panel
      testId="team-players"
      title={`Игроки · ${team.members.length} из ${team.limits.squadMax}`}
      badge={team.status === 'submitted' ? <SquadChip ok={team.squadCheck.ok} /> : undefined}
      actions={
        team.canEdit && team.members.length < team.limits.squadMax ? (
          <Button size="sm" variant="outline" className="rounded-xl" onPress={() => setAdding(true)} data-testid="squad-add-open">
            <Plus size={16} /> Добавить
          </Button>
        ) : undefined
      }
    >
      {team.members.length === 0 ? (
        <Empty>Состав пуст</Empty>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {team.members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 border-b border-neutral-200 px-4 py-2 last:border-b-0" data-testid="squad-member" data-name={m.name}>
              <span className="min-w-0 flex-1">
                <PersonName name={m.name} id={m.id} sex={team.division.gender} sub={[birthOf(m.birthDate), m.region, m.rank, m.checkComment].filter(Boolean).join(' · ')} />
              </span>
              {m.check !== 'confirmed' && <CheckChip status={m.check} />}
              {team.can.squadRemove && (
                <Button isIconOnly variant="ghost" size="sm" aria-label="Убрать из состава" className="rounded-xl text-red-600" onPress={() => void act(() => removeMember(team.id, m.id))} data-testid="squad-remove">
                  <UserMinus size={16} />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <div className="px-4 pb-3"><Fault text={error} /></div>}
      {adding && (
        <AddPlayerDialog
          team={team}
          onChanged={onChanged}
          onClose={() => setAdding(false)}
          onNew={(name) => {
            setAdding(false);
            setFresh(name);
          }}
        />
      )}
      {fresh !== null && <NewPlayerDialog team={team} name={fresh} onChanged={onChanged} onClose={() => setFresh(null)} />}
    </Panel>
  );
}
