'use client';

/* Заявка команды целиком ✳ (29.12.2026, LEAGUE.md «Заявка команды») — одна и для команды (страница), и для проверяющих
   (окно `TeamDialog`): состояние, данные, игроки, официальные лица, взнос. Кнопки — по `can` с сервера. HeroUI + Tailwind. */

import { Button, Input, Label, TextArea, TextField } from '@heroui/react';
import { useState } from 'react';

import {
  decideTeam, deleteTeam, editTeam, fetchSeason, GENDER_LABEL, moveTeam, placeOf, submitTeam, useLoad, type TeamCard,
} from '@/entities/league';
import { PlaceFields, type Place } from '@/features/league-application';
import { FormDialog } from '@/shared/ui/FormDialog';
import { Picker } from '@/shared/ui/Picker';
import { Panel } from '@/shared/ui/StatTile';

import { Fact, Fault, TeamStatusChip, useAct } from './parts';
import { TeamOfficials } from './TeamOfficials';
import { TeamPayment } from './TeamPayment';
import { TeamPlayers } from './TeamPlayers';
import type { TeamAppView } from './teamViews';

type Dialog = 'edit' | 'remove' | 'return' | 'move' | null;

/** Лиги сезона для смены лиги; `same` — только того же розыгрыша. */
function DivisionPicker({ team, value, same, onChange }: { team: TeamCard; value: string; same: boolean; onChange: (id: string) => void }) {
  const season = useLoad(() => fetchSeason(team.division.seasonId), team.division.seasonId);
  const options = (season.data?.divisions ?? []).filter((d) => !same || d.gender === team.division.gender).map((d) => ({ id: d.id, label: `${d.name} · ${GENDER_LABEL[d.gender].toLowerCase()}` }));
  return <Picker label="Лига" showLabel value={value} options={options} onChange={onChange} testId="team-division" />;
}

export function TeamActions({ team, onChanged, onGone }: { team: TeamCard; onChanged: () => void; onGone: () => void }) {
  const { act, error, busy } = useAct(onChanged);
  const [open, setOpen] = useState<Dialog>(null);
  const [name, setName] = useState(team.name);
  const [place, setPlace] = useState<Place>({ country: team.country, city: team.city });
  const [division, setDivision] = useState(team.division.id);
  const [comment, setComment] = useState('');
  const show = (d: Dialog) => {
    setName(team.name);
    setPlace({ country: team.country, city: team.city });
    setDivision(team.division.id);
    setComment('');
    setOpen(d);
  };
  const can = team.can;
  const any = can.submit || can.details || can.remove || can.checkSquad || can.return || can.move;
  if (!any) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2" data-testid="team-actions">
        {can.submit && (
          <Button size="sm" variant="primary" className="rounded-xl" isDisabled={busy || team.missing.length > 0} onPress={() => void act(() => submitTeam(team.id))} data-testid="team-submit">
            {team.status === 'rejected' ? 'Подать снова' : 'Подать заявку'}
          </Button>
        )}
        {can.checkSquad && (
          <Button size="sm" variant="primary" className="rounded-xl" isDisabled={busy} onPress={() => void act(() => decideTeam(team.id, 'accept'))} data-testid="team-accept">
            Состав проверен
          </Button>
        )}
        {can.return && (
          <Button size="sm" variant="tertiary" className="rounded-xl" onPress={() => show('return')} data-testid="team-reject">
            Вернуть заявку
          </Button>
        )}
        {can.details && (
          <Button size="sm" variant="outline" className="rounded-xl" onPress={() => show('edit')} data-testid="team-edit">
            Изменить данные
          </Button>
        )}
        {can.move && (
          <Button size="sm" variant="outline" className="rounded-xl" onPress={() => show('move')} data-testid="team-move">
            Перевести в другую лигу
          </Button>
        )}
        {can.remove && (
          <Button size="sm" variant="ghost" className="rounded-xl text-red-600" onPress={() => show('remove')} data-testid="team-delete">
            Удалить черновик
          </Button>
        )}
      </div>
      <Fault text={error} />
      {open === 'edit' && (
        <FormDialog title="Данные команды" submit="Сохранить" testId="team-edit-dialog" ready={!!name.trim()} onClose={() => setOpen(null)} onSubmit={async () => { await editTeam(team.id, { name: name.trim(), ...place, divisionId: division }); onChanged(); }}>
          <TextField isRequired value={name} onChange={setName}>
            <Label>Название</Label>
            <Input className="rounded-xl" data-testid="team-edit-name" />
          </TextField>
          <PlaceFields value={place} onChange={setPlace} testId="team-edit" />
          <DivisionPicker team={team} value={division} same={team.members.length > 0} onChange={setDivision} />
        </FormDialog>
      )}
      {open === 'move' && (
        <FormDialog title="Перевести команду" submit="Перевести" testId="team-move-dialog" ready={division !== team.division.id} onClose={() => setOpen(null)} onSubmit={async () => { await moveTeam(team.id, division); onChanged(); }}>
          <DivisionPicker team={team} value={division} same onChange={setDivision} />
        </FormDialog>
      )}
      {open === 'return' && (
        <FormDialog title="Вернуть заявку" submit="Вернуть" danger testId="team-return-dialog" ready={!!comment.trim()} onClose={() => setOpen(null)} onSubmit={async () => { await decideTeam(team.id, 'reject', comment.trim()); onChanged(); }}>
          <TextField value={comment} onChange={setComment} autoFocus>
            <Label>Причина</Label>
            <TextArea rows={3} className="rounded-xl" data-testid="team-reject-comment" />
          </TextField>
        </FormDialog>
      )}
      {open === 'remove' && <FormDialog title={`Удалить «${team.name}»?`} submit="Удалить" danger testId="team-delete-dialog" onClose={() => setOpen(null)} onSubmit={async () => { await deleteTeam(team.id); onGone(); }} />}
    </div>
  );
}

/** Одна часть заявки (`view`): на странице команды части — колонкой значков, в окне Лиги — вкладками. `title` — имя команды на
 *  странице; в окне имя и состояние уже в шапке. */
export function TeamApplication({ team, title, view, onChanged, onGone }: { team: TeamCard; title?: string; view: TeamAppView; onChanged: () => void; onGone: () => void }) {
  return (
    <div className="flex flex-col gap-4" data-testid="team-application" data-status={team.status}>
      {view === 'info' && (
        <>
          <TeamActions key={team.status} team={team} onChanged={onChanged} onGone={onGone} />
          <Panel title={title ?? 'Заявка'} badge={title ? <TeamStatusChip status={team.status} /> : undefined} testId="team-state">
            <Fact label="Сезон">{team.division.seasonName}</Fact>
            <Fact label="Лига">{`${team.division.name} · ${GENDER_LABEL[team.division.gender].toLowerCase()}`}</Fact>
            {placeOf(team) && <Fact label="Город">{placeOf(team)}</Fact>}
            {team.clubName && <Fact label="Клуб">{team.clubName}</Fact>}
            {!team.side && team.owner && <Fact label="Представитель">{[team.owner.name, team.owner.phone].filter(Boolean).join(' · ')}</Fact>}
            {team.decisionComment && <Fact label="Комментарий" testId="team-comment">{team.decisionComment}</Fact>}
            {team.missing.length > 0 && (
              <Fact label="Не хватает" testId="team-missing">
                {team.missing.map((m) => (
                  <span key={m} className="block text-red-600">{m}</span>
                ))}
              </Fact>
            )}
          </Panel>
        </>
      )}
      {view === 'players' && <TeamPlayers team={team} onChanged={onChanged} />}
      {view === 'officials' && <TeamOfficials team={team} onChanged={onChanged} />}
      {view === 'payment' && <TeamPayment team={team} onChanged={onChanged} />}
    </div>
  );
}
